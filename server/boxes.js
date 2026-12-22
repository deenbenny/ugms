import { Router } from 'express'
import { db } from './db.js'
import { INCHARGES } from './lookups.js'
import { str, bad, paging, like, idParam, isDate, today, scoped } from './util.js'

const r = Router()
const BOX_RE = /^\d{4}$/
const RETURN_REASONS = ['Damaged', 'Donor not interested', 'Moved out', 'Others']
const MAX_RANGE = 500

/* ---------- Boxes ---------- */
r.get('/boxes', async (req, res) => {
  const { size, offset } = paging(req.query)
  const conds = [], args = []
  const w = like({ number: 'box_number', incharge: 'incharge' }, req.query); if (w) { conds.push(w.sql); args.push(w.arg) }
  if (['Available', 'Allocated', 'Damaged'].includes(req.query.status)) { conds.push('status=?'); args.push(req.query.status) }
  scoped(req, 'incharge', conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM collection_boxes ${where}`).get(...args)).c
  res.json({ total, rows: await db.prepare(`SELECT * FROM collection_boxes ${where} ORDER BY box_number LIMIT ? OFFSET ?`).all(...args, size, offset) })
})
r.get('/boxes/options', async (req, res) => { // boxes of an incharge that can be allocated now
  const ic = req.scope == null ? str(req.query.incharge) : req.scope
  res.json(ic ? await db.prepare("SELECT id, box_number FROM collection_boxes WHERE status='Available' AND incharge=? ORDER BY box_number LIMIT 500").all(ic) : [])
})
r.post('/boxes', async (req, res) => {
  const b = req.body || {}, incharge = req.scope == null ? str(b.incharge) : req.scope, description = str(b.description)
  if (!INCHARGES.includes(incharge)) return bad(res, 'Select a box incharge.')
  if (!BOX_RE.test(str(b.start)) || !BOX_RE.test(str(b.end))) return bad(res, 'Start and end numbers must be 4 digits.')
  const a = Number(b.start), z = Number(b.end)
  if (z < a) return bad(res, 'End number must be greater than or equal to the start number.')
  if (z - a + 1 > MAX_RANGE) return bad(res, `You can add at most ${MAX_RANGE} boxes at a time.`)
  if (description.length > 200) return bad(res, 'Description is too long (max 200 characters).')
  const nums = Array.from({ length: z - a + 1 }, (_, i) => String(a + i).padStart(4, '0'))
  const clash = await db.prepare(`SELECT box_number FROM collection_boxes WHERE box_number IN (${nums.map(() => '?').join(',')}) ORDER BY box_number LIMIT 5`).all(...nums)
  if (clash.length) return bad(res, `Box number${clash.length > 1 ? 's' : ''} already exist: ${clash.map((c) => c.box_number).join(', ')}.`, 409)
  await db.tx(async (t) => { const ins = t.prepare('INSERT INTO collection_boxes (box_number,incharge,description,created_by) VALUES (?,?,?,?)'); for (const n of nums) await ins.run(n, incharge, description, req.user.email) })
  res.status(201).json({ created: nums.length })
})

/* ---------- Allocations ---------- */
const AL_SELECT = `SELECT a.*, b.box_number, COALESCE(m.name, o.name) AS donor_name, COALESCE(m.donor_number, o.donor_number) AS donor_number,
  CASE WHEN a.member_id IS NOT NULL THEN 'Member' ELSE 'Organization' END AS source
  FROM box_allocations a JOIN collection_boxes b ON b.id=a.box_id LEFT JOIN members m ON m.id=a.member_id LEFT JOIN organizations o ON o.id=a.organization_id`
r.get('/allocations', async (req, res) => {
  const { size, offset } = paging(req.query)
  const conds = [], args = []
  const w = like({ donor: 'COALESCE(m.name, o.name)', box: 'b.box_number', incharge: 'a.incharge' }, req.query); if (w) { conds.push(w.sql); args.push(w.arg) }
  if (['Active', 'Returned'].includes(req.query.status)) { conds.push('a.status=?'); args.push(req.query.status) }
  scoped(req, 'a.incharge', conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM box_allocations a JOIN collection_boxes b ON b.id=a.box_id LEFT JOIN members m ON m.id=a.member_id LEFT JOIN organizations o ON o.id=a.organization_id ${where}`).get(...args)).c
  res.json({ total, rows: await db.prepare(`${AL_SELECT} ${where} ORDER BY a.id DESC LIMIT ? OFFSET ?`).all(...args, size, offset) })
})
r.post('/allocations', async (req, res) => {
  const b = req.body || {}, incharge = req.scope == null ? str(b.incharge) : req.scope
  if (!INCHARGES.includes(incharge)) return bad(res, 'Select a box incharge.')
  const source = b.source === 'Organization' ? 'Organization' : 'Member'
  if (!await db.prepare(`SELECT 1 FROM ${source === 'Member' ? 'members' : 'organizations'} WHERE id=?`).get(Number(b.donor_id))) return bad(res, 'Select a donor.')
  if (!isDate(b.opening_date) || b.opening_date < today()) return bad(res, 'Opening date must be today or later.')
  try {
    const out = await db.tx(async (t) => {
      let boxId
      if (b.box_mode === 'new') {
        const n = str(b.box_number)
        if (!BOX_RE.test(n)) throw Object.assign(new Error('Enter a 4-digit box number.'), { status: 400 })
        boxId = Number((await t.prepare("INSERT INTO collection_boxes (box_number,incharge,status,created_by) VALUES (?,?, 'Allocated', ?)").run(n, incharge, req.user.email)).lastInsertRowid)
      } else {
        const box = await t.prepare("SELECT id FROM collection_boxes WHERE id=? AND incharge=? AND status='Available' FOR UPDATE").get(Number(b.box_id), incharge)
        if (!box) throw Object.assign(new Error('Select an available box for this incharge.'), { status: 400 })
        boxId = box.id
        await t.prepare("UPDATE collection_boxes SET status='Allocated' WHERE id=?").run(boxId)
      }
      const info = await t.prepare('INSERT INTO box_allocations (box_id,member_id,organization_id,incharge,assigned_date,opening_date,created_by) VALUES (?,?,?,?,?,?,?)')
        .run(boxId, source === 'Member' ? Number(b.donor_id) : null, source === 'Organization' ? Number(b.donor_id) : null, incharge, today(), b.opening_date, req.user.email)
      return { id: Number(info.lastInsertRowid) }
    })
    res.status(201).json(out)
  } catch (e) {
    if (/UNIQUE/.test(e.message)) return bad(res, 'That box number already exists. Choose "Existing Box Number" instead.', 409)
    if (e.status) return bad(res, e.message, e.status)
    throw e
  }
})
const active = async (req, res) => {
  const n = idParam(req, res); if (n === null) return null
  const a = await db.prepare('SELECT * FROM box_allocations WHERE id=?').get(n)
  if (!a || (req.scope != null && a.incharge !== req.scope)) { bad(res, 'Not found', 404); return null }
  if (a.status !== 'Active') { bad(res, 'This allocation has already been returned.', 409); return null }
  return a
}
r.patch('/allocations/:id/reschedule', async (req, res) => {
  const a = await active(req, res); if (!a) return
  const reason = str(req.body?.reason), date = str(req.body?.date)
  if (!reason || reason.length > 200) return bad(res, 'Enter a reason for the reschedule (max 200 characters).')
  if (!isDate(date) || date < today()) return bad(res, 'Reschedule date must be today or later.')
  await db.tx(async (t) => {
    await t.prepare('INSERT INTO box_reschedules (allocation_id,old_date,new_date,reason,created_by) VALUES (?,?,?,?,?)').run(a.id, a.opening_date, date, reason, req.user.email)
    await t.prepare('UPDATE box_allocations SET opening_date=? WHERE id=?').run(date, a.id)
  })
  res.json({ ok: true })
})
r.patch('/allocations/:id/return', async (req, res) => {
  const a = await active(req, res); if (!a) return
  const reason = str(req.body?.reason)
  if (!RETURN_REASONS.includes(reason)) return bad(res, 'Select a reason for the return.')
  await db.tx(async (t) => {
    await t.prepare("UPDATE box_allocations SET status='Returned', return_reason=?, returned_date=? WHERE id=?").run(reason, today(), a.id)
    await t.prepare('UPDATE collection_boxes SET status=? WHERE id=?').run(reason === 'Damaged' ? 'Damaged' : 'Available', a.box_id) // damaged boxes cannot be re-allocated
  })
  res.json({ ok: true })
})

export default r
