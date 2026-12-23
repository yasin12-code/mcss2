const { issueLoginCode, consumeLoginCode } = require('./loginCode');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');
const { User, Student, CR, Teacher, Admin } = require('../models/User');
const CRMapping = require('../models/CRMapping');
const Course = require('../models/Course');
const Section = require('../models/Section');
const Notification = require('../models/Notification');
const { signToken } = require('../middleware/auth');
const { encryptText, decryptText } = require('../utils/crypto');
const { writeAuditLog } = require('../utils/audit');
const { normalizeWhatsAppNumber } = require('../utils/whatsapp');
const { BCRYPT_ROUNDS, ROLES } = require('../config/constants');

async function authenticateUser({ userId, password, expectedRole, ip }) {
  const cleanId = typeof userId === 'string' ? userId.trim() : '';
  const cleanPass = typeof password === 'string' ? password : '';

  if (!cleanId || !cleanPass) {
    await writeAuditLog({
      actorId: cleanId || 'ANONYMOUS',
      role: expectedRole || 'unknown',
      action: 'LOGIN_FAILED',
      entityType: 'User',
      entityId: cleanId || null,
      ip,
      success: false,
      details: { reason: 'Blank credentials' },
    });
    return { ok: false, status: 401, error: 'Invalid credentials' };
  }

  const user = await User.findOne({ $or: [{ userId: cleanId }, { username: cleanId }] });
  if (!user) {
    await writeAuditLog({
      actorId: cleanId,
      role: expectedRole || 'unknown',
      action: 'LOGIN_FAILED',
      entityType: 'User',
      entityId: cleanId,
      ip,
      success: false,
      details: { reason: 'User not found' },
    });
    return { ok: false, status: 401, error: 'Invalid credentials' };
  }

  if (user.approvalStatus === 'Pending') {
    return {
      ok: false,
      status: 403,
      error: 'Your account is pending admin approval. You will receive an email once approved.',
    };
  }
  if (user.approvalStatus === 'Rejected') {
    return {
      ok: false,
      status: 403,
      error: 'Your registration request was rejected by the admin.',
    };
  }
  if (!user.active) {
    await writeAuditLog({
      actorId: cleanId,
      role: expectedRole || 'unknown',
      action: 'LOGIN_FAILED',
      entityType: 'User',
      entityId: cleanId,
      ip,
      success: false,
      details: { reason: 'User inactive' },
    });
    return { ok: false, status: 401, error: 'Invalid credentials' };
  }

  if (expectedRole && user.role !== expectedRole) {
    await writeAuditLog({
      actorId: cleanId,
      role: user.role,
      action: 'LOGIN_FAILED',
      entityType: 'User',
      entityId: cleanId,
      ip,
      success: false,
      details: { reason: `Role mismatch: expected ${expectedRole}, got ${user.role}` },
    });
    return { ok: false, status: 401, error: 'Invalid credentials' };
  }

  if (user.isLocked()) {
    await writeAuditLog({
      actorId: user.userId,
      role: user.role,
      action: 'LOGIN_LOCKED',
      entityType: 'User',
      entityId: user.userId,
      ip,
      success: false,
      details: { lockUntil: user.lockUntil },
    });
    return { ok: false, status: 423, error: 'Account locked due to multiple failed login attempts. Try again in 15 minutes.' };
  }

  const valid = await user.verifyPassword(cleanPass);
  if (!valid) {
    await user.recordFailedLogin();
    await writeAuditLog({
      actorId: user.userId,
      role: user.role,
      action: 'LOGIN_FAILED',
      entityType: 'User',
      entityId: user.userId,
      ip,
      success: false,
      details: { failedLoginCount: user.failedLoginCount, locked: user.isLocked() },
    });
    if (user.isLocked()) {
      return { ok: false, status: 423, error: 'Account locked due to multiple failed login attempts. Try again in 15 minutes.' };
    }
    return { ok: false, status: 401, error: 'Invalid credentials' };
  }

  await user.resetLoginAttempts();
  return issueLoginCode(user);
}

