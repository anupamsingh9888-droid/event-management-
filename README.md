# Eventify — Event Management & Ticket Booking System (MERN Stack)

Eventify is a full-stack MERN (MongoDB, Express.js, React, Node.js) event discovery, organizer management, and ticket booking platform built with JWT authentication, role-based access control, atomic seat inventory reservation, demo checkout with coupon support, ticket verification, reviews, favorites, and analytics dashboards.

---

## Features

- **Authentication & Role-Based Access Control (RBAC)**
  - Secure signup (always creates a standard `user` account), login, logout, profile updates, password change, and tokenized forgot/reset password flow.
  - Password hashing with `bcryptjs`, JWT signing with HttpOnly cookies + in-memory Bearer token support, CSRF origin/header verification, and per-IP auth rate limiting.
  - Three roles: `user`, `organizer`, and `admin`.
- **Event Management**
  - Organizers and admins can create, edit, publish, unpublish, and delete events with validated cover image uploads (JPG/JPEG/PNG/WEBP, 5 MB cap, file signature checks).
  - Public catalog lists only `published` events with combined search (`search`), filters (`city`, `category`, `date`, `fromDate`, `toDate`, `minPrice`, `maxPrice`), sorting (`date`, `price`, `price_desc`, `newest`, `popularity`), and rich pagination metadata.
- **Ticket Booking & Verification (Demo Checkout)**
  - Server-side price calculation (`General admission` and `VIP` tiers), unique `bookingId` and `ticketCode` generation, and coupon discount evaluation.
  - Atomic seat decrement (`$gte` + `$inc`) prevents overselling under concurrent requests, with atomic rollback on downstream failures.
  - Single-execution booking cancellation with atomic seat restoration and coupon usage restoration.
  - Ticket code verification for event owners and admins (`GET /api/bookings/ticket/:ticketCode`), rejecting invalid, unauthorized, or cancelled tickets.
- **Favorites, Coupons & Reviews**
  - Duplicate-free favorites with compound unique database indexing.
  - Admin & organizer coupon management supporting percentage/fixed discounts, minimum order amounts, maximum discount caps, usage limits, and expiry dates.
  - Confirmed-attendee-only event reviews (1–5 rating + comment) with automatic event rating aggregation and duplicate review prevention.
- **Dashboards & Admin Console**
  - User dashboard (upcoming/past bookings, favorites, booking status summary).
  - Organizer dashboard & analytics (event totals, published/draft counts, tickets sold, demo revenue, monthly revenue, event-wise sales, ticket verification).
  - Admin console (platform stats, user activation/deactivation, organizer overview, event moderation, global coupons, and bookings log).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Recharts, Lucide React
- **Backend:** Node.js (ES Modules), Express 5, Mongoose 9, `bcryptjs`, `jsonwebtoken`, `express-validator`, `multer`, `helmet`, `cors`, `morgan`, `cookie-parser`
- **Database:** MongoDB / MongoDB Atlas (with automatic `mongodb-memory-server` development fallback when `MONGODB_URI` is unset or unreachable)

---

## Folder Structure

```text
.
├── backend/
│   ├── config/
│   │   ├── db.js                 # MongoDB Atlas connection + dev in-memory fallback
│   │   └── validateEnv.js        # Startup environment variable validation
│   ├── controllers/              # auth, user, event, booking, favorite, coupon, review, organizer, admin
│   ├── middleware/               # auth, role, rateLimit, upload (Multer + magic bytes), validate, error
│   ├── models/                   # User, Event, Booking, Review, Favorite, Coupon
│   ├── routes/                   # auth, user, dashboard, event, booking, favorite, coupon, review, organizer, admin
│   ├── scripts/
│   │   └── seed.js               # Idempotent env-driven admin & dev sample data seed
│   ├── uploads/                  # Local uploaded image storage (served at /uploads)
│   ├── utils/                    # ApiResponse, generateToken, generateBookingId
│   ├── validators/               # express-validator chains
│   ├── app.js                    # Express middleware, /api/health & route mounting
│   └── server.js                 # Standalone Express backend entry point
├── src/
│   ├── lib/api.ts                # Centralized API client (supports VITE_API_URL & asset URL resolution)
│   ├── App.tsx                   # React SPA (all user, organizer, and admin pages)
│   ├── index.css                 # Tailwind CSS v4 tokens & theme styles
│   └── main.tsx                  # React entry point
├── server.ts                     # Unified full-stack server (Express API + Vite frontend)
├── .env.example                  # Safe environment variable template (no secrets)
├── package.json
└── README.md
```

