const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { ROLES } = require('../config/constants');
const crController = require('../controllers/crController');

const router = express.Router();

router.use(authenticate, requireRole(ROLES.CR));

router.post('/requests', crController.lookupAvailability);
router.post('/requests/draft', crController.saveDraft);
router.get('/requests/drafts', crController.getDrafts);
router.get('/bookings', crController.listMyBookings);
router.post('/bookings', crController.createBooking);
router.delete('/bookings/:id', crController.cancelBooking);

module.exports = router;
