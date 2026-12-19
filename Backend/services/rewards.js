exports.awardBadges = async (client, userId) => {
  const pointsRes = await client.query(`
    SELECT
      COALESCE(SUM(COALESCE(ua.earned_points, at.points)), 0) as total_points,
      COUNT(ua.id) as actions_count,
      COUNT(ua.id) FILTER (WHERE at.name ILIKE '%Recycl%') as recycle_count,
      COUNT(ua.id) FILTER (WHERE at.name ILIKE '%Electric%') as energy_count,
      COUNT(ua.id) FILTER (WHERE at.name ILIKE '%Water%') as water_count,
      COUNT(ua.id) FILTER (WHERE at.name ILIKE '%Transport%' OR at.name ILIKE '%Bike%') as transport_count,
      COUNT(ua.id) FILTER (WHERE at.name ILIKE '%Animal%') as animal_count,
      COUNT(ua.id) FILTER (WHERE at.name ILIKE '%Awareness%') as awareness_count,
      COUNT(ua.id) FILTER (WHERE at.name ILIKE '%Clean-up%') as mayor_count
    FROM user_actions ua
    JOIN action_types at ON ua.action_type_id = at.id
    WHERE ua.user_id = $1 AND ua.status = 'verified'
  `, [userId]);

  const stats = pointsRes.rows[0];
  stats.total_actions = stats.actions_count;
  const badges = await client.query('SELECT * FROM badges');
  const earned = [];
  for (const badge of badges.rows) {
    const match = badge.criteria?.match(/^([a-z_]+)\s*>=\s*(\d+)$/);
    if (!match || !(Number(stats[match[1]]) >= Number(match[2]))) continue;
    const inserted = await client.query(
      'INSERT INTO user_badges (user_id, badge_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [userId, badge.id]
    );
    if (inserted.rowCount) earned.push(badge);
  }
  return { total_points: Number(stats.total_points), new_badges: earned };
};
