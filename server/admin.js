import { Router } from 'express'
import express from 'express'
import nodemailer from 'nodemailer'
import { gzipSync, gunzipSync } from 'node:zlib'
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { db } from './db.js'
import { DATA_DIR } from './config.js'
import { roleOf } from './permissions.js'
import { INCHARGES, regions, loadNames, refreshIncharges } from './lookups.js'
import { parseCsv } from './imports.js'
import { str, bad, paging, like, idParam, colFilters, orderBy, isDate } from './util.js'

// Admin tools for the founder account (permissions.js refuses every /admin path for everyone else):
// alerts, bulk update, duplicates, reminders, audit log, sessions, backup and restore, settings.
const r = Router()
const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ')
const ymd = (d = new Date()) => d.toISOString().slice(0, 10)

/* ---------- Audit log ---------- */
const SECRET_KEYS = /pass|current|next|token|secret/i
export const audit = (email, method, p, status, summary = '') =>
  db.prepare('INSERT INTO audit_log (user_email, method, path, status, summary) VALUES (?,?,?,?,?)').run(email || '', method, p, status, String(summary).slice(0, 700)).catch(() => {})
const redact = (v) => (Array.isArray(v) ? v.map(redact) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET_KEYS.test(k) ? '***' : redact(x)])) : v)
// Records every change made through the API (never reads) once it succeeded.
export const auditMiddleware = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  res.on('finish', () => {
    if (res.statusCode >= 400) return
    const b = req.body
    const summary = Buffer.isBuffer(b) ? `[file ${b.length} bytes]` : b && typeof b === 'object' && Object.keys(b).length ? JSON.stringify(redact(b)) : ''
    audit(req.user?.email, req.method, req.originalUrl.split('?')[0].replace(/^\/api/, ''), res.statusCode, summary)
  })
  next()
}
r.get('/admin/audit', async (req, res) => {
  const { size, offset } = paging(req.query)
  const w = like({ user: 'user_email', path: 'path', summary: 'summary' }, req.query)
  const conds = w ? [w.sql] : [], args = w ? [w.arg] : []
  colFilters({ user: 'user_email', method: 'method', path: 'path', summary: 'summary', at: 'at' }, req.query, conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM audit_log ${where}`).get(...args)).c
  const rows = await db.prepare(`SELECT id, at, user_email AS "user", method, path, status, summary FROM audit_log ${where} ORDER BY ${orderBy(req.query, { at: 'id', user: 'user_email', method: 'method', path: 'path' }, 'id DESC', 'id DESC')} LIMIT ? OFFSET ?`).all(...args, size, offset)
  res.json({ total, rows })
})

/* ---------- Alerts ---------- */
r.get('/admin/alerts', async (req, res) => {
  const one = async (sql) => Number((await db.prepare(sql).get()).c)
  const noIncharge = (await db.prepare("SELECT email FROM users WHERE incharge=''").all()).filter((u) => roleOf(u.email) !== 'admin').length
  const items = [
    { key: 'pending_donations', label: 'Donations waiting for approval', count: await one("SELECT COUNT(*) c FROM donations WHERE status='Pending'"), link: '/receipt/donation' },
    { key: 'pending_deposits', label: 'Deposits waiting for approval', count: await one("SELECT COUNT(*) c FROM deposits WHERE status='Pending'"), link: '/receipt/deposit' },
    { key: 'no_incharge', label: 'Logins not linked to an incharge', count: noIncharge, link: '/users/users' },
    { key: 'locked', label: 'Locked logins', count: await one('SELECT COUNT(*) c FROM users WHERE locked=1'), link: '/admin/sessions' },
    { key: 'empty_families', label: 'Families with no members', count: await one('SELECT COUNT(*) c FROM families f WHERE NOT EXISTS (SELECT 1 FROM members m WHERE m.family_id=f.id)'), link: '/admin/duplicates' },
    { key: 'dup_contacts', label: 'Phone numbers used by more than one member', count: await one("SELECT COUNT(*) c FROM (SELECT contact FROM members WHERE contact<>'' AND no_mobile=0 GROUP BY contact HAVING COUNT(*)>1) x"), link: '/admin/duplicates' },
    { key: 'dup_pan', label: 'PAN numbers used by more than one member', count: await one("SELECT COUNT(*) c FROM (SELECT pan FROM members WHERE pan<>'' GROUP BY pan HAVING COUNT(*)>1) x"), link: '/admin/duplicates' },
    { key: 'disabled_leaders_used', label: 'Disabled lay leaders still on records', count: await one("SELECT COUNT(*) c FROM donations d JOIN lay_leaders l ON l.incharge=d.incharge AND l.name=d.lay_leader WHERE l.active=0"), link: '/users/lay-leaders' },
  ]
  res.json({ items })
})

/* ---------- Bulk update ---------- */
const FAMILY_FIELDS = { title: 'Title', region: 'Family Region', country: 'Country', state: 'State', city: 'City', nationality: 'Donor Nationality', donor_source: 'Donor Source', address1: 'Address 1', address2: 'Address 2', address3: 'Address 3', pin_code: 'Pin Code', name: 'Name', contact: 'Contact' }
const MEMBER_FIELDS = { title: 'Title', nationality: 'Donor Nationality', denomination: 'Denomination', education: 'Education', occupation: 'Occupation', relationship: 'Relationship', gender: 'Gender', name: 'Name', contact: 'Contact', email: 'Email', pan: 'PAN', dob: 'Date of Birth', wedding_date: 'Wedding Date' }
const TABLES = { families: { fields: FAMILY_FIELDS, key: 'family_number', keyLabel: 'Family Number' }, members: { fields: MEMBER_FIELDS, key: 'donor_number', keyLabel: 'Donor Number' } }
// Returns an error text for a bad value, or '' when fine. Blank is allowed except for names.
const badValue = (field, v) => {
  if (field === 'name') return v.trim().length < 2 || v.length > 120 ? 'Name must be 2 to 120 characters' : ''
  if (v === '') return ''
  if (v.length > 200) return 'Too long'
  if (field === 'contact' && !/^\d{10}$/.test(v)) return 'Contact must be 10 digits'
  if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Invalid email'
  if (field === 'pan' && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v)) return 'Invalid PAN'
  if ((field === 'dob' || field === 'wedding_date') && !isDate(v)) return 'Date must be YYYY-MM-DD'
  if (field === 'region' && !regions().includes(v)) return 'Unknown region'
  return ''
}
const tableOf = (name) => (Object.hasOwn(TABLES, name) ? TABLES[name] : null)
const NOSET = ['name', 'contact', 'email', 'pan', 'dob', 'wedding_date'] // unique to each person: only the CSV update may change these
const setFields = (T) => Object.fromEntries(Object.entries(T.fields).filter(([k]) => !NOSET.includes(k)))
r.get('/admin/bulk/fields', (req, res) => res.json({ families: setFields(TABLES.families), members: setFields(TABLES.members), csv: { families: { key: TABLES.families.keyLabel, fields: Object.values(FAMILY_FIELDS) }, members: { key: TABLES.members.keyLabel, fields: Object.values(MEMBER_FIELDS) } } }))

// Set one field on many rows: POST { table, field, value | copy_from, where_field?, where_value?, apply }
r.post('/admin/bulk/set', async (req, res) => {
  const b = req.body || {}
  const T = tableOf(b.table); if (!T) return bad(res, 'Choose families or members.')
  const field = str(b.field), copy = str(b.copy_from), whereField = str(b.where_field)
  if (!Object.hasOwn(T.fields, field) || NOSET.includes(field)) return bad(res, 'Choose a field to change.')
  if (copy && !Object.hasOwn(T.fields, copy) && copy !== 'region') return bad(res, 'Choose a field to copy from.')
  if (whereField && !Object.hasOwn(T.fields, whereField)) return bad(res, 'Choose a field to filter on.')
  const value = typeof b.value === 'string' ? b.value.trim() : ''
  if (!copy) { const e = badValue(field, value); if (e) return bad(res, e) }
  const conds = [], args = []
  if (whereField) { conds.push(`${whereField}=?`); args.push(str(b.where_value)) }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = Number((await db.prepare(`SELECT COUNT(*) c FROM ${b.table}`).get()).c)
  const matched = Number((await db.prepare(`SELECT COUNT(*) c FROM ${b.table} ${where}`).get(...args)).c)
  const sample = await db.prepare(`SELECT ${T.key} AS number, name, ${field} AS current${copy ? `, ${copy} AS "new"` : ''} FROM ${b.table} ${where} ORDER BY id LIMIT 5`).all(...args)
  if (!b.apply) return res.json({ total, matched, sample: sample.map((s) => ({ ...s, new: copy ? s.new : value })) })
  const i = copy ? await db.prepare(`UPDATE ${b.table} SET ${field}=${copy} ${where}`).run(...args) : await db.prepare(`UPDATE ${b.table} SET ${field}=? ${where}`).run(value, ...args)
  res.json({ ok: true, updated: i.changes })
})

// Update rows from a CSV: first column is the Donor Number / Family Number, the other columns are field names (see /admin/bulk/fields).
const csvBody = express.raw({ type: '*/*', limit: '5mb' })
r.post('/admin/bulk/csv', csvBody, async (req, res) => {
  const T = tableOf(String(req.query.table)); if (!T) return bad(res, 'Choose families or members.')
  const rows = parseCsv(Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '')
  if (rows.length < 2) return bad(res, 'The file needs a header row and at least one data row.')
  const labelToField = Object.fromEntries(Object.entries(T.fields).flatMap(([k, l]) => [[l.toLowerCase(), k], [k, k]]))
  const head = rows[0].map((h) => h.trim().toLowerCase())
  const keyIdx = head.findIndex((h) => h === T.keyLabel.toLowerCase() || h === T.key)
  if (keyIdx < 0) return bad(res, `The file needs a "${T.keyLabel}" column.`)
  const cols = head.map((h, i) => ({ i, field: i === keyIdx ? null : labelToField[h] })).filter((c) => c.i !== keyIdx)
  const unknown = cols.filter((c) => !c.field).map((c) => rows[0][c.i].trim() || `(column ${c.i + 1})`)
  if (unknown.length) return bad(res, `Unknown column(s): ${unknown.join(', ')}. Allowed: ${Object.values(T.fields).join(', ')}.`)
  if (!cols.length) return bad(res, 'The file has no columns to update.')
  const found = new Map((await db.prepare(`SELECT id, ${T.key} AS num FROM ${req.query.table}`).all()).map((x) => [String(x.num).toLowerCase(), x.id]))
  const problems = [], updates = []
  rows.slice(1).forEach((row, n) => {
    const num = (row[keyIdx] || '').trim(); const line = n + 2
    const id = found.get(num.toLowerCase())
    if (!id) { problems.push(`Row ${line}: ${T.keyLabel} "${num}" not found`); return }
    const set = {}
    for (const c of cols) {
      const v = (row[c.i] || '').trim()
      if (v === '' && c.field !== 'name') continue // blank cells leave the value alone
      const e = badValue(c.field, v); if (e) { problems.push(`Row ${line}: ${T.fields[c.field]} - ${e}`); continue }
      set[c.field] = v
    }
    if (Object.keys(set).length) updates.push({ id, set })
  })
  const summary = { rows: rows.length - 1, to_update: updates.length, problems: problems.slice(0, 30), problem_count: problems.length }
  if (req.query.apply !== '1') return res.json(summary)
  if (problems.length) return res.status(400).json({ error: `Fix the ${problems.length} problem(s) in the file first.`, ...summary })
  await db.tx(async (t) => { for (const u of updates) { const ks = Object.keys(u.set); await t.prepare(`UPDATE ${req.query.table} SET ${ks.map((k) => `${k}=?`).join(',')} WHERE id=?`).run(...ks.map((k) => u.set[k]), u.id) } })
  res.json({ ok: true, updated: updates.length })
})

// Change the user (owner) of a donation.
r.post('/admin/bulk/donation-user', async (req, res) => {
  const rec = str(req.body?.receipt_number), email = str(req.body?.email).toLowerCase()
  const d = await db.prepare('SELECT id, created_by FROM donations WHERE lower(receipt_number)=lower(?)').get(rec)
  if (!d) return bad(res, `Receipt ${rec || ''} not found.`, 404)
  if (!await db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return bad(res, 'Choose an existing user.')
  await db.prepare('UPDATE donations SET created_by=? WHERE id=?').run(email, d.id)
  res.json({ ok: true, was: d.created_by })
})

/* ---------- Duplicates ---------- */
const MFILL = ['email', 'pan', 'contact', 'dob', 'wedding_date', 'gender', 'title', 'nationality', 'denomination', 'education', 'occupation', 'relationship']
r.get('/admin/duplicates', async (req, res) => {
  if (req.query.type === 'families') {
    const keys = await db.prepare("SELECT lower(name) n, lower(region) rg FROM families GROUP BY lower(name), lower(region) HAVING COUNT(*)>1 ORDER BY 1,2 LIMIT 200").all()
    const groups = []
    for (const k of keys) {
      const items = await db.prepare('SELECT f.id, f.family_number, f.name, f.region, f.contact, f.incharge, (SELECT COUNT(*) FROM members m WHERE m.family_id=f.id) AS members FROM families f WHERE lower(f.name)=? AND lower(f.region)=? ORDER BY f.id').all(k.n, k.rg)
      groups.push({ key: `${items[0].name} (${items[0].region})`, items })
    }
    return res.json({ groups })
  }
  const M = 'm.id, m.donor_number, m.name, m.contact, m.pan, m.email, m.incharge, f.name AS family, (SELECT COUNT(*) FROM donations d WHERE d.member_id=m.id) AS donations'
  const groups = []
  for (const [col, label, extra] of [['contact', 'Phone', " AND no_mobile=0"], ['pan', 'PAN', '']]) {
    const keys = await db.prepare(`SELECT ${col} v FROM members WHERE ${col}<>''${extra} GROUP BY ${col} HAVING COUNT(*)>1 ORDER BY 1 LIMIT 200`).all()
    for (const k of keys) groups.push({ key: `${label}: ${k.v}`, items: await db.prepare(`SELECT ${M} FROM members m JOIN families f ON f.id=m.family_id WHERE m.${col}=?${extra.replace('no_mobile', 'm.no_mobile')} ORDER BY m.id`).all(k.v) })
  }
  res.json({ groups })
})
// Merge duplicates: everything of the removed records moves to the kept one.
r.post('/admin/duplicates/merge', async (req, res) => {
  const type = req.body?.type === 'families' ? 'families' : 'members'
  const keep = Number(req.body?.keep_id), remove = [...new Set((req.body?.remove_ids || []).map(Number))].filter((n) => Number.isInteger(n) && n > 0 && n !== keep)
  if (!Number.isInteger(keep) || keep < 1 || !remove.length) return bad(res, 'Choose the record to keep and at least one to merge into it.')
  if (!await db.prepare(`SELECT 1 FROM ${type} WHERE id=?`).get(keep)) return bad(res, 'The record to keep was not found.', 404)
  const ph = remove.map(() => '?').join(',')
  await db.tx(async (t) => {
    if (type === 'families') {
      await t.prepare(`UPDATE members SET family_id=? WHERE family_id IN (${ph})`).run(keep, ...remove)
      await t.prepare(`DELETE FROM families WHERE id IN (${ph})`).run(...remove)
    } else {
      const kept = await t.prepare('SELECT * FROM members WHERE id=?').get(keep)
      for (const rid of remove) {
        const gone = await t.prepare('SELECT * FROM members WHERE id=?').get(rid)
        if (!gone) continue
        for (const c of MFILL) if (!kept[c] && gone[c]) { await t.prepare(`UPDATE members SET ${c}=? WHERE id=?`).run(gone[c], keep); kept[c] = gone[c] }
      }
      await t.prepare(`UPDATE donations SET member_id=? WHERE member_id IN (${ph})`).run(keep, ...remove)
      await t.prepare(`UPDATE box_allocations SET member_id=? WHERE member_id IN (${ph})`).run(keep, ...remove)
      await t.prepare(`DELETE FROM members WHERE id IN (${ph})`).run(...remove)
    }
  })
  res.json({ ok: true })
})

/* ---------- Reminders (birthdays and wedding anniversaries) ---------- */
const DEFAULTS = {
  receipt_address: '', receipt_phones: '', receipt_email: '', receipt_website: '', receipt_reg_no: '',
  idle_minutes: '10',
  birthday_msg: 'Dear {name}, wishing you a blessed birthday! May God bless you abundantly. - UGMS',
  anniversary_msg: 'Dear {name}, wishing you a blessed wedding anniversary! May God bless your family. - UGMS',
}
const getSettings = async () => ({ ...DEFAULTS, ...Object.fromEntries((await db.prepare('SELECT key, value FROM settings').all()).map((x) => [x.key, x.value])) })
r.get('/admin/reminders', async (req, res) => {
  const days = Math.min(30, Math.max(0, Number(req.query.days) || 7))
  const mds = [], dates = []
  for (let i = 0; i <= days; i++) { const d = new Date(Date.now() + i * 86400000); dates.push(ymd(d)); mds.push(ymd(d).slice(5)) }
  const list = async (field) => {
    const rows = await db.prepare(`SELECT id, donor_number, CONCAT_WS(' ', NULLIF(title,''), name) AS name, contact, email, incharge, ${field} AS date FROM members WHERE ${field}<>'' AND substr(${field},6,5) IN (${mds.map(() => '?').join(',')}) ORDER BY substr(${field},6,5), name`).all(...mds)
    return rows.map((x) => ({ ...x, days_away: mds.indexOf(x.date.slice(5)), years: Number(dates[0].slice(0, 4)) - Number(x.date.slice(0, 4)) + (mds.indexOf(x.date.slice(5)) >= 0 && x.date.slice(5) < dates[0].slice(5) ? 1 : 0) }))
  }
  const s = await getSettings()
  res.json({ days, birthdays: await list('dob'), anniversaries: await list('wedding_date'), templates: { birthday: s.birthday_msg, anniversary: s.anniversary_msg } })
})

/* ---------- Sessions ---------- */
const age = (t) => (t ? (Date.now() - Date.parse(`${t.replace(' ', 'T')}Z`)) / 60000 : Infinity)
r.get('/admin/sessions', async (req, res) => {
  const rows = await db.prepare('SELECT id, email, name, incharge, last_login, last_seen, locked FROM users ORDER BY id').all()
  res.json({ rows: rows.map((u) => ({ ...u, locked: !!u.locked, role: roleOf(u.email) === 'admin' ? 'Admin' : 'Moderator', online: age(u.last_seen) < 10 })) })
})
const sessionAct = async (req, res, sql, label) => {
  const n = idParam(req, res); if (n === null) return
  if (n === req.user.sub) return bad(res, `You cannot ${label} your own login.`)
  const i = await db.prepare(sql).run(n)
  i.changes ? res.json({ ok: true }) : bad(res, 'Not found', 404)
}
r.post('/admin/sessions/:id/signout', (req, res) => sessionAct(req, res, 'UPDATE users SET token_ver=token_ver+1 WHERE id=?', 'sign out'))
r.post('/admin/sessions/:id/lock', (req, res) => sessionAct(req, res, 'UPDATE users SET locked=1, token_ver=token_ver+1 WHERE id=?', 'lock'))
r.post('/admin/sessions/:id/unlock', (req, res) => sessionAct(req, res, 'UPDATE users SET locked=0 WHERE id=?', 'unlock'))

/* ---------- Backup and restore ---------- */
const BACKUP_DIR = path.join(DATA_DIR, 'backups')
const NAME = /^ugms-(auto|manual|prerestore)-[0-9T:-]+\.json\.gz$/
const tableList = async () => (await db.all("SELECT table_name AS t FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY 1")).map((x) => x.t)
const dump = async () => {
  const tables = {}
  for (const t of await tableList()) {
    tables[t] = (await db.all(`SELECT * FROM "${t}"`)).map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Buffer.isBuffer(v) ? `\\x${v.toString('hex')}` : v])))
  }
  return gzipSync(Buffer.from(JSON.stringify({ app: 'ugms', version: 1, created: now(), tables })))
}
const writeBackup = async (kind) => {
  mkdirSync(BACKUP_DIR, { recursive: true })
  const name = `ugms-${kind}-${now().replace(' ', 'T').replace(/:/g, '-')}.json.gz`
  writeFileSync(path.join(BACKUP_DIR, name), await dump())
  return name
}
const listBackups = () => (existsSync(BACKUP_DIR) ? readdirSync(BACKUP_DIR) : []).filter((n) => NAME.test(n)).map((name) => { const s = statSync(path.join(BACKUP_DIR, name)); return { name, size: s.size, created: s.mtime.toISOString().slice(0, 19).replace('T', ' '), kind: name.split('-')[1] } }).sort((a, b) => (a.name < b.name ? 1 : -1))
const prune = () => { // keep the newest 14 automatic backups and 30 manual ones
  for (const [kind, keep] of [['auto', 14], ['manual', 30], ['prerestore', 5]]) for (const b of listBackups().filter((x) => x.kind === kind).slice(keep)) try { unlinkSync(path.join(BACKUP_DIR, b.name)) } catch { /* already gone */ }
}
/* Off-server copy: each daily backup is also emailed, so losing the server does not lose the data.
   Set UGMS_BACKUP_EMAIL_TO (comma separated) plus SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASS and optionally SMTP_FROM. */
const OFFSITE_STATE = path.join(BACKUP_DIR, 'offsite.json')
const offsiteTo = () => String(process.env.UGMS_BACKUP_EMAIL_TO || '').split(',').map((x) => x.trim()).filter(Boolean)
const offsiteReady = () => !!(offsiteTo().length && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
const offsiteLast = () => { try { return JSON.parse(readFileSync(OFFSITE_STATE, 'utf8')) } catch { return null } }
const MAX_MAIL = 20 * 1024 * 1024
async function sendOffsite(name) {
  const file = path.join(BACKUP_DIR, name)
  const record = (x) => { mkdirSync(BACKUP_DIR, { recursive: true }); writeFileSync(OFFSITE_STATE, JSON.stringify({ at: now(), name, to: offsiteTo(), ...x })) }
  try {
    if (!offsiteReady()) throw new Error('Email backup is not set up on the server.')
    if (statSync(file).size > MAX_MAIL) throw new Error('The backup is larger than 20 MB, too big to email.')
    const port = Number(process.env.SMTP_PORT) || 587
    const mail = nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } })
    await mail.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: offsiteTo(), subject: `UGMS backup ${name}`, text: `Automatic UGMS data backup, ${name}.\n\nKeep this email private: it holds all donor and donation data. Restore it from Admin > Backup & Restore > Restore From a File.`, attachments: [{ filename: name, path: file }] })
    record({ ok: true }); return { ok: true }
  } catch (e) { record({ ok: false, error: String(e.message).slice(0, 300) }); throw e }
}
const newest = (kinds) => listBackups().find((b) => kinds.includes(b.kind))

// One automatic backup per day: checked at start and every hour. A daily email that failed is retried on the next check.
export function startAutoBackup() {
  const tick = async () => {
    try {
      if (!listBackups().some((b) => b.kind === 'auto' && b.created.slice(0, 10) === ymd())) { await writeBackup('auto'); prune() }
    } catch (e) { console.error('Automatic backup failed:', e.message) }
    try {
      const today = newest(['auto'])
      const last = offsiteLast()
      if (offsiteReady() && today && today.created.slice(0, 10) === ymd() && !(last?.ok && last.name === today.name)) await sendOffsite(today.name)
    } catch (e) { console.error('Emailing the backup failed:', e.message) }
  }
  setTimeout(tick, 15000); setInterval(tick, 3600000).unref()
}
r.get('/admin/backups', (req, res) => res.json({ rows: listBackups(), offsite: { configured: offsiteReady(), to: offsiteTo(), last: offsiteLast() } }))
r.post('/admin/backups/email', async (req, res) => { // emails the newest backup now
  if (!offsiteReady()) return bad(res, 'Email backup is not set up on the server yet (UGMS_BACKUP_EMAIL_TO and SMTP_* settings).', 409)
  const b = newest(['auto', 'manual']); if (!b) return bad(res, 'Make a backup first.', 409)
  try { await sendOffsite(b.name) } catch (e) { return bad(res, `Could not send the email: ${e.message}`, 502) }
  res.json({ name: b.name, to: offsiteTo() })
})
r.post('/admin/backups', async (req, res) => { const name = await writeBackup('manual'); prune(); res.status(201).json({ name }) })
r.get('/admin/backups/:name', (req, res) => {
  if (!NAME.test(req.params.name) || !existsSync(path.join(BACKUP_DIR, req.params.name))) return bad(res, 'Backup not found.', 404)
  res.download(path.join(BACKUP_DIR, req.params.name))
})
r.delete('/admin/backups/:name', (req, res) => {
  if (!NAME.test(req.params.name) || !existsSync(path.join(BACKUP_DIR, req.params.name))) return bad(res, 'Backup not found.', 404)
  unlinkSync(path.join(BACKUP_DIR, req.params.name)); res.json({ ok: true })
})

// Replaces ALL data with the contents of a backup. A safety backup of the current data is written first.
async function restore(buf) {
  let data
  try { data = JSON.parse(gunzipSync(buf).toString('utf8')) } catch { throw Object.assign(new Error('This is not a valid UGMS backup file.'), { status: 400 }) }
  if (data?.app !== 'ugms' || typeof data.tables !== 'object') throw Object.assign(new Error('This is not a valid UGMS backup file.'), { status: 400 })
  const known = await tableList()
  const names = Object.keys(data.tables).filter((t) => known.includes(t))
  if (!names.length) throw Object.assign(new Error('The backup has no tables this app knows.'), { status: 400 })
  // parents before children, from the foreign keys
  const fks = await db.all("SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent FROM pg_constraint c WHERE c.contype='f' AND c.connamespace='public'::regnamespace")
  const order = [], seen = new Set()
  const visit = (t) => { if (seen.has(t)) return; seen.add(t); for (const f of fks) if (f.child.replace(/"/g, '') === t && f.parent.replace(/"/g, '') !== t && names.includes(f.parent.replace(/"/g, ''))) visit(f.parent.replace(/"/g, '')); order.push(t) }
  names.forEach(visit)
  const safety = await writeBackup('prerestore')
  await db.tx(async (t) => {
    await t.exec(`TRUNCATE ${known.map((x) => `"${x}"`).join(', ')} RESTART IDENTITY CASCADE`)
    for (const name of order) {
      const rows = data.tables[name]
      if (!Array.isArray(rows) || !rows.length) continue
      for (let i = 0; i < rows.length; i += 500) await t.all(`INSERT INTO "${name}" SELECT * FROM json_populate_recordset(null::"${name}", ?::json)`, JSON.stringify(rows.slice(i, i + 500)))
      const hasId = await t.get("SELECT 1 AS x FROM information_schema.columns WHERE table_schema='public' AND table_name=? AND column_name='id'", name)
      const seq = hasId && await t.get('SELECT pg_get_serial_sequence(?, ?) AS s', `"${name}"`, 'id')
      if (seq?.s) await t.get('SELECT setval(?, (SELECT COALESCE(MAX(id), 1) FROM "' + name + '"), (SELECT COUNT(*) > 0 FROM "' + name + '"))', seq.s)
    }
  })
  await refreshIncharges(); await loadNames()
  return { safety, tables: names.length, rows: names.reduce((n, t) => n + (data.tables[t]?.length || 0), 0) }
}
const fileBody = express.raw({ type: '*/*', limit: '300mb' })
const needConfirm = (req, res) => (req.query.confirm === 'RESTORE' ? false : (bad(res, 'Type RESTORE to confirm.'), true))
r.post('/admin/restore', fileBody, async (req, res) => {
  if (needConfirm(req, res)) return
  if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, 'Choose a backup file.')
  try { res.json({ ok: true, ...await restore(req.body) }) } catch (e) { if (e.status) return bad(res, e.message); throw e }
})
r.post('/admin/restore/:name', async (req, res) => {
  if (needConfirm(req, res)) return
  if (!NAME.test(req.params.name) || !existsSync(path.join(BACKUP_DIR, req.params.name))) return bad(res, 'Backup not found.', 404)
  try { res.json({ ok: true, ...await restore(readFileSync(path.join(BACKUP_DIR, req.params.name))) }) } catch (e) { if (e.status) return bad(res, e.message); throw e }
})

/* ---------- Settings ---------- */
// Any signed-in user can read these (the receipt and the idle timeout use them); only the founder can change them.
r.get('/settings', async (req, res) => res.json(await getSettings()))
r.put('/admin/settings', async (req, res) => {
  const b = req.body || {}
  const out = {}
  for (const k of Object.keys(DEFAULTS)) if (typeof b[k] === 'string') out[k] = b[k].trim()
  const idle = Number(out.idle_minutes)
  if ('idle_minutes' in out && (!Number.isInteger(idle) || idle < 1 || idle > 480)) return bad(res, 'Idle timeout must be a whole number of minutes from 1 to 480.')
  for (const k of ['receipt_address', 'birthday_msg', 'anniversary_msg']) if ((out[k] || '').length > 500) return bad(res, 'That text is too long (max 500 characters).')
  for (const k of ['receipt_phones', 'receipt_email', 'receipt_website', 'receipt_reg_no']) if ((out[k] || '').length > 120) return bad(res, 'That text is too long (max 120 characters).')
  await db.tx(async (t) => { for (const [k, v] of Object.entries(out)) await t.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value').run(k, v) })
  res.json({ ok: true })
})

export { getSettings }
export default r
