import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { db } from './db.js'
import { INCHARGES, regions, refreshIncharges } from './lookups.js'
import { roleOf } from './permissions.js'
import { str, bad, paging, like, idParam, colFilters, orderBy } from './util.js'

// Users and Lay Leaders management. Every route here is limited to the founder account in permissions.js (guard).
const r = Router()
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const lowerPw = (v) => typeof v === 'string' ? v : ''

/* ---------- Users ---------- */
const USER_SORT = { name: "COALESCE(name,'')", email: 'email', incharge: 'incharge', mobile: 'mobile', region: 'region', created_at: 'created_at' }
const userOut = (u) => ({ id: u.id, email: u.email, name: u.name || '', incharge: u.incharge || '', mobile: u.mobile || '', region: u.region || '', created_at: u.created_at, role: roleOf(u.email) === 'admin' ? 'Admin' : 'Moderator' })
const USER_COLS = 'id, email, name, incharge, mobile, region, created_at'

function parseUser(b, adding) {
  const name = str(b.name).replace(/\s+/g, ' '), incharge = str(b.incharge), region = str(b.region)
  const mobile = str(b.mobile).replace(/^\+?91[\s-]?/, '').replace(/[\s-]/g, '')
  if (name.length < 2 || name.length > 80) return { error: 'Enter the name (2 to 80 characters).' }
  if (incharge && !INCHARGES.includes(incharge)) return { error: 'Select a valid incharge.' }
  if (mobile && !/^\d{10}$/.test(mobile)) return { error: 'Enter a valid 10-digit mobile number.' }
  if (region && !regions().includes(region)) return { error: 'Select a valid region.' }
  const data = { name, incharge, mobile, region }
  if (adding) {
    const email = str(b.email).toLowerCase()
    if (!EMAIL.test(email) || email.length > 120) return { error: 'Enter a valid email address.' }
    const pw = lowerPw(b.password)
    if (pw.length < 8 || pw.length > 100) return { error: 'The password must be 8 to 100 characters.' }
    data.email = email; data.password = pw
  }
  return { data }
}
r.get('/user-admin/users', async (req, res) => {
  const { size, offset } = paging(req.query)
  const w = like({ name: 'COALESCE(name,\'\')', email: 'email', incharge: 'incharge' }, req.query)
  const conds = w ? [w.sql] : [], args = w ? [w.arg] : []
  colFilters({ name: "COALESCE(name,'')", email: 'email', incharge: 'incharge', mobile: 'mobile', region: 'region' }, req.query, conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM users ${where}`).get(...args)).c
  const rows = await db.prepare(`SELECT ${USER_COLS} FROM users ${where} ORDER BY ${orderBy(req.query, USER_SORT, 'id ASC', 'id ASC')} LIMIT ? OFFSET ?`).all(...args, size, offset)
  res.json({ total, rows: rows.map(userOut) })
})
r.post('/user-admin/users', async (req, res) => {
  const { data, error } = parseUser(req.body || {}, true); if (error) return bad(res, error)
  if (await db.prepare('SELECT 1 FROM users WHERE email=?').get(data.email)) return bad(res, 'A user with this email already exists.', 409)
  const i = await db.prepare('INSERT INTO users (email, password_hash, name, incharge, mobile, region) VALUES (?,?,?,?,?,?)').run(data.email, bcrypt.hashSync(data.password, 12), data.name, data.incharge, data.mobile, data.region)
  res.status(201).json({ id: Number(i.lastInsertRowid) })
})
r.put('/user-admin/users/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const { data, error } = parseUser(req.body || {}, false); if (error) return bad(res, error)
  const i = await db.prepare('UPDATE users SET name=?, incharge=?, mobile=?, region=? WHERE id=?').run(data.name, data.incharge, data.mobile, data.region, n)
  i.changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
})
// Reset (or change) another login's password: the founder types the new one. It takes effect at the next sign-in.
r.post('/user-admin/users/:id/password', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const pw = lowerPw(req.body?.password)
  if (pw.length < 8 || pw.length > 100) return bad(res, 'The password must be 8 to 100 characters.')
  const i = await db.prepare('UPDATE users SET password_hash=?, token_ver=token_ver+1 WHERE id=?').run(bcrypt.hashSync(pw, 12), n)
  i.changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
})
r.delete('/user-admin/users/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const u = await db.prepare('SELECT id, email FROM users WHERE id=?').get(n)
  if (!u) return bad(res, 'Not found', 404)
  if (u.id === req.user.sub) return bad(res, 'You cannot delete your own login.')
  if (roleOf(u.email) === 'admin') return bad(res, 'Admin logins cannot be deleted here.')
  await db.prepare('DELETE FROM users WHERE id=?').run(n)
  res.json({ ok: true })
})

/* ---------- Lay leaders ---------- */
const LL_TABLES = ['families', 'members', 'organizations', 'donations'] // fixed names: records that carry a lay leader
const LL_SORT = { incharge: 'incharge', name: 'name', title: 'title', status: 'active' }
const usedBy = async (incharge, name) => {
  let c = 0
  for (const t of LL_TABLES) c += Number((await db.prepare(`SELECT COUNT(*) c FROM ${t} WHERE incharge=? AND lay_leader=?`).get(incharge, name)).c)
  return c
}
const llOut = async (x) => ({ ...x, active: !!x.active, status: x.active ? 'Active' : 'Disabled', used: await usedBy(x.incharge, x.name) })
function parseLeader(b) {
  const title = str(b.title), name = str(b.name).replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 80 || /_LL_/.test(name)) return { error: 'Enter the lay leader name (2 to 80 characters).' }
  if (title.length > 20) return { error: 'The title is too long.' }
  return { data: { title, name } }
}
r.get('/user-admin/lay-leaders', async (req, res) => {
  const { size, offset } = paging(req.query)
  const w = like({ name: 'name', incharge: 'incharge' }, req.query)
  const conds = w ? [w.sql] : [], args = w ? [w.arg] : []
  colFilters({ incharge: 'incharge', name: 'name', title: 'title', status: "CASE WHEN active=1 THEN 'Active' ELSE 'Disabled' END" }, req.query, conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM lay_leaders ${where}`).get(...args)).c
  const rows = await db.prepare(`SELECT id, incharge, name, title, active FROM lay_leaders ${where} ORDER BY ${orderBy(req.query, LL_SORT, 'incharge ASC, id ASC', 'id ASC')} LIMIT ? OFFSET ?`).all(...args, size, offset)
  res.json({ total, rows: await Promise.all(rows.map(llOut)) })
})
r.post('/user-admin/lay-leaders', async (req, res) => {
  const incharge = str(req.body?.incharge)
  if (!INCHARGES.includes(incharge)) return bad(res, 'Select an incharge.')
  const { data, error } = parseLeader(req.body || {}); if (error) return bad(res, error)
  if (await db.prepare('SELECT 1 FROM lay_leaders WHERE incharge=? AND name=?').get(incharge, data.name)) return bad(res, 'This incharge already has a lay leader with that name.', 409)
  const i = await db.prepare('INSERT INTO lay_leaders (incharge, name, title) VALUES (?,?,?)').run(incharge, data.name, data.title)
  res.status(201).json({ id: Number(i.lastInsertRowid) })
})
// Renaming also renames the lay leader on every family, member, organization and donation that carries it.
r.put('/user-admin/lay-leaders/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const { data, error } = parseLeader(req.body || {}); if (error) return bad(res, error)
  const old = await db.prepare('SELECT incharge, name FROM lay_leaders WHERE id=?').get(n)
  if (!old) return bad(res, 'Not found', 404)
  if (data.name !== old.name && await db.prepare('SELECT 1 FROM lay_leaders WHERE incharge=? AND name=?').get(old.incharge, data.name)) return bad(res, 'This incharge already has a lay leader with that name.', 409)
  await db.tx(async (t) => {
    await t.prepare('UPDATE lay_leaders SET name=?, title=? WHERE id=?').run(data.name, data.title, n)
    if (data.name !== old.name) for (const tb of LL_TABLES) await t.prepare(`UPDATE ${tb} SET lay_leader=? WHERE incharge=? AND lay_leader=?`).run(data.name, old.incharge, old.name)
  })
  res.json({ ok: true })
})
// Disabled lay leaders stay on the records that already have them, but cannot be chosen again.
r.patch(/^\/user-admin\/lay-leaders\/(\d+)\/(disable|enable)$/, async (req, res) => {
  const i = await db.prepare('UPDATE lay_leaders SET active=? WHERE id=?').run(req.params[1] === 'enable' ? 1 : 0, Number(req.params[0]))
  i.changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
})
r.delete('/user-admin/lay-leaders/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const x = await db.prepare('SELECT incharge, name FROM lay_leaders WHERE id=?').get(n)
  if (!x) return bad(res, 'Not found', 404)
  if (await usedBy(x.incharge, x.name)) return bad(res, 'This lay leader is used on existing records. Disable it instead.')
  await db.prepare('DELETE FROM lay_leaders WHERE id=?').run(n)
  res.json({ ok: true })
})

