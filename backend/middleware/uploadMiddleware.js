import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import multer from 'multer'
import { ApiError } from '../utils/ApiResponse.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export const UPLOADS_DIR = path.resolve(__dirname, '../uploads')

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
}

const ALLOWED_MIME_TO_EXT = new Map([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
])

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR)
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TO_EXT.get(file.mimetype) || '.jpg'
    const safeName = `${Date.now()}-${crypto.randomUUID()}${ext}`
    cb(null, safeName)
  },
})

function fileFilter(_req, file, cb) {
  const mimeAllowed = ALLOWED_MIME_TO_EXT.has(file.mimetype)
  const originalExt = path.extname(file.originalname || '').toLowerCase()
  const extAllowed = !originalExt || ALLOWED_EXTENSIONS.has(originalExt)

  if (!mimeAllowed || !extAllowed) {
    return cb(new ApiError(400, 'Only JPEG, PNG, and WebP image files are allowed.'))
  }
  return cb(null, true)
}

export const uploadImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
    files: 1,
  },
})

function hasValidImageMagicBytes(filePath) {
  let fd
  try {
    fd = fs.openSync(filePath, 'r')
    const header = Buffer.alloc(12)
    const bytesRead = fs.readSync(fd, header, 0, 12, 0)
    if (bytesRead < 4) return false

    // JPEG: FF D8 FF
    const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    const isPng =
      bytesRead >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a
    // WebP: RIFF....WEBP
    const isWebp =
      bytesRead >= 12 &&
      header.subarray(0, 4).toString('ascii') === 'RIFF' &&
      header.subarray(8, 12).toString('ascii') === 'WEBP'

    return isJpeg || isPng || isWebp
  } catch {
    return false
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd)
      } catch {
        // Ignore close error
      }
    }
  }
}

export function cleanupUploadedRequestFile(req) {
  const candidates = []
  if (req?.file?.path) candidates.push(req.file.path)
  if (req?.files && typeof req.files === 'object') {
    for (const list of Object.values(req.files)) {
      if (Array.isArray(list)) {
        for (const f of list) {
          if (f?.path) candidates.push(f.path)
        }
      }
    }
  }
  for (const filePath of new Set(candidates)) {
    const resolved = path.resolve(filePath)
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) continue
    try {
      if (fs.existsSync(resolved)) {
        fs.unlinkSync(resolved)
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

const rawEventImageUpload = uploadImage.fields([
  { name: 'coverImage', maxCount: 1 },
  { name: 'image', maxCount: 1 },
])

export function uploadEventCoverImage(req, res, next) {
  rawEventImageUpload(req, res, (err) => {
    if (err) {
      cleanupUploadedRequestFile(req)
      return next(err)
    }

    const coverFile = req.files?.coverImage?.[0]
    const imageFile = req.files?.image?.[0]
    const uploaded = coverFile || imageFile || null

    if (uploaded) {
      if (!hasValidImageMagicBytes(uploaded.path)) {
        cleanupUploadedRequestFile(req)
        return next(
          new ApiError(
            400,
            'Uploaded file content is not a valid JPG, JPEG, PNG, or WEBP image.'
          )
        )
      }
      req.file = uploaded
    }

    return next()
  })
}

export function buildUploadPublicPath(filename) {
  return `/uploads/${path.basename(filename)}`
}

export function safeDeleteUploadedFile(publicPath) {
  if (typeof publicPath !== 'string' || !publicPath.startsWith('/uploads/')) return
  const filename = path.basename(publicPath)
  const resolved = path.resolve(UPLOADS_DIR, filename)
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved)
    }
  } catch {
    // Ignore cleanup errors for missing files
  }
}
