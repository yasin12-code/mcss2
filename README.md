# Makeup Class Scheduling System (MCSS)

MCSS is a full-stack web application for managing university timetables and makeup-class bookings. Students, Class Representatives (CRs), teachers, and administrators use role-specific views backed by an Express API and MongoDB.

The system checks room availability against the recurring timetable, prevents overlapping bookings, records audit events, and sends notifications after a booking is confirmed.

## Features

- **Students:** View section timetables and makeup classes, receive notifications, and manage account preferences.
- **Class Representatives:** Check availability, save request drafts, book or cancel makeup classes for their section, and view their bookings.
- **Teachers:** View teaching schedules and submit makeup-class requests.
- **Administrators:** Manage users and reference data; edit or bulk-import timetables; review bookings and signups; view audit logs and reports; retry failed notifications.
- **Authentication:** Email one-time-code verification, JWT-backed sessions, role-based authorization, and optional administrator TOTP MFA.
- **Notifications and integrations:** In-app and email notifications, optional WhatsApp delivery, and an optional Gemini-powered chatbot.
- **Conflict prevention:** MongoDB transactions, idempotency records, and a unique room/date/slot reservation index protect booking operations.
- **Reports and imports:** CSV/PDF reports and timetable bulk import.

## Architecture

```mermaid
flowchart LR
    Browser["Browser"]
    SPA["React SPA<br/>React Router, pages, contexts"]
    Express["Express app<br/>app.js"]
    Middleware["Shared middleware<br/>security, parsing, rate limits"]
    Routes["API route groups"]
    Controllers["Controllers"]
    Services["Domain services"]
    Models["Mongoose models"]
    Mongo[("MongoDB replica set")]
    SMTP["SMTP email"]
    Gemini["Gemini API"]
    WhatsApp["Twilio or Meta WhatsApp"]

    Browser --> SPA
    SPA -->|"JSON API requests"| Express
    Express --> Middleware --> Routes --> Controllers --> Services --> Models --> Mongo
    Services --> SMTP
    Services --> Gemini
    Services --> WhatsApp
    Express -->|"Serves client/dist in production"| SPA
```

### Request flow

1. The React client sends requests to the `/api` endpoints. Its API helper includes cookies and, when present, a bearer token.
2. `app.js` applies shared HTTP security, CORS, request parsing, cookie parsing, MongoDB query sanitization, and API rate limiting before mounting route groups.
3. Routes apply authentication, role checks, and request validation where needed, then dispatch to controllers.
4. Controllers translate HTTP input and results; services implement authentication, scheduling, booking, administration, and notification workflows.
5. Services read and write MongoDB through Mongoose models and call external providers for email, AI, or WhatsApp features.
6. In production, Express serves the compiled React application from `client/dist` when it exists. API routes are mounted before the frontend fallback.

The backend starts from `server.js`, loads `.env`, connects to MongoDB, and then listens for requests. `api/index.js` adapts the same Express app for serverless deployment.

### Booking consistency

CR booking requests are handled by `services/crService.js`. The service validates the section, date, time range, room capacity, and idempotency key. Within a MongoDB transaction it rechecks recurring timetable conflicts, reserves each 30-minute slot, creates the booking, writes its audit record, and saves the idempotency response. The unique compound index on `(roomId, date, slotId)` is the final guard against simultaneous overlapping bookings. Notifications are sent after the transaction, so a delivery failure does not undo a confirmed booking.

MongoDB must support transactions: use an Atlas replica set or another replica-set/sharded MongoDB deployment.

### Authentication and roles

- `User` is the base Mongoose model. `Student`, `CR`, `Teacher`, and `Admin` are role-specific discriminators in the same `users` collection.
- Login uses a password check followed by a six-digit email code. The code expires after two minutes and allows up to five attempts.
- Administrators can additionally enroll in and verify TOTP MFA.
- Authenticated requests are checked for an active account and valid token version. Authorization middleware restricts protected routes to allowed roles.
- The API supports an HttpOnly `mcss_token` cookie and bearer authorization headers.

## Technology

- **Backend:** Node.js, Express 4, Mongoose 8
- **Database:** MongoDB replica set
- **Frontend:** React 18, React Router 6, Webpack, Tailwind CSS, Bootstrap 5 via CDN
- **Authentication/security:** JWT, bcryptjs, email codes, otplib, Helmet, CORS, express-rate-limit, express-mongo-sanitize
- **Integrations:** Nodemailer, Gemini API, Twilio or Meta WhatsApp
- **Testing:** Jest, Supertest, mongodb-memory-server

## Repository layout

