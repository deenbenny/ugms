import { Router } from 'express'
import { db } from './db.js'
import { INCHARGES, regions, donorTypes, paymentTypes, magazines, GENDERS } from './lookups.js'
import { str, bad, isDate, asRupees } from './util.js'

const r = Router()
const CAP = 5000
const DONOR = 'COALESCE(m.name, o.name)'
const DNUM = 'COALESCE(m.donor_number, o.donor_number)'
const REGION = 'COALESCE(f.region, o.region)'
const JOIN_D = 'LEFT JOIN members m ON m.id=d.member_id LEFT JOIN families f ON f.id=m.family_id LEFT JOIN organizations o ON o.id=d.organization_id'
const money = (k, label) => ({ key: k, label, money: true })
const col = (key, label) => ({ key, label })

// Collects filters with whitelisted values; returns null (after replying) if invalid.
const range = (req, res, required = true) => {
  const from = str(req.query.from), to = str(req.query.to)
  if (required && (!isDate(from) || !isDate(to))) { bad(res, 'Select a valid start and end date.'); return null }
  if ((from && !isDate(from)) || (to && !isDate(to))) { bad(res, 'Select a valid date.'); return null }
  if (from && to && from > to) { bad(res, 'Start date must not be after the end date.'); return null }
  return { from, to }
}
const pick = (v, list) => (list.includes(str(v)) ? str(v) : '')

const send = (res, { summary = [], columns, rows, total }) => {
  const money_keys = columns.filter((c) => c.money).map((c) => c.key)
  const out = rows.slice(0, CAP).map((row) => { const o = { ...row }; for (const k of money_keys) o[k] = asRupees(o[k] || 0); return o })
  res.json({ summary, columns, rows: out, truncated: rows.length > CAP, total: total ?? rows.length })
}
const q = (sql, args) => db.all(sql, ...args, CAP + 1)
const amt = (rows, key = 'amount') => rows.reduce((s, x) => s + (x[key] || 0), 0)
const card = (label, value, isMoney) => ({ label, value: isMoney ? asRupees(value) : value, money: !!isMoney })

// A scoped login always reports on its own incharge only (the incharge filter is forced, whatever the request says).
r.use('/reports', (req, res, next) => {
  if (req.scope == null) return next()
  if (!INCHARGES.includes(req.scope)) return res.status(403).json({ error: 'Your login is not linked to an incharge. Ask an admin to link it.' })
  if (req.path === '/deposit') return res.status(403).json({ error: 'Only admins can view the deposit report.' }) // covers every incharge's money
  req.query.incharge = req.scope
  next()
})

r.get('/reports/options', async (req, res) => res.json({
  incharges: req.scope == null ? INCHARGES : INCHARGES.filter((i) => i === req.scope), regions: regions(), donor_types: donorTypes(), payment_types: paymentTypes(), magazines: magazines(), genders: GENDERS,
  programs: await db.prepare('SELECT id, name FROM programs WHERE active=1 ORDER BY name').all(),
}))

