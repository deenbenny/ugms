import { randomBytes } from 'node:crypto'
import { db } from './db.js'

export const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' }
// Decide the type from the file's own bytes, never from its name.
export function sniff(buf) {
  if (buf.length > 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return 'pdf'
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png'
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg'
  return null
}
export const FILE_RE = /^[a-f0-9]{32}\.(pdf|png|jpg)$/

// Uploaded scans live in the database (uploads.data), not on disk. `t` is db or a transaction handle.
export async function saveUpload(buf, originalName, user, t = db) {
  const ext = sniff(buf)
  if (!ext) throw Object.assign(new Error('Only PDF, PNG or JPG files are allowed.'), { status: 400 })
  const file = `${randomBytes(16).toString('hex')}.${ext}`
  await t.run('INSERT INTO uploads (file, original_name, created_by, data) VALUES (?,?,?,?)', file, String(originalName).replace(/[\\/]/g, '').slice(0, 100), user, buf)
  return file
}
export const uploadExists = async (file) => FILE_RE.test(file) && !!(await db.get('SELECT 1 FROM uploads WHERE file=?', file))
export const readUpload = async (file) => (FILE_RE.test(file) ? (await db.get('SELECT data FROM uploads WHERE file=?', file))?.data : null)