async function verifyLoginCode({ challengeId, code, ip }) {
  const challenge = await consumeLoginCode(challengeId, code);
  const user = challenge && await User.findOne({
    _id: challenge._id, email: challenge.email, active: true,
    approvalStatus: 'Approved', tokenVersion: challenge.tokenVersion,
  });
  if (!user || user.isLocked()) {
    return { ok: false, status: 401, error: 'Invalid or expired code. Try again or request a new code.' };
  }

  const requireMfa =
    user.role === ROLES.ADMIN &&
    (user.mfaEnabled || process.env.REQUIRE_ADMIN_MFA === 'true');

  if (requireMfa && user.mfaEnabled) {
    const tempToken = signToken(
      { userId: user.userId, role: user.role, mfaPending: true, tokenVersion: user.tokenVersion || 0 },
      '10m'
    );
    return {
      ok: true,
      mfaRequired: true,
      tempToken,
      user: user.login(),
    };
  }

  const token = signToken({
    userId: user.userId,
    role: user.role,
    sectionId: user.sectionId || null,
    tokenVersion: user.tokenVersion || 0,
  });

  await writeAuditLog({
    actorId: user.userId,
    role: user.role,
    action: 'LOGIN_SUCCESS',
    entityType: 'User',
    entityId: user.userId,
    ip,
    success: true,
  });

  return {
    ok: true,
    mfaRequired: false,
    token,
    user: user.login(),
  };
}

async function setupAdminMfa(user) {
  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(user.email || user.userId, 'MCSS Admin', secret);
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

  const plainBackupCodes = Array.from({ length: 6 }, () =>
    crypto.randomBytes(4).toString('hex').toUpperCase()
  );
  const hashedBackupCodes = await Promise.all(
    plainBackupCodes.map((code) => bcrypt.hash(code, BCRYPT_ROUNDS))
  );

  user.mfaSecret = encryptText(secret);
  user.mfaBackupCodes = hashedBackupCodes;
  await user.save();

  return {
    secret,
    qrCodeDataUrl,
    backupCodes: plainBackupCodes,
  };
}

async function verifyMfaCode({ user, code, ip }) {
  if (!user.mfaSecret) {
    return { ok: false, status: 400, error: 'MFA is not configured for this account' };
  }
  const secret = decryptText(user.mfaSecret);
  const cleanCode = String(code || '').trim();

  let verified = authenticator.verify({ token: cleanCode, secret });
  if (!verified && user.mfaBackupCodes && user.mfaBackupCodes.length > 0) {
    for (let i = 0; i < user.mfaBackupCodes.length; i += 1) {
      const match = await bcrypt.compare(cleanCode.toUpperCase(), user.mfaBackupCodes[i]);
      if (match) {
        verified = true;
        user.mfaBackupCodes.splice(i, 1);
        break;
      }
    }
  }

  if (!verified) {
    await writeAuditLog({
      actorId: user.userId,
      role: user.role,
      action: 'MFA_VERIFY_FAILED',
      entityType: 'User',
      entityId: user.userId,
      ip,
      success: false,
    });
    return { ok: false, status: 401, error: 'Invalid MFA code' };
  }

  if (!user.mfaEnabled) {
    user.mfaEnabled = true;
  }
  await user.save();

  const token = signToken({
    userId: user.userId,
    role: user.role,
    sectionId: user.sectionId || null,
    tokenVersion: user.tokenVersion || 0,
  });

  await writeAuditLog({
    actorId: user.userId,
    role: user.role,
    action: 'MFA_VERIFY_SUCCESS',
    entityType: 'User',
    entityId: user.userId,
    ip,
    success: true,
  });

  return { ok: true, token, user: user.login() };
}

async function getCurrentUserProfile(user) {
  const base = user.login();
  if (user.sectionId) {
    const section = await Section.findOne({ sectionId: user.sectionId }).lean();
    if (section) {
      base.section = section;
    }
  }
  return base;
}

