import { db } from './db.js'

// Fixed lists (not editable in Master Data).
// The incharges live in the incharges table (managed in Users > Incharges). INCHARGES is the same array object for the whole run: refreshIncharges() refills it in place, so every importer sees changes at once.
const FIRST_INCHARGES = ['Mr. T. Vijaya Sankar', 'Mrs. Subitha Sundarraj', 'Mr. S. Rivington Jebaraj', 'Mrs. Priscilla Suganthy Roselin']
export const INCHARGES = []
export const refreshIncharges = async () => { INCHARGES.splice(0, INCHARGES.length, ...(await db.all('SELECT name FROM incharges ORDER BY id')).map((r) => r.name)) }
export const REFERENCE_REQUIRED = ['Cheque', 'DD'] // payment types that need number, date and a scanned copy (matched by name)
export const FISCAL_YEARS = ['2025-26', '2026-27', '2027-28']
export const ACCOUNTS = [
  { name: 'Account - 926010041221466', bank: 'Axis Bank, Jayamahal Branch' },
]

// Initial Master Data. Seeded once per kind; afterwards the database is the source of truth.
const SEEDS = {
  donor_title: [['Mr.', ''], ['Mrs.', ''], ['Ms.', ''], ['Dr', ''], ['Rev', '']],
  donor_source: [['Direct', ''], ['Referral', ''], ['Website', ''], ['Event', '']],
  donor_type: [['Individual', ''], ['Church', ''], ['Trust', ''], ['Company', '']],
  relationship: [['Spouse', ''], ['Son', ''], ['Daughter', ''], ['Parent', ''], ['Sibling', '']],
  education: [['School', ''], ['Graduate', ''], ['Post Graduate', ''], ['Doctorate', '']],
  magazine: [['Tamil', ''], ['English', '']],
  donor_nationality: [['Indian', ''], ['NRI', ''], ['Foreign National', '']],
  denomination: [['Baptist', ''], ['Methodist', ''], ['Pentecostal', ''], ['Others', '']],
  payment_type: [['Cash', 'Donation received in cash'], ['Cheque', 'Cheque'], ['DD', 'Demand draft'], ['UPI', 'UPI payment'], ['Online Transfer', 'RTGS, NEFT, IMPS']],
  activity_status: [['Pending', ''], ['Completed', '']],
  recurring_type: [['Once', ''], ['Daily', ''], ['Weekly', ''], ['Monthly', ''], ['Yearly', '']],
  designation: [['Director', ''], ['Coordinator', '']],
  contact_type: [['Mobile', ''], ['Landline', '']],
  membership_status: [['Active', ''], ['InActive', '']],
  region: [['Chennai', ''], ['Coimbatore', ''], ['Erode', ''], ['Madurai', ''], ['Salem', ''], ['Tiruchirappalli', '']],
  country: [['India', '']],
  state: [['Tamil Nadu', ''], ['Karnataka', ''], ['Kerala', ''], ['Telangana', ''], ['Andhra Pradesh', '']],
}
const ins = db.prepare('INSERT INTO master_items (kind, name, description) VALUES (?,?,?)')
for (const [kind, items] of Object.entries(SEEDS)) {
  if (!(await db.get('SELECT 1 FROM master_items WHERE kind=? LIMIT 1', kind))) for (const [n, d] of items) await ins.run(kind, n, d)
}

