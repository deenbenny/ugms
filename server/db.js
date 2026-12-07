import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

import { DATA_DIR } from './config.js'
const dir = DATA_DIR
mkdirSync(dir, { recursive: true })
export const db = new DatabaseSync(path.join(dir, 'ugms.db'))
db.exec(`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`)
if (!db.prepare('PRAGMA table_info(users)').all().some((c) => c.name === 'name')) db.exec('ALTER TABLE users ADD COLUMN name TEXT')

db.exec(`
CREATE TABLE IF NOT EXISTS families (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  family_number TEXT UNIQUE,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  no_mobile INTEGER NOT NULL DEFAULT 0,
  incharge TEXT NOT NULL,
  communicate INTEGER NOT NULL DEFAULT 1,
  nationality TEXT NOT NULL DEFAULT 'India',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  donor_number TEXT UNIQUE,
  family_id INTEGER NOT NULL REFERENCES families(id),
  name TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  no_mobile INTEGER NOT NULL DEFAULT 0,
  email TEXT NOT NULL DEFAULT '',
  pan TEXT NOT NULL DEFAULT '',
  dob TEXT NOT NULL DEFAULT '',
  incharge TEXT NOT NULL,
  donor_type TEXT NOT NULL DEFAULT 'Individual',
  communicate INTEGER NOT NULL DEFAULT 1,
  membership_date TEXT NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS organizations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  donor_number TEXT UNIQUE,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  donor_type TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  no_mobile INTEGER NOT NULL DEFAULT 0,
  pan TEXT NOT NULL DEFAULT '',
  incharge TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  membership_date TEXT NOT NULL DEFAULT CURRENT_DATE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`)

db.exec(`
CREATE TABLE IF NOT EXISTS programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  incharge TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS sub_programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  program_id INTEGER NOT NULL REFERENCES programs(id),
  name TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  incharge TEXT NOT NULL,
  fiscal_year TEXT NOT NULL,
  budget_paise INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (program_id, name, fiscal_year)
);
CREATE TABLE IF NOT EXISTS uploads (
  file TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_number TEXT NOT NULL UNIQUE,
  donation_date TEXT NOT NULL,
  member_id INTEGER REFERENCES members(id),
  organization_id INTEGER REFERENCES organizations(id),
  incharge TEXT NOT NULL,
  payment_type TEXT NOT NULL,
  reference_no TEXT NOT NULL DEFAULT '',
  cheque_date TEXT NOT NULL DEFAULT '',
  collection_box INTEGER NOT NULL DEFAULT 0,
  collection_box_no TEXT NOT NULL DEFAULT '',
  scan_file TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  amount_paise INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((member_id IS NULL) != (organization_id IS NULL))
);
CREATE TABLE IF NOT EXISTS donation_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  donation_id INTEGER NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
  sub_program_id INTEGER NOT NULL REFERENCES sub_programs(id),
  amount_paise INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS deposits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deposit_number TEXT NOT NULL UNIQUE,
  deposit_date TEXT NOT NULL,
  reference TEXT NOT NULL,
  account_name TEXT NOT NULL,
  bank TEXT NOT NULL,
  payment_type TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  scan_file TEXT NOT NULL DEFAULT '',
  amount_paise INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS deposit_items (
  deposit_id INTEGER NOT NULL REFERENCES deposits(id) ON DELETE CASCADE,
  donation_id INTEGER NOT NULL UNIQUE REFERENCES donations(id)
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  user_email TEXT NOT NULL,
  region TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL DEFAULT '',
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL DEFAULT '',
  recurring TEXT NOT NULL DEFAULT 'Once',
  audience TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  assigned_by TEXT NOT NULL,
  assigned_to TEXT NOT NULL,
  due_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  remind_at TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL
);
`)

// Adds a column to an existing table if it is missing (lightweight migration for dev databases).
function addColumn(table, col, def) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`)
}
addColumn('members', 'gender', "TEXT NOT NULL DEFAULT ''")
addColumn('members', 'magazine', "TEXT NOT NULL DEFAULT ''")
addColumn('members', 'wedding_date', "TEXT NOT NULL DEFAULT ''")
addColumn('donations', 'approved_by', "TEXT NOT NULL DEFAULT ''")
addColumn('donations', 'approved_at', "TEXT NOT NULL DEFAULT ''")
addColumn('deposits', 'approved_by', "TEXT NOT NULL DEFAULT ''")
addColumn('deposits', 'approved_at', "TEXT NOT NULL DEFAULT ''")

db.exec(`
CREATE TABLE IF NOT EXISTS master_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (kind, name)
);
CREATE TABLE IF NOT EXISTS organization_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '', phone1 TEXT NOT NULL DEFAULT '', phone2 TEXT NOT NULL DEFAULT '',
  email1 TEXT NOT NULL DEFAULT '', email2 TEXT NOT NULL DEFAULT '', denomination TEXT NOT NULL DEFAULT '', nationality TEXT NOT NULL DEFAULT '',
  address1 TEXT NOT NULL DEFAULT '', address2 TEXT NOT NULL DEFAULT '', address3 TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT '', pin_code TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO organization_settings (id, name, country, nationality) VALUES (1, 'Your Organization', 'India', 'Indian');
CREATE TABLE IF NOT EXISTS collection_boxes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  box_number TEXT NOT NULL UNIQUE,
  incharge TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Available',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS box_allocations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  box_id INTEGER NOT NULL REFERENCES collection_boxes(id),
  member_id INTEGER REFERENCES members(id),
  organization_id INTEGER REFERENCES organizations(id),
  incharge TEXT NOT NULL,
  assigned_date TEXT NOT NULL,
  opening_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  return_reason TEXT NOT NULL DEFAULT '',
  returned_date TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  CHECK ((member_id IS NULL) != (organization_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_allocation_per_box ON box_allocations(box_id) WHERE status = 'Active';
CREATE TABLE IF NOT EXISTS box_reschedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  allocation_id INTEGER NOT NULL REFERENCES box_allocations(id) ON DELETE CASCADE,
  old_date TEXT NOT NULL, new_date TEXT NOT NULL, reason TEXT NOT NULL, created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`)