/* Donor report: tab=member|organization */
r.get('/reports/donor', async (req, res) => {
  const rg = range(req, res, false); if (!rg) return
  const tab = req.query.tab === 'organization' ? 'organization' : 'member'
  const c = [], a = []
  const eq = (sql, v) => { if (v) { c.push(sql); a.push(v) } }
  if (rg.from) { c.push('x.membership_date >= ?'); a.push(rg.from) }
  if (rg.to) { c.push('x.membership_date <= ?'); a.push(rg.to) }
  eq('x.incharge=?', pick(req.query.incharge, INCHARGES))
  let sql, columns
  if (tab === 'member') {
    eq('f.region=?', pick(req.query.region, regions()))
    eq('x.donor_type=?', pick(req.query.donor_type, donorTypes()))
    eq('x.gender=?', pick(req.query.gender, GENDERS))
    eq('x.magazine=?', pick(req.query.magazine, magazines()))
    const amin = Number(req.query.age_min), amax = Number(req.query.age_max)
    if (Number.isFinite(amin) && req.query.age_min !== '' && amin >= 0) { c.push("CASE WHEN x.dob <> '' THEN (current_date - x.dob::date) / 365.25 END >= ?"); a.push(amin) }
    if (Number.isFinite(amax) && req.query.age_max !== '' && amax >= 0) { c.push("CASE WHEN x.dob <> '' THEN (current_date - x.dob::date) / 365.25 END <= ?"); a.push(amax) }
    sql = `SELECT x.donor_number, x.name, f.name AS family, f.region, x.donor_type, x.gender, x.magazine, x.dob, x.contact, x.incharge, x.membership_date
      FROM members x JOIN families f ON f.id=x.family_id ${c.length ? `WHERE ${c.join(' AND ')}` : ''} ORDER BY x.id DESC LIMIT ?`
    columns = [col('donor_number', 'Donor No'), col('name', 'Name'), col('family', 'Family'), col('region', 'Region'), col('donor_type', 'Donor Type'), col('gender', 'Gender'), col('magazine', 'Magazine'), col('dob', 'Date of Birth'), col('contact', 'Contact'), col('incharge', 'Incharge'), col('membership_date', 'Member Since')]
  } else {
    eq('x.region=?', pick(req.query.region, regions()))
    eq('x.donor_type=?', pick(req.query.donor_type, donorTypes()))
    sql = `SELECT x.donor_number, x.name, x.region, x.donor_type, x.contact, x.email, x.city, x.incharge, x.membership_date FROM organizations x ${c.length ? `WHERE ${c.join(' AND ')}` : ''} ORDER BY x.id DESC LIMIT ?`
    columns = [col('donor_number', 'Donor No'), col('name', 'Name'), col('region', 'Region'), col('donor_type', 'Donor Type'), col('contact', 'Contact'), col('email', 'Email'), col('city', 'City'), col('incharge', 'Incharge'), col('membership_date', 'Member Since')]
  }
  const rows = await q(sql, a)
  send(res, { summary: [card('Total Donors', rows.length)], columns, rows })
})

/* Birthday & wedding: tab=birthday|wedding; day range compared by month-day, wrapping over new year */
r.get('/reports/birthday', async (req, res) => {
  const rg = range(req, res); if (!rg) return
  const field = req.query.tab === 'wedding' ? 'wedding_date' : 'dob'
  const md = (s) => s.slice(5)
  const [f, t] = [md(rg.from), md(rg.to)]
  const cond = f <= t ? "substr(m.%F,6,5) BETWEEN ? AND ?" : "(substr(m.%F,6,5) >= ? OR substr(m.%F,6,5) <= ?)"
  const rows = await q(`SELECT m.donor_number, m.name, fa.name AS family, m.contact, m.incharge, m.${field} AS date, m.gender
    FROM members m JOIN families fa ON fa.id=m.family_id WHERE m.${field} <> '' AND ${cond.replaceAll('%F', field).replaceAll('m.' + field, 'm.' + field)}
    ${INCHARGES.includes(str(req.query.incharge)) ? 'AND m.incharge=?' : ''} ORDER BY substr(m.${field},6,5), m.name LIMIT ?`,
    [f, t, ...(INCHARGES.includes(str(req.query.incharge)) ? [str(req.query.incharge)] : [])])
  send(res, { summary: [card(field === 'dob' ? 'Birthdays' : 'Anniversaries', rows.length)],
    columns: [col('donor_number', 'Donor No'), col('name', 'Name'), col('family', 'Family'), col('date', field === 'dob' ? 'Date of Birth' : 'Wedding Date'), col('contact', 'Contact'), col('incharge', 'Incharge')], rows })
})

