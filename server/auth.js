import jwt from 'jsonwebtoken'
import { JWT_SECRET } from './config.js'

export const requireAuth = (req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.get('authorization') || '')
  try { req.user = jwt.verify(m?.[1] || '', JWT_SECRET); next() }
  catch { res.status(401).json({ error: 'Unauthorized' }) }
}
