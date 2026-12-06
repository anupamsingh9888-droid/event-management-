import mongoose from 'mongoose'

let memoryServer = null
let usingMemoryDB = false
let fallbackReason = null

export function isUsingMemoryDB() {
  return usingMemoryDB
}

export function getDbFallbackReason() {
  return fallbackReason
}

async function connectMemoryDB(reason) {
  const { MongoMemoryServer } = await import('mongodb-memory-server')
  if (!memoryServer) {
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'eventify',
      },
    })
  }
  const memUri = memoryServer.getUri()
  usingMemoryDB = true
  fallbackReason = reason
  console.log(`[Eventify DB] ${reason} — connected to in-memory MongoDB instance`)
  const conn = await mongoose.connect(memUri, { autoIndex: true })
  return conn.connection
}

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection
  }

  mongoose.set('strictQuery', true)
  const uri = process.env.MONGODB_URI?.trim()
  const isStrict = process.env.NODE_ENV === 'production' || process.env.MONGODB_STRICT === 'true'

  if (!uri) {
    if (isStrict) {
      throw new Error('MONGODB_URI is required in production (or when MONGODB_STRICT=true).')
    }
    return connectMemoryDB('MONGODB_URI not set')
  }

  try {
    usingMemoryDB = false
    fallbackReason = null
    const conn = await mongoose.connect(uri, {
      autoIndex: true,
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
    })
    console.log(`[Eventify DB] Connected to MongoDB host: ${conn.connection.host}`)
    return conn.connection
  } catch (err) {
    try {
      await mongoose.disconnect()
    } catch {
      // Ignore cleanup disconnect errors
    }
    const rawMsg = err instanceof Error ? err.message : 'Connection failed'
    const safeSummary = rawMsg.includes('whitelist') || rawMsg.includes('IP')
      ? 'Atlas IP access list blocked this container IP (allow 0.0.0.0/0 in MongoDB Atlas Network Access)'
      : rawMsg.includes('auth') || rawMsg.includes('Authentication')
        ? 'MongoDB authentication failed (verify username/password in MONGODB_URI)'
        : 'Configured MONGODB_URI is unreachable'
    if (isStrict) {
      throw new Error(`MongoDB connection failed: ${safeSummary}`)
    }
    console.warn(`[Eventify DB] ${safeSummary}; falling back to in-memory MongoDB.`)
    return connectMemoryDB(safeSummary)
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect()
  }
  if (memoryServer) {
    await memoryServer.stop()
    memoryServer = null
  }
}
