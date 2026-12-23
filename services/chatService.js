const TimetableEntry = require('../models/TimetableEntry');
const MakeupBooking = require('../models/MakeupBooking');
const Course = require('../models/Course');
const Room = require('../models/Room');
const { User } = require('../models/User');
const { groupTimetableBlocks } = require('./studentService');
const { BOOKING_STATUS, ROLES } = require('../config/constants');
const { getTodayDateString, formatTime12h } = require('../utils/time');

async function buildUserContext(user) {
  const today = getTodayDateString();
  const courses = await Course.find({}).lean();
  const courseMap = Object.fromEntries(courses.map((c) => [c.courseCode, c]));

  if (user.role === ROLES.STUDENT || user.role === ROLES.CR) {
    const [entries, makeups] = await Promise.all([
      TimetableEntry.find({ sectionId: user.sectionId }).sort({ startTime: 1 }).lean(),
      MakeupBooking.find({
        sectionId: user.sectionId,
        status: BOOKING_STATUS.CONFIRMED,
        date: { $gte: today },
      })
        .sort({ date: 1, startTime: 1 })
        .lean(),
    ]);
    const blocks = groupTimetableBlocks(entries);
    const scheduleLines = blocks.map(
      (b) =>
        `- ${b.dayOfWeek} ${formatTime12h(b.startTime)}-${formatTime12h(b.endTime)}: ${b.courseCode} (${courseMap[b.courseCode]?.title || b.courseCode}) in Room ${b.roomId} with ${b.instructor}`
    );
    const makeupLines = makeups.map(
      (m) =>
        `- ${m.date} ${formatTime12h(m.startTime)}-${formatTime12h(m.endTime)}: ${m.courseCode} in Room ${m.roomId} (Booking #${m.bookingId})`
    );
    return [
      `User: ${user.name} (Role: ${user.role.toUpperCase()}, Section: ${user.sectionId})`,
      `Weekly Schedule for ${user.sectionId}:`,
      scheduleLines.length ? scheduleLines.join('\n') : 'No regular classes scheduled.',
      `Upcoming Confirmed Makeup Classes for ${user.sectionId}:`,
      makeupLines.length ? makeupLines.join('\n') : 'None scheduled.',
      'Strict rule: Only answer about this user\'s enrolled section. Do not reveal other sections.',
    ].join('\n');
  }

  if (user.role === ROLES.TEACHER) {
    const nameRegex = new RegExp(user.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const coursesTaught = Array.isArray(user.coursesTaught) ? user.coursesTaught : [];
    const ttQuery =
      coursesTaught.length > 0
        ? { $or: [{ instructor: nameRegex }, { courseCode: { $in: coursesTaught } }] }
        : { instructor: nameRegex };
    const entries = await TimetableEntry.find(ttQuery).sort({ startTime: 1 }).lean();
    const blocks = groupTimetableBlocks(entries);
    const lines = blocks.map(
      (b) =>
        `- ${b.dayOfWeek} ${formatTime12h(b.startTime)}-${formatTime12h(b.endTime)}: ${b.courseCode} (${b.sectionId}) in Room ${b.roomId}`
    );
    return [
      `User: ${user.name} (Role: TEACHER)`,
      'Teaching Schedule:',
      lines.length ? lines.join('\n') : 'No classes matched.',
    ].join('\n');
  }

  const [pendingCount, roomCount] = await Promise.all([
    User.countDocuments({ approvalStatus: 'Pending' }),
    Room.countDocuments({ active: true }),
  ]);
  return `User: ${user.name} (Role: ADMIN)\nPending signup approvals: ${pendingCount}\nActive rooms: ${roomCount}`;
}

async function askGemini({ user, message, history = [] }) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'Gemini AI Chatbot is not configured yet. Set GEMINI_API_KEY in .env.',
    };
  }

  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) {
    return { ok: false, status: 400, error: 'Message is required' };
  }

  const contextText = await buildUserContext(user);
  const systemPrompt = [
    'You are Pando, the friendly MCSS (Makeup Class Scheduling System) AI Assistant for IST Fall 2026.',
    'Your uses: helping students/CRs/teachers check their section-specific weekly timetable, find ongoing or upcoming makeup classes, understand how Teachers request a CR to book a makeup class, and guide Admins on account approvals.',
    'Be concise, helpful, and accurate. Use only the provided user schedule/context below when answering schedule questions.',
    `Current local date/time: ${new Date().toLocaleString()}`,
    '',
    contextText,
  ].join('\n');

  const contents = [];
  if (Array.isArray(history)) {
    for (const h of history.slice(-8)) {
      if (h && typeof h.text === 'string' && h.text.trim()) {
        contents.push({
          role: h.role === 'model' ? 'model' : 'user',
          parts: [{ text: h.text.trim() }],
        });
      }
    }
  }
  contents.push({ role: 'user', parts: [{ text: cleanMsg }] });

  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 512,
      },
    }),
  });

  const payload = await response.json();
  if (!response.ok) {
    const errMsg = payload?.error?.message || 'Gemini API request failed';
    return { ok: false, status: 502, error: errMsg };
  }

  const reply =
    payload?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n') ||
    'I could not generate a response right now.';

  return { ok: true, status: 200, data: { reply, model } };
}

module.exports = { askGemini, buildUserContext };
