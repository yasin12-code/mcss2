const express = require('express');
const multer = require('multer');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { ROLES } = require('../config/constants');
const adminController = require('../controllers/adminController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const router = express.Router();

router.use(authenticate, requireRole(ROLES.ADMIN));

router.get('/overview', adminController.overview);

// Timetable management
router.get('/timetable', adminController.getTimetable);
router.post('/timetable', adminController.addTimetableEntry);
router.put('/timetable/:id', adminController.updateTimetableEntry);
router.delete('/timetable/:id', adminController.deleteTimetableEntry);
router.post('/timetable/bulk', upload.single('file'), adminController.bulkUpload);

// Bookings & monitoring
router.get('/bookings', adminController.listBookings);
router.post('/bookings/:id/approve', adminController.approveBooking);
router.post('/bookings/:id/reject', adminController.rejectBooking);
router.post('/bookings/:id/revoke', adminController.revokeBooking);
router.post('/bookings/:id/flag', adminController.flagBooking);

// Reports & Audit
router.get('/reports', adminController.exportReports);
router.get('/audit-logs', adminController.listAuditLogs);

// Failed notifications
router.get('/notifications/failed', adminController.listFailedNotifications);
router.post('/notifications/:id/retry', adminController.retryNotification);

// Student timetable lookup
router.get('/students/:id/timetable', adminController.getStudentTimetable);

// Users CRUD + Signup Approvals + CR assignment
router.get('/signups/pending', adminController.listPendingSignups);
router.post('/signups/:id/approve', adminController.approveSignup);
router.post('/signups/:id/reject', adminController.rejectSignup);
router.get('/users', adminController.listUsers);
router.post('/users', adminController.createUser);
router.patch('/users/:id/status', adminController.updateUserStatus);
router.post('/users/:id/assign-cr', adminController.assignCr);

// Rooms, Sections, Courses CRUD
router.get('/rooms', adminController.roomsCrud.list);
router.post('/rooms', adminController.roomsCrud.create);
router.put('/rooms/:id', adminController.roomsCrud.update);
router.delete('/rooms/:id', adminController.roomsCrud.remove);

router.get('/sections', adminController.sectionsCrud.list);
router.post('/sections', adminController.sectionsCrud.create);
router.put('/sections/:id', adminController.sectionsCrud.update);
router.delete('/sections/:id', adminController.sectionsCrud.remove);

router.get('/courses', adminController.coursesCrud.list);
router.post('/courses', adminController.coursesCrud.create);
router.put('/courses/:id', adminController.coursesCrud.update);
router.delete('/courses/:id', adminController.coursesCrud.remove);

module.exports = router;
