import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { createStandaloneApp } from './app.js'
import { connectDB } from './config/db.js'
import { validateEnvironment } from './config/validateEnv.js'
import { seedInitialData } from './scripts/seed.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '.env'), override: false })
dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false })

const PORT = parseInt(process.env.BACKEND_PORT || process.env.PORT || '5000', 10)

async function startServer() {
  validateEnvironment()
  await connectDB()
  await seedInitialData()

  const app = createStandaloneApp()
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Eventify Backend] Running on http://localhost:${PORT}`)
  })
}

startServer().catch((err) => {
  console.error('[Eventify Backend] Failed to start:', err.message)
  process.exit(1)
})
