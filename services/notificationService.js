const { User } = require('../models/User');
const Course = require('../models/Course');
const Notification = require('../models/Notification');
const FailedNotification = require('../models/FailedNotification');
const { ROLES } = require('../config/constants');
const { sendEmail, sendFastEmail } = require('../utils/mailer');
const { sendFastWhatsApp } = require('../utils/whatsapp');
const { formatTime12h } = require('../utils/time');

async function deliverToRecipients({ recipients, bookingId, type, title, message, subject }) {
  let notifiedCount = 0;
  let failedCount = 0;

  // In parallel: one slow mailbox should not hold up a whole class.
  await Promise.all(recipients.map(async (r) => {
    try {
      await Notification.create({
        userId: r.userId,
        bookingId: bookingId || null,
        type,
        title,
        message,
        read: false,
      });
      notifiedCount += 1;
    } catch (err) {
      failedCount += 1;
      await FailedNotification.create({
        userId: r.userId,
        email: r.email || null,
        bookingId: bookingId || null,
        channel: 'in_app',
        type,
        subject,
        message,
        error: err.message,
      });
    }

    if (r.email) {
      const emailRes = await sendEmail({
        to: r.email,
        subject,
        text: `${title}\n\n${message}`,
        html: `<p><strong>${title}</strong></p><p>${message}</p>`,
      });
      if (!emailRes.sent && !emailRes.skipped && emailRes.error) {
        failedCount += 1;
        await FailedNotification.create({
          userId: r.userId,
          email: r.email,
          bookingId: bookingId || null,
          channel: 'email',
          type,
          subject,
          message,
          error: emailRes.error,
        });
      }
    }

    if (r.role === ROLES.STUDENT && r.phone && r.preferences?.whatsappNotifications !== false) {
      sendFastWhatsApp({
        to: r.phone,
        message: `*MCSS Alert — ${title}*\n${message}`,
      });
    }
  }));

  return { notifiedCount, failedCount, totalRecipients: recipients.length };
}

async function notifyBookingConfirmed(booking) {
  const [students, course] = await Promise.all([
    User.find({
      sectionId: booking.sectionId,
      role: { $in: [ROLES.STUDENT, ROLES.CR] },
      active: true,
    })
      .select('userId email phone preferences name role')
      .lean(),
    Course.findOne({ courseCode: booking.courseCode }).lean(),
  ]);

  const timeLabel = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  const title = 'New makeup class confirmed';
  const message = `${booking.courseCode} · ${booking.date} · ${timeLabel} · Room ${booking.roomId} (#${booking.bookingId})`;
  const subject = `[MCSS] Makeup Class Confirmed: ${booking.courseCode} (${booking.sectionId})`;

  const result = await deliverToRecipients({
    recipients: students,
    bookingId: booking.bookingId,
    type: 'confirmed',
    title,
    message,
    subject,
  });

  if (course?.instructorEmail) {
    await sendEmail({
      to: course.instructorEmail,
      subject,
      text: `${title}\n\n${message}`,
      html: `<p><strong>${title}</strong></p><p>${message}</p>`,
    });
  }

  return result;
}

async function notifyBookingRevoked(booking, reason) {
  const students = await User.find({
    sectionId: booking.sectionId,
    role: { $in: [ROLES.STUDENT, ROLES.CR] },
    active: true,
  })
    .select('userId email phone preferences name role')
    .lean();

  const timeLabel = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  const title = 'Makeup class cancelled';
  const message = `${booking.courseCode} on ${booking.date} (${timeLabel}, Room ${booking.roomId}) was cancelled. Reason: ${reason || 'N/A'}`;
  const subject = `[MCSS] Makeup Class Cancelled: ${booking.courseCode} (${booking.sectionId})`;

  return deliverToRecipients({
    recipients: students,
    bookingId: booking.bookingId,
    type: 'revoked',
    title,
    message,
    subject,
  });
}

async function notifyTimetableChanged(sectionId, summary) {
  const students = await User.find({
    sectionId,
    role: { $in: [ROLES.STUDENT, ROLES.CR] },
    active: true,
  })
    .select('userId email phone preferences name role')
    .lean();

  const title = 'Timetable updated';
  const message = summary || `Your weekly timetable for ${sectionId} has been updated by Administration.`;
  const subject = `[MCSS] Timetable Updated (${sectionId})`;

  return deliverToRecipients({
    recipients: students,
    bookingId: null,
    type: 'timetable_changed',
    title,
    message,
    subject,
  });
}

