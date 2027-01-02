import express, { Router } from 'express'
import path from 'node:path'
import { db, NOW } from './db.js'
import { getSettings } from './admin.js'
import { INCHARGES, REFERENCE_REQUIRED, ACCOUNTS, paymentTypes, layLeaders, layLeaderTitled } from './lookups.js'
import { str, bad, paging, like, orderBy, idParam, isDate, today, toPaise, asRupees, scoped, scopeIncharge, inScope, colFilters } from './util.js'
import { saveUpload, uploadExists, readUpload, FILE_RE, MIME } from './files.js'

const r = Router()

/* ---------- Uploads (scanned receipts) ---------- */
r.post('/uploads', express.raw({ type: '*/*', limit: '10mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, 'Choose a file to upload.')
  try {
    const name = decodeURIComponent(req.get('x-filename') || 'file')
    res.status(201).json({ file: await saveUpload(req.body, name, req.user.email), name })
  } catch (e) { bad(res, e.message, e.status || 500) }
})
r.get('/uploads/:file', async (req, res) => {
  const f = req.params.file
  const data = await readUpload(f)
  if (!data) return bad(res, 'Not found', 404)
  res.set({ 'Content-Type': MIME[path.extname(f).slice(1)], 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'" })
  res.send(data)
})

/* ---------- Donations ---------- */
const DON_FROM = `FROM donations d LEFT JOIN members m ON m.id=d.member_id LEFT JOIN families f ON f.id=m.family_id LEFT JOIN organizations o ON o.id=d.organization_id`
// The user shown on donations and deposits: the user's name, with the title when the name is the linked incharge's name (the incharge carries the Mr./Mrs.); the email when no name is saved.
const USER_D = `COALESCE((SELECT CASE WHEN u.incharge <> '' AND NULLIF(u.name, '') IS NOT NULL AND right(u.incharge, length(u.name) + 1) = ' ' || u.name THEN u.incharge ELSE NULLIF(u.name, '') END FROM users u WHERE u.email = d.created_by), d.created_by)`
const USER_P = `COALESCE((SELECT CASE WHEN u.incharge <> '' AND NULLIF(u.name, '') IS NOT NULL AND right(u.incharge, length(u.name) + 1) = ' ' || u.name THEN u.incharge ELSE NULLIF(u.name, '') END FROM users u WHERE u.email = dp.created_by), dp.created_by)`
const DON_COLS = `d.*, CONCAT_WS(' ', NULLIF(m.title, ''), COALESCE(m.name, o.name)) AS donor_name, ${USER_D} AS user_name, COALESCE(f.region, o.region) AS region, CASE WHEN d.member_id IS NOT NULL THEN 'Member' ELSE 'Organization' END AS source,
  (SELECT STRING_AGG(sp.name, ', ') FROM donation_lines l JOIN sub_programs sp ON sp.id=l.sub_program_id WHERE l.donation_id=d.id) AS sub_programs`
const DON_FILTERS = { receipt_number: 'd.receipt_number', donation_date: 'd.donation_date', donor_name: "CONCAT_WS(' ', NULLIF(m.title, ''), COALESCE(m.name, o.name))", sub_programs: '(SELECT STRING_AGG(sp.name, \', \') FROM donation_lines l JOIN sub_programs sp ON sp.id=l.sub_program_id WHERE l.donation_id=d.id)',
  collection_box: "CASE WHEN d.collection_box=1 THEN 'Yes' ELSE 'No' END", payment_type: 'd.payment_type', cheque_date: 'd.cheque_date', created_by: USER_D, amount: '(d.amount_paise / 100.0)', status: 'd.status',
  region: 'COALESCE(f.region, o.region)', notes: 'd.notes', incharge: 'd.incharge', lay_leader: 'd.lay_leader', reference_no: 'd.reference_no' }
const donOut = (x) => ({ ...x, amount: asRupees(x.amount_paise), collection_box: !!x.collection_box })

export async function parseDonation(b) {
  const source = b.source === 'Organization' ? 'Organization' : 'Member'
  const donorId = Number(b.donor_id)
  const donor = await db.prepare(`SELECT id FROM ${source === 'Member' ? 'members' : 'organizations'} WHERE id=?`).get(donorId)
  if (!donor) return { error: 'Select a donor.' }
  if (!isDate(b.donation_date) || b.donation_date > today()) return { error: 'Enter a valid donation date (not in the future).' }
  const [incharge, lay_leader = ''] = str(b.incharge).split('_LL_') // "Incharge" or "Incharge_LL_LayLeader"
  if (!INCHARGES.includes(incharge)) return { error: 'Select an incharge.' }
  if (lay_leader && !(await layLeaders(incharge)).includes(lay_leader)) return { error: 'Select a valid lay leader.' }
  const payment_type = str(b.payment_type)
  if (!paymentTypes().includes(payment_type)) return { error: 'Select a payment type.' }
  if (!Array.isArray(b.lines) || b.lines.length < 1 || b.lines.length > 20) return { error: 'Add at least one program allocation.' }
  const lines = [], seen = new Set()
  for (const l of b.lines) {
    const sp = await db.prepare('SELECT s.id FROM sub_programs s JOIN programs p ON p.id=s.program_id WHERE s.id=? AND s.active=1 AND p.active=1').get(Number(l?.sub_program_id))
    const amount = toPaise(l?.amount)
    if (!sp) return { error: 'Select a program and sub program for every allocation.' }
    if (amount === null) return { error: 'Every allocation needs an amount greater than zero.' }
    if (seen.has(sp.id)) return { error: 'The same sub program is allocated twice.' }
    seen.add(sp.id); lines.push({ sub_program_id: sp.id, amount })
  }
  const total = lines.reduce((s, l) => s + l.amount, 0)
  if (total > 1e11) return { error: 'Total amount is too large.' }
  const needRef = REFERENCE_REQUIRED.includes(payment_type)
  const reference_no = str(b.reference_no), cheque_date = str(b.cheque_date), scan_file = str(b.scan_file)
  if (reference_no.length > 50) return { error: 'Reference number is too long.' }
  if (needRef && !reference_no) return { error: `Enter the ${payment_type} number.` }
  if (needRef && (!isDate(cheque_date))) return { error: `Enter the ${payment_type} date.` }
  if (needRef && !scan_file) return { error: 'Upload the scanned copy of the receipt.' }
  if (scan_file && !(await uploadExists(scan_file))) return { error: 'The uploaded file was not found. Upload it again.' }
  const collection_box = b.collection_box ? 1 : 0, collection_box_no = str(b.collection_box_no)
  if (collection_box && (!collection_box_no || collection_box_no.length > 30)) return { error: 'Enter the collection box allocation number.' }
  const notes = str(b.notes)
  if (notes.length > 500) return { error: 'Notes are too long (max 500 characters).' }
  const receipt = str(b.receipt_number)
  if (!b.auto_receipt && !/^[A-Za-z0-9\-/]{1,30}$/.test(receipt)) return { error: 'Enter a receipt number (letters, digits, - or /).' }
  return { data: { source, donor_id: donor.id, donation_date: b.donation_date, incharge, lay_leader, payment_type, reference_no: needRef || reference_no ? reference_no : '', cheque_date: needRef ? cheque_date : '', scan_file, collection_box, collection_box_no: collection_box ? collection_box_no : '', notes, receipt: b.auto_receipt ? null : receipt, lines, total } }
}

// Next automatic receipt number: IRN00000001 for the first, then one more than the highest IRN number in use (not the row id, so deleted
// or failed rows never leave gaps). A lock keeps two saves at once apart.
async function nextReceipt(t) {
  await t.prepare('SELECT pg_advisory_xact_lock(?)').get(7103)
  const row = await t.prepare("SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_number FROM 4) AS BIGINT)), 0) + 1 AS n FROM donations WHERE receipt_number ~ '^IRN[0-9]{1,12}$'").get()
  return `IRN${String(row.n).padStart(8, '0')}`
}

// Caller must run this inside db.tx(); t is the transaction handle.
export async function insertDonation(t, d, user, status = 'Pending') {
  {
    const info = await t.prepare(`INSERT INTO donations (receipt_number,donation_date,member_id,organization_id,incharge,lay_leader,payment_type,reference_no,cheque_date,collection_box,collection_box_no,scan_file,notes,amount_paise,status,created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(d.receipt || `TMP${Date.now()}${Math.random()}`, d.donation_date, d.source === 'Member' ? d.donor_id : null, d.source === 'Organization' ? d.donor_id : null,
      d.incharge, d.lay_leader || '', d.payment_type, d.reference_no, d.cheque_date, d.collection_box, d.collection_box_no, d.scan_file, d.notes, d.total, status, user)
    const id = Number(info.lastInsertRowid)
    const ins = t.prepare('INSERT INTO donation_lines (donation_id,sub_program_id,amount_paise) VALUES (?,?,?)')
    for (const l of d.lines) await ins.run(id, l.sub_program_id, l.amount)
    const receipt = d.receipt || await nextReceipt(t)
    if (!d.receipt) await t.prepare('UPDATE donations SET receipt_number=? WHERE id=?').run(receipt, id)
    return { id, receipt }
  }
}
const dup = (res, e) => (/UNIQUE/.test(e.message) ? bad(res, 'That receipt number already exists.', 409) : (() => { throw e })())

r.get('/donations/available', async (req, res) => {
  const conds = ["d.status='Approved'", "d.id NOT IN (SELECT i.donation_id FROM deposit_items i JOIN deposits dp ON dp.id=i.deposit_id WHERE dp.status IN ('Pending','Approved'))"], args = []
  if (paymentTypes().includes(req.query.payment_type)) { conds.push('d.payment_type=?'); args.push(req.query.payment_type) }
  if (str(req.query.user)) { conds.push('d.created_by=?'); args.push(str(req.query.user)) }
  const q = like({ q: 'd.receipt_number' }, { q: req.query.q })
  if (q) { conds.push(q.sql); args.push(q.arg) }
  scoped(req, 'd.incharge', conds, args)
  const rows = await db.prepare(`SELECT ${DON_COLS} ${DON_FROM} WHERE ${conds.join(' AND ')} ORDER BY d.donation_date DESC, d.id DESC LIMIT 200`).all(...args)
  res.json(rows.map(donOut))
})
r.get('/donations', async (req, res) => {
  const { size, offset } = paging(req.query)
  const conds = [], args = []
  const w = like({ receipt: 'd.receipt_number', donor: 'm.name', organization: 'o.name' }, req.query)
  if (w) { conds.push(w.sql); args.push(w.arg) }
  colFilters(DON_FILTERS, req.query, conds, args)
  if (isDate(req.query.from)) { conds.push('d.donation_date >= ?'); args.push(req.query.from) }
  if (isDate(req.query.to)) { conds.push('d.donation_date <= ?'); args.push(req.query.to) }
  if (['Pending', 'Approved', 'Rejected', 'Disabled'].includes(req.query.status)) { conds.push('d.status = ?'); args.push(req.query.status) }
  if (str(req.query.user)) { conds.push('d.created_by = ?'); args.push(str(req.query.user)) }
  scoped(req, 'd.incharge', conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c ${DON_FROM} ${where}`).get(...args)).c
  const sortBy = orderBy(req.query, { receipt_number: 'd.receipt_number', donation_date: 'd.donation_date', donor_name: "lower(CONCAT_WS(' ', NULLIF(m.title, ''), COALESCE(m.name, o.name)))", sub_programs: 'sub_programs', collection_box: 'd.collection_box', payment_type: 'lower(d.payment_type)', cheque_date: 'd.cheque_date', created_by: `lower(${USER_D})`, amount: 'd.amount_paise', status: 'd.status', region: 'lower(COALESCE(f.region, o.region))', notes: 'lower(d.notes)' }, 'd.id ASC', 'd.id ASC')
  res.json({ total, rows: (await db.prepare(`SELECT ${DON_COLS} ${DON_FROM} ${where} ORDER BY ${sortBy} LIMIT ? OFFSET ?`).all(...args, size, offset)).map(donOut) })
})
r.get('/donations/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const d = await db.prepare(`SELECT ${DON_COLS} ${DON_FROM} WHERE d.id=?`).get(n)
  if (!d || (req.scope != null && d.incharge !== req.scope)) return bad(res, 'Not found', 404)
  const lines = (await db.prepare(`SELECT l.sub_program_id, l.amount_paise, s.name AS sub_program, s.program_id, p.name AS program FROM donation_lines l JOIN sub_programs s ON s.id=l.sub_program_id JOIN programs p ON p.id=s.program_id WHERE l.donation_id=? ORDER BY l.id`).all(n))
    .map((l) => ({ ...l, amount: asRupees(l.amount_paise) }))
  const u = await db.prepare('SELECT name, incharge FROM users WHERE email=?').get(d.created_by)
  // the incharge's name carries a title (Mr./Mrs.); use it when the user's own name is that incharge without the title
  const titled = u?.incharge && u?.name && u.incharge !== u.name && u.incharge.endsWith(` ${u.name}`) ? u.incharge : ''
  const received_by = (d.lay_leader && await layLeaderTitled(d.incharge, d.lay_leader)) || titled || u?.name || String(d.created_by || '').split('@')[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
  const st = await getSettings()
  const donor_contact = d.member_id ? (await db.prepare('SELECT contact FROM members WHERE id=?').get(d.member_id))?.contact : (await db.prepare('SELECT contact FROM organizations WHERE id=?').get(d.organization_id))?.contact
  res.json({ ...donOut(d), donor_contact: donor_contact || '', settings: { address: st.receipt_address, phones: st.receipt_phones, email: st.receipt_email, website: st.receipt_website, reg_no: st.receipt_reg_no }, received_by, received_from: d.donor_name, donor_id: d.member_id ?? d.organization_id, lines, deposited: !!await db.prepare(`SELECT 1 WHERE ? IN (SELECT i.donation_id FROM deposit_items i JOIN deposits dp ON dp.id=i.deposit_id WHERE dp.status IN ('Pending','Approved'))`).get(n) })
})
r.post('/donations', async (req, res) => {
  const { data, error } = await parseDonation(req.body || {}); if (error) return bad(res, error)
  if (!scopeIncharge(req, res, data)) return
  if (data.lay_leader && !(await layLeaders(data.incharge)).includes(data.lay_leader)) return bad(res, 'Select a valid lay leader.')
  if (!await inScope(db, req, data.source === 'Member' ? 'members' : 'organizations', data.donor_id)) return bad(res, 'Select a donor.')
  try { res.status(201).json(await db.tx((t) => insertDonation(t, data, req.user.email))) } catch (e) { dup(res, e) }
})
r.put('/donations/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const cur = await db.prepare('SELECT status, receipt_number, incharge FROM donations WHERE id=?').get(n)
  if (!cur || (req.scope != null && cur.incharge !== req.scope)) return bad(res, 'Not found', 404)
  if (cur.status !== 'Pending') return bad(res, 'Only pending donations can be edited.', 409)
  const { data: d, error } = await parseDonation(req.body || {}); if (error) return bad(res, error)
  if (!scopeIncharge(req, res, d)) return
  if (d.lay_leader && !(await layLeaders(d.incharge)).includes(d.lay_leader)) return bad(res, 'Select a valid lay leader.')
  if (!await inScope(db, req, d.source === 'Member' ? 'members' : 'organizations', d.donor_id)) return bad(res, 'Select a donor.')
  try {
    await db.tx(async (t) => {
      await t.prepare(`UPDATE donations SET receipt_number=?,donation_date=?,member_id=?,organization_id=?,incharge=?,lay_leader=?,payment_type=?,reference_no=?,cheque_date=?,collection_box=?,collection_box_no=?,scan_file=?,notes=?,amount_paise=? WHERE id=?`)
        .run(d.receipt || cur.receipt_number, d.donation_date, d.source === 'Member' ? d.donor_id : null, d.source === 'Organization' ? d.donor_id : null, d.incharge, d.lay_leader || '', d.payment_type, d.reference_no, d.cheque_date, d.collection_box, d.collection_box_no, d.scan_file, d.notes, d.total, n)
      await t.prepare('DELETE FROM donation_lines WHERE donation_id=?').run(n)
      const ins = t.prepare('INSERT INTO donation_lines (donation_id,sub_program_id,amount_paise) VALUES (?,?,?)')
      for (const l of d.lines) await ins.run(n, l.sub_program_id, l.amount)
    })
    res.json({ ok: true })
  } catch (e) { dup(res, e) }
})
r.patch('/donations/:id/approve', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  // A disabled receipt can be approved again.
  const i = await db.prepare(`UPDATE donations SET status='Approved', approved_by=?, approved_at=${NOW} WHERE id=? AND status IN ('Pending','Disabled')`).run(req.user.email, n)
  i.changes ? res.json({ ok: true }) : bad(res, 'Only pending or disabled donations can be approved.', 409)
})
// The incharge (or the founder) changes the lay leader of a donation, from the incharge's own lay leaders. Nothing else on the donation changes.
r.patch('/donations/:id/lay-leader', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const d = await db.prepare('SELECT incharge FROM donations WHERE id=?').get(n)
  if (!d || (req.scope != null && d.incharge !== req.scope)) return bad(res, 'Not found', 404)
  const lay = str(req.body?.lay_leader)
  if (lay && !(await layLeaders(d.incharge)).includes(lay)) return bad(res, 'Select a valid lay leader.')
  await db.prepare('UPDATE donations SET lay_leader=? WHERE id=?').run(lay, n)
  res.json({ ok: true })
})
r.patch('/donations/:id/reject', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const i = await db.prepare("UPDATE donations SET status='Rejected' WHERE id=? AND status='Pending'").run(n)
  i.changes ? res.json({ ok: true }) : bad(res, 'Only pending donations can be rejected.', 409)
})
r.patch('/donations/:id/disable', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  if (await db.prepare(`SELECT 1 WHERE ? IN (SELECT i.donation_id FROM deposit_items i JOIN deposits dp ON dp.id=i.deposit_id WHERE dp.status IN ('Pending','Approved'))`).get(n)) return bad(res, 'This receipt is part of a deposit. Delete or disable the deposit first.', 409)
  const i = await db.prepare("UPDATE donations SET status='Disabled' WHERE id=? AND status='Approved'").run(n)
  i.changes ? res.json({ ok: true }) : bad(res, 'Only approved donations can be disabled.', 409)
})
r.delete('/donations/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const i = await db.prepare("DELETE FROM donations WHERE id=? AND status='Pending'").run(n)
  i.changes ? res.json({ ok: true }) : bad(res, 'Only pending donations can be deleted.', 409)
})

