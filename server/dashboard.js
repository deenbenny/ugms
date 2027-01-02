import { Router } from 'express'
import { db } from './db.js'
import { INCHARGES, FISCAL_YEARS } from './lookups.js'
import { BOX_ENABLED } from './permissions.js'
import { str, bad, today, asRupees } from './util.js'

const r = Router()
const DONOR = 'COALESCE(m.name, o.name)'
const JOIN_D = 'LEFT JOIN members m ON m.id=d.member_id LEFT JOIN families f ON f.id=m.family_id LEFT JOIN organizations o ON o.id=d.organization_id'

const currentFy = () => { const t = new Date(); const y = t.getUTCMonth() >= 3 ? t.getUTCFullYear() : t.getUTCFullYear() - 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}` }
const fyRange = (fy) => {
  const m = /^(\d{4})-(\d{2})$/.exec(fy)
  if (!m || (Number(m[1]) + 1) % 100 !== Number(m[2])) return null
  return { from: `${m[1]}-04-01`, to: `${Number(m[1]) + 1}-03-31` }
}
const rupees = (rows, keys) => rows.map((x) => { const o = { ...x }; keys.forEach((k) => { o[k] = asRupees(o[k] || 0) }); return o })

// Month-day strings (MM-DD) for today and the next 6 days: wraps over month and year ends correctly.
const nextDays = (n) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(5, 10) })

r.get('/dashboard', async (req, res) => {
  const fy = str(req.query.fy) || currentFy(), fyRg = fyRange(fy)
  if (!fyRg) return bad(res, 'Invalid fiscal year.')
  // Optional month (YYYY-MM) inside the year: every figure on the dashboard then covers just that month.
  let rg = fyRg, month = str(req.query.month)
  if (month) {
    const mm = /^(\d{4})-(\d{2})$/.exec(month)
    const first = mm && `${month}-01`
    if (!first || first < fyRg.from || first > fyRg.to || Number(mm[2]) < 1 || Number(mm[2]) > 12) return bad(res, 'Choose a month inside the financial year.')
    rg = { from: first, to: new Date(Date.UTC(Number(mm[1]), Number(mm[2]), 0)).toISOString().slice(0, 10) }
  }
  const A = [rg.from, rg.to], sc = req.scope != null // scoped logins: only their own incharge's figures
  if (sc) A.push(req.scope || '(none)')
  const base = "d.status='Approved' AND d.donation_date BETWEEN ? AND ?" + (sc ? ' AND d.incharge=?' : '')
  const group = async (key) => rupees(await db.prepare(`SELECT ${key} AS name, COUNT(*) AS count, SUM(d.amount_paise) AS amount FROM donations d ${JOIN_D} WHERE ${base} GROUP BY ${key} ORDER BY amount DESC`).all(...A), ['amount'])

  // Program wise: what each program received, from the program lines of the donations (a donation can be split over programs).
  const byProgram = rupees(await db.prepare(`SELECT p.name AS name, COUNT(DISTINCT d.id) AS count, SUM(l.amount_paise) AS amount
    FROM donations d JOIN donation_lines l ON l.donation_id=d.id JOIN sub_programs sp ON sp.id=l.sub_program_id JOIN programs p ON p.id=sp.program_id
    WHERE ${base} GROUP BY p.name ORDER BY amount DESC`).all(...A), ['amount'])

  const pay = (await db.prepare(`SELECT d.payment_type, SUM(d.amount_paise) AS collected,
      SUM(CASE WHEN EXISTS (SELECT 1 FROM deposit_items i JOIN deposits dp ON dp.id=i.deposit_id WHERE i.donation_id=d.id AND dp.status='Approved') THEN d.amount_paise ELSE 0 END) AS deposited
    FROM donations d WHERE ${base} GROUP BY d.payment_type ORDER BY collected DESC`).all(...A)).map((x) => ({ ...x, balance: x.collected - x.deposited }))

  // Summary tiles: this calendar month (approved donations) and the year's totals from the payment table above.
  const t0 = new Date(), ms = new Date(Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth(), 1)), me = new Date(Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth() + 1, 0))
  const mon = await db.prepare(`SELECT COALESCE(SUM(d.amount_paise),0) AS amount, COUNT(*) AS count FROM donations d WHERE d.status='Approved' AND d.donation_date BETWEEN ? AND ?${sc ? ' AND d.incharge=?' : ''}`)
    .get(ms.toISOString().slice(0, 10), me.toISOString().slice(0, 10), ...(sc ? [req.scope || '(none)'] : []))
  const summary = { month_label: t0.toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), month_amount: asRupees(mon.amount), month_count: mon.count,
    collected: asRupees(pay.reduce((n, x) => n + x.collected, 0)), deposited: asRupees(pay.reduce((n, x) => n + x.deposited, 0)), balance: asRupees(pay.reduce((n, x) => n + x.balance, 0)) }

  // Donors in this year: "repeated" gave 2+ times, "recent" gave once.
  const per = await db.prepare(`SELECT COALESCE('m'||d.member_id, 'o'||d.organization_id) AS k, COUNT(*) AS n, SUM(d.amount_paise) AS amt FROM donations d WHERE ${base} GROUP BY k`).all(...A)
  const sum = (f) => per.filter(f).reduce((s, x) => ({ amount: s.amount + x.amt, count: s.count + 1 }), { amount: 0, count: 0 })
  const recent = sum((x) => x.n === 1), repeated = sum((x) => x.n > 1), total = sum(() => true)
  const donors = [['Recent Donors', recent], ['Repeated Donors', repeated], ['Total', total]].map(([label, v]) => ({ label, amount: asRupees(v.amount), count: v.count }))

  const days = nextDays(7), ph = days.map(() => '?').join(',')
  const upcoming = (field) => db.prepare(`SELECT m.name, m.donor_number, m.${field} AS date, m.contact, m.incharge FROM members m WHERE m.${field} <> '' AND substr(m.${field},6,5) IN (${ph})${sc ? ' AND m.incharge=?' : ''} ORDER BY substr(m.${field},6,5), m.name LIMIT 100`).all(...days, ...(sc ? [req.scope || '(none)'] : []))

  const t = today()
  const boxesToday = await db.prepare(`SELECT a.id, COALESCE(m.name, o.name) AS donor, b.box_number, a.incharge, a.assigned_date, a.opening_date
    FROM box_allocations a JOIN collection_boxes b ON b.id=a.box_id LEFT JOIN members m ON m.id=a.member_id LEFT JOIN organizations o ON o.id=a.organization_id
    WHERE a.status='Active' AND a.opening_date=?${sc ? ' AND a.incharge=?' : ''} ORDER BY a.id LIMIT 200`).all(t, ...(sc ? [req.scope || '(none)'] : []))
  const mgmt = await Promise.all((sc ? INCHARGES.filter((i) => i === req.scope) : INCHARGES).map(async (ic) => {
    const c = async (sql, ...a) => (await db.get(sql, ...a)).c
    return { incharge: ic,
      boxes: await c('SELECT COUNT(*) c FROM collection_boxes WHERE incharge=?', ic),
      distributed: await c('SELECT COUNT(*) c FROM box_allocations WHERE incharge=?', ic),
      opened: await c("SELECT COUNT(*) c FROM box_allocations WHERE incharge=? AND status='Active' AND opening_date<=?", ic, t),
      not_opened: await c("SELECT COUNT(*) c FROM box_allocations WHERE incharge=? AND status='Active' AND opening_date>?", ic, t),
      returned: await c("SELECT COUNT(*) c FROM box_allocations WHERE incharge=? AND status='Returned'", ic),
      times_opened: await c('SELECT COUNT(*) c FROM box_allocations WHERE incharge=? AND opening_date<=?', ic, t),
      damaged: await c("SELECT COUNT(*) c FROM collection_boxes WHERE incharge=? AND status='Damaged'", ic),
      available: await c("SELECT COUNT(*) c FROM collection_boxes WHERE incharge=? AND status='Available'", ic) }
  }))
  res.json({ fy, month, fiscal_years: [...new Set([...FISCAL_YEARS, currentFy(), ...(await db.prepare("SELECT DISTINCT substr(donation_date,1,7) ym FROM donations").all()).map((x) => { const [y, m] = x.ym.split('-').map(Number); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}` })])].sort().reverse(),
    by_incharge: await Promise.all((await group("CASE WHEN d.lay_leader <> '' THEN d.incharge || '_LL_' || d.lay_leader ELSE d.incharge END")).map(async (x) => {
      const [ic, ...rest] = String(x.name).split('_LL_'); if (!rest.length) return x
      const ll = rest.join('_LL_') // a lay leader shows as "Title Name (Lay Leader)"
      return { ...x, label: `${[(await db.prepare('SELECT title FROM lay_leaders WHERE incharge=? AND name=?').get(ic, ll))?.title, ll].filter(Boolean).join(' ')} (Lay Leader)` }
    })), by_region: await group('COALESCE(f.region, o.region)'), by_program: byProgram, by_payment: rupees(pay, ['collected', 'deposited', 'balance']), summary, donors,
    birthdays: await upcoming('dob'), anniversaries: await upcoming('wedding_date'), boxes_today: boxesToday, box_mgmt: mgmt, box_enabled: BOX_ENABLED })
})

/* Recent Activity: latest approved deposits and latest donations */
r.get('/recent/deposits', async (req, res) => req.scope != null ? res.json([]) : res.json(rupees(await db.prepare("SELECT id, deposit_number, deposit_date, account_name, bank, amount_paise AS amount FROM deposits WHERE status='Approved' ORDER BY deposit_date DESC, id DESC LIMIT 5").all(), ['amount'])))
r.get('/recent/donations', async (req, res) => res.json(rupees(await db.prepare(`SELECT d.id, d.receipt_number, d.donation_date, ${DONOR} AS donor, d.payment_type, d.status, d.amount_paise AS amount FROM donations d ${JOIN_D} ${req.scope != null ? 'WHERE d.incharge=?' : ''} ORDER BY d.donation_date DESC, d.id DESC LIMIT 5`).all(...(req.scope != null ? [req.scope || '(none)'] : [])), ['amount'])))

export default r
