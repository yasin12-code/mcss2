const jwt = require('jsonwebtoken');
const { User } = require('../models/User');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'mcss-dev-jwt-secret-change-in-production';
}

function signToken(payload, expiresIn = process.env.JWT_EXPIRES_IN || '8h') {
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

function extractToken(req) {
  // The bearer token belongs to one browser tab, while the cookie is shared by
  // all of them. Prefer it so a CR tab keeps its role after an Admin signs in.
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  if (req.cookies && req.cookies.mcss_token) {
    return req.cookies.mcss_token;
  }
  return null;
}

async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.mfaPending) {
      return res.status(401).json({ error: 'MFA verification required' });
    }

    const user = await User.findOne({ userId: decoded.userId });
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Invalid or inactive account' });
    }

    if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }

    req.user = user;
    req.tokenPayload = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  const secure = process.env.COOKIE_SECURE === 'true' || isProd;
  res.cookie('mcss_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie('mcss_token', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });
}

module.exports = {
  signToken,
  extractToken,
  authenticate,
  setAuthCookie,
  clearAuthCookie,
};
