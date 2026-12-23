const adminService = require('../services/adminService');
const notificationService = require('../services/notificationService');
const studentService = require('../services/studentService');
const { generateBookingsCsv, generateBookingsPdfBuffer } = require('../utils/reports');
const TimetableEntry = require('../models/TimetableEntry');
const { User } = require('../models/User');
const Room = require('../models/Room');
const Section = require('../models/Section');
const Course = require('../models/Course');
const { writeAuditLog } = require('../utils/audit');
const { sendFastEmail } = require('../utils/mailer');

async function overview(req, res, next) {
  try {
    const data = await adminService.getAdminOverview();
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function getTimetable(req, res, next) {
  try {
    const { search, sectionId, dayOfWeek } = req.query;
    const query = {};
    if (sectionId) query.sectionId = sectionId;
    if (dayOfWeek) query.dayOfWeek = dayOfWeek;
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ roomId: rx }, { courseCode: rx }, { sectionId: rx }, { instructor: rx }];
    }
    const entries = await TimetableEntry.find(query).sort({ dayOfWeek: 1, startTime: 1 }).lean();
    const blocks = studentService.groupTimetableBlocks(entries);
    return res.status(200).json({ entries, blocks });
  } catch (err) {
    return next(err);
  }
}

async function addTimetableEntry(req, res, next) {
  try {
    const result = await adminService.updateTimetable(req.user, 'add', req.body, { ip: req.ip });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function updateTimetableEntry(req, res, next) {
  try {
    const result = await adminService.updateTimetable(
      req.user,
      'update',
      { ...req.body, entryId: req.params.id === 'block' ? undefined : req.params.id },
      { ip: req.ip }
    );
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function deleteTimetableEntry(req, res, next) {
  try {
    const result = await adminService.updateTimetable(
      req.user,
      'delete',
      { ...req.query, entryId: req.params.id === 'block' ? undefined : req.params.id },
      { ip: req.ip }
    );
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function bulkUpload(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'CSV or Excel file is required' });
    }
    const confirm = req.body?.confirm === 'true' || req.body?.confirm === true || req.query.confirm === 'true';
    const result = await adminService.bulkUploadTimetable(req.user, req.file.buffer, req.file.originalname, {
      confirm,
      ip: req.ip,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function listBookings(req, res, next) {
  try {
    const data = await adminService.monitorRequests(req.query);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function revokeBooking(req, res, next) {
  try {
    const result = await adminService.revokeBooking(req.user, req.params.id, req.body?.reason, { ip: req.ip });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function flagBooking(req, res, next) {
  try {
    const result = await adminService.flagBooking(req.user, req.params.id, req.body?.reason, { ip: req.ip });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function exportReports(req, res, next) {
  try {
    const format = (req.query.format || 'csv').toLowerCase();
    const { bookings } = await adminService.monitorRequests(
      { ...req.query, page: 1, limit: 5000 },
      { maxLimit: 5000 }
    );

    if (format === 'pdf') {
      const pdfBuf = await generateBookingsPdfBuffer(bookings);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="mcss-bookings-report.pdf"');
      return res.status(200).send(pdfBuf);
    }

    const csv = generateBookingsCsv(bookings);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="mcss-bookings-report.csv"');
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}

async function listAuditLogs(req, res, next) {
  try {
    const logs = await adminService.getAuditLogs(req.query);
    return res.status(200).json({ logs });
  } catch (err) {
    return next(err);
  }
}

async function listFailedNotifications(req, res, next) {
  try {
    const failed = await notificationService.getFailedNotifications();
    return res.status(200).json({ failed });
  } catch (err) {
    return next(err);
  }
}

async function retryNotification(req, res, next) {
  try {
    const result = await notificationService.retryFailedNotification(req.params.id);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(200).json({ resolved: result.data });
  } catch (err) {
    return next(err);
  }
}

async function getStudentTimetable(req, res, next) {
  try {
    const result = await adminService.getStudentTimetableForAdmin(req.params.id);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(200).json(result.data);
  } catch (err) {
    return next(err);
  }
}

// CRUD for Users, Rooms, Sections, Courses
async function listUsers(req, res, next) {
  try {
    const users = await User.find({}).select('-passwordHash -mfaSecret -mfaBackupCodes').sort({ createdAt: -1 }).lean();
    return res.status(200).json({ users });
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const result = await adminService.createUserAccount(req.user, req.body, { ip: req.ip });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(201).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    if (req.params.id === req.user.userId) {
      return res.status(400).json({ error: 'You cannot disable your own account' });
    }
    const user = await User.findOneAndUpdate(
      { userId: req.params.id },
      { $set: { active: Boolean(req.body.active) } },
      { new: true }
    ).select('-passwordHash -mfaSecret -mfaBackupCodes');
    if (!user) return res.status(404).json({ error: 'User not found' });
    await writeAuditLog({
      actorId: req.user.userId,
      role: req.user.role,
      action: 'USER_STATUS_UPDATED',
      entityType: 'User',
      entityId: req.params.id,
      after: { active: user.active },
      ip: req.ip,
    });
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

async function assignCr(req, res, next) {
  try {
    const result = await adminService.promoteStudentToCr(
      req.user,
      req.params.id,
      req.body?.sectionId,
      req.body?.courses,
      { ip: req.ip }
    );
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(200).json(result.data);
  } catch (err) {
    return next(err);
  }
}

function createCrudHandlers(Model, idField, name) {
  return {
    list: async (_req, res, next) => {
      try {
        const items = await Model.find({}).sort({ [idField]: 1 }).lean();
        return res.status(200).json({ [name]: items });
      } catch (err) {
        return next(err);
      }
    },
    create: async (req, res, next) => {
      try {
        const item = await Model.create(req.body);
        return res.status(201).json({ item });
      } catch (err) {
        if (err.code === 11000) return res.status(409).json({ error: `${idField} already exists` });
        return next(err);
      }
    },
    update: async (req, res, next) => {
      try {
        const item = await Model.findOneAndUpdate({ [idField]: req.params.id }, { $set: req.body }, { new: true });
        if (!item) return res.status(404).json({ error: 'Not found' });
        return res.status(200).json({ item });
      } catch (err) {
        return next(err);
      }
    },
    remove: async (req, res, next) => {
      try {
        const item = await Model.findOneAndDelete({ [idField]: req.params.id });
        if (!item) return res.status(404).json({ error: 'Not found' });
        return res.status(200).json({ deleted: true });
      } catch (err) {
        return next(err);
      }
    },
  };
}

const roomsCrud = createCrudHandlers(Room, 'roomId', 'rooms');
const sectionsCrud = createCrudHandlers(Section, 'sectionId', 'sections');
const coursesCrud = createCrudHandlers(Course, 'courseCode', 'courses');

async function approveBooking(req, res, next) {
  try {
    const result = await adminService.approveBooking(req.user, req.params.id, { ip: req.ip });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function rejectBooking(req, res, next) {
  try {
    const result = await adminService.rejectBooking(req.user, req.params.id, req.body?.reason, { ip: req.ip });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function listPendingSignups(_req, res, next) {
  try {
    const users = await User.find({ approvalStatus: 'Pending' })
      .select('-passwordHash -mfaSecret -mfaBackupCodes')
      .sort({ createdAt: -1 })
      .lean();
    return res.status(200).json({ users });
  } catch (err) {
    return next(err);
  }
}

async function approveSignup(req, res, next) {
  try {
    const user = await User.findOne({ userId: req.params.id });
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.approvalStatus = 'Approved';
    user.active = true;
    await user.save();

    await writeAuditLog({
      actorId: req.user.userId,
      role: req.user.role,
      action: 'USER_SIGNUP_APPROVED',
      entityType: 'User',
      entityId: user.userId,
      after: { approvalStatus: 'Approved', active: true },
      ip: req.ip,
      success: true,
    });

    if (user.email) {
      sendFastEmail({
        to: user.email,
        subject: '[MCSS] Registration Approved — You Can Now Sign In',
        text: `Assalam-o-Alaikum ${user.name},\n\nYour MCSS ${user.role.toUpperCase()} account (${user.userId}) has been approved by the Administrator.\nYou can now log in at the MCSS portal using your User ID/Username and password.`,
        html: `<p>Assalam-o-Alaikum <strong>${user.name}</strong>,</p><p>Your MCSS <strong>${user.role.toUpperCase()}</strong> account (<code>${user.userId}</code>) has been approved by the Administrator.</p><p>You can now sign in to the MCSS portal using your User ID/Username and password.</p>`,
        category: 'signup_approved',
      });
    }

    return res.status(200).json({
      message: `Approved ${user.name} (${user.userId}). Approval email queued.`,
      user: user.login(),
    });
  } catch (err) {
    return next(err);
  }
}

async function rejectSignup(req, res, next) {
  try {
    const user = await User.findOne({ userId: req.params.id });
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.approvalStatus = 'Rejected';
    user.active = false;
    await user.save();

    await writeAuditLog({
      actorId: req.user.userId,
      role: req.user.role,
      action: 'USER_SIGNUP_REJECTED',
      entityType: 'User',
      entityId: user.userId,
      after: { approvalStatus: 'Rejected', active: false },
      ip: req.ip,
      success: true,
    });

    if (user.email) {
      sendFastEmail({
        to: user.email,
        subject: '[MCSS] Registration Request Update',
        text: `Hello ${user.name},\n\nYour MCSS registration request (${user.userId}) was not approved by the Administrator.`,
        html: `<p>Hello <strong>${user.name}</strong>,</p><p>Your MCSS registration request (<code>${user.userId}</code>) was not approved by the Administrator.</p>`,
        category: 'signup_rejected',
      });
    }

    return res.status(200).json({ message: `Rejected signup request for ${user.userId}` });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  overview,
  getTimetable,
  addTimetableEntry,
  updateTimetableEntry,
  deleteTimetableEntry,
  bulkUpload,
  listBookings,
  approveBooking,
  rejectBooking,
  revokeBooking,
  flagBooking,
  exportReports,
  listAuditLogs,
  listFailedNotifications,
  retryNotification,
  getStudentTimetable,
  listUsers,
  listPendingSignups,
  approveSignup,
  rejectSignup,
  createUser,
  updateUserStatus,
  assignCr,
  roomsCrud,
  sectionsCrud,
  coursesCrud,
};
