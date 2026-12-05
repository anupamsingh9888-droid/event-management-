import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import express from 'express'
import { applyCoreMiddleware, mountApiAndUploads } from './backend/app.js'
import { connectDB } from './backend/config/db.js'
import { validateEnvironment } from './backend/config/validateEnv.js'
import { seedInitialData } from './backend/scripts/seed.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config({ path: path.resolve(__dirname, '.env'), override: false })
dotenv.config({ path: path.resolve(__dirname, 'backend/.env'), override: false })
validateEnvironment()

function resolvePort(): number {
  const args = process.argv.slice(2)
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = parseInt(args[i + 1], 10)
      if (!Number.isNaN(parsed) && parsed > 0) return parsed
    }
    if (args[i].startsWith('--port=')) {
      const parsed = parseInt(args[i].slice(7), 10)
      if (!Number.isNaN(parsed) && parsed > 0) return parsed
    }
  }
  const appPort = parseInt(process.env.APP_PORT || '', 10)
  if (!Number.isNaN(appPort) && appPort > 0) return appPort
  return 3000
}

const PORT = resolvePort()
const isProd = process.env.NODE_ENV === 'production'

const dbReadyPromise = connectDB()
  .then(() => seedInitialData())
  .catch((err) => {
    console.error('[Eventify Full-Stack] Database initialization error:', err)
    throw err
  })

async function start() {
  const app = express()
  applyCoreMiddleware(app)

  // Guarantee MongoDB + initial seed are ready before handling any API request
  app.use('/api', (_req, _res, next) => {
    dbReadyPromise.then(() => next()).catch(next)
  })

  mountApiAndUploads(app)

  if (!isProd) {
    // HMR is disabled in this preview runtime; serve a lightweight Vite client without WebSockets
    // so CSS injection (updateStyle/removeStyle) and React Refresh hooks work without WS errors.
    const NO_WS_VITE_CLIENT = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const data = {};
  return {
    data,
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || !queryToInject) return url;
  const sep = url.includes('?') ? '&' : '?';
  return url + sep + queryToInject;
}
export class ErrorOverlay extends HTMLElement {}
`
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
      res.setHeader('Cache-Control', 'no-cache')
      res.send(NO_WS_VITE_CLIENT)
    })

    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else {
    const distDir = path.resolve(__dirname, 'dist')
    app.use(express.static(distDir))
    app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html')
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml)
      } else {
        res.status(404).send('Frontend build not found. Run npm run build first.')
      }
    })
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Eventify Full-Stack] Server running on http://0.0.0.0:${PORT}`)
  })
}

start().catch((err) => {
  console.error('[Eventify Full-Stack] Server startup failed:', err)
  process.exit(1)
})