/* Donation report: tab=donor|incharge|region|program (approved donations only) */
const donationFilters = (req, c, a) => {
  const pt = pick(req.query.payment_type, paymentTypes()); if (pt) { c.push('d.payment_type=?'); a.push(pt) }
  const ic = pick(req.query.incharge, INCHARGES); if (ic) { c.push('d.incharge=?'); a.push(ic) }
  const rgn = pick(req.query.region, regions()); if (rgn) { c.push(`${REGION}=?`); a.push(rgn) }
}
r.get('/reports/donation', async (req, res) => {
  const rg = range(req, res); if (!rg) return
  const tab = ['donor', 'incharge', 'region', 'program'].includes(req.query.tab) ? req.query.tab : 'donor'
  const c = ["d.status='Approved'", 'd.donation_date BETWEEN ? AND ?'], a = [rg.from, rg.to]
  donationFilters(req, c, a)
  const w = c.join(' AND ')
  let rows, columns
  if (tab === 'donor') {
    rows = await q(`SELECT d.receipt_number, d.donation_date AS date, ${DNUM} AS donor_number, ${DONOR} AS donor,
      CASE WHEN d.member_id IS NOT NULL THEN CONCAT_WS(', ', NULLIF(f.address1, ''), NULLIF(f.address2, ''), NULLIF(f.address3, ''), NULLIF(f.city, ''), NULLIF(f.state, ''), NULLIF(f.pin_code, ''))
        ELSE CONCAT_WS(', ', NULLIF(o.address, ''), NULLIF(o.city, '')) END AS address,
      COALESCE(m.contact, o.contact) AS phone, COALESCE(m.email, o.email) AS email,
      (SELECT STRING_AGG(DISTINCT p.name, ', ') FROM donation_lines l JOIN sub_programs sp ON sp.id=l.sub_program_id JOIN programs p ON p.id=sp.program_id WHERE l.donation_id=d.id) AS program,
      (SELECT STRING_AGG(DISTINCT sp.name, ', ') FROM donation_lines l JOIN sub_programs sp ON sp.id=l.sub_program_id WHERE l.donation_id=d.id) AS sub_program,
      d.payment_type, d.incharge, d.amount_paise AS amount
      FROM donations d ${JOIN_D} WHERE ${w} ORDER BY d.donation_date DESC, d.id DESC LIMIT ?`, a)
    columns = [col('receipt_number', 'Receipt No'), col('date', 'Date'), col('donor_number', 'Donor No'), col('donor', 'Donor'), col('address', 'Address'), col('phone', 'Phone'), col('email', 'Email'), col('program', 'Program'), col('sub_program', 'Sub Program'), col('payment_type', 'Payment Method'), col('incharge', 'Incharge'), money('amount', 'Amount')]
  } else if (tab === 'program') {
    const pid = Number(req.query.program_id); if (pid > 0) { c.push('p.id=?'); a.push(pid) }
    rows = await q(`SELECT p.name AS program, sp.name AS sub_program, COUNT(DISTINCT d.id) AS count, SUM(l.amount_paise) AS amount
      FROM donation_lines l JOIN donations d ON d.id=l.donation_id ${JOIN_D} JOIN sub_programs sp ON sp.id=l.sub_program_id JOIN programs p ON p.id=sp.program_id
      WHERE ${c.join(' AND ')} GROUP BY sp.id, p.id ORDER BY p.name, sp.name LIMIT ?`, a)
    columns = [col('program', 'Program'), col('sub_program', 'Sub Program'), col('count', 'Donations'), money('amount', 'Amount')]
  } else {
    const key = tab === 'incharge' ? 'd.incharge' : REGION
    rows = await q(`SELECT ${key} AS grp, COUNT(*) AS count, SUM(d.amount_paise) AS amount FROM donations d ${JOIN_D} WHERE ${w} GROUP BY ${key} ORDER BY amount DESC LIMIT ?`, a)
    columns = [col('grp', tab === 'incharge' ? 'Incharge' : 'Region'), col('count', 'Donations'), money('amount', 'Amount')]
  }
  send(res, { summary: [card('Total Amount', amt(rows), true)], columns, rows })
})

