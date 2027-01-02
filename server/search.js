import { Router } from 'express'
import { db } from './db.js'
import { str, asRupees } from './util.js'

// One search box for the whole app: donors (members, families, organizations) and receipts.
// Logins linked to an incharge only ever see that incharge's records.
const r = Router()
const LIMIT = 5
r.get('/search', async (req, res) => {
  const text = str(req.query.q)
  if (text.length < 2) return res.json({ members: [], families: [], organizations: [], donations: [] })
  const arg = `%${text.replace(/[\\%_]/g, '\\$&')}%`
  const sc = (col) => (req.scope == null ? { sql: '', args: [] } : req.scope ? { sql: ` AND ${col}=?`, args: [req.scope] } : { sql: ' AND 1=0', args: [] })
  const find = async (select, where, cols, scopeCol, order) => {
    const s = sc(scopeCol)
    return db.prepare(`${select} WHERE (${cols.map((c) => `${c} ILIKE ? ESCAPE '\\'`).join(' OR ')})${s.sql} ORDER BY ${order} LIMIT ${LIMIT}`).all(...cols.map(() => arg), ...s.args)
  }
  const [members, families, organizations, donations] = await Promise.all([
    find("SELECT m.id, m.donor_number, CONCAT_WS(' ', NULLIF(m.title, ''), m.name) AS name, m.contact, f.name AS family FROM members m LEFT JOIN families f ON f.id=m.family_id", '', ['m.name', 'm.donor_number', 'm.contact'], 'm.incharge', 'm.name'),
    find('SELECT id, family_number, name, contact, region FROM families', '', ['name', 'family_number', 'contact'], 'incharge', 'name'),
    find('SELECT id, donor_number, name, contact FROM organizations', '', ['name', 'donor_number', 'contact'], 'incharge', 'name'),
    find("SELECT d.id, d.receipt_number, d.donation_date, d.amount_paise, d.status, COALESCE(m.name, o.name) AS donor FROM donations d LEFT JOIN members m ON m.id=d.member_id LEFT JOIN organizations o ON o.id=d.organization_id", '', ['d.receipt_number', 'm.name', 'o.name'], 'd.incharge', 'd.donation_date DESC, d.id DESC'),
  ])
  res.json({ members, families, organizations, donations: donations.map((d) => ({ ...d, amount: asRupees(d.amount_paise), amount_paise: undefined })) })
})
export default r
