import { Router } from 'express'
import { db } from './db.js'
import { INCHARGES, FISCAL_YEARS } from './lookups.js'
import { str, bad, paging, like, idParam, toPaise, asRupees, colFilters } from './util.js'

const r = Router()
const dupMsg = 'That record already exists.'
const run = async (res, fn) => { try { return await fn() } catch (e) { if (/UNIQUE/.test(e.message)) return bad(res, dupMsg, 409); throw e } }

/* ---------- Programs ---------- */
function parseProgram(b) {
  const name = str(b.name), description = str(b.description), incharge = str(b.incharge)
  if (!name || name.length > 120) return { error: 'Program name is required (max 120 characters).' }
  if (!INCHARGES.includes(incharge)) return { error: 'Select an incharge.' }
  if (description.length > 500) return { error: 'Description is too long (max 500 characters).' }
  return { data: { name, description, incharge } }
}
r.get('/programs/options', async (req, res) => res.json(await db.prepare('SELECT id, name FROM programs WHERE active=1 ORDER BY name').all()))
r.get('/programs', async (req, res) => {
  const { size, offset } = paging(req.query)
  const w = like({ name: 'name', description: 'description', incharge: 'incharge' }, req.query)
  const conds = w ? [w.sql] : [], args = w ? [w.arg] : []
  colFilters({ name: 'name', description: 'description', incharge: 'incharge', status: "CASE WHEN active=1 THEN 'Active' ELSE 'Deleted' END" }, req.query, conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM programs ${where}`).get(...args)).c
  res.json({ total, rows: await db.prepare(`SELECT * FROM programs ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, size, offset) })
})
r.post('/programs', async (req, res) => {
  const { data, error } = parseProgram(req.body || {}); if (error) return bad(res, error)
  await run(res, async () => res.status(201).json({ id: Number((await db.prepare('INSERT INTO programs (name,description,incharge) VALUES (?,?,?)').run(data.name, data.description, data.incharge)).lastInsertRowid) }))
})
r.put('/programs/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const { data, error } = parseProgram(req.body || {}); if (error) return bad(res, error)
  await run(res, async () => {
    const i = await db.prepare('UPDATE programs SET name=?,description=?,incharge=? WHERE id=?').run(data.name, data.description, data.incharge, n)
    i.changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
  })
})
const setActive = (table, active) => async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  ;(await db.prepare(`UPDATE ${table} SET active=? WHERE id=?`).run(active, n)).changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
}
r.delete('/programs/:id', setActive('programs', 0))
r.patch('/programs/:id/restore', setActive('programs', 1))

/* ---------- Sub-programs ---------- */
const SP_SELECT = 'SELECT s.*, p.name AS program_name, p.active AS program_active FROM sub_programs s JOIN programs p ON p.id = s.program_id'
const spOut = (x) => ({ ...x, budget_amount: asRupees(x.budget_paise) })
async function parseSub(b) {
  const name = str(b.name), description = str(b.description), incharge = str(b.incharge), fy = str(b.fiscal_year)
  const program = await db.prepare('SELECT id FROM programs WHERE id=? AND active=1').get(Number(b.program_id))
  const budget = toPaise(b.budget_amount)
  if (!name || name.length > 120) return { error: 'Sub program name is required (max 120 characters).' }
  if (!program) return { error: 'Select a program.' }
  if (!FISCAL_YEARS.includes(fy)) return { error: 'Select a fiscal year.' }
  if (budget === null) return { error: 'Enter a budget amount greater than zero.' }
  if (!INCHARGES.includes(incharge)) return { error: 'Select an incharge.' }
  if (description.length > 500) return { error: 'Description is too long (max 500 characters).' }
  return { data: { name, description, incharge, fiscal_year: fy, program_id: program.id, budget } }
}
r.get('/sub-programs/options', async (req, res) => {
  const pid = Number(req.query.program_id)
  const rows = await db.prepare('SELECT s.id, s.name, s.program_id, s.fiscal_year FROM sub_programs s JOIN programs p ON p.id=s.program_id WHERE s.active=1 AND p.active=1 ORDER BY s.name').all()
  res.json(Number.isInteger(pid) && pid > 0 ? rows.filter((x) => x.program_id === pid) : rows)
})
r.get('/sub-programs', async (req, res) => {
  const { size, offset } = paging(req.query)
  const conds = [], args = []
  const w = like({ name: 's.name', description: 's.description', incharge: 's.incharge' }, req.query)
  if (w) { conds.push(w.sql); args.push(w.arg) }
  colFilters({ name: 's.name', description: 's.description', incharge: 's.incharge', program_name: 'p.name', fiscal_year: 's.fiscal_year', budget_amount: '(s.budget_paise / 100.0)', status: "CASE WHEN s.active=1 THEN 'Active' ELSE 'Deleted' END" }, req.query, conds, args)
  if (Number(req.query.program_id) > 0) { conds.push('s.program_id = ?'); args.push(Number(req.query.program_id)) }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM sub_programs s JOIN programs p ON p.id = s.program_id ${where}`).get(...args)).c
  res.json({ total, rows: (await db.prepare(`${SP_SELECT} ${where} ORDER BY s.id DESC LIMIT ? OFFSET ?`).all(...args, size, offset)).map(spOut) })
})
r.post('/sub-programs', async (req, res) => {
  const { data: d, error } = await parseSub(req.body || {}); if (error) return bad(res, error)
  await run(res, async () => res.status(201).json({ id: Number((await db.prepare('INSERT INTO sub_programs (program_id,name,description,incharge,fiscal_year,budget_paise) VALUES (?,?,?,?,?,?)').run(d.program_id, d.name, d.description, d.incharge, d.fiscal_year, d.budget)).lastInsertRowid) }))
})
r.put('/sub-programs/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const { data: d, error } = await parseSub(req.body || {}); if (error) return bad(res, error)
  await run(res, async () => {
    const i = await db.prepare('UPDATE sub_programs SET program_id=?,name=?,description=?,incharge=?,fiscal_year=?,budget_paise=? WHERE id=?').run(d.program_id, d.name, d.description, d.incharge, d.fiscal_year, d.budget, n)
    i.changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
  })
})
r.delete('/sub-programs/:id', setActive('sub_programs', 0))
r.patch('/sub-programs/:id/restore', setActive('sub_programs', 1))

export default r