/* Family donation: tab=family|member|organization|inactive */
r.get('/reports/family-donation', async (req, res) => {
  const rg = range(req, res); if (!rg) return
  const tab = ['family', 'member', 'organization', 'inactive'].includes(req.query.tab) ? req.query.tab : 'family'
  const a = [rg.from, rg.to], inch = pick(req.query.incharge, INCHARGES), rgn = pick(req.query.region, regions())
  let sql, columns
  if (tab === 'family') {
    sql = `SELECT f.family_number, f.name AS family, f.region, f.incharge, COUNT(d.id) AS count, SUM(d.amount_paise) AS amount FROM donations d JOIN members m ON m.id=d.member_id JOIN families f ON f.id=m.family_id
      WHERE d.status='Approved' AND d.donation_date BETWEEN ? AND ? ${inch ? 'AND f.incharge=?' : ''} ${rgn ? 'AND f.region=?' : ''} GROUP BY f.id ORDER BY amount DESC LIMIT ?`
    columns = [col('family_number', 'Family No'), col('family', 'Family'), col('region', 'Region'), col('incharge', 'Incharge'), col('count', 'Donations'), money('amount', 'Amount')]
  } else if (tab === 'member') {
    sql = `SELECT m.donor_number, m.name, f.name AS family, f.region, m.incharge, COUNT(d.id) AS count, SUM(d.amount_paise) AS amount FROM donations d JOIN members m ON m.id=d.member_id JOIN families f ON f.id=m.family_id
      WHERE d.status='Approved' AND d.donation_date BETWEEN ? AND ? ${inch ? 'AND m.incharge=?' : ''} ${rgn ? 'AND f.region=?' : ''} GROUP BY m.id, f.id ORDER BY amount DESC LIMIT ?`
    columns = [col('donor_number', 'Donor No'), col('name', 'Member'), col('family', 'Family'), col('region', 'Region'), col('incharge', 'Incharge'), col('count', 'Donations'), money('amount', 'Amount')]
  } else if (tab === 'organization') {
    sql = `SELECT o.donor_number, o.name, o.region, o.incharge, COUNT(d.id) AS count, SUM(d.amount_paise) AS amount FROM donations d JOIN organizations o ON o.id=d.organization_id
      WHERE d.status='Approved' AND d.donation_date BETWEEN ? AND ? ${inch ? 'AND o.incharge=?' : ''} ${rgn ? 'AND o.region=?' : ''} GROUP BY o.id ORDER BY amount DESC LIMIT ?`
    columns = [col('donor_number', 'Donor No'), col('name', 'Organization'), col('region', 'Region'), col('incharge', 'Incharge'), col('count', 'Donations'), money('amount', 'Amount')]
  } else { // families with no approved donation in the range
    sql = `SELECT f.family_number, f.name AS family, f.region, f.contact, f.incharge FROM families f WHERE NOT EXISTS (SELECT 1 FROM donations d JOIN members m ON m.id=d.member_id
      WHERE m.family_id=f.id AND d.status='Approved' AND d.donation_date BETWEEN ? AND ?) ${inch ? 'AND f.incharge=?' : ''} ${rgn ? 'AND f.region=?' : ''} ORDER BY f.name LIMIT ?`
    columns = [col('family_number', 'Family No'), col('family', 'Family'), col('region', 'Region'), col('contact', 'Contact'), col('incharge', 'Incharge')]
  }
  if (inch) a.push(inch); if (rgn) a.push(rgn)
  const rows = await q(sql, a)
  send(res, { summary: tab === 'inactive' ? [card('Families without donations', rows.length)] : [card('Total Amount', amt(rows), true), card('Records', rows.length)], columns, rows })
})

