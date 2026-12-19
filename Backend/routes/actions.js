const express = require('express');
const router = express.Router();
const actionsController = require('../controllers/actionsController');
const auth = require('../middleware/auth');

const aiController = require('../controllers/aiController');

router.get('/types', auth, actionsController.getActionTypes);
router.post('/analyze', auth, require('express-rate-limit')({
  windowMs: 60000, limit: 10, keyGenerator: req => String(req.user.id)
}), aiController.analyzeAction);
router.post('/', auth, require('../controllers/verificationController').verifyAction);
router.get('/my', auth, actionsController.getMyActions);
router.get('/limits', auth, actionsController.getLimits);

module.exports = router;