---

## Environment Variables

Copy `.env.example` to `.env` (never commit `.env` to Git):

| Variable | Description | Default / Example |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode (`development` or `production`) | `development` |
| `APP_PORT` | Port for unified full-stack server (`server.ts`) | `3000` |
| `BACKEND_PORT` | Port for standalone backend (`backend/server.js`) | `5000` (or `8000`) |
| `MONGODB_URI` | MongoDB / MongoDB Atlas connection string | *(empty = dev in-memory MongoDB)* |
| `MONGODB_STRICT` | Set `true` in production to disable in-memory fallback | `false` |
| `JWT_SECRET` | Strong random secret (min 32 chars) for signing JWTs | *(ephemeral in dev if unset)* |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `CLIENT_URL` | Comma-separated allowed frontend origins for CORS | `http://localhost:3000,http://localhost:5173` |
| `ADMIN_NAME` | Optional seeded administrator display name | *(optional)* |
| `ADMIN_EMAIL` | Optional seeded administrator email | *(optional)* |
| `ADMIN_PASSWORD` | Optional seeded administrator password (hashed via bcrypt) | *(optional)* |
| `SEED_ORGANIZER_PASSWORD` | Optional password to activate seeded sample organizer | *(empty = inactive)* |
| `VITE_API_URL` | Frontend API base URL for split deployment | *(empty = `/api`; split: `http://localhost:8000/api`)* |

---

## Installation & Local Development

### Prerequisites
- Node.js 20+
- MongoDB Atlas URI (optional in local development — automatic in-memory MongoDB runs with zero setup when `MONGODB_URI` is empty)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env with your MongoDB URI, JWT_SECRET, and optional ADMIN_* values
```

### 3. Seed Database (Optional)
```bash
npm run seed
```
- Creates the administrator account from `ADMIN_EMAIL` / `ADMIN_PASSWORD` if configured and not already present.
- In development (`NODE_ENV !== 'production'`), seeds 6 sample events and starter coupons (`WELCOME20`, `EVENTIFY10`) if no events exist.
- In production (`NODE_ENV=production`), sample data is **not** auto-inserted unless explicitly run with `--with-sample`.

### 4. Run the Application

**Option A — Unified Full-Stack Mode (Frontend + Backend on one server):**
```bash
npm run dev
# App & API: http://localhost:3000
# Health check: http://localhost:3000/api/health
```

**Option B — Split Frontend & Standalone Backend Mode:**
```bash
# Terminal 1 — Standalone Backend (set BACKEND_PORT=8000 in backend/.env if desired)
node backend/server.js

