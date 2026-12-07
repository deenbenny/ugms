import { db } from './db.js'

// Fixed lists (not editable in Master Data).
export const INCHARGES = ['Incharge A', 'Incharge B', 'Incharge C', 'Incharge D']
export const REFERENCE_REQUIRED = ['Cheque', 'DD'] // payment types that need number, date and a scanned copy (matched by name)
export const FISCAL_YEARS = ['2025-26', '2026-27', '2027-28']
export const ACCOUNTS = [
  { name: 'Main Account - 000000001', bank: 'Sample Bank - Main Branch' },
  { name: 'Projects Account - 000000002', bank: 'Sample Bank - City Branch' },
]

// Initial Master Data. Seeded once per kind; afterwards the database is the source of truth.
const SEEDS = {
  donor_title: [['Mr.', ''], ['Mrs.', ''], ['Ms.', ''], ['Dr', ''], ['Rev', '']],
  donor_source: [['Direct', ''], ['Referral', ''], ['Website', ''], ['Event', '']],
  donor_type: [['Individual', ''], ['Church', ''], ['Trust', ''], ['Company', '']],
  relationship: [['Spouse', ''], ['Son', ''], ['Daughter', ''], ['Parent', ''], ['Sibling', '']],
  education: [['School', ''], ['Graduate', ''], ['Post Graduate', ''], ['Doctorate', '']],
  magazine: [['Monthly Magazine', ''], ['Annual Report', '']],
  donor_nationality: [['Indian', '']],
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
const has = db.prepare('SELECT 1 FROM master_items WHERE kind=? LIMIT 1')
const ins = db.prepare('INSERT INTO master_items (kind, name, description) VALUES (?,?,?)')
for (const [kind, items] of Object.entries(SEEDS)) if (!has.get(kind)) items.forEach(([n, d]) => ins.run(kind, n, d))

export const names = (kind) => db.prepare('SELECT name FROM master_items WHERE kind=? AND active=1 ORDER BY id').all(kind).map((r) => r.name)
export const regions = () => names('region')
export const donorTypes = () => names('donor_type')
export const paymentTypes = () => names('payment_type')
export const recurringTypes = () => names('recurring_type')
export const magazines = () => names('magazine')
export const GENDERS = ['Male', 'Female', 'Other']
