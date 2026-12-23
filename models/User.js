const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { DASHBOARD_ROUTES, ROLES, MAX_FAILED_LOGINS, LOCK_DURATION_MINUTES } = require('../config/constants');

const userOptions = {
  discriminatorKey: 'role',
  collection: 'users',
  timestamps: true,
};

const userSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, trim: true, index: true },
    username: { type: String, trim: true, unique: true, sparse: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    phone: { type: String, trim: true, default: '' },
    passwordHash: { type: String, required: true },
    sectionId: { type: String, trim: true, default: null, index: true },
    program: { type: String, trim: true, default: 'BS Computer Science' },
    semester: { type: Number, default: 5 },
    preferences: {
      timeFormat: { type: String, enum: ['12h', '24h'], default: '12h' },
      defaultScheduleView: { type: String, enum: ['grid', 'day'], default: 'grid' },
      emailNotifications: { type: Boolean, default: true },
      whatsappNotifications: { type: Boolean, default: true },
      makeupReminders: { type: Boolean, default: true },
    },
    active: { type: Boolean, default: true },
    approvalStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Approved',
      index: true,
    },
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: { type: String, default: null },
    mfaBackupCodes: { type: [String], default: [] },
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    tokenVersion: { type: Number, default: 0 },
  },
  userOptions
);

userSchema.pre('validate', function syncUsername(next) {
  if (!this.username && this.userId) {
    this.username = this.userId;
  }
  next();
});

userSchema.methods.isLocked = function isLocked() {
  return Boolean(this.lockUntil && this.lockUntil.getTime() > Date.now());
};

userSchema.methods.verifyPassword = async function verifyPassword(plainPassword) {
  if (!plainPassword || !this.passwordHash) return false;
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.methods.recordFailedLogin = async function recordFailedLogin() {
  this.failedLoginCount = (this.failedLoginCount || 0) + 1;
  if (this.failedLoginCount >= MAX_FAILED_LOGINS) {
    this.lockUntil = new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000);
  }
  await this.save();
};

userSchema.methods.resetLoginAttempts = async function resetLoginAttempts() {
  if (this.failedLoginCount > 0 || this.lockUntil) {
    this.failedLoginCount = 0;
    this.lockUntil = null;
    await this.save();
  }
};

userSchema.methods.login = function login() {
  return {
    userId: this.userId,
    username: this.username || this.userId,
    name: this.name,
    email: this.email,
    role: this.role,
    preferences: this.preferences || {},
    dashboardRoute: DASHBOARD_ROUTES[this.role] || '/login.html',
  };
};

const User = mongoose.model('User', userSchema);

const studentSchema = new mongoose.Schema({
  studentId: { type: String, trim: true },
  sectionId: { type: String, required: true, trim: true },
});

studentSchema.pre('validate', function syncStudentId(next) {
  if (!this.studentId && this.userId) this.studentId = this.userId;
  if (!this.userId && this.studentId) this.userId = this.studentId;
  next();
});

studentSchema.methods.login = function studentLogin() {
  return {
    userId: this.userId,
    username: this.username || this.userId,
    studentId: this.studentId || this.userId,
    name: this.name,
    email: this.email,
    phone: this.phone || '',
    role: ROLES.STUDENT,
    sectionId: this.sectionId,
    program: this.program,
    semester: this.semester,
    preferences: this.preferences || {},
    dashboardRoute: DASHBOARD_ROUTES.student,
  };
};

const Student = User.discriminator(ROLES.STUDENT, studentSchema);

const crSchema = new mongoose.Schema({
  studentId: { type: String, trim: true },
  crId: { type: String, trim: true },
  sectionId: { type: String, required: true, trim: true },
  representedSectionId: { type: String, trim: true },
});

crSchema.pre('validate', function syncCrFields(next) {
  if (!this.crId && this.userId) this.crId = this.userId;
  if (!this.studentId && this.userId) this.studentId = this.userId;
  if (!this.representedSectionId && this.sectionId) this.representedSectionId = this.sectionId;
  next();
});

crSchema.methods.login = function crLogin() {
  return {
    userId: this.userId,
    username: this.username || this.userId,
    studentId: this.studentId || this.userId,
    crId: this.crId || this.userId,
    name: this.name,
    email: this.email,
    phone: this.phone || '',
    role: ROLES.CR,
    sectionId: this.sectionId,
    representedSectionId: this.representedSectionId || this.sectionId,
    program: this.program,
    semester: this.semester,
    preferences: this.preferences || {},
    dashboardRoute: DASHBOARD_ROUTES.cr,
  };
};

const CR = User.discriminator(ROLES.CR, crSchema);

const adminSchema = new mongoose.Schema({
  adminId: { type: String, trim: true },
  designation: { type: String, trim: true, default: 'Batch Coordinator' },
});

adminSchema.pre('validate', function syncAdminId(next) {
  if (!this.adminId && this.userId) this.adminId = this.userId;
  if (!this.userId && this.adminId) this.userId = this.adminId;
  next();
});

adminSchema.methods.login = function adminLogin() {
  return {
    userId: this.userId,
    username: this.username || this.userId,
    adminId: this.adminId || this.userId,
    name: this.name,
    email: this.email,
    phone: this.phone || '',
    role: ROLES.ADMIN,
    designation: this.designation,
    mfaEnabled: this.mfaEnabled,
    preferences: this.preferences || {},
    dashboardRoute: DASHBOARD_ROUTES.admin,
  };
};

const Admin = User.discriminator(ROLES.ADMIN, adminSchema);

const teacherSchema = new mongoose.Schema({
  teacherId: { type: String, trim: true },
  department: { type: String, trim: true, default: 'Computer Science' },
  designation: { type: String, trim: true, default: 'Lecturer' },
  coursesTaught: { type: [String], default: [] },
});

teacherSchema.pre('validate', function syncTeacherId(next) {
  if (!this.teacherId && this.userId) this.teacherId = this.userId;
  if (!this.userId && this.teacherId) this.userId = this.teacherId;
  next();
});

teacherSchema.methods.login = function teacherLogin() {
  return {
    userId: this.userId,
    username: this.username || this.userId,
    teacherId: this.teacherId || this.userId,
    name: this.name,
    email: this.email,
    phone: this.phone || '',
    role: ROLES.TEACHER,
    department: this.department,
    designation: this.designation,
    coursesTaught: this.coursesTaught || [],
    preferences: this.preferences || {},
    dashboardRoute: DASHBOARD_ROUTES.teacher,
  };
};

const Teacher = User.discriminator(ROLES.TEACHER, teacherSchema);

module.exports = { User, Student, CR, Teacher, Admin };
