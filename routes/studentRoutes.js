const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { ROLES } = require('../config/constants');
const studentController = require('../controllers/studentController');

const router = express.Router();

router.use(authenticate, requireRole(ROLES.STUDENT, ROLES.CR));

router.get('/timetable', studentController.getTimetable);
router.get('/makeups', studentController.getMakeups);
router.get('/dashboard', studentController.getDashboardMeta);

module.exports = router;
