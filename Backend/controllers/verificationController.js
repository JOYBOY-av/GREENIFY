const db = require('../db');
const fileProcessingService = require('../services/fileProcessingService');
const fraudDetectionService = require('../services/fraudDetectionService');
const aiVerificationService = require('../services/aiVerificationService');

const fs = require('fs/promises');
const { awardBadges } = require('../services/rewards');

async function matchesType(file) {
  const bytes = await fs.readFile(file.path);
  if (file.mimetype === 'image/webp') {
    return bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';
  }
  const signature = {
    'image/png': '89504e470d0a1a0a',
    'image/jpeg': 'ffd8ff',
    'application/pdf': '255044462d'
  }[file.mimetype];
  return bytes.subarray(0, 8).toString('hex').startsWith(signature);
}

exports.verifyAction = async (req, res) => {
  const { action_type_id, note, device_id } = req.body || {};
  const userId = req.user.id;
  const file = req.file;
  const proofUrl = file ? '/uploads/' + file.filename : null;
  let client;
  let committed = false;
  try {
    if (!Number.isSafeInteger(Number(action_type_id)) || Number(action_type_id) <= 0 ||
        !['number', 'string'].includes(typeof action_type_id) ||
        (note != null && (typeof note !== 'string' || note.length > 2000)) ||
        (device_id != null && (typeof device_id !== 'string' || device_id.length > 100)) ||
        (file && !(await matchesType(file)))) {
      return res.status(400).json({ msg: 'Invalid action details or proof format.' });
    }
    const { rows } = await db.query('SELECT * FROM action_types WHERE id = $1', [action_type_id]);
    const actionType = rows[0];
    if (!actionType) return res.status(400).json({ msg: 'Invalid action type' });

    const checkLimits = connection => fraudDetectionService.checkRateLimits(
      userId, req.ip, device_id, action_type_id, !!file, connection
    );
    const limit = await checkLimits(db);
    if (limit.isLimited) return res.status(429).json({ status: 'rejected', explanation: limit.reason });

    const extractedData = file ? await fileProcessingService.processFile(file.path, file.mimetype) : {};
    const checkProof = connection => fraudDetectionService.checkDuplicates(
      extractedData.sha256, extractedData.phash, connection
    );
    let aiResult = {};
    if (file) {
      if (!extractedData.sha256) throw new Error('Proof processing failed');
      const duplicate = await checkProof(db);
      if (!duplicate.isExactDuplicate && !duplicate.isNearDuplicate) {
        aiResult = await aiVerificationService.verifySubmission(actionType.name, note, file.path, file.mimetype, extractedData);
      }
    }

    // Serialize the final limit and duplicate checks across API instances after slow OCR and AI calls.
    client = await db.pool.connect();
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(791204)');
    const currentLimit = await checkLimits(client);
    if (currentLimit.isLimited) return res.status(429).json({ status: 'rejected', explanation: currentLimit.reason });
    const user = await client.query('SELECT trust_score FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const trustScore = user.rows[0].trust_score ?? 100;
    const insertRes = await client.query(`
      INSERT INTO user_actions (user_id, action_type_id, note, ip_address, device_id, status)
      VALUES ($1, $2, $3, $4, $5, 'processing') RETURNING id
    `, [userId, action_type_id, note, req.ip, device_id]);
    const actionId = insertRes.rows[0].id;
    const recordReview = rule => client.query(
      'INSERT INTO action_reviews (action_id, rule_triggered) VALUES ($1, $2)', [actionId, rule]
    );

    if (file) {
      for (const warning of extractedData.warnings) await recordReview(warning);
      const duplicate = await checkProof(client);
      if (duplicate.isExactDuplicate || duplicate.isNearDuplicate) {
        await recordReview(duplicate.isExactDuplicate ? 'Exact duplicate' : 'Near duplicate');
        aiResult = { confidence_score: 0, explanation: 'This proof matches an earlier submission.' };
      }
      if (!Number.isFinite(aiResult.confidence_score)) throw new Error('Retry verification');
    } else {
      if (trustScore < 50) {
        aiResult.confidence_score = 0;
        aiResult.explanation = "Your trust score is too low to submit actions without proof. Please upload an image.";
      } else {

        aiResult.confidence_score = 100; 
        aiResult.explanation = "Action verified based on trust, but earned reduced points since no proof was provided.";
        actionType.points = Math.max(1, Math.floor(actionType.points * 0.2));
      }
    }

    let finalScore = aiResult.confidence_score;
    let penalties = 0;

    if (extractedData.warnings && extractedData.warnings.some(w => w.includes('older than 30 days'))) {
      penalties += 30;
      await recordReview('Penalty applied: Old photo');
    }
    if (aiResult.is_screen_photo) {
      penalties += 40;
      await recordReview('Penalty applied: Screen photo detected');
    }
    if (aiResult.is_stock_photo) {
      penalties += 50;
      await recordReview('Penalty applied: Stock photo detected');
    }

    const trustBonus = Math.min(10, Math.floor(trustScore / 10));
    finalScore = finalScore - penalties + trustBonus;

    finalScore = Math.max(0, Math.min(100, finalScore));

    let finalStatus = 'pending';
    let earnedPoints = 0;

    if (finalScore >= 80) {
      finalStatus = 'verified';
      earnedPoints = actionType.points;
    } else if (finalScore >= 60) {
      finalStatus = 'needs_more_evidence';
    } else {
      finalStatus = 'rejected';
    }


    const accepted = finalStatus !== 'rejected';
    await client.query(`
      UPDATE user_actions SET status = $1, earned_points = $2, confidence_score = $3,
        ai_explanation = $4, proof_url = $5, proof_hash = $6, phash = $7 WHERE id = $8
    `, [finalStatus, earnedPoints, finalScore, aiResult.explanation, proofUrl,
      accepted ? extractedData.sha256 : null, accepted ? extractedData.phash : null, actionId]);

    let rewards = { total_points: 0, new_badges: [] };
    if (finalStatus === 'verified') {
      await client.query('UPDATE users SET trust_score = trust_score + 1 WHERE id = $1', [userId]);
      rewards = await awardBadges(client, userId);
    } else if (finalStatus === 'rejected') {
      await client.query('UPDATE users SET trust_score = GREATEST(0, trust_score - 5) WHERE id = $1', [userId]);
    }
    await client.query('COMMIT');
    committed = true;
    res.json({
      status: finalStatus,
      confidence_score: finalScore,
      points_awarded: earnedPoints,
      points_earned: earnedPoints,
      explanation: aiResult.explanation,
      ...rewards
    });
  } catch (err) {
    console.error('Verification failed:', err.name);
    res.status(503).json({ status: 'error', msg: 'Verification unavailable. Please try again.' });
  } finally {
    if (client) {
      const failed = !committed && await client.query('ROLLBACK').then(() => false, () => true);
      client.release(failed);
    }
    if (file && !committed) await fs.unlink(file.path).catch(err => console.error(err.code));
  }
};
