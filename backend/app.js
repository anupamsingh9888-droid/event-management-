import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import mongoose from 'mongoose'
import morgan from 'morgan'
import { getDbFallbackReason, isUsingMemoryDB } from './config/db.js'
import { errorHandler, notFound } from './middleware/errorMiddleware.js'
import { UPLOADS_DIR } from './middleware/uploadMiddleware.js'
import adminRoutes from './routes/adminRoutes.js'
import authRoutes from './routes/authRoutes.js'
import bookingRoutes from './routes/bookingRoutes.js'
import couponRoutes from './routes/couponRoutes.js'
import dashboardRoutes from './routes/dashboardRoutes.js'
import eventRoutes from './routes/eventRoutes.js'
import favoriteRoutes from './routes/favoriteRoutes.js'
import organizerRoutes from './routes/organizerRoutes.js'
import reviewRoutes from './routes/reviewRoutes.js'
import userRoutes from './routes/userRoutes.js'

function buildCorsOriginChecker() {
  const configured = (process.env.CLIENT_URL || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)

  const allowedOrigins = new Set([
    ...configured,
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:8443',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
  ])

  return (origin, callback) => {
    // Allow same-origin / server-to-server / non-browser requests with no Origin header
    if (!origin) return callback(null, true)
    if (allowedOrigins.has(origin)) return callback(null, true)

    try {
      const parsed = new URL(origin)
      if (parsed.hostname.endsWith('.run.app')) {
        return callback(null, true)
      }
    } catch {
      return callback(null, false)
    }

    return callback(null, false)
  }
}

export function applyCoreMiddleware(app) {
  app.set('trust proxy', 1)

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: false,
    })
  )

  app.use(
    cors({
      origin: buildCorsOriginChecker(),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    })
  )

  if (process.env.NODE_ENV !== 'production') {
    morgan.token('safe-url', (req) => {
      const raw = req.originalUrl || req.url || ''
      return raw.replace(/(\/api\/auth\/reset-password\/)[^/?]+/i, '$1[REDACTED]')
    })
    app.use(morgan(':method :safe-url :status :response-time ms - :res[content-length]'))
  }

  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true, limit: '1mb' }))
  app.use(cookieParser())
}

export function mountApiAndUploads(app) {
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      dotfiles: 'deny',
      index: false,
      maxAge: '7d',
    })
  )

  app.get('/api/health', (_req, res) => {
    const isConnected = mongoose.connection.readyState === 1
    const usingMemory = isUsingMemoryDB()
    const notice = getDbFallbackReason()
    res.json({
      success: true,
      status: 'ok',
      server: 'running',
      timestamp: new Date().toISOString(),
      database: isConnected ? 'connected' : 'disconnected',
      databaseMode: usingMemory ? 'in-memory-mongodb' : 'external-mongodb',
      databaseHost: isConnected ? mongoose.connection.host : null,
      databaseNotice: notice || undefined,
    })
  })

  app.use('/api/auth', authRoutes)
  app.use('/api/users', userRoutes)
  app.use('/api/dashboard', dashboardRoutes)
  app.use('/api/events', eventRoutes)
  app.use('/api/bookings', bookingRoutes)
  app.use('/api/favorites', favoriteRoutes)
  app.use('/api/reviews', reviewRoutes)
  app.use('/api/coupons', couponRoutes)
  app.use('/api/organizer', organizerRoutes)
  app.use('/api/admin', adminRoutes)

  // API-scoped 404 & error handler so SPA routes still fall through when Vite is mounted
  app.use('/api', notFound)
  app.use(errorHandler)
}

export function createStandaloneApp() {
  const app = express()
  applyCoreMiddleware(app)
  mountApiAndUploads(app)
  app.use(notFound)
  app.use(errorHandler)
  return app
}
