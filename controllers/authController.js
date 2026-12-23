const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { setAuthCookie, clearAuthCookie } = require('../middleware/auth');
const { writeAuditLog } = require('../utils/audit');
const {
  authenticateUser,
  verifyLoginCode,
  setupAdminMfa,
  verifyMfaCode,
  getCurrentUserProfile,
  registerUser,
  updateUserProfile,
  changeUserPassword,
  getPublicCatalog,
} = require('../services/authService');

async function login(req, res, next) {
  try {
    const { userId, password, role } = req.body || {};
    const result = await authenticateUser({
      userId,
      password,
      expectedRole: role || undefined,
      ip: req.ip,
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function verifyEmail(req, res, next) {
  try {
    const { challengeId, code } = req.body || {};
    const result = await verifyLoginCode({ challengeId, code, ip: req.ip });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    if (result.mfaRequired) {
      return res.status(200).json({
        mfaRequired: true,
        tempToken: result.tempToken,
        user: result.user,
        redirectTo: '/mfa.html',
      });
    }

    setAuthCookie(res, result.token);
    return res.status(200).json({
      mfaRequired: false,
      token: result.token,
      user: result.user,
      redirectTo: result.user.dashboardRoute,
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    if (req.user) {
      req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
      await req.user.save();
      await writeAuditLog({
        actorId: req.user.userId,
        role: req.user.role,
        action: 'LOGOUT',
        entityType: 'User',
        entityId: req.user.userId,
        ip: req.ip,
        success: true,
      });
    }
    clearAuthCookie(res);
    return res.status(200).json({ message: 'Logged out successfully' });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const profile = await getCurrentUserProfile(req.user);
    return res.status(200).json({ user: profile });
  } catch (err) {
    return next(err);
  }
}

async function mfaSetup(req, res, next) {
  try {
    const data = await setupAdminMfa(req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function mfaVerify(req, res, next) {
  try {
    const { code, tempToken } = req.body || {};
    let targetUser = req.user;

    if (!targetUser && tempToken) {
      const secret = process.env.JWT_SECRET || 'mcss-dev-jwt-secret-change-in-production';
      let decoded;
      try {
        decoded = jwt.verify(tempToken, secret);
      } catch (_err) {
        return res.status(401).json({ error: 'Invalid or expired MFA session' });
      }
      if (decoded.mfaPending !== true) return res.status(401).json({ error: 'Invalid MFA session' });
      targetUser = await User.findOne({
        userId: decoded.userId, tokenVersion: decoded.tokenVersion, active: true,
        role: 'admin', approvalStatus: 'Approved',
      });
    }

    if (!targetUser) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const result = await verifyMfaCode({ user: targetUser, code, ip: req.ip });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    setAuthCookie(res, result.token);
    return res.status(200).json({
      token: result.token,
      user: result.user,
      redirectTo: result.user.dashboardRoute,
    });
  } catch (err) {
    return next(err);
  }
}

async function register(req, res, next) {
  try {
    const result = await registerUser({
      ...(req.body || {}),
      ip: req.ip,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    if (result.pendingApproval) {
      return res.status(201).json({
        pendingApproval: true,
        message: result.message,
        user: result.user,
      });
    }
    setAuthCookie(res, result.token);
    return res.status(201).json({
      token: result.token,
      user: result.user,
      redirectTo: result.user.dashboardRoute,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const result = await updateUserProfile({
      user: req.user,
      ...(req.body || {}),
      ip: req.ip,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json({ user: result.user, message: 'Profile updated successfully' });
  } catch (err) {
    return next(err);
  }
}

async function updatePassword(req, res, next) {
  try {
    const result = await changeUserPassword({
      user: req.user,
      ...(req.body || {}),
      ip: req.ip,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json({ message: result.message });
  } catch (err) {
    return next(err);
  }
}

async function catalog(_req, res, next) {
  try {
    const data = await getPublicCatalog();
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  verifyEmail,
  login,
  register,
  logout,
  me,
  mfaSetup,
  mfaVerify,
  updateProfile,
  updatePassword,
  catalog,
};
