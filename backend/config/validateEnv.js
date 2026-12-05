export function validateEnvironment() {
  const warnings = []
  const errors = []
  const isProd = process.env.NODE_ENV === 'production'

  const mongoUri = process.env.MONGODB_URI?.trim()
  if (mongoUri && !/^mongodb(\+srv)?:\/\//i.test(mongoUri)) {
    errors.push('MONGODB_URI must begin with mongodb:// or mongodb+srv://')
  }

  const jwtSecret = process.env.JWT_SECRET?.trim()
  if (!jwtSecret) {
    warnings.push('JWT_SECRET is unset; using an ephemeral in-memory signing key.')
  } else if (jwtSecret.length < 16) {
    warnings.push('JWT_SECRET should be at least 16 characters for strong token signing.')
  }

  const clientUrl = process.env.CLIENT_URL?.trim()
  if (clientUrl) {
    for (const rawOrigin of clientUrl.split(',').map((s) => s.trim()).filter(Boolean)) {
      try {
        const parsed = new URL(rawOrigin)
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          errors.push(`CLIENT_URL entry "${rawOrigin}" must use http:// or https://`)
        }
      } catch {
        errors.push(`CLIENT_URL contains an invalid URL: "${rawOrigin}"`)
      }
    }
  } else if (isProd) {
    warnings.push('CLIENT_URL is unset in production; configure it with your deployed frontend domain.')
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`)
  }

  if (warnings.length > 0 && process.env.NODE_ENV !== 'test') {
    for (const msg of warnings) {
      console.warn(`[Eventify Config] ${msg}`)
    }
  }

  return { ok: true, warnings }
}
