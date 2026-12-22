// Usage (needs DATABASE_URL):
//   UGMS_PASSWORD='...' node server/users.js add <email>   (creates, or resets password if it exists)
//   node server/users.js delete <email>
//   node server/users.js name <email> "Full Name"   (name shown as 'Received By' on receipts)
//   node server/users.js incharge <email> "Incharge Name"   (non-admin logins only see this incharge's families, members, donors and receipts; "" unlinks)
//   node server/users.js list
import bcrypt from 'bcryptjs'
import { db } from './db.js'
import { INCHARGES } from './lookups.js'

const [cmd, rawEmail, fullName] = process.argv.slice(2)
const email = rawEmail?.trim().toLowerCase()
if (cmd === 'add') {
  const pw = process.env.UGMS_PASSWORD
  if (!email || !pw) { console.error('Need <email> and UGMS_PASSWORD env var'); process.exit(1) }
  await db.prepare(`INSERT INTO users (email, password_hash) VALUES (?, ?)
              ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash`).run(email, bcrypt.hashSync(pw, 12))
  console.log('saved', email)
} else if (cmd === 'delete') {
  const r = await db.prepare('DELETE FROM users WHERE email = ?').run(email)
  console.log(r.changes ? 'deleted' : 'no such user', email)
} else if (cmd === 'name') {
  const r = await db.prepare('UPDATE users SET name = ? WHERE email = ?').run((fullName || '').trim() || null, email)
  console.log(r.changes ? 'updated' : 'no such user', email)
} else if (cmd === 'incharge') {
  const ic = (fullName || '').trim()
  if (ic && !INCHARGES.includes(ic)) { console.error(`Incharge must be one of: ${INCHARGES.join(' | ')}`); process.exit(1) }
  const r = await db.prepare('UPDATE users SET incharge = ? WHERE email = ?').run(ic, email)
  console.log(r.changes ? `linked ${email} -> ${ic || '(none)'}` : 'no such user', email)
} else if (cmd === 'list') {
  console.table(await db.prepare('SELECT id, email, name, incharge, created_at FROM users').all())
} else { console.error('Usage: add|delete|name|incharge|list'); process.exit(1) }
await db.close()
