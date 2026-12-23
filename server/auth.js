import jwt from 'jsonwebtoken'
import { randomBytes } from 'node:crypto'
import { JWT_SECRET } from './config.js'

// New on every server start: tokens issued before a restart carry the old value, so everyone is signed out when the server restarts.
export const BOOT_ID = randomBytes(8).toString('hex')

export const requireAuth = (req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '')
  try {
    req.user = jwt.verify(m?.[1] || '', JWT_SECRET)
    if (req.user.boot !== BOOT_ID) throw new Error('issued before the last restart')
    next()
  }
  catch { res.status(401).json({ error: 'Unauthorized' }) }
}