async function getUserNotifications(userId) {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).limit(50).lean(),
    Notification.countDocuments({ userId, read: false }),
  ]);
  return { notifications, unreadCount };
}

async function markNotificationRead(userId, notificationId) {
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { read: true } },
    { new: true }
  ).lean();
  return updated;
}

async function getFailedNotifications() {
  return FailedNotification.find({ status: 'pending' }).sort({ createdAt: -1 }).lean();
}

async function retryFailedNotification(failedId) {
  const failed = await FailedNotification.findById(failedId);
  if (!failed) {
    return { ok: false, status: 404, error: 'Failed notification not found' };
  }

  failed.retryCount += 1;
  if (failed.channel === 'in_app') {
    await Notification.create({
      userId: failed.userId,
      bookingId: failed.bookingId,
      type: failed.type,
      title: failed.subject || 'Schedule Update',
      message: failed.message,
      read: false,
    });
    failed.status = 'resolved';
    failed.resolvedAt = new Date();
    await failed.save();
    return { ok: true, data: failed.toObject() };
  }

  const res = await sendEmail({
    to: failed.email,
    subject: failed.subject || '[MCSS] Schedule Notification',
    text: failed.message,
    html: `<p>${failed.message}</p>`,
  });
  if (res.sent || res.skipped) {
    failed.status = 'resolved';
    failed.resolvedAt = new Date();
    await failed.save();
    return { ok: true, data: failed.toObject() };
  }

  failed.error = res.error || 'Retry failed';
  await failed.save();
  return { ok: false, status: 502, error: failed.error };
}

async function notifyAdminPendingBooking(booking) {
  const admins = await User.find({ role: ROLES.ADMIN, active: true }).select('userId email name').lean();
  const timeLabel = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  const title = 'New CR Makeup Class Request';
  const message = `${booking.crName || booking.crId} requested ${booking.courseCode} (${booking.sectionId}) on ${booking.date} · ${timeLabel} in Room ${booking.roomId} (#${booking.bookingId}).`;

  for (const admin of admins) {
    await Notification.create({
      userId: admin.userId,
      bookingId: booking.bookingId,
      type: 'booking_pending',
      title,
      message,
      read: false,
    });
    if (admin.email) {
      sendFastEmail({
        to: admin.email,
        subject: `[MCSS] Pending Makeup Request: ${booking.courseCode} (${booking.sectionId})`,
        text: `${title}\n\n${message}`,
        html: `<p><strong>${title}</strong></p><p>${message}</p>`,
        category: 'booking_pending',
      });
    }
  }
}

async function notifyCrBookingDecision(booking, approved, reason) {
  const crUser = await User.findOne({
    $or: [{ userId: booking.crId }, { crId: booking.crId }],
  })
    .select('userId email phone preferences name role')
    .lean();

  if (!crUser) return;
  const timeLabel = `${formatTime12h(booking.startTime)} - ${formatTime12h(booking.endTime)}`;
  const title = approved ? 'Makeup Request Approved' : 'Makeup Request Rejected';
  const message = approved
    ? `Your makeup class request #${booking.bookingId} for ${booking.courseCode} (${booking.sectionId}) on ${booking.date} (${timeLabel}, Room ${booking.roomId}) has been approved by Admin.`
    : `Your makeup class request #${booking.bookingId} for ${booking.courseCode} (${booking.sectionId}) on ${booking.date} was rejected.${reason ? ` Reason: ${reason}` : ''}`;

  await Notification.create({
    userId: crUser.userId,
    bookingId: booking.bookingId,
    type: approved ? 'approved' : 'rejected',
    title,
    message,
    read: false,
  });

  if (crUser.email) {
    sendFastEmail({
      to: crUser.email,
      subject: `[MCSS] ${title}: ${booking.courseCode} (${booking.sectionId})`,
      text: `${title}\n\n${message}`,
      html: `<p><strong>${title}</strong></p><p>${message}</p>`,
      category: approved ? 'booking_approved' : 'booking_rejected',
    });
  }
}

module.exports = {
  notifyBookingConfirmed,
  notifyBookingRevoked,
  notifyTimetableChanged,
  notifyAdminPendingBooking,
  notifyCrBookingDecision,
  getUserNotifications,
  markNotificationRead,
  getFailedNotifications,
  retryFailedNotification,
};
