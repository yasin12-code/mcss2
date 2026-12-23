const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { ROLES } = require('../config/constants');
const notificationController = require('../controllers/notificationController');

const router = express.Router();

router.use(authenticate, requireRole(ROLES.STUDENT, ROLES.CR, ROLES.TEACHER, ROLES.ADMIN));

router.get('/', notificationController.list);
router.patch('/:id/read', notificationController.markRead);

module.exports = router;
