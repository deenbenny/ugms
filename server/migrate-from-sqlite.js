// One-time copy of the old SQLite database (and its uploaded scans) into PostgreSQL.
//   DATABASE_URL=postgresql://... node server/migrate-from-sqlite.js [path/to/ugms.db] [--replace]
// Refuses to run if the Postgres database already holds donor data, unless --replace is given (which empties it first).
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { db } from './db.js'

const args = process.argv.slice(2)
const replace = args.includes('--replace')
const file = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'ugms.db'))
if (!existsSync(file)) { console.error(`SQLite file not found: ${file}`); process.exit(1) }
const uploadDir = path.join(path.dirname(file), 'uploads')
const src = new DatabaseSync(file, { readOnly: true })

// Parents first so foreign keys are satisfied while inserting.
const TABLES = ['users', 'families', 'members', 'organizations', 'programs', 'sub_programs', 'uploads', 'donations', 'donation_lines', 'deposits', 'deposit_items',
  'events', 'activities', 'reminders', 'master_items', 'organization_settings', 'collection_boxes', 'box_allocations', 'box_reschedules']
// SQLite AUTOINCREMENT never reuses an id, even after a row is deleted. Keep that: new ids continue after the highest id ever issued.
const issued = Object.fromEntries((src.prepare("SELECT name FROM sqlite_master WHERE name='sqlite_sequence'").all().length ? src.prepare('SELECT name, seq FROM sqlite_sequence').all() : []).map((r) => [r.name, r.seq]))
const have = new Set(src.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t) => t.name))

const existing = (await db.get('SELECT (SELECT COUNT(*) FROM families) + (SELECT COUNT(*) FROM members) + (SELECT COUNT(*) FROM donations) + (SELECT COUNT(*) FROM users) AS n')).n
if (existing && !replace) {
  console.error(`The Postgres database already has data (${existing} rows in users/families/members/donations). Re-run with --replace to empty it and copy again.`)
  process.exit(1)
}

const report = []
await db.tx(async (t) => {
  await t.exec(`TRUNCATE ${TABLES.join(', ')} RESTART IDENTITY CASCADE`)
  for (const table of TABLES) {
    if (!have.has(table)) { report.push([table, 0, 0]); continue }
    const pgCols = (await t.all('SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?', table)).map((c) => c.column_name)
    const lite = src.prepare(`SELECT * FROM ${table}`).all()
    const cols = lite.length ? Object.keys(lite[0]).filter((c) => pgCols.includes(c)) : []
    const dropped = lite.length ? Object.keys(lite[0]).filter((c) => !pgCols.includes(c)) : []
    if (dropped.length) console.warn(`  ${table}: skipping columns not in Postgres: ${dropped.join(', ')}`)
    let missing = 0
    const rows = lite.map((r) => {
      const row = cols.map((c) => r[c])
      if (table === 'uploads') {
        const f = path.join(uploadDir, r.file)
        if (existsSync(f)) row.push(readFileSync(f)); else { row.push(null); missing++ }
      }
      return row
    })
    const insCols = table === 'uploads' ? [...cols, 'data'] : cols
    const per = Math.max(1, Math.floor(30000 / Math.max(1, insCols.length)))
    for (let i = 0; i < rows.length; i += per) {
      const chunk = rows.slice(i, i + per)
      const marks = chunk.map((r) => `(${r.map(() => '?').join(',')})`).join(',')
      await t.all(`INSERT INTO ${table} (${insCols.join(',')}) VALUES ${marks}`, ...chunk.flat())
    }
    if (missing) console.warn(`  uploads: ${missing} scan file(s) were listed in the database but missing on disk`)
    report.push([table, lite.length, (await t.get(`SELECT COUNT(*) c FROM ${table}`)).c])
    // Let new rows continue after the highest id ever issued.
    if (pgCols.includes('id') && table !== 'organization_settings') {
      await t.all(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM ${table}), 0), ${Number(issued[table]) || 0}) + 1, false)`)
    }
  }
})

let bad = 0
console.log('table'.padEnd(24), 'sqlite'.padStart(8), 'postgres'.padStart(9))
for (const [t, a, b] of report) { console.log(t.padEnd(24), String(a).padStart(8), String(b).padStart(9), a === b ? '' : '  <-- MISMATCH'); if (a !== b) bad++ }
const sum = (sql) => src.prepare(sql).get().s
const pgSum = async (sql) => (await db.get(sql)).s
const money = [['donations', sum('SELECT COALESCE(SUM(amount_paise),0) s FROM donations'), await pgSum('SELECT COALESCE(SUM(amount_paise),0) s FROM donations')],
  ['deposits', sum('SELECT COALESCE(SUM(amount_paise),0) s FROM deposits'), await pgSum('SELECT COALESCE(SUM(amount_paise),0) s FROM deposits')]]
for (const [n, a, b] of money) { console.log(`${n} total (paise)`.padEnd(24), String(a).padStart(8), String(b).padStart(9), a === b ? '' : '  <-- MISMATCH'); if (a !== b) bad++ }
await db.close()
if (bad) { console.error('Migration finished with mismatches.'); process.exit(1) }
console.log('Migration complete: every table and money total matches.')
