import { DATA_DIR } from './config.js'
import { writeFileSync, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { db } from './db.js'

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
mkdirSync(UPLOAD_DIR, { recursive: true })

export const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' }
// Decide the type from the file's own bytes, never from its name.
export function sniff(buf) {
  if (buf.length > 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return 'pdf'
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png'
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg'
  return null
}
export const FILE_RE = /^[a-f0-9]{32}\.(pdf|png|jpg)$/

export function saveUpload(buf, originalName, user) {
  const ext = sniff(buf)
  if (!ext) throw Object.assign(new Error('Only PDF, PNG or JPG files are allowed.'), { status: 400 })
  const file = `${randomBytes(16).toString('hex')}.${ext}`
  writeFileSync(path.join(UPLOAD_DIR, file), buf, { flag: 'wx', mode: 0o600 })
  db.prepare('INSERT INTO uploads (file, original_name, created_by) VALUES (?,?,?)').run(file, String(originalName).replace(/[\\/]/g, '').slice(0, 100), user)
  return file
}
export const uploadExists = (file) => FILE_RE.test(file) && !!db.prepare('SELECT 1 FROM uploads WHERE file=?').get(file)
