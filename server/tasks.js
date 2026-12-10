import { Router } from 'express'
import { db } from './db.js'
import { regions, recurringTypes } from './lookups.js'
import { str, bad, like, idParam, isDate } from './util.js'

const r = Router()
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/* ---------- Events ---------- */
async function parseEvent(b) {
  const title = str(b.title), description = str(b.description), region = str(b.region), user = str(b.user_email)
  const recurring = str(b.recurring) || 'Once'
  const start_date = str(b.start_date), start_time = str(b.start_time)
  let end_date = str(b.end_date), end_time = str(b.end_time)
  if (!title || title.length > 120) return { error: 'Title is required (max 120 characters).' }
  if (description.length > 500) return { error: 'Description is too long (max 500 characters).' }
  if (!await db.prepare('SELECT 1 FROM users WHERE email=?').get(user)) return { error: 'Select a user.' }
  if (!regions().includes(region)) return { error: 'Select a region.' }
  if (!recurringTypes().includes(recurring)) return { error: 'Select a recurring type.' }
  if (!isDate(start_date)) return { error: 'Enter a valid start date.' }
  if (!TIME.test(start_time)) return { error: 'Enter a valid start time.' }
  if (recurring === 'Once') end_date = '' // the end date only applies to recurring events
  else if (end_date && (!isDate(end_date) || end_date < start_date)) return { error: 'End date must be on or after the start date.' }
  if (end_time && !TIME.test(end_time)) return { error: 'Enter a valid end time.' }
  if (recurring === 'Once' && end_time && end_time <= start_time) return { error: 'End time must be after the start time.' }
  const ids = Array.isArray(b.audience) ? [...new Set(b.audience.map(Number))] : []
  if (ids.length > 500 || ids.some((i) => !Number.isInteger(i) || i < 1)) return { error: 'Invalid target audience.' }
  if (ids.length) {
    const found = (await db.prepare(`SELECT COUNT(*) c FROM members WHERE id IN (${ids.map(() => '?').join(',')})`).get(...ids)).c
    if (found !== ids.length) return { error: 'A selected family member no longer exists.' }
  }
  return { data: { title, description, region, user, recurring, start_date, start_time, end_date, end_time, audience: JSON.stringify(ids) } }
}
const evOut = (e) => { const a = JSON.parse(e.audience || '[]'); return { ...e, active: !!e.active, audience_ids: a, audience_count: a.length } }

r.get('/events', async (req, res) => {
  const conds = [], args = []
  if (regions().includes(req.query.region)) { conds.push('region = ?'); args.push(req.query.region) }
  if (req.query.status === 'Active') conds.push('active = 1'); else if (req.query.status === 'Inactive') conds.push('active = 0')
  const w = like({ title: 'title' }, { q: req.query.q }); if (w) { conds.push(w.sql); args.push(w.arg) }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  res.json((await db.prepare(`SELECT * FROM events ${where} ORDER BY start_date DESC, id DESC LIMIT 200`).all(...args)).map(evOut))
})
r.get('/events/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const e = await db.prepare('SELECT * FROM events WHERE id=?').get(n)
  if (!e) return bad(res, 'Not found', 404)
  const out = evOut(e)
  out.audience = out.audience_ids.length ? await db.prepare(`SELECT id, name FROM members WHERE id IN (${out.audience_ids.map(() => '?').join(',')})`).all(...out.audience_ids) : []
  res.json(out)
})
const save = (sql) => async (req, res) => {
  const { data: d, error } = await parseEvent(req.body || {}); if (error) return bad(res, error)
  const args = [d.title, d.description, d.user, d.region, d.start_date, d.end_date, d.start_time, d.end_time, d.recurring, d.audience]
  return sql(req, res, args)
}
r.post('/events', save(async (req, res, a) => res.status(201).json({ id: Number((await db.prepare('INSERT INTO events (title,description,user_email,region,start_date,end_date,start_time,end_time,recurring,audience,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(...a, req.user.email)).lastInsertRowid) })))
r.put('/events/:id', save(async (req, res, a) => {
  const n = idParam(req, res); if (n === null) return
  ;(await db.prepare('UPDATE events SET title=?,description=?,user_email=?,region=?,start_date=?,end_date=?,start_time=?,end_time=?,recurring=?,audience=? WHERE id=?').run(...a, n)).changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
}))
r.patch('/events/:id/status', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  if (typeof req.body?.active !== 'boolean') return bad(res, 'Invalid status')
  ;(await db.prepare('UPDATE events SET active=? WHERE id=?').run(req.body.active ? 1 : 0, n)).changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
})

/* ---------- Activities ---------- */
r.get('/activities', async (req, res) => {
  const me = req.user.email
  const conds = [req.query.tab === 'assigned' ? 'assigned_by = ?' : 'assigned_to = ?'], args = [me]
  if (['Pending', 'Completed'].includes(req.query.status)) { conds.push('status = ?'); args.push(req.query.status) }
  const w = like({ title: 'title' }, { q: req.query.q }); if (w) { conds.push(w.sql); args.push(w.arg) }
  res.json(await db.prepare(`SELECT * FROM activities WHERE ${conds.join(' AND ')} ORDER BY (status='Pending') DESC, due_date = '', due_date, id DESC LIMIT 200`).all(...args))
})
const mine = async (req, res) => {
  const n = idParam(req, res); if (n === null) return null
  const a = await db.prepare('SELECT * FROM activities WHERE id=? AND (assigned_to=? OR assigned_by=?)').get(n, req.user.email, req.user.email)
  if (!a) { bad(res, 'Not found', 404); return null }
  return a
}
r.get('/activities/:id', async (req, res) => {
  const a = await mine(req, res); if (!a) return
  res.json({ ...a, reminders: await db.prepare('SELECT id, remind_at, note FROM reminders WHERE activity_id=? ORDER BY remind_at').all(a.id) })
})
r.patch('/activities/:id/status', async (req, res) => {
  const a = await mine(req, res); if (!a) return
  if (!['Pending', 'Completed'].includes(req.body?.status)) return bad(res, 'Invalid status')
  await db.prepare('UPDATE activities SET status=? WHERE id=?').run(req.body.status, a.id)
  res.json({ ok: true })
})
r.post('/activities/:id/reminders', async (req, res) => {
  const a = await mine(req, res); if (!a) return
  const at = str(req.body?.remind_at), note = str(req.body?.note)
  if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(at) || !isDate(at.slice(0, 10))) return bad(res, 'Enter a valid reminder date and time.')
  if (note.length > 200) return bad(res, 'Note is too long (max 200 characters).')
  res.status(201).json({ id: Number((await db.prepare('INSERT INTO reminders (activity_id,remind_at,note,created_by) VALUES (?,?,?,?)').run(a.id, at, note, req.user.email)).lastInsertRowid) })
})

export default r