# Terminal 2 — Vite Frontend (set VITE_API_URL=http://localhost:8000/api in .env)
npx vite
```

### 5. Production Build & Start
```bash
npm run lint
npm run build
npm start
```

---

## Demo Account Setup (No Hardcoded Credentials)

- **Standard Attendee (`user`):** Register directly via `/signup` or `POST /api/auth/register`.
- **Administrator (`admin`):**
  1. Set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `.env` (or deployment secrets) and run `npm run seed` / start the server; **or**
  2. Leave `ADMIN_*` unset and claim the one-time setup form at `/admin` on first launch (automatically locks once claimed).
- **Organizer (`organizer`):** Promote an account via MongoDB or set `SEED_ORGANIZER_PASSWORD` in `.env` before running `npm run seed` to enable the `community@eventify.app` organizer account.

---

## API Reference

### Health
- `GET /api/health` — Server and MongoDB connection status.

### Authentication (`/api/auth`)
- `POST /api/auth/register` — Register standard `user` account (rate-limited).
- `POST /api/auth/login` — Authenticate user and issue JWT + HttpOnly cookie (rate-limited).
- `POST /api/auth/logout` — Clear authentication cookie.
- `GET /api/auth/me` — Get current authenticated user.
- `PUT /api/auth/update-profile` — Update name, email, phone, and profile image.
- `PUT /api/auth/change-password` — Update password with current password check.
- `POST /api/auth/forgot-password` — Generate single-use password reset token (generic response, rate-limited).
- `POST /api/auth/reset-password/:token` — Reset password using a valid reset token.

### Events (`/api/events`)
- `GET /api/events` — List published events (`search`, `city`, `category`, `date`, `fromDate`, `toDate`, `minPrice`, `maxPrice`, `sortBy`, `page`, `limit`).
- `GET /api/events/featured` — Featured upcoming published events.
- `GET /api/events/categories` — Published event counts by category.
- `GET /api/events/search` — Search alias for `GET /api/events`.
- `GET /api/events/organizer/my-events` — List authenticated organizer's events *(organizer/admin)*.
- `GET /api/events/:id` — Get single event details (drafts restricted to owner/admin).
- `POST /api/events` — Create event with optional `coverImage`/`image` upload *(organizer/admin)*.
- `PUT /api/events/:id` — Update event *(owner/admin)*.
- `DELETE /api/events/:id` — Delete event and cancel active bookings *(owner/admin)*.
- `PATCH /api/events/:id/publish` — Publish complete event *(owner/admin)*.
- `PATCH /api/events/:id/unpublish` — Revert event to draft *(owner/admin)*.

### Bookings & Ticket Verification (`/api/bookings`)
- `POST /api/bookings` — Book tickets with atomic seat reservation and optional coupon.
- `GET /api/bookings/my-bookings` — Current user's bookings.
- `GET /api/bookings/organizer/all` — Bookings across organizer's events *(organizer/admin)*.
- `GET /api/bookings/ticket/:ticketCode` — Verify ticket validity *(event owner/admin)*.
- `GET /api/bookings/:id` — Get single booking details *(owner/event organizer/admin)*.
- `PATCH /api/bookings/:id/cancel` — Cancel booking and atomically restore seats once.

### Favorites, Coupons & Reviews
- `GET /api/favorites` · `GET /api/favorites/check/:eventId` · `POST /api/favorites/:eventId` · `DELETE /api/favorites/:eventId`
- `POST /api/coupons/validate` — Validate coupon for an event order.
- `GET /api/coupons` · `POST /api/coupons` · `PUT /api/coupons/:id` · `DELETE /api/coupons/:id` *(admin)*
- `GET /api/organizer/coupons` · `POST /api/organizer/coupons` · `PUT /api/organizer/coupons/:id` · `DELETE /api/organizer/coupons/:id` *(organizer/admin)*
- `GET /api/reviews/:eventId` · `POST /api/reviews/:eventId` · `PUT /api/reviews/:reviewId` · `DELETE /api/reviews/:reviewId`

### Dashboards & Admin
- `GET /api/dashboard/user` *(and `/api/users/dashboard`)* — User dashboard stats, upcoming/past bookings, and favorites.
- `GET /api/dashboard/organizer` *(and `/api/organizer/dashboard`, `/api/organizer/analytics`)* — Organizer dashboard & revenue analytics.
- `GET /api/admin/dashboard` *(and `/api/admin/stats`)* — Platform-wide aggregated metrics *(admin)*.
- `GET /api/admin/users` · `PATCH /api/admin/users/:id/status` — User directory & activation toggle *(admin)*.
- `GET /api/admin/events` · `DELETE /api/admin/events/:id` — Event moderation *(admin)*.
- `GET /api/admin/bookings` — Platform bookings list *(admin)*.

---

## Deployment Instructions

1. **Database (MongoDB Atlas):**
   - Create a MongoDB Atlas cluster, create a database user, and allow your hosting platform's outbound IP (or `0.0.0.0/0` for dynamic cloud containers) in **Network Access**.
   - Set `MONGODB_URI` and `MONGODB_STRICT=true`.
2. **Environment Variables:**
   - Set `NODE_ENV=production`, a strong `JWT_SECRET` (32+ random characters), `CLIENT_URL` (your deployed HTTPS domain), and `ADMIN_NAME`/`ADMIN_EMAIL`/`ADMIN_PASSWORD`.
3. **File Uploads Strategy:**
   - Uploaded images are stored in `backend/uploads/` and served via `/uploads`. For single-node VPS/Render disks, mount a persistent volume at `backend/uploads`. For stateless multi-instance deployments (e.g. Cloud Run / Vercel), swap Multer's disk storage in `backend/middleware/uploadMiddleware.js` for object storage (Cloudinary / AWS S3 / GCS) and store the returned HTTPS URL in `coverImage` / `profileImage`.
4. **Build & Run:**
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Health check path: `/api/health`
