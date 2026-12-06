export function validateEnvironment() {
  const warnings = []
  const errors = []
  const isProd = process.env.NODE_ENV === 'production'

  const mongoUri = process.env.MONGODB_URI?.trim()
  if (!mongoUri) {
    if (isProd || process.env.MONGODB_STRICT === 'true') {
      errors.push('MONGODB_URI is required in production (or when MONGODB_STRICT=true).')
    } else {
      warnings.push('MONGODB_URI is unset; development mode will use an in-memory MongoDB instance.')
    }
  } else if (!/^mongodb(\+srv)?:\/\//i.test(mongoUri)) {
    errors.push('MONGODB_URI must begin with mongodb:// or mongodb+srv://')
  }

  const jwtSecret = process.env.JWT_SECRET?.trim()
  if (!jwtSecret) {
    if (isProd) {
      errors.push('JWT_SECRET is required in production (at least 16 characters, 32+ recommended).')
    } else {
      warnings.push('JWT_SECRET is unset; using an ephemeral in-memory signing key in development.')
    }
  } else if (jwtSecret.length < 16) {
    if (isProd) {
      errors.push('JWT_SECRET must be at least 16 characters in production.')
    } else {
      warnings.push('JWT_SECRET should be at least 16 characters for strong token signing.')
    }
  }

  const jwtExpiresIn = process.env.JWT_EXPIRES_IN?.trim()
  if (jwtExpiresIn && !/^(\d+|\d+[smhdw])$/i.test(jwtExpiresIn)) {
    errors.push('JWT_EXPIRES_IN must be a valid duration such as 7d, 24h, 30m, or seconds.')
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

  const hasAdminEmail = Boolean(process.env.ADMIN_EMAIL?.trim())
  const hasAdminPassword = Boolean(process.env.ADMIN_PASSWORD?.trim())
  if (hasAdminEmail !== hasAdminPassword) {
    warnings.push('Both ADMIN_EMAIL and ADMIN_PASSWORD must be set together to pre-seed an admin account.')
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