```text
api/                 Serverless API entry point
client/              React application, Webpack config, and UI
  src/components/    Shared and feature components
  src/context/       Authentication and settings contexts
  src/pages/         Role-specific pages
  src/styles/        Application and component styles
config/              Database connection and shared constants
controllers/         HTTP request handlers
middleware/          Authentication, authorization, validation, and errors
models/              Mongoose schemas and indexes
routes/              API route definitions
scripts/             Local tooling and database seed scripts
services/            Authentication and domain/business logic
tests/               API, service, and concurrency tests
utils/               Email, crypto, audit, reporting, and scheduling helpers
app.js               Express app and middleware/route composition
server.js            Database connection and HTTP server startup
render.yaml          Render Blueprint configuration
vercel.json          Vercel build and routing configuration
```

### API route groups

| Prefix | Purpose |
| --- | --- |
| `/api/auth` | Login, email-code verification, registration, profile, password, and MFA |
| `/api/student` | Student timetable, makeup list, and dashboard data |
| `/api/cr` | CR availability requests, drafts, bookings, and cancellations |
| `/api/admin` | Administration, timetables, bookings, users, reports, and audit |
| `/api/schedules` | Teacher and administrator schedules and teacher makeup requests |
| `/api/notifications` | List and mark notifications as read |
| `/api/mail` | Mail operations and mail logs |
| `/api/chat` | Chatbot status and requests |
| `/health` | Health-check response |

## Getting started

### Requirements

- Node.js and npm
- MongoDB configured as a replica set (MongoDB Atlas is supported)
- SMTP credentials for email-code sign-in and email notifications

### Configure environment

Copy `.env.example` to `.env` and configure the values for your environment.

PowerShell:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

Important settings:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string; required to start the backend |
| `JWT_SECRET` | Secret used for session tokens and email-code digests; set a strong, unique value |
| `MFA_ENCRYPTION_KEY` | Key material used to encrypt administrator MFA secrets |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Outbound email configuration; required for email-code sign-in |
| `CORS_ORIGIN` | Comma-separated allowed browser origins when the frontend is hosted separately |
| `PORT`, `NODE_ENV`, `COOKIE_SECURE` | Server and cookie environment settings |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional chatbot configuration |
| `WHATSAPP_PROVIDER`, `TWILIO_*`, `WHATSAPP_*` | Optional WhatsApp provider credentials and sender configuration |
| `REQUIRE_ADMIN_MFA` | Administrator MFA policy setting |

Never commit `.env` or real credentials. The repository `.gitignore` excludes local environment files while allowing the placeholder `.env.example` to be tracked.

### Install and run

Install the backend dependencies from the repository root:

```bash
npm install
```

Run the backend in development mode (requires a configured database):

```bash
npm run dev
```

To run the frontend development server, open a second terminal:

```bash
cd client
npm install
npm run dev
```

The frontend is served at `http://localhost:5173` and proxies `/api` and `/health` requests to the backend at `http://localhost:3000`.

To build the frontend and serve the complete application from Express:

```bash
npm run build
npm start
```

The application listens on port `3000` by default. Set `PORT` to override it.

### Seed data

**Warning:** `npm run seed` clears the application's existing users, bookings, reservations, timetable, and related data before loading seed data. Run it only against a disposable development database; do not point it at production or any database whose data must be retained.

The seed script loads timetable/reference data and one administrator account. It prints the development administrator credentials when it completes. Change the seeded password and use unique credentials before exposing any seeded environment.

## Build and tests

Build the frontend:

```bash
npm run build
```

Run the test suite:

```bash
npm test
```

Tests use Jest and Supertest. The suite includes API/service behavior and concurrent booking coverage; the database test setup uses `mongodb-memory-server` with replica-set support.

## Deployment

### Render

The included `render.yaml` configures a Node web service. Create a Render Blueprint from this repository and configure the required `MONGODB_URI`, SMTP settings, and any integration credentials in the service environment. The configured health-check endpoint is `/health`.

### Vercel

`vercel.json` configures a frontend build from `client/dist` and routes `/api/*` and `/health` to `api/index.js`. Configure the same required environment variables in the Vercel project and allow the deployed application to connect to the MongoDB replica set.

Deployment providers, network rules, and service settings can change; verify the provider's current configuration before deploying.

## Tests and useful commands

| Command | Description |
| --- | --- |
| `npm start` | Start the production Express server |
| `npm run dev` | Start the backend with nodemon |
| `npm run dev:local` | Run the project's local development helper |
| `npm run build` | Install frontend dependencies and create `client/dist` |
| `npm run seed` | Clear and reseed the configured database |
| `npm test` | Run Jest tests serially |
| `npm run test:watch` | Run Jest in watch mode |

## UI credits

The confirmed-class ticket interaction is based on the [React Bits Tear Ticket](https://reactbits.dev/micro/tear-ticket) component. The library photo is from [Unsplash](https://images.unsplash.com/photo-1481627834876-b7833e8f5570). Tearing the ticket stub is a browser-side visual interaction and does not change attendance or room reservations.

## License

This project is licensed under the MIT License; see [LICENSE](LICENSE).
