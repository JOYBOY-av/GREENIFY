const express = require('express');
const router = express.Router();
const verificationController = require('../controllers/verificationController');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');


router.post('/', auth, require('express-rate-limit')({
  windowMs: 60000, limit: 10, keyGenerator: req => String(req.user.id)
}), (req, res, next) => {
  upload.single('proof')(req, res, err => {
    if (err) return res.status(400).json({ msg: 'Upload a JPEG, PNG, WebP or PDF up to 5 MB.' });
    next();
  });
}, verificationController.verifyAction);

module.exports = router;