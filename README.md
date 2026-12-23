# Makeup Class Scheduling System (MCSS)

Full-stack **MERN** (MongoDB Atlas, Express.js, React 18 + Bootstrap 5, Node.js) web application for scheduling conflict-free makeup classes with multi-document MongoDB transactions, TOTP Admin MFA, role-based access control, in-app & email notifications, CSV/PDF reports, and audit logging.

---

## 1. Tech Stack
- **Database**: MongoDB Atlas (Replica Set, multi-document ACID transactions via Mongoose)
- **Backend**: Node.js + Express.js REST API
- **Frontend**: React 18 (Webpack, TypeScript, Tailwind CSS) + React Router + Bootstrap 5 (CDN) + Bootstrap Icons
- **Security**: `helmet`, `cors`, `express-rate-limit`, `express-mongo-sanitize`, `bcryptjs` (cost 12), JWT (`httpOnly` cookies + `Bearer` header), TOTP MFA (`otplib` + `qrcode`)
- **Reports & Bulk Import**: `json2csv`, `pdfkit`, `multer`, `csv-parse`, `xlsx`
- **Testing**: Jest + Supertest + `mongodb-memory-server` (Replica Set)

---

## 2. MongoDB Atlas Setup
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. **Database User**: Under *Database Access*, create a user with `readWrite` permissions on the `mcss` database.
3. **IP Allow-List**: Under *Network Access*, add your local IP (or `0.0.0.0/0` for Render/Vercel cloud deployments).
4. **Connection String**: Copy the SRV URI (`mongodb+srv://<user>:<pass>@cluster0.xxxxx.mongodb.net/mcss?retryWrites=true&w=majority`) into `.env` as `MONGODB_URI`.

---

## 3. Environment Variables (`.env`)
Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env
```
Key variables:
- `MONGODB_URI`: MongoDB Atlas connection string
- `JWT_SECRET`: Random 32+ char secret
- `MFA_ENCRYPTION_KEY`: Secret key for AES-256-GCM TOTP secret encryption
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Configure Nodemailer for login. Set SMTP_SECURE for your provider. Missing credentials or delivery failure blocks login.

---

## 4. Setup, Seed & Run Locally
```bash
# 1. Install backend dependencies
npm install

# 2. Install & build React frontend
cd client && npm install && npm run build && cd ..

# 3. Seed MongoDB Atlas with demo data
npm run seed

# 4. Start the server
npm start
```
Open **http://localhost:3000** in your browser.

### Demo Credentials (printed by `npm run seed`)
| Role | ID | Password | Section |
|------|----|----------|---------|
| Student | `240201094` | `Student@123` | `SEC-B` |
| CR (Section B) | `CR-240201046` | `Cr@123456` | `SEC-B` |
| CR (Section A) | `CR-240201012` | `Cr@123456` | `SEC-A` |
| Admin | `ADM-001` | `Admin@1234` | — |

---

## 5. Running Tests
```bash
npm test
```
Includes:
- `tests/whitebox.test.js`: Discriminator inheritance (`User` -> `Student`, `CR`, `Admin`), `login()` overriding, service methods (`viewTimetable`, `checkMakeup`, `requestMakeup`, `bookMakeup`, `monitorRequests`, `updateTimetable`)
- `tests/blackbox.test.js`: SRS black-box scenarios for Student, CR, and Admin
- `tests/concurrency.test.js`: Parallel booking race-condition test proving `RoomReservation` unique compound index + transaction allows exactly 1 booking

---

## 6. Deployment (Render)
1. Push the repository to GitHub.
2. Create a new **Blueprint** or **Web Service** on Render using `render.yaml`.
3. Set `MONGODB_URI` (and `SMTP_*`) in Render Environment Variables.
4. Render builds both backend and `client/dist`, and serves the full MERN app on `https://<your-app>.onrender.com`.

---

## 7. Module-to-File Mapping
| Module | Backend Files | Frontend Pages |
|--------|---------------|----------------|
| **1. Auth & Role Management** | `models/User.js`, `services/authService.js`, `controllers/authController.js`, `routes/authRoutes.js`, `middleware/auth.js`, `middleware/rbac.js` | `LoginPage.jsx`, `MfaPage.jsx` |
| **2. Student Timetable & Makeup View** | `services/studentService.js`, `controllers/studentController.js`, `routes/studentRoutes.js`, `utils/cache.js` | `StudentDashboardPage.jsx`, `TimetablePage.jsx`, `MakeupsPage.jsx` |
| **3. Makeup Request & Availability** | `services/crService.js`, `utils/time.js`, `utils/idempotency.js`, `models/RequestDraft.js` | `CrRequestPage.jsx` |
| **4. Conflict-Free Room Booking** | `services/crService.js`, `models/MakeupBooking.js`, `models/RoomReservation.js` | `CrBookingConfirmPage.jsx`, `CrMyBookingsPage.jsx` |
| **5. Notification Module** | `services/notificationService.js`, `models/Notification.js`, `models/FailedNotification.js`, `utils/mailer.js` | `TopBar.jsx` (bell + polling), `AdminDashboardPage.jsx` |
| **6. Timetable Management (Admin)** | `services/adminService.js`, `models/TimetableEntry.js`, `controllers/adminController.js` | `AdminTimetablePage.jsx` |
| **7. Admin Dashboard, Reports & Audit** | `services/adminService.js`, `utils/reports.js`, `models/AuditLog.js`, `utils/audit.js` | `AdminDashboardPage.jsx`, `AdminBookingsPage.jsx`, `AdminAuditPage.jsx`, `AdminUsersPage.jsx` |
| **8. Security & Data Integrity** | `app.js`, `middleware/rateLimit.js`, `middleware/validate.js`, `middleware/error.js`, `utils/crypto.js` | `AuthContext.jsx`, `SettingsPage.jsx` |

## Sign-in and class tickets

Use an approved account with an accessible mailbox. Replace demo addresses in your own database before use.
POST /api/auth/login with userId, password and role. Submit the returned challengeId and six-digit code as strings to POST /api/auth/verify-email within 120 seconds of issue. Five guesses are allowed. A new login replaces the previous code. Enrolled admins continue through the authenticator step. Tests use a mocked SMTP transport.

Shared UI lives in client/src/components/ui. The landing page uses the supplied Provably component with scoped Tailwind styles in client/src/styles/hero.css. The shared portal theme is in client/src/styles/mcss.css. Run npm run build and npx tsc --noEmit from client to validate changes.

Confirmed classes use the React Bits Tear Ticket component and stylesheet (https://reactbits.dev/micro/tear-ticket). The library photo is from https://images.unsplash.com/photo-1481627834876-b7833e8f5570. Tearing a stub is saved per user and booking in this browser. It has no effect on attendance or room reservations.
