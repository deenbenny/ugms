import express from 'express'
import 'express-async-errors' // lets async route handlers throw into the error handler below
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { db } from './db.js'
import { JWT_SECRET, PORT, HOST } from './config.js'
import { requireAuth, BOOT_ID } from './auth.js'
import { isDate, today, str, bad } from './util.js'
import { regions } from './lookups.js'
import { guard, roleOf, canMaster, canDelete, canApprove, canUserAdmin, BOX_ENABLED } from './permissions.js'
import donors from './donors.js'
import programs from './programs.js'
import receipts from './receipts.js'
import tasks from './tasks.js'
import imports from './imports.js'
import master from './master.js'
import boxes from './boxes.js'
import reports from './reports.js'
import dashboard from './dashboard.js'
import userAdmin from './useradmin.js'
import search from './search.js'
import adminTools, { auditMiddleware, audit, startAutoBackup } from './admin.js'

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : 'loopback') // behind a local tunnel, use the real client IP for the login limiter
app.use(express.json({ limit: '10kb' }))

// Naive per-IP brute-force limiter: 10 failed logins / 15 min.
const fails = new Map()
const WINDOW = 15 * 60 * 1000
const blocked = (ip) => {
  const f = (fails.get(ip) || []).filter((t) => Date.now() - t < WINDOW)
  fails.set(ip, f)
  return f.length >= 10
}

// Dummy hash so unknown emails cost the same time as wrong passwords.
const DUMMY = bcrypt.hashSync('not-a-real-password', 10)

app.post('/api/auth/login', async (req, res) => {
  const { email, password, remember } = req.body || {}
  if (typeof email !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'Email and password are required.' })
  if (blocked(req.ip)) return res.status(429).json({ error: 'Too many attempts. Try again later.' })
  const user = await db.prepare('SELECT id, email, name, password_hash, locked, token_ver FROM users WHERE email = ?').get(email.trim().toLowerCase())
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY)
  if (!user || !ok) {
    fails.get(req.ip).push(Date.now())
    return res.status(401).json({ error: 'Invalid email or password.' })
  }
  fails.delete(req.ip)
  if (user.locked) return res.status(403).json({ error: 'This login is locked. Please contact the admin.' })
  await db.prepare("UPDATE users SET last_login=to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS'), last_seen=to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') WHERE id=?").run(user.id)
  audit(user.email, 'LOGIN', '/auth/login', 200, 'Signed in')
  const token = jwt.sign({ sub: user.id, email: user.email, name: user.name, boot: BOOT_ID, ver: user.token_ver }, JWT_SECRET, { expiresIn: remember ? '30d' : '8h' })
  res.json({ token, user: { email: user.email, name: user.name, role: roleOf(user.email) } })
})

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const u = await db.prepare('SELECT email, name, sex, incharge, created_at, mobile, joining_date, region, dob, address, wedding_date FROM users WHERE id = ?').get(req.user.sub)
  if (!u) return res.status(401).json({ error: 'Unauthorized' })
  res.json({ user: { ...u, role: roleOf(u.email), master: canMaster(u.email), canDelete: canDelete(u.email), canApprove: canApprove(u.email), userAdmin: canUserAdmin(u.email), box: BOX_ENABLED } })
})

