const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const dns = require('dns');

dns.setDefaultResultOrder('ipv4first');

dotenv.config();

const app = express();

const path = require('path');

app.use(helmet());

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'https://greenify-theta.vercel.app'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

app.use(express.json({ limit: '5mb' }));
app.get('/uploads/:filename', require('./middleware/auth'), async (req, res) => {
  const { filename } = req.params;
  if (!/^[\w.-]+$/.test(filename)) return res.sendStatus(404);
  try {
    const result = await require('./db').query(`
      SELECT 1 FROM user_actions a JOIN users u ON u.id = $1
      WHERE a.proof_url = $2 AND (a.user_id = u.id OR u.role = 'admin')
    `, [req.user.id, '/uploads/' + filename]);
    if (!result.rowCount) return res.sendStatus(404);
    res.set('Cache-Control', 'private, no-store');
    res.download(path.join(__dirname, 'uploads', filename));
  } catch {
    res.sendStatus(500);
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP, please try again after 15 minutes',
  standardHeaders: true,
  legacyHeaders: false,
});

app.get('/', (req, res) => {
  res.send('Greenify API is running!');
});

const authRoutes = require('./routes/auth');
const actionRoutes = require('./routes/actions');
const dashboardRoutes = require('./routes/dashboard');
const leaderboardRoutes = require('./routes/leaderboard');
const passwordResetRoutes = require('./routes/passwordReset');
const badgesRoutes = require('./routes/badges');
const profileRoutes = require('./routes/profile');
const adminRoutes = require('./routes/admin');
const verifyRoutes = require('./routes/verify');

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/actions', actionRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/auth/reset', authLimiter, passwordResetRoutes);
app.use('/api/badges', badgesRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/verify', verifyRoutes);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
