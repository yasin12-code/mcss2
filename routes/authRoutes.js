const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { loginLimiter } = require('../middleware/rateLimit');
const { ROLES } = require('../config/constants');
const authController = require('../controllers/authController');

const router = express.Router();

router.post('/login', loginLimiter, authController.login);
router.post('/verify-email', loginLimiter, authController.verifyEmail);
router.post('/register', loginLimiter, authController.register);
router.get('/catalog', authController.catalog);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.me);
router.patch('/profile', authenticate, authController.updateProfile);
router.patch('/password', authenticate, authController.updatePassword);
router.post('/mfa/setup', authenticate, requireRole(ROLES.ADMIN), authController.mfaSetup);
// Sign-in sends a temporary token; first-time enrolment uses the Admin's session.
const requireMfaSession = (req, res, next) =>
  req.body?.tempToken ? next() : authenticate(req, res, () => requireRole(ROLES.ADMIN)(req, res, next));
router.post('/mfa/verify', loginLimiter, requireMfaSession, authController.mfaVerify);

module.exports = router;
