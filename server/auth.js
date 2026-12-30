import jwt from 'jsonwebtoken'
import { db } from './db.js'
import { randomBytes } from 'node:crypto'
import { JWT_SECRET } from './config.js'

// New on every server start: tokens issued before a restart carry the old value, so everyone is signed out when the server restarts.
export const BOOT_ID = randomBytes(8).toString('hex')

export const requireAuth = async (req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '')
  try {
    req.user = jwt.verify(m?.[1] || '', JWT_SECRET)
    if (req.user.boot !== BOOT_ID) throw new Error('issued before the last restart')
  } catch { return res.status(401).json({ error: 'Unauthorized' }) }
  // A deleted or locked login, or one the admin signed out (token_ver bumped), is refused at once.
  const me = await db.prepare('SELECT incharge, locked, token_ver FROM users WHERE id=?').get(req.user.sub)
  if (!me || me.locked || Number(req.user.ver || 0) !== me.token_ver) return res.status(401).json({ error: 'Unauthorized' })
  req.me = me
  next()
}