/* ---------- Deposits ---------- */
const DEP_COLS = `dp.*, ${USER_P} AS user_name`
const depOut = (x) => ({ ...x, amount: asRupees(x.amount_paise), user: x.user_name || x.created_by })
// A scoped login sees only the deposits made up entirely of its own incharge's receipts (admins see all; '' = no incharge linked, sees none).
const depScope = (req, conds, args) => {
  if (req.scope == null) return
  if (!req.scope) return void conds.push('1=0')
  conds.push('EXISTS (SELECT 1 FROM deposit_items i WHERE i.deposit_id=dp.id)')
  conds.push('NOT EXISTS (SELECT 1 FROM deposit_items i JOIN donations dd ON dd.id=i.donation_id WHERE i.deposit_id=dp.id AND dd.incharge<>?)'); args.push(req.scope)
}
r.get('/deposits', async (req, res) => {
  const { size, offset } = paging(req.query)
  const conds = [], args = []
  const amt = Number(req.query.q)
  if (req.query.field === 'amount' && str(req.query.q)) { conds.push('dp.amount_paise = ?'); args.push(Math.round(amt * 100) || -1) }
  else { const w = like({ number: 'dp.deposit_number', bank: 'dp.bank' }, req.query); if (w) { conds.push(w.sql); args.push(w.arg) } }
  colFilters({ deposit_number: 'dp.deposit_number', deposit_date: 'dp.deposit_date', reference: 'dp.reference', account_name: 'dp.account_name', bank: 'dp.bank', payment_type: 'dp.payment_type', user: USER_P, amount: '(dp.amount_paise / 100.0)', status: 'dp.status', description: 'dp.description' }, req.query, conds, args)
  if (isDate(req.query.from)) { conds.push('dp.deposit_date >= ?'); args.push(req.query.from) }
  if (isDate(req.query.to)) { conds.push('dp.deposit_date <= ?'); args.push(req.query.to) }
  if (['Pending', 'Approved', 'Rejected', 'Disabled'].includes(req.query.status)) { conds.push('dp.status = ?'); args.push(req.query.status) }
  if (str(req.query.user)) { conds.push('dp.created_by = ?'); args.push(str(req.query.user)) }
  depScope(req, conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM deposits dp ${where}`).get(...args)).c
  res.json({ total, rows: (await db.prepare(`SELECT ${DEP_COLS} FROM deposits dp ${where} ORDER BY dp.id ASC LIMIT ? OFFSET ?`).all(...args, size, offset)).map(depOut) })
})
r.get('/deposits/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const dc = ['dp.id=?'], da = [n]; depScope(req, dc, da)
  const d = await db.prepare(`SELECT ${DEP_COLS} FROM deposits dp WHERE ${dc.join(' AND ')}`).get(...da)
  if (!d) return bad(res, 'Not found', 404)
  const items = (await db.prepare(`SELECT ${DON_COLS} ${DON_FROM} JOIN deposit_items i ON i.donation_id=d.id WHERE i.deposit_id=? ORDER BY d.id`).all(n)).map(donOut)
  res.json({ ...depOut(d), items })
})
r.post('/deposits', async (req, res) => {
  const b = req.body || {}
  const ids = Array.isArray(b.donation_ids) ? [...new Set(b.donation_ids.map(Number))] : []
  const account = ACCOUNTS.find((a) => a.name === str(b.account_name))
  const reference = str(b.reference), description = str(b.description), scan = str(b.scan_file)
  if (!ids.length || ids.length > 500 || ids.some((i) => !Number.isInteger(i) || i < 1)) return bad(res, 'Select at least one donation.')
  if (!account) return bad(res, 'Select an account.')
  if (!paymentTypes().includes(b.payment_type)) return bad(res, 'Select a payment type.')
  if (!reference || reference.length > 50) return bad(res, 'Enter a deposit reference.')
  if (!isDate(b.deposit_date) || b.deposit_date > today()) return bad(res, 'Enter a valid deposit date (not in the future).')
  if (description.length > 500) return bad(res, 'Description is too long.')
  if (scan && !(await uploadExists(scan))) return bad(res, 'The uploaded file was not found. Upload it again.')
  try {
    const out = await db.tx(async (t) => {
      await t.prepare('SELECT pg_advisory_xact_lock(?)').get(7104)
      const marks = ids.map(() => '?').join(',')
      if (await t.prepare(`SELECT 1 FROM deposit_items i JOIN deposits dp ON dp.id=i.deposit_id WHERE dp.status IN ('Pending','Approved') AND i.donation_id IN (${marks})`).get(...ids)) throw Object.assign(new Error('A selected donation is already in a deposit.'), { status: 409 })
      const rows = await t.prepare(`SELECT id, status, payment_type, amount_paise FROM donations WHERE id IN (${marks})`).all(...ids)
      if (rows.length !== ids.length) throw Object.assign(new Error('A selected donation no longer exists.'), { status: 409 })
      if (rows.some((x) => x.status !== 'Approved')) throw Object.assign(new Error('Only approved donations can be deposited.'), { status: 409 })
      if (rows.some((x) => x.payment_type !== b.payment_type)) throw Object.assign(new Error('All selected donations must use the chosen payment type.'), { status: 400 })
      const total = rows.reduce((s, x) => s + x.amount_paise, 0)
      const info = await t.prepare('INSERT INTO deposits (deposit_number,deposit_date,reference,account_name,bank,payment_type,description,scan_file,amount_paise,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(`TMP${Date.now()}${Math.random()}`, b.deposit_date, reference, account.name, account.bank, b.payment_type, description, scan, total, req.user.email)
      const id = Number(info.lastInsertRowid)
      const ins = t.prepare('INSERT INTO deposit_items (deposit_id, donation_id) VALUES (?,?)')
      for (const i of ids) await ins.run(id, i) // UNIQUE(donation_id) rejects double deposits
      const number = `IDN${40000 + id}`
      await t.prepare('UPDATE deposits SET deposit_number=? WHERE id=?').run(number, id)
      return { id, deposit_number: number, amount: asRupees(total) }
    })
    res.status(201).json(out)
  } catch (e) {
    if (/UNIQUE/.test(e.message)) return bad(res, 'A selected donation is already part of another deposit.', 409)
    if (e.status) return bad(res, e.message, e.status)
    throw e
  }
})
r.patch('/deposits/:id/approve', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  // A disabled deposit can be approved again, unless one of its donations has been put in another deposit meanwhile.
  const clash = await db.prepare(`SELECT 1 FROM deposit_items i JOIN deposits dp ON dp.id=i.deposit_id WHERE dp.id<>? AND dp.status IN ('Pending','Approved') AND i.donation_id IN (SELECT donation_id FROM deposit_items WHERE deposit_id=?)`).get(n, n)
  if (clash) return bad(res, 'A donation of this deposit is already in another deposit.', 409)
  const i = await db.prepare(`UPDATE deposits SET status='Approved', approved_by=?, approved_at=${NOW} WHERE id=? AND status IN ('Pending','Disabled')`).run(req.user.email, n)
  i.changes ? res.json({ ok: true }) : bad(res, 'Only pending or disabled deposits can be approved.', 409)
})
r.patch('/deposits/:id/reject', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const i = await db.prepare("UPDATE deposits SET status='Rejected' WHERE id=? AND status='Pending'").run(n) // its donations become available for deposit again
  i.changes ? res.json({ ok: true }) : bad(res, 'Only pending deposits can be rejected.', 409)
})
r.patch('/deposits/:id/disable', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const i = await db.prepare("UPDATE deposits SET status='Disabled' WHERE id=? AND status='Approved'").run(n) // no longer counts as deposited; its donations become available again
  i.changes ? res.json({ ok: true }) : bad(res, 'Only approved deposits can be disabled.', 409)
})
r.delete('/deposits/:id', async (req, res) => {
  const n = idParam(req, res); if (n === null) return
  const i = await db.prepare("DELETE FROM deposits WHERE id=? AND status='Pending'").run(n) // items cascade; donations become available again
  i.changes ? res.json({ ok: true }) : bad(res, 'Only pending deposits can be deleted.', 409)
})

export default r
