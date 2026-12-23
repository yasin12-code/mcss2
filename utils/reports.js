const { Parser } = require('json2csv');
const PDFDocument = require('pdfkit');
const { BOOKING_STATUS } = require('../config/constants');
const { formatTime12h } = require('./time');

const isCancelled = (b) => [BOOKING_STATUS.CANCELLED, BOOKING_STATUS.REVOKED].includes(b.status);
const statusLabel = (b) => (isCancelled(b) ? BOOKING_STATUS.CANCELLED : b.status);

function generateBookingsCsv(bookings) {
  const fields = [
    { label: 'Booking ID', value: 'bookingId' },
    { label: 'Course Code', value: 'courseCode' },
    { label: 'Section', value: 'sectionId' },
    { label: 'Room', value: 'roomId' },
    { label: 'Date', value: 'date' },
    { label: 'Start Time', value: 'startTime' },
    { label: 'End Time', value: 'endTime' },
    { label: 'CR ID', value: 'crId' },
    { label: 'CR Name', value: 'crName' },
    { label: 'Expected Attendance', value: 'expectedAttendance' },
    { label: 'Status', value: statusLabel },
    { label: 'Reason', value: 'reason' },
  ];
  const parser = new Parser({ fields });
  return parser.parse(bookings);
}

const PDF_COLUMNS = [
  { label: 'Booking', width: 84, value: (b) => b.bookingId },
  { label: 'Course', width: 160, value: (b) => [b.courseCode, b.courseTitle].filter(Boolean).join(' - ') },
  { label: 'Section', width: 58, value: (b) => b.sectionId },
  { label: 'Date', width: 64, value: (b) => b.date },
  { label: 'Time', width: 104, value: (b) => `${formatTime12h(b.startTime)} - ${formatTime12h(b.endTime)}` },
  { label: 'Room', width: 58, value: (b) => b.roomId },
  { label: 'CR', width: 90, value: (b) => b.crName || b.crId },
  { label: 'Status', width: 144, value: (b) => (b.reason ? `${statusLabel(b)}: ${b.reason}` : statusLabel(b)) },
];

function generateBookingsPdfBuffer(bookings) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape', bufferPages: true });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = doc.page.margins.left;
    const tableWidth = PDF_COLUMNS.reduce((sum, c) => sum + c.width, 0);
    const bottom = doc.page.height - doc.page.margins.bottom - 18;
    const pad = 5;
    let y = doc.page.margins.top;

    const drawRow = (values, height, color) => {
      let x = left;
      PDF_COLUMNS.forEach((col, i) => {
        doc.fillColor(i === PDF_COLUMNS.length - 1 ? color : '#1e1e2a')
          .text(values[i], x + pad, y + pad, { width: col.width - pad * 2, height: height - pad, ellipsis: true });
        x += col.width;
      });
      y += height;
    };
    const drawHeader = () => {
      doc.rect(left, y, tableWidth, 21).fill('#5549ed');
      doc.font('Helvetica-Bold').fontSize(9);
      let x = left;
      PDF_COLUMNS.forEach((col) => {
        doc.fillColor('#ffffff').text(col.label, x + pad, y + 6, { width: col.width - pad * 2, lineBreak: false });
        x += col.width;
      });
      y += 21;
      doc.font('Helvetica').fontSize(8.5);
    };

    const confirmed = bookings.filter((b) => b.status === BOOKING_STATUS.CONFIRMED).length;
    const cancelled = bookings.filter(isCancelled).length;
    doc.font('Helvetica-Bold').fontSize(18).fillColor('#1e1e2a').text('Makeup class bookings', left, y);
    doc.font('Helvetica').fontSize(10).fillColor('#5b5d6e').text(
      `Generated ${new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}   |   ` +
        `${bookings.length} total, ${confirmed} confirmed, ${cancelled} cancelled`,
      left, y + 25
    );
    y += 50;

    if (bookings.length === 0) {
      doc.fontSize(12).fillColor('#1e1e2a').text('No bookings found.', left, y);
    } else {
      drawHeader();
      bookings.forEach((b, idx) => {
        const values = PDF_COLUMNS.map((c) => String(c.value(b) || '-'));
        const textHeight = Math.max(
          ...values.map((v, i) => doc.heightOfString(v, { width: PDF_COLUMNS[i].width - pad * 2 }))
        );
        const height = Math.min(90, textHeight + pad * 2);
        if (y + height > bottom) {
          doc.addPage();
          y = doc.page.margins.top;
          drawHeader();
        }
        if (idx % 2) doc.rect(left, y, tableWidth, height).fill('#f5f5fb');
        drawRow(values, height, isCancelled(b) ? '#b91c1c' : '#135b32');
        doc.moveTo(left, y).lineTo(left + tableWidth, y).lineWidth(0.5).stroke('#dcdce8');
      });
    }

    const { count } = doc.bufferedPageRange();
    for (let i = 0; i < count; i += 1) {
      doc.switchToPage(i);
      doc.fontSize(8).fillColor('#5b5d6e').text(
        `MCSS   |   Page ${i + 1} of ${count}`,
        left, doc.page.height - doc.page.margins.bottom - 10,
        { width: tableWidth, align: 'right', lineBreak: false }
      );
    }
    doc.end();
  });
}

module.exports = { generateBookingsCsv, generateBookingsPdfBuffer };