async function registerUser({
  userId,
  username,
  name,
  email,
  phone,
  password,
  role,
  sectionId,
  department,
  coursesTaught,
  ip,
}) {
  const cleanRole = String(role || '').trim().toLowerCase();
  if (cleanRole === ROLES.ADMIN) {
    return { ok: false, status: 403, error: 'Admin accounts are hardcoded and cannot be created via sign up.' };
  }
  if (![ROLES.STUDENT, ROLES.CR, ROLES.TEACHER].includes(cleanRole)) {
    return { ok: false, status: 400, error: 'Sign up role must be Student, CR, or Teacher' };
  }

  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = phone ? normalizeWhatsAppNumber(phone) : '';
  const cleanId = String(userId || username || '').trim();
  const cleanUsername = String(username || userId || '').trim();
  const cleanPass = String(password || '');

  if (!cleanName || !cleanEmail || !cleanId || !cleanPass) {
    return { ok: false, status: 400, error: 'Name, User ID/Username, Email, and Password are required' };
  }
  if (cleanPass.length < 6) {
    return { ok: false, status: 400, error: 'Password must be at least 6 characters' };
  }

  const existing = await User.findOne({
    $or: [{ userId: cleanId }, { username: cleanUsername }, { email: cleanEmail }],
  });
  if (existing) {
    return { ok: false, status: 409, error: 'An account with this User ID, Username, or Email already exists' };
  }

  const passwordHash = await bcrypt.hash(cleanPass, BCRYPT_ROUNDS);
  let created;

  if (cleanRole === ROLES.TEACHER) {
    created = await Teacher.create({
      userId: cleanId,
      username: cleanUsername,
      teacherId: cleanId,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      passwordHash,
      department: String(department || 'Computer Science').trim(),
      coursesTaught: Array.isArray(coursesTaught) ? coursesTaught : [],
      active: false,
      approvalStatus: 'Pending',
    });
  } else {
    const cleanSectionId = String(sectionId || '').trim();
    const section = await Section.findOne({ sectionId: cleanSectionId }).lean();
    if (!section) {
      return { ok: false, status: 400, error: 'Please select a valid Section / Batch' };
    }

    if (cleanRole === ROLES.CR) {
      created = await CR.create({
        userId: cleanId,
        username: cleanUsername,
        crId: cleanId,
        studentId: cleanId,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        passwordHash,
        sectionId: section.sectionId,
        representedSectionId: section.sectionId,
        program: section.program,
        semester: section.semester,
        active: false,
        approvalStatus: 'Pending',
      });
      await CRMapping.create({
        crId: cleanId,
        user: created._id,
        sectionId: section.sectionId,
        courses: section.courses || [],
      });
    } else {
      created = await Student.create({
        userId: cleanId,
        username: cleanUsername,
        studentId: cleanId,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        passwordHash,
        sectionId: section.sectionId,
        program: section.program,
        semester: section.semester,
        active: false,
        approvalStatus: 'Pending',
      });
    }
  }

  // Notify all admins of pending signup
  const admins = await Admin.find({ active: true }).select('userId').lean();
  if (admins.length > 0) {
    await Notification.insertMany(
      admins.map((a) => ({
        userId: a.userId,
        type: 'signup_pending',
        title: `New ${cleanRole.toUpperCase()} signup request`,
        message: `${created.name} (${created.userId}) requested ${cleanRole.toUpperCase()} access${created.sectionId ? ` for ${created.sectionId}` : ''}.`,
        read: false,
      }))
    );
  }

  await writeAuditLog({
    actorId: created.userId,
    role: created.role,
    action: 'USER_SIGNUP_REQUEST',
    entityType: 'User',
    entityId: created.userId,
    ip,
    success: true,
    details: { sectionId: created.sectionId || null, approvalStatus: 'Pending' },
  });

  return {
    ok: true,
    pendingApproval: true,
    message: 'Registration request submitted! An Admin will review it and send an email once your login is granted.',
    user: {
      userId: created.userId,
      name: created.name,
      email: created.email,
      role: created.role,
      sectionId: created.sectionId || null,
      approvalStatus: 'Pending',
    },
  };
}

