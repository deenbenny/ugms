import { Router } from 'express'
import { db } from './db.js'
import { loadNames } from './lookups.js'
import { str, bad, paging, like, idParam } from './util.js'

const r = Router()
// group -> tabs. editable: add/edit/delete allowed. lockName: the name is referenced by other records, so only the description can change.
export const GROUPS = {
  donor: { title: 'Donor', tabs: [
    ['donor_title', 'Donor Title', true], ['donor_source', 'Donor Source', true], ['donor_type', 'Donor Type', true, true], ['relationship', 'Relationship', true],
    ['education', 'Education', true], ['magazine', 'Magazine', true, true], ['donor_nationality', 'Donor Nationality', true, true], ['denomination', 'Denomination', true]] },
  receipt: { title: 'Receipt', tabs: [['payment_type', 'Payment Type', true, true]] },
  task: { title: 'Task', tabs: [['activity_status', 'Activity Status', true, true], ['recurring_type', 'Recurring Type', true, true]] },
  general: { title: 'Organization', tabs: [
    ['organization', 'Organization', false], ['designation', 'Designation', true], ['contact_type', 'Contact Type', true], ['membership_status', 'Membership Status', true, true],
    ['region', 'Region', true, true], ['country', 'Country', true], ['state', 'State', true]] },
}
const KINDS = Object.fromEntries(Object.values(GROUPS).flatMap((g) => g.tabs.map(([kind, label, editable, lockName]) => [kind, { label, editable, lockName: !!lockName }])))
delete KINDS.organization

r.get('/master/groups', async (req, res) => res.json(Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, { title: g.title, tabs: g.tabs.map(([kind, label, editable, lockName]) => ({ kind, label, editable, lockName: !!lockName })) }]))))

const ORG_FIELDS = ['name', 'website', 'phone1', 'phone2', 'email1', 'email2', 'denomination', 'nationality', 'address1', 'address2', 'address3', 'city', 'country', 'state', 'pin_code', 'description']
r.get('/master/organization', async (req, res) => res.json(await db.prepare('SELECT * FROM organization_settings WHERE id=1').get()))
r.put('/master/organization', async (req, res) => {
  const v = Object.fromEntries(ORG_FIELDS.map((f) => [f, str(req.body?.[f])]))
  if (!v.name || v.name.length > 120) return bad(res, 'Organization name is required (max 120 characters).')
  if (ORG_FIELDS.some((f) => v[f].length > 200)) return bad(res, 'A value is too long (max 200 characters).')
  if (v.pin_code && !/^[A-Za-z0-9 -]{3,10}$/.test(v.pin_code)) return bad(res, 'Enter a valid PIN code.')
  for (const f of ['email1', 'email2']) if (v[f] && !/^\S+@\S+\.\S+$/.test(v[f])) return bad(res, 'Enter a valid email address.')
  await db.prepare(`UPDATE organization_settings SET ${ORG_FIELDS.map((f) => `${f}=?`).join(',')} WHERE id=1`).run(...ORG_FIELDS.map((f) => v[f]))
  res.json({ ok: true })
})

const kindOf = (req, res, write) => {
  const k = KINDS[req.params.kind]
  if (!k) { bad(res, 'Unknown list', 404); return null }
  if (write && !k.editable) { bad(res, 'This list is read-only.', 403); return null }
  return { kind: req.params.kind, ...k }
}
r.get('/master/:kind', async (req, res) => {
  const k = kindOf(req, res); if (!k) return
  const { size, offset } = paging(req.query)
  const w = like({ name: 'name' }, req.query)
  const where = `WHERE kind=? AND active=1${w ? ` AND ${w.sql}` : ''}`, args = [k.kind, ...(w ? [w.arg] : [])]
  const total = (await db.prepare(`SELECT COUNT(*) c FROM master_items ${where}`).get(...args)).c
  res.json({ total, editable: k.editable, lockName: k.lockName, rows: await db.prepare(`SELECT id, name, description FROM master_items ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, size, offset) })
})
const fields = (b) => ({ name: str(b?.name), description: str(b?.description) })
const check = ({ name, description }) => (!name || name.length > 80 ? 'Name is required (max 80 characters).' : description.length > 200 ? 'Description is too long (max 200 characters).' : '')
r.post('/master/:kind', async (req, res) => {
  const k = kindOf(req, res, true); if (!k) return
  const f = fields(req.body), err = check(f); if (err) return bad(res, err)
  const old = await db.prepare('SELECT id, active FROM master_items WHERE kind=? AND lower(name)=lower(?)').get(k.kind, f.name)
  if (old?.active) return bad(res, 'That entry already exists.', 409)
  if (old) { await db.prepare('UPDATE master_items SET active=1, description=? WHERE id=?').run(f.description, old.id); await loadNames(); return res.status(201).json({ id: old.id }) } // re-adding a deleted entry restores it
  const id = Number((await db.prepare('INSERT INTO master_items (kind,name,description) VALUES (?,?,?)').run(k.kind, f.name, f.description)).lastInsertRowid)
  await loadNames()
  res.status(201).json({ id })
})
r.put('/master/:kind/:id', async (req, res) => {
  const k = kindOf(req, res, true); if (!k) return
  const n = idParam(req, res); if (n === null) return
  const f = fields(req.body), err = check(f); if (err) return bad(res, err)
  const cur = await db.prepare('SELECT name FROM master_items WHERE id=? AND kind=? AND active=1').get(n, k.kind)
  if (!cur) return bad(res, 'Not found', 404)
  if (k.lockName && f.name.toLowerCase() !== cur.name.toLowerCase()) return bad(res, 'This name is used by other records and cannot be renamed. Add a new entry instead.', 409)
  try { await db.prepare('UPDATE master_items SET name=?, description=? WHERE id=?').run(k.lockName ? cur.name : f.name, f.description, n); await loadNames(); res.json({ ok: true }) }
  catch (e) { if (/UNIQUE/.test(e.message)) return bad(res, 'That entry already exists.', 409); throw e }
})
r.delete('/master/:kind/:id', async (req, res) => {
  const k = kindOf(req, res, true); if (!k) return
  const n = idParam(req, res); if (n === null) return
  const done = (await db.prepare('UPDATE master_items SET active=0 WHERE id=? AND kind=?').run(n, k.kind)).changes
  await loadNames()
  done ? res.json({ ok: true }) : bad(res, 'Not found', 404) // soft delete keeps old records valid
})

export default r