/* ---------- Incharges ---------- */
// Tables that store an incharge name as plain text (fixed names). Renaming changes it on all of them; deleting is allowed only when none uses it.
const IC_TABLES = ['users', 'lay_leaders', 'families', 'members', 'organizations', 'programs', 'sub_programs', 'donations', 'collection_boxes', 'box_allocations']
const icUsed = async (name) => {
  let c = 0
  for (const t of IC_TABLES) c += Number((await db.prepare(`SELECT COUNT(*) c FROM ${t} WHERE incharge=?`).get(name)).c)
  return c
}
const parseIncharge = (b) => {
  const name = str(b.name).replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 80 || /_LL_/.test(name)) return { error: 'Enter the incharge name with its title, e.g. Mr. A. Kumar (2 to 80 characters).' }
  return { name }
}
r.get('/user-admin/incharges', async (req, res) => {
  const { size, offset } = paging(req.query)
  const conds = [], args = []
  const w = like({ name: 'name' }, req.query); if (w) { conds.push(w.sql); args.push(w.arg) }
  colFilters({ name: 'name' }, req.query, conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM incharges ${where}`).get(...args)).c
  const rows = await db.prepare(`SELECT id, name FROM incharges ${where} ORDER BY ${orderBy(req.query, { name: 'name' }, 'id ASC', 'id ASC')} LIMIT ? OFFSET ?`).all(...args, size, offset)
  res.json({ total, rows: await Promise.all(rows.map(async (x) => ({ ...x, used: await icUsed(x.name), lay_leaders: Number((await db.prepare('SELECT COUNT(*) c FROM lay_leaders WHERE incharge=?').get(x.name)).c) }))) })
})
r.post('/user-admin/incharges', async (req, res) => {
  const { name, error } = parseIncharge(req.body || {}); if (error) return bad(res, error)
  if (await db.prepare('SELECT 1 FROM incharges WHERE lower(name)=lower(?)').get(name)) return bad(res, 'That incharge already exists.', 409)
  const i = await db.prepare('INSERT INTO incharges (name) VALUES (?)').run(name)
  await refreshIncharges()
  res.status(201).json({ id: Number(i.lastInsertRowid) })
})
r.put('/user-admin/incharges/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const { name, error } = parseIncharge(req.body || {}); if (error) return bad(res, error)
  const old = await db.prepare('SELECT name FROM incharges WHERE id=?').get(n)
  if (!old) return bad(res, 'Not found', 404)
  if (name !== old.name && await db.prepare('SELECT 1 FROM incharges WHERE lower(name)=lower(?) AND id<>?').get(name, n)) return bad(res, 'That incharge already exists.', 409)
  await db.tx(async (t) => {
    await t.prepare('UPDATE incharges SET name=? WHERE id=?').run(name, n)
    if (name !== old.name) for (const tb of IC_TABLES) await t.prepare(`UPDATE ${tb} SET incharge=? WHERE incharge=?`).run(name, old.name)
  })
  await refreshIncharges()
  res.json({ ok: true })
})
r.delete('/user-admin/incharges/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const x = await db.prepare('SELECT name FROM incharges WHERE id=?').get(n)
  if (!x) return bad(res, 'Not found', 404)
  if (await icUsed(x.name)) return bad(res, 'This incharge is used on existing logins, lay leaders or records, so it cannot be deleted.')
  await db.prepare('DELETE FROM incharges WHERE id=?').run(n)
  await refreshIncharges()
  res.json({ ok: true })
})

export default r
