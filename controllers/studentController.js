const studentService = require('../services/studentService');
const Course = require('../models/Course');
const Section = require('../models/Section');

async function getTimetable(req, res) {
  try {
    const data = await studentService.viewTimetable(req.user.sectionId);
    return res.status(200).json(data);
  } catch (err) {
    console.error('[StudentTimetable] DB error:', err.message);
    return res.status(503).json({ error: 'Unable to load timetable. Try again later.' });
  }
}

async function getMakeups(req, res) {
  try {
    const upcomingOnly = req.query.upcoming === 'true';
    const data = await studentService.checkMakeup(req.user.sectionId, { upcomingOnly });
    return res.status(200).json(data);
  } catch (err) {
    console.error('[StudentMakeups] DB error:', err.message);
    return res.status(503).json({ error: 'Unable to load makeup classes. Try again later.' });
  }
}

async function getDashboardMeta(req, res) {
  try {
    const [timetable, makeupsData, courses, section] = await Promise.all([
      studentService.viewTimetable(req.user.sectionId),
      studentService.checkMakeup(req.user.sectionId, { upcomingOnly: true }),
      Course.find({}).lean(),
      Section.findOne({ sectionId: req.user.sectionId }).lean(),
    ]);
    return res.status(200).json({
      section,
      courses,
      timetableBlocks: timetable.blocks || [],
      upcomingMakeups: makeupsData.makeups || [],
      cancelledMakeups: makeupsData.cancelled || [],
    });
  } catch (err) {
    return res.status(503).json({ error: 'Unable to load dashboard data. Try again later.' });
  }
}

module.exports = { getTimetable, getMakeups, getDashboardMeta };