// A login edits its own profile details (email and role are not editable here). The name is used everywhere: receipts, deposits and lists read it from here.
app.put('/api/auth/me', requireAuth, async (req, res) => {
  const b = req.body || {}
  const name = str(b.name).replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 80) return bad(res, 'Enter your name (2 to 80 characters).')
  const mobile = str(b.mobile).replace(/^\+?91[\s-]?/, '').replace(/[\s-]/g, ''), region = str(b.region), address = str(b.address)
  const joining_date = str(b.joining_date), dob = str(b.dob), wedding_date = str(b.wedding_date)
  if (mobile && !/^\d{10}$/.test(mobile)) return bad(res, 'Enter a valid 10-digit mobile number.')
  if (region && !regions().includes(region)) return bad(res, 'Select a valid region.')
  if (address.length > 300) return bad(res, 'Address can be at most 300 characters.')
  for (const [v, label, future] of [[joining_date, 'date of joining', true], [dob, 'date of birth', false], [wedding_date, 'wedding date', false]]) {
    if (v && (!isDate(v) || (!future && v > today()))) return bad(res, `Enter a valid ${label}.`)
  }
  await db.prepare('UPDATE users SET name=?, mobile=?, joining_date=?, region=?, dob=?, address=?, wedding_date=? WHERE id=?').run(name, mobile, joining_date, region, dob, address, wedding_date, req.user.sub)
  // a fresh token carries the new name (shown in the top bar), with the same expiry as the current one
  const token = jwt.sign({ sub: req.user.sub, email: req.user.email, name, boot: BOOT_ID, ver: req.user.ver || 0 }, JWT_SECRET, { expiresIn: Math.max(60, (req.user.exp || 0) - Math.floor(Date.now() / 1000)) })
  res.json({ ok: true, token })
})

// A login changes its own password: the current password is required, and wrong guesses are limited like logins.
app.post('/api/auth/password', requireAuth, async (req, res) => {
  const { current, next } = req.body || {}
  if (typeof current !== 'string' || typeof next !== 'string' || !current || !next) return bad(res, 'Enter your current and new password.')
  if (next.length < 8 || next.length > 100) return bad(res, 'The new password must be 8 to 100 characters.')
  const k = `pw:${req.user.sub}`
  if (blocked(k)) return res.status(429).json({ error: 'Too many attempts. Try again later.' })
  const u = await db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.sub)
  if (!u || !await bcrypt.compare(current, u.password_hash)) { fails.get(k).push(Date.now()); return bad(res, 'The current password is not correct.') }
  if (current === next) return bad(res, 'Choose a new password different from the current one.')
  await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(next, 12), req.user.sub)
  fails.delete(k)
  res.json({ ok: true })
})

// Tells open browsers which server start and which built front end is live. They reload themselves when it changes (see startAutoRefresh in src/auth.js).
const INDEX_HTML = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'index.html')
app.get('/api/version', (req, res) => {
  let build = ''
  try { build = createHash('sha1').update(readFileSync(INDEX_HTML)).digest('hex').slice(0, 10) } catch { /* no build yet */ }
  res.set('Cache-Control', 'no-store').json({ version: `${BOOT_ID}.${build}` })
})

app.use('/api', requireAuth, guard, auditMiddleware, donors, programs, receipts, tasks, imports, master, boxes, reports, dashboard, search, userAdmin, adminTools)
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))
// Serve the built app (npm run build) so the whole thing runs on one port, e.g. behind a tunnel.
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
if (existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, { index: 'index.html', setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff') }))
}
app.use((err, req, res, next) => {
  if (/UNIQUE/.test(err.message || '')) return res.status(409).json({ error: 'That record already exists.' })
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'The file is too large.' })
  const status = err.status === 400 || err.type === 'entity.parse.failed' ? 400 : 500
  if (status === 500) console.error(err)
  res.status(status).json({ error: status === 400 ? 'Bad request' : 'Server error' })
})

// First start on a new host: create the first login from env vars (only when there are no users yet).
if (!await db.get('SELECT 1 FROM users LIMIT 1') && process.env.UGMS_ADMIN_EMAIL && process.env.UGMS_ADMIN_PASSWORD) {
  await db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(process.env.UGMS_ADMIN_EMAIL.trim().toLowerCase(), bcrypt.hashSync(process.env.UGMS_ADMIN_PASSWORD, 12))
  console.log('Created first user', process.env.UGMS_ADMIN_EMAIL)
}
startAutoBackup()
app.listen(PORT, HOST, () => console.log(`UGMS API on http://${HOST}:${PORT}`))