async function updateUserProfile({ user, username, name, phone, preferences, ip }) {
  const updates = {};
  if (typeof name === 'string' && name.trim()) {
    user.name = name.trim();
    updates.name = user.name;
  }
  if (typeof phone === 'string') {
    user.phone = phone.trim() ? normalizeWhatsAppNumber(phone) : '';
    updates.phone = user.phone;
  }

  if (typeof username === 'string' && username.trim()) {
    const cleanUsername = username.trim();
    if (cleanUsername.length < 3) {
      return { ok: false, status: 400, error: 'Username must be at least 3 characters' };
    }
    const conflict = await User.findOne({
      _id: { $ne: user._id },
      $or: [{ username: cleanUsername }, { userId: cleanUsername }],
    });
    if (conflict) {
      return { ok: false, status: 409, error: 'Username is already taken' };
    }
    user.username = cleanUsername;
    updates.username = cleanUsername;
  }

  if (preferences && typeof preferences === 'object') {
    const cur = user.preferences ? user.preferences.toObject?.() || user.preferences : {};
    user.preferences = {
      timeFormat: ['12h', '24h'].includes(preferences.timeFormat) ? preferences.timeFormat : (cur.timeFormat || '12h'),
      defaultScheduleView: ['grid', 'day'].includes(preferences.defaultScheduleView)
        ? preferences.defaultScheduleView
        : (cur.defaultScheduleView || 'grid'),
      emailNotifications:
        typeof preferences.emailNotifications === 'boolean'
          ? preferences.emailNotifications
          : (cur.emailNotifications !== false),
      whatsappNotifications:
        typeof preferences.whatsappNotifications === 'boolean'
          ? preferences.whatsappNotifications
          : (cur.whatsappNotifications !== false),
      makeupReminders:
        typeof preferences.makeupReminders === 'boolean'
          ? preferences.makeupReminders
          : (cur.makeupReminders !== false),
    };
    updates.preferences = user.preferences;
  }

  await user.save();
  await writeAuditLog({
    actorId: user.userId,
    role: user.role,
    action: 'PROFILE_UPDATED',
    entityType: 'User',
    entityId: user.userId,
    ip,
    success: true,
    details: updates,
  });

  const profile = await getCurrentUserProfile(user);
  return { ok: true, user: profile };
}

async function changeUserPassword({ user, currentPassword, newPassword, ip }) {
  if (!currentPassword || !newPassword) {
    return { ok: false, status: 400, error: 'Current password and new password are required' };
  }
  if (String(newPassword).length < 6) {
    return { ok: false, status: 400, error: 'New password must be at least 6 characters' };
  }

  const valid = await user.verifyPassword(String(currentPassword));
  if (!valid) {
    await writeAuditLog({
      actorId: user.userId,
      role: user.role,
      action: 'PASSWORD_CHANGE_FAILED',
      entityType: 'User',
      entityId: user.userId,
      ip,
      success: false,
    });
    return { ok: false, status: 401, error: 'Current password is incorrect' };
  }

  user.passwordHash = await bcrypt.hash(String(newPassword), BCRYPT_ROUNDS);
  await user.save();

  await writeAuditLog({
    actorId: user.userId,
    role: user.role,
    action: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user.userId,
    ip,
    success: true,
  });

  return { ok: true, message: 'Password updated successfully' };
}

async function getPublicCatalog() {
  const [sections, courses] = await Promise.all([
    Section.find({}).sort({ semester: 1, sectionId: 1 }).lean(),
    Course.find({}).sort({ courseCode: 1 }).lean(),
  ]);
  const instructorSet = new Set();
  for (const c of courses) {
    if (c.instructorName && c.instructorName !== 'HUM') {
      instructorSet.add(c.instructorName);
    }
  }
  return {
    sections,
    courses,
    instructors: Array.from(instructorSet).sort(),
  };
}

module.exports = {
  verifyLoginCode,
  authenticateUser,
  setupAdminMfa,
  verifyMfaCode,
  getCurrentUserProfile,
  registerUser,
  updateUserProfile,
  changeUserPassword,
  getPublicCatalog,
};