/* Deposit report: approved deposits only */
r.get('/reports/deposit', async (req, res) => {
  const rg = range(req, res); if (!rg) return
  const c = ["dp.status='Approved'", 'dp.deposit_date BETWEEN ? AND ?'], a = [rg.from, rg.to]
  const pt = pick(req.query.payment_type, paymentTypes()); if (pt) { c.push('dp.payment_type=?'); a.push(pt) }
  const rows = await q(`SELECT dp.deposit_number, dp.deposit_date AS date, dp.reference, dp.account_name, dp.bank, dp.payment_type, (SELECT COUNT(*) FROM deposit_items i WHERE i.deposit_id=dp.id) AS receipts, dp.amount_paise AS amount, dp.approved_by
    FROM deposits dp WHERE ${c.join(' AND ')} ORDER BY dp.deposit_date DESC, dp.id DESC LIMIT ?`, a)
  send(res, { summary: [card('Total Deposited', amt(rows), true), card('Deposits', rows.length)],
    columns: [col('deposit_number', 'Deposit No'), col('date', 'Date'), col('reference', 'Reference'), col('account_name', 'Account'), col('bank', 'Bank'), col('payment_type', 'Payment Type'), col('receipts', 'Receipts'), money('amount', 'Amount'), col('approved_by', 'Approved By')], rows })
})

/* Report for tally: tab=new (on/after 2026-04-01) | existing (before) */
r.get('/reports/tally', async (req, res) => {
  const rg = range(req, res); if (!rg) return
  const tab = req.query.tab === 'existing' ? 'existing' : 'new'
  const c = ["d.status='Approved'", 'd.donation_date BETWEEN ? AND ?', tab === 'new' ? "d.donation_date >= '2026-04-01'" : "d.donation_date < '2026-04-01'"], a = [rg.from, rg.to]
  const pt = pick(req.query.payment_type, paymentTypes()); if (pt) { c.push('d.payment_type=?'); a.push(pt) }
  if (req.scope != null) { c.push('d.incharge=?'); a.push(req.scope) }
  const rows = await q(`SELECT d.donation_date AS date, d.receipt_number, ${DONOR} AS donor, d.payment_type, p.name AS program, sp.name AS sub_program, l.amount_paise AS amount
    FROM donation_lines l JOIN donations d ON d.id=l.donation_id ${JOIN_D} JOIN sub_programs sp ON sp.id=l.sub_program_id JOIN programs p ON p.id=sp.program_id
    WHERE ${c.join(' AND ')} ORDER BY d.donation_date, d.id LIMIT ?`, a)
  send(res, { summary: [card('Total Amount', amt(rows), true), card('Lines', rows.length)],
    columns: [col('date', 'Date'), col('receipt_number', 'Receipt No'), col('donor', 'Donor'), col('payment_type', 'Payment Type'), col('program', 'Program'), col('sub_program', 'Sub Program'), money('amount', 'Amount')], rows })
})

/* Collection box report: allocations opened in range */
r.get('/reports/collection-box', async (req, res) => {
  const rg = range(req, res); if (!rg) return
  const c = ['a.assigned_date BETWEEN ? AND ?'], a = [rg.from, rg.to]
  const ic = pick(req.query.incharge, INCHARGES); if (ic) { c.push('a.incharge=?'); a.push(ic) }
  if (['Active', 'Returned'].includes(req.query.status)) { c.push('a.status=?'); a.push(req.query.status) }
  const rows = await q(`SELECT b.box_number, COALESCE(m.name, o.name) AS donor, a.incharge, a.assigned_date, a.opening_date, a.status, a.return_reason, a.returned_date
    FROM box_allocations a JOIN collection_boxes b ON b.id=a.box_id LEFT JOIN members m ON m.id=a.member_id LEFT JOIN organizations o ON o.id=a.organization_id
    WHERE ${c.join(' AND ')} ORDER BY a.id DESC LIMIT ?`, a)
  send(res, { summary: [card('Allocations', rows.length), card('Active', rows.filter((x) => x.status === 'Active').length)],
    columns: [col('box_number', 'Box No'), col('donor', 'Donor'), col('incharge', 'Incharge'), col('assigned_date', 'Assigned'), col('opening_date', 'Opening Date'), col('status', 'Status'), col('return_reason', 'Return Reason'), col('returned_date', 'Returned')], rows })
})

export default r
