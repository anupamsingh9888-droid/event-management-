import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { connectDB, disconnectDB } from '../config/db.js'
import Coupon from '../models/Coupon.js'
import Event from '../models/Event.js'
import User from '../models/User.js'

const __seedDir = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__seedDir, '../.env'), override: false })
dotenv.config({ path: path.resolve(__seedDir, '../../.env'), override: false })

const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=82`

function futureDate(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(12, 0, 0, 0)
  return d
}

const INITIAL_EVENTS = [
  {
    title: 'Golden Hour Music Festival',
    category: 'Festivals',
    city: 'Los Angeles',
    venue: 'Griffith Park',
    address: '4730 Crystal Springs Dr, Los Angeles, CA',
    coverImage: photo('1470229722913-7c0e2dbbafd3'),
    ticketPrice: 45,
    totalSeats: 120,
    startTime: '17:30',
    endTime: '22:30',
    tags: ['live music', 'sunset', 'outdoor'],
  },
  {
    title: 'Future Forward Tech Summit',
    category: 'Technology',
    city: 'San Francisco',
    venue: 'Moscone Center',
    address: '747 Howard St, San Francisco, CA',
    coverImage: photo('1540575467063-178a50c2df87'),
    ticketPrice: 89,
    totalSeats: 200,
    startTime: '09:30',
    endTime: '17:30',
    tags: ['ai', 'engineering', 'conference'],
  },
  {
    title: 'The Sunday Supper Club',
    category: 'Food',
    city: 'New York',
    venue: 'Brooklyn Navy Yard',
    address: '63 Flushing Ave, Brooklyn, NY',
    coverImage: photo('1511795409834-ef04bbd61622'),
    ticketPrice: 35,
    totalSeats: 80,
    startTime: '18:30',
    endTime: '21:30',
    tags: ['dining', 'chef table', 'community'],
  },
  {
    title: 'Live Under the Stars',
    category: 'Concerts',
    city: 'Austin',
    venue: 'Moody Amphitheater',
    address: '1401 Trinity St, Austin, TX',
    coverImage: photo('1506157786151-b8491531f063'),
    ticketPrice: 55,
    totalSeats: 150,
    startTime: '19:00',
    endTime: '22:00',
    tags: ['indie', 'acoustic', 'concert'],
  },
  {
    title: 'City Courts Open',
    category: 'Sports',
    city: 'Los Angeles',
    venue: 'Griffith Park Courts',
    address: '3401 Riverside Dr, Los Angeles, CA',
    coverImage: photo('1595435934249-5df7ed86e1c0'),
    ticketPrice: 20,
    totalSeats: 100,
    startTime: '10:00',
    endTime: '15:00',
    tags: ['tennis', 'tournament', 'outdoor'],
  },
  {
    title: 'Clay & Coffee Studio',
    category: 'Workshops',
    city: 'San Francisco',
    venue: 'Mission Arts Studio',
    address: '2150 Mission St, San Francisco, CA',
    coverImage: photo('1565193298595-6ba4d755f56f'),
    ticketPrice: 42,
    totalSeats: 40,
    startTime: '14:00',
    endTime: '17:00',
    tags: ['pottery', 'crafts', 'coffee'],
  },
]

export async function ensureEnvAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim()?.toLowerCase()
  const adminPassword = process.env.ADMIN_PASSWORD?.trim()
  if (!adminEmail || !adminPassword) return { created: false, configured: false }

  const existingAdmin = await User.findOne({ email: adminEmail }).select('+password')
  if (!existingAdmin) {
    await User.create({
      name: process.env.ADMIN_NAME?.trim() || 'Eventify Admin',
      email: adminEmail,
      password: adminPassword,
      role: 'admin',
      isActive: true,
    })
    return { created: true, configured: true }
  }

  let modified = false
  if (existingAdmin.role !== 'admin') {
    existingAdmin.role = 'admin'
    modified = true
  }
  if (!existingAdmin.isActive) {
    existingAdmin.isActive = true
    modified = true
  }
  const passwordMatches = await existingAdmin.comparePassword(adminPassword)
  if (!passwordMatches) {
    existingAdmin.password = adminPassword
    modified = true
  }
  if (modified) {
    await existingAdmin.save()
  }
  return { created: false, configured: true }
}

export async function seedInitialData(options = {}) {
  const adminResult = await ensureEnvAdmin()

  const isProd = process.env.NODE_ENV === 'production'
  const allowSampleData =
    options.includeSampleData !== undefined
      ? Boolean(options.includeSampleData)
      : !isProd || process.env.SEED_SAMPLE_DATA === 'true'

  if (!allowSampleData) {
    return { seeded: false, adminCreated: adminResult.created, skippedSampleInProd: true }
  }

  const existingEventsCount = await Event.countDocuments()
  if (existingEventsCount > 0) {
    return { seeded: false, adminCreated: adminResult.created }
  }

  let organizer = await User.findOne({ email: 'community@eventify.app' })
  if (!organizer) {
    const configuredOrgPass = process.env.SEED_ORGANIZER_PASSWORD?.trim()
    organizer = await User.create({
      name: 'Eventify Community',
      email: 'community@eventify.app',
      // Never embed a hardcoded login password; account stays inactive unless SEED_ORGANIZER_PASSWORD is supplied
      password: configuredOrgPass || crypto.randomBytes(24).toString('hex'),
      phone: '+1 555-0100',
      role: 'organizer',
      isActive: Boolean(configuredOrgPass),
    })
  }

  const createdEvents = await Event.insertMany(
    INITIAL_EVENTS.map((ev, index) => ({
      ...ev,
      organizer: organizer._id,
      eventDate: futureDate(12 + index * 6),
      availableSeats: ev.totalSeats,
      status: 'published',
      description: `Join us at ${ev.venue} for ${ev.title}. Come with friends or meet someone new, and make an evening of it in ${ev.city}.`,
    }))
  )

  const existingCoupon = await Coupon.findOne({ code: 'WELCOME20' })
  if (!existingCoupon) {
    await Coupon.insertMany([
      {
        code: 'WELCOME20',
        organizer: null,
        discountType: 'percentage',
        discountValue: 20,
        maxDiscount: 50,
        minimumAmount: 30,
        usageLimit: 500,
        expiryDate: futureDate(180),
        isActive: true,
        applicableEvent: null,
      },
      {
        code: 'EVENTIFY10',
        organizer: null,
        discountType: 'fixed',
        discountValue: 10,
        maxDiscount: null,
        minimumAmount: 20,
        usageLimit: 500,
        expiryDate: futureDate(180),
        isActive: true,
        applicableEvent: null,
      },
    ])
  }

  return {
    seeded: true,
    adminCreated: adminResult.created,
    eventsCount: createdEvents.length,
  }
}

const currentFile = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  const includeSampleData =
    process.argv.includes('--with-sample') || process.env.NODE_ENV !== 'production'
  connectDB()
    .then(() => seedInitialData({ includeSampleData }))
    .then((result) => {
      if (result.adminCreated) {
        console.log('[Eventify Seed] Configured administrator account ensured from environment.')
      }
      if (result.seeded) {
        console.log(`[Eventify Seed] Seeded ${result.eventsCount} sample events and starter coupons.`)
      } else if (result.skippedSampleInProd) {
        console.log('[Eventify Seed] Production mode detected; skipped sample data insertion.')
      } else {
        console.log('[Eventify Seed] Sample events already exist; skipping duplicate seed.')
      }
    })
    .catch((err) => {
      console.error('[Eventify Seed] Failed:', err.message)
      process.exitCode = 1
    })
    .finally(() => disconnectDB())
}
