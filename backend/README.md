# Eventify — MERN Backend API

Production-structured Node.js, Express, and MongoDB/Mongoose backend for the **Eventify Event Management & Ticket Booking System**.

## Tech Stack
- **Runtime & Framework**: Node.js (ES Modules), Express.js
- **Database & ODM**: MongoDB, Mongoose (with automatic `mongodb-memory-server` fallback when `MONGODB_URI` is not set)
- **Authentication & Security**: JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `cookie-parser`, `express-validator`
- **File Uploads**: `multer` (JPEG/PNG/WebP validation, 5 MB limit, UUID filenames, static `/uploads` serving)

## Quick Start

### Standalone Backend Mode
1. Copy `.env.example` to `.env` and fill in `MONGODB_URI` and `JWT_SECRET` (optional in dev — leaving `MONGODB_URI` empty starts an automatic in-memory MongoDB instance).
2. Install dependencies: `npm install`
3. Seed sample events & starter coupons (`WELCOME20`, `EVENTIFY10`): `npm run seed`
4. Start the server: `npm run dev`

### Unified Full-Stack Mode (Root Workspace)
From the repository root, run `npm run dev`. This mounts the Express API (`/api/*` and `/uploads/*`) alongside the Vite React frontend on a single server.

## API Overview

| Domain | Endpoints |
| --- | --- |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` |
| **Users** | `GET /api/users/dashboard`, `GET /api/users/profile`, `PUT /api/users/profile`, `PUT /api/users/change-password` |
| **Events (Public)** | `GET /api/events`, `GET /api/events/featured`, `GET /api/events/categories`, `GET /api/events/search`, `GET /api/events/:id` |
| **Bookings** | `POST /api/bookings`, `GET /api/bookings/my-bookings`, `GET /api/bookings/:id`, `PATCH /api/bookings/:id/cancel` |
| **Favorites** | `GET /api/favorites`, `GET /api/favorites/check/:eventId`, `POST /api/favorites/:eventId`, `DELETE /api/favorites/:eventId` |
| **Reviews** | `GET /api/reviews/:eventId`, `POST /api/reviews/:eventId`, `PUT /api/reviews/:reviewId`, `DELETE /api/reviews/:reviewId` |
| **Coupons** | `POST /api/coupons/validate`, `POST /api/organizer/coupons`, `GET /api/organizer/coupons`, `PUT /api/organizer/coupons/:id`, `DELETE /api/organizer/coupons/:id` |
| **Organizer** | `GET /api/organizer/dashboard`, `GET /api/organizer/analytics`, `POST/GET/PUT/DELETE /api/organizer/events`, `GET /api/organizer/events/:id/attendees` |
| **Admin** | `GET /api/admin/bootstrap-status`, `POST /api/admin/bootstrap`, `GET /api/admin/stats`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/status`, `GET /api/admin/events`, `DELETE /api/admin/events/:id`, `GET /api/admin/bookings` |

## Notes on Demo Booking Flow
No real payment processing or credit card collection is performed. Bookings use a clearly labelled demo reservation workflow with server-side price/discount computation, atomic seat inventory reservation, and single-execution cancellation refunds.