// Active names per kind, kept in memory so validation stays synchronous. Call loadNames() after Master Data changes.
let cache = {}
export async function loadNames() {
  const next = {}
  for (const r of await db.all('SELECT kind, name FROM master_items WHERE active=1 ORDER BY id')) (next[r.kind] ||= []).push(r.name)
  cache = next
}
// Nationality used to be a fixed list and Master Data held only 'Indian': add the other two once, so existing records stay valid.
for (const n of ['NRI', 'Foreign National']) {
  if (!(await db.get('SELECT 1 FROM master_items WHERE kind=? AND lower(name)=lower(?)', 'donor_nationality', n))) await ins.run('donor_nationality', n, '')
}
// Denomination, Relationship and Education used to be fixed lists: add their old values, and any already saved on a member, to Master Data once so existing records stay valid.
const OLD_LISTS = {
  denomination: ['Pentecost', 'CSI', 'Catholic', 'Lutheran', 'Baptist', 'Brethren', 'Methodist', 'Other'],
  relationship: ['Self', 'Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Other'],
  education: ['Below 10th', '10th', '12th', 'Diploma', 'Graduate', 'Post Graduate', 'Doctorate', 'Other'],
}
for (const [kind, olds] of Object.entries(OLD_LISTS)) {
  const used = (await db.all(`SELECT DISTINCT ${kind} AS n FROM members WHERE ${kind} <> ''`)).map((r) => r.n) // kind is a fixed key above
  for (const n of [...olds, ...used]) {
    if (!(await db.get('SELECT 1 FROM master_items WHERE kind=? AND lower(name)=lower(?)', kind, n))) await ins.run(kind, n, '')
  }
}
await loadNames()
// Incharge names gained a title. Incharge is stored as plain text on each record, so rename the saved values once (a no-op after that).
const INCHARGE_RENAMES = [['T. Vijaya Sankar', 'Mr. T. Vijaya Sankar'], ['S. Rivington Jebaraj', 'Mr. S. Rivington Jebaraj'], ['Priscilla Suganthy Roselin', 'Mrs. Priscilla Suganthy Roselin']]
const firstRun = !(await db.get('SELECT 1 FROM incharges LIMIT 1'))
if (firstRun) {
  await db.tx(async (t) => {
    for (const [from, to] of INCHARGE_RENAMES)
      for (const tbl of ['users', 'lay_leaders', 'families', 'members', 'organizations', 'programs', 'sub_programs', 'donations', 'collection_boxes', 'box_allocations'])
        await t.prepare(`UPDATE ${tbl} SET incharge=? WHERE incharge=?`).run(to, from)
    for (const n of FIRST_INCHARGES) await t.prepare('INSERT INTO incharges (name) VALUES (?)').run(n)
  })
}
await refreshIncharges()
// Lay leaders work under an incharge. They have no login; they only appear as a choice on the donation form.
const LAY_LEADERS = [['Mr. T. Vijaya Sankar', 'Veerapatheeran'], ['Mr. T. Vijaya Sankar', 'Sheela Mohanraj'], ['Mr. T. Vijaya Sankar', 'Vijila Nesa Malar'], ['Mr. T. Vijaya Sankar', 'Jenifer Vijay'], ['Mr. T. Vijaya Sankar', 'Rathnakumar'], ['Mr. S. Rivington Jebaraj', 'Ramesh Roy'], ['Mr. S. Rivington Jebaraj', 'Girija Retnaraj']]
// Seeded only into an empty table: the founder now manages lay leaders in the app (Users > Lay Leaders), so renamed or deleted ones must not come back.
if (!(await db.get('SELECT 1 FROM lay_leaders LIMIT 1'))) {
  for (const [i, n] of LAY_LEADERS) await db.prepare('INSERT INTO lay_leaders (incharge, name) VALUES (?,?)').run(i, n)
}
// Titles shown with the lay leader's name on the receipt. Only fills in a title that is still empty.
for (const [n, t] of [['Veerapatheeran', 'Mr.'], ['Sheela Mohanraj', 'Mrs.'], ['Vijila Nesa Malar', 'Mrs.'], ['Jenifer Vijay', 'Mrs.'], ['Girija Retnaraj', 'Mrs.'], ['Rathnakumar', 'Mr.'], ['Ramesh Roy', 'Mr.']])
  await db.prepare("UPDATE lay_leaders SET title=? WHERE name=? AND title=''").run(t, n)
export const layLeaderTitled = async (incharge, name) => { const r = await db.get('SELECT title FROM lay_leaders WHERE incharge=? AND name=?', incharge, name); return [r?.title, name].filter(Boolean).join(' ') }
export const layLeaders = async (incharge) => (await db.all('SELECT name FROM lay_leaders WHERE active=1 AND incharge=? ORDER BY id', incharge)).map((r) => r.name)
// Choices for the donation form: "Incharge" and "Incharge_LL_LayLeader". scope: null = all incharges, '' = none, else that incharge only.
export async function donationIncharges(scope) {
  const out = []
  for (const i of INCHARGES) {
    if (scope != null && scope !== i) continue
    out.push(i, ...(await layLeaders(i)).map((n) => `${i}_LL_${n}`))
  }
  return out
}
export const names = (kind) => cache[kind] || []
export const regions = () => names('region')
export const donorTypes = () => names('donor_type')
export const paymentTypes = () => names('payment_type')
export const recurringTypes = () => names('recurring_type')
export const magazines = () => names('magazine')
export const GENDERS = ['Male', 'Female', 'Other']
export const titles = () => names('donor_title')
export const relationships = () => names('relationship')
export const countries = () => names('country')
export const states = () => names('state')
export const donorSources = () => names('donor_source')
export const nationalities = () => names('donor_nationality')
export const denominations = () => names('denomination')
export const educations = () => names('education')
export const contactTypes = () => names('contact_type')
