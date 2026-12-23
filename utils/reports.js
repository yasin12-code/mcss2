const { Parser } = require('json2csv');
const PDFDocument = require('pdfkit');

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
    { label: 'Status', value: 'status' },
    { label: 'Reason', value: 'reason' },
  ];
  const parser = new Parser({ fields });
  return parser.parse(bookings);
}

function generateBookingsPdfBuffer(bookings) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#0a2f87').text('MCSS - Makeup Class Bookings Report');
    doc.moveDown(0.4);
    doc.fontSize(10).fillColor('#475569').text(`Generated: ${new Date().toISOString()}   |   Total Bookings: ${bookings.length}`);
    doc.moveDown(1);

    if (bookings.length === 0) {
      doc.fontSize(12).fillColor('#1e293b').text('No bookings found.');
    } else {
      bookings.forEach((b, idx) => {
        doc
          .fontSize(11)
          .fillColor('#0f172a')
          .text(`${idx + 1}. #${b.bookingId} — ${b.courseCode} (${b.sectionId}) [${b.status}]`);
        doc
          .fontSize(9.5)
          .fillColor('#475569')
          .text(
            `   Date: ${b.date} | Time: ${b.startTime} - ${b.endTime} | Room: ${b.roomId} | CR: ${b.crName || b.crId}`
          );
        if (b.reason) {
          doc.fontSize(9).fillColor('#b91c1c').text(`   Reason: ${b.reason}`);
        }
        doc.moveDown(0.5);
      });
    }

    doc.end();
  });
}

module.exports = { generateBookingsCsv, generateBookingsPdfBuffer };
