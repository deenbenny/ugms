import { Router } from 'express'
import { db } from './db.js'
import { INCHARGES, FISCAL_YEARS, ACCOUNTS, REFERENCE_REQUIRED, GENDERS, titles, relationships, denominations, educations, contactTypes, nationalities, donationIncharges, layLeaders, countries, states, donorSources, regions, donorTypes, paymentTypes, recurringTypes, magazines } from './lookups.js'
import { uploadExists } from './files.js'
import { canDelete } from './permissions.js'
import { str, bad, paging, like, orderBy, colFilters, idParam as id, isDate, today, scoped, scopeIncharge, inScope } from './util.js'

const r = Router()
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/
// Next number in a series (UFM00109, UM00109): one more than the highest number already in use, not the row id, so gaps from
// deleted rows are never reused or skipped past. table/col/prefix are fixed in this file. A lock keeps two saves at once apart.
async function nextNumber(t, table, col, prefix) {
  await t.prepare('SELECT pg_advisory_xact_lock(?)').get(table === 'families' ? 7101 : 7102)
  const row = await t.prepare(`SELECT COALESCE(MAX(CAST(SUBSTRING(${col} FROM ${prefix.length + 1}) AS INTEGER)), 0) + 1 AS n FROM ${table} WHERE ${col} ~ ?`).get(`^${prefix}[0-9]+$`)
  return prefix + String(row.n).padStart(5, '0')
}
const NO_MOBILE_CONTACT = '9620591818' // contact stored for families and family members without a mobile number

// A lay leader must work under the record's incharge. On families and members, a login linked to an incharge may set one of its own incharge's lay leaders;
// on organizations such logins cannot set one: new records get none, edits keep the saved one.
const SCOPED_LL = ['families', 'members']
async function llOk(req, res, data, table, rowId) { // table is always a fixed name from the caller
  if (req.scope != null && !SCOPED_LL.includes(table)) data.lay_leader = rowId ? ((await db.prepare(`SELECT lay_leader FROM ${table} WHERE id=?`).get(rowId))?.lay_leader || '') : ''
  if (data.lay_leader && !(await layLeaders(data.incharge)).includes(data.lay_leader)) { bad(res, 'Select a valid lay leader.'); return false }
  return true
}
// Validates the fields shared by the three forms. Returns { data } or { error }.
function parse(body, { needFamily, needType } = {}) {
  const first_name = str(body.first_name), middle_name = str(body.middle_name), last_name = str(body.last_name)
  const name = needFamily ? [first_name || str(body.name), middle_name, last_name].filter(Boolean).join(' ') : str(body.name)
  const [incharge, lay_leader = ''] = str(body.incharge).split('_LL_') // "Incharge" or "Incharge_LL_LayLeader"
  const no_mobile = body.no_mobile ? 1 : 0
  const contact = no_mobile ? (needType ? '' : NO_MOBILE_CONTACT) : str(body.contact)
  const pan = str(body.pan).toUpperCase()
  if (!name || name.length > 120) return { error: 'Name is required (max 120 characters).' }
  if (!INCHARGES.includes(incharge)) return { error: 'Select an incharge.' }
  if (!no_mobile && !/^\d{10}$/.test(contact)) return { error: 'Enter a 10-digit contact number.' }
  if (pan && !PAN.test(pan)) return { error: 'Enter a valid PAN number (e.g. ABCDE1234F).' }
  const data = { name, incharge, lay_leader, no_mobile, contact, pan, communicate: body.communicate === false || body.communicate === 0 ? 0 : 1 }
  if (!needFamily) {
    data.region = str(body.region)
    if (!regions().includes(data.region)) return { error: 'Select a region.' }
  }
  if (needFamily) {
    const dob = str(body.dob), wedding = str(body.wedding_date), gender = str(body.gender)
    const magList = (Array.isArray(body.magazine) ? body.magazine : str(body.magazine).split(',')).map((x) => str(x)).filter(Boolean)
    const magazine = magList.join(',')
    if (dob && (!isDate(dob) || dob > today())) return { error: 'Enter a valid date of birth.' }
    if (wedding && (!isDate(wedding) || wedding > today())) return { error: 'Enter a valid wedding anniversary date.' }
    if (gender && !GENDERS.includes(gender)) return { error: 'Select a valid gender.' }
    if (magList.some((m) => !magazines().includes(m))) return { error: 'Select a valid magazine.' }
    const pick = (k, list, label) => { const v = str(body[k]); if (v && !list.includes(v)) return { error: `Select a valid ${label}.` }; return { v } }
    const extra = {}
    for (const [k, list, label] of [['title', titles(), 'title'], ['relationship', relationships(), 'relationship'], ['nationality', nationalities(), 'nationality'], ['denomination', denominations(), 'denomination'], ['education', educations(), 'education']]) {
      const r = pick(k, list, label); if (r.error) return r; extra[k] = r.v
    }
    const email = str(body.email), aadhar = str(body.aadhar), membership_date = str(body.membership_date)
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' }
    if (aadhar && !/^\d{12}$/.test(aadhar)) return { error: 'Enter a valid 12-digit Aadhar number.' }
    if (membership_date && !isDate(membership_date)) return { error: 'Enter a valid membership date.' }
    const extras = Array.isArray(body.additional_contacts) ? body.additional_contacts : []
    const additional = []
    for (const c of extras) {
      const type = str(c?.type), number = str(c?.number)
      if (!type && !number) continue
      if (!contactTypes().includes(type)) return { error: 'Select a type for each additional contact.' }
      if (!/^\d{10}$/.test(number)) return { error: 'Enter a 10-digit number for each additional contact.' }
      additional.push({ type, number })
    }
    Object.assign(data, extra, { dob, wedding_date: wedding, gender, magazine, first_name: first_name || str(body.name), middle_name, last_name, email, aadhar, membership_date,
      occupation: str(body.occupation), mission_interest: str(body.mission_interest), notes: str(body.notes), additional_contacts: JSON.stringify(additional) })
  }
  if (needType) {
    data.donor_type = str(body.donor_type)
    if (!donorTypes().includes(data.donor_type)) return { error: 'Select a donor type.' }
  }
  return { data }
}

r.get('/lookups', async (req, res) => res.json({ countries: countries(), states: states(), donorSources: donorSources(), scope: req.scope, donationIncharges: await donationIncharges(req.scope), regions: regions(), incharges: INCHARGES, donorTypes: donorTypes(), paymentTypes: paymentTypes(), fiscalYears: FISCAL_YEARS, accounts: ACCOUNTS, recurring: recurringTypes(), referenceRequired: REFERENCE_REQUIRED, genders: GENDERS, magazines: magazines(), titles: titles(), relationships: relationships(), nationalities: nationalities(), denominations: denominations(), educations: educations(), contactTypes: contactTypes() }))
// Admins (the founder) see every user. Everyone else sees only themselves and the logins linked to their own incharge.
r.get('/users/options', async (req, res) => {
  const rows = req.scope == null
    ? await db.prepare('SELECT email FROM users ORDER BY email').all()
    : await db.prepare('SELECT email FROM users WHERE id=? OR (incharge<>\'\' AND incharge=?) ORDER BY email').all(req.user.sub, req.scope)
  res.json(rows.map((u) => u.email))
})

/* ---------- Families ---------- */
r.get('/families/options', async (req, res) => {
  const conds = [], args = []; scoped(req, 'incharge', conds, args)
  res.json(await db.prepare(`SELECT id, name FROM families ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''} ORDER BY name`).all(...args))
})
const FAMILY_COLS = { family_number: 'family_number', title: 'title', name: "CONCAT_WS(' ', NULLIF(title, ''), name)", region: 'region', nationality: 'nationality', contact: 'contact', incharge: 'incharge', address1: 'address1', address2: 'address2', address3: 'address3', city: 'city', state: 'state', country: 'country', pin_code: 'pin_code', donor_source: 'donor_source', notes: 'notes' }
r.get('/families', async (req, res) => {
  const { size, offset } = paging(req.query)
  const w = like({ name: 'name', number: 'family_number', phone: 'contact' }, req.query)
  const conds = w ? [w.sql] : [], args = w ? [w.arg] : []
  colFilters(FAMILY_COLS, req.query, conds, args)
  scoped(req, 'incharge', conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM families ${where}`).get(...args)).c
  const sortBy = orderBy(req.query, Object.fromEntries(Object.entries(FAMILY_COLS).map(([k, c]) => [k, k === 'family_number' ? c : `lower(${c})`])), 'id ASC', 'id ASC')
  const rows = await db.prepare(`SELECT * FROM families ${where} ORDER BY ${sortBy} LIMIT ? OFFSET ?`).all(...args, size, offset)
  res.json({ rows, total })
})
// Extra family details: address, country/state, PIN, nationality, donor source, notes and the scanned form. `cur` is the saved row (edit), whose old values stay allowed.
async function familyExtra(b, data, cur = {}) {
  for (const k of ['address1', 'address2', 'address3', 'city']) { data[k] = str(b[k]); if (data[k].length > 200) return { error: 'Address and city can be at most 200 characters.' } }
  data.pin_code = str(b.pin_code)
  if (data.pin_code && !/^[0-9A-Za-z \-]{3,10}$/.test(data.pin_code)) return { error: 'Enter a valid PIN code.' }
  for (const [k, list, label] of [['title', titles(), 'title'], ['country', countries(), 'country'], ['state', states(), 'state'], ['nationality', nationalities(), 'nationality'], ['donor_source', donorSources(), 'donor source']]) {
    data[k] = str(b[k])
    if (data[k] && !list.includes(data[k]) && data[k] !== cur[k]) return { error: `Select a valid ${label}.` }
  }
  data.notes = str(b.notes)
  if (data.notes.length > 1000) return { error: 'Notes can be at most 1000 characters.' }
  data.scan_file = str(b.scan_file)
  if (data.scan_file && data.scan_file !== cur.scan_file && !(await uploadExists(data.scan_file))) return { error: 'The uploaded file was not found. Upload it again.' }
  return {}
}
const FAMILY_EXTRA = ['title', 'address1', 'address2', 'address3', 'city', 'country', 'state', 'pin_code', 'nationality', 'donor_source', 'notes', 'scan_file']
r.post('/families', async (req, res) => {
  const { data, error } = parse(req.body || {})
  if (error) return bad(res, error)
  const ex = await familyExtra(req.body || {}, data); if (ex.error) return bad(res, ex.error)
  if (!scopeIncharge(req, res, data)) return
  if (!await llOk(req, res, data, 'families', null)) return
  // A new family also gets a matching member record (same name, contact and incharge), created in the same transaction.
  const out = await db.tx(async (t) => {
    const info = await t.prepare('INSERT INTO families (family_number,name,region,contact,no_mobile,incharge,communicate,created_by,lay_leader,' + FAMILY_EXTRA.join(',') + ') VALUES (?,?,?,?,?,?,?,?,?,' + FAMILY_EXTRA.map(() => '?').join(',') + ')')
      .run(`TMP${Date.now()}${Math.random()}`, data.name, data.region, data.contact, data.no_mobile, data.incharge, data.communicate, req.user.email, data.lay_leader, ...FAMILY_EXTRA.map((k) => data[k]))
    const fid = Number(info.lastInsertRowid)
    await t.prepare('UPDATE families SET family_number=? WHERE id=?').run(await nextNumber(t, 'families', 'family_number', 'UFM'), fid)
    const m = await t.prepare('INSERT INTO members (donor_number,family_id,name,first_name,title,contact,no_mobile,incharge,lay_leader,communicate,membership_date,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(`TMP${Date.now()}${Math.random()}`, fid, data.name, data.name, data.title, data.contact, data.no_mobile, data.incharge, data.lay_leader, data.communicate, today(), req.user.email)
    const mid = Number(m.lastInsertRowid)
    await t.prepare('UPDATE members SET donor_number=? WHERE id=?').run(await nextNumber(t, 'members', 'donor_number', 'UM'), mid)
    return { id: fid, member_id: mid }
  })
  res.status(201).json(out)
})
r.put('/families/:id', async (req, res) => {
  const n = id(req, res); if (n === null) return
  const { data, error } = parse(req.body || {})
  if (error) return bad(res, error)
  if (!await inScope(db, req, 'families', n)) return bad(res, 'Not found', 404)
  if (!scopeIncharge(req, res, data)) return
  if (!await llOk(req, res, data, 'families', n)) return
  const old = await db.prepare('SELECT * FROM families WHERE id=?').get(n) || {}
  const ex = await familyExtra(req.body || {}, data, old); if (ex.error) return bad(res, ex.error)
  if (!canDelete(req.user.email)) { data.incharge = old.incharge; if (data.lay_leader && !(await layLeaders(old.incharge)).includes(data.lay_leader)) data.lay_leader = old.lay_leader } // only the founder can change the incharge (a login linked to an incharge may still choose its own lay leaders)
  const changes = await db.tx(async (t) => {
    const info = await t.prepare('UPDATE families SET name=?,region=?,contact=?,no_mobile=?,incharge=?,lay_leader=?,communicate=?,' + FAMILY_EXTRA.map((k) => `${k}=?`).join(',') + ' WHERE id=?')
      .run(data.name, data.region, data.contact, data.no_mobile, data.incharge, data.lay_leader, data.communicate, ...FAMILY_EXTRA.map((k) => data[k]), n)
    if (!info.changes) return 0
    // A change to the family flows to its members, but only where the member still had the family's old value: details a member
    // has set for themselves (their own phone number, a different name) are left alone.
    if (data.name !== old.name) await t.prepare('UPDATE members SET first_name=CASE WHEN first_name=? THEN ? ELSE first_name END, name=? WHERE family_id=? AND name=?').run(old.name, data.name, data.name, n, old.name)
    if (data.title !== old.title) await t.prepare("UPDATE members SET title=? WHERE family_id=? AND name=? AND (title=? OR title='')").run(data.title, n, data.name, old.title || '')
    if (data.contact !== old.contact || data.no_mobile !== old.no_mobile) await t.prepare('UPDATE members SET contact=?, no_mobile=? WHERE family_id=? AND contact=? AND no_mobile=?').run(data.contact, data.no_mobile, n, old.contact, old.no_mobile)
    if (data.incharge !== old.incharge) await t.prepare('UPDATE members SET incharge=? WHERE family_id=? AND incharge=?').run(data.incharge, n, old.incharge)
    if (data.lay_leader !== old.lay_leader) await t.prepare('UPDATE members SET lay_leader=? WHERE family_id=? AND lay_leader=?').run(data.lay_leader, n, old.lay_leader)
    if (data.communicate !== old.communicate) await t.prepare('UPDATE members SET communicate=? WHERE family_id=? AND communicate=?').run(data.communicate, n, old.communicate)
    if (data.nationality !== old.nationality) await t.prepare("UPDATE members SET nationality=? WHERE family_id=? AND (nationality=? OR nationality='')").run(data.nationality, n, old.nationality)
    return info.changes
  })
  changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' })
})

/* ---------- Members ---------- */
const MEMBER_SELECT = 'SELECT m.*, f.name AS family_name FROM members m LEFT JOIN families f ON f.id = m.family_id'
const MEMBER_COLS = { donor_number: 'm.donor_number', title: 'm.title', name: "CONCAT_WS(' ', NULLIF(m.title, ''), m.name)", contact: 'm.contact', email: 'm.email', incharge: 'm.incharge', membership_date: 'm.membership_date', dob: 'm.dob', pan: 'm.pan', donor_type: 'm.donor_type', status: 'm.status', family_name: 'f.name', gender: 'm.gender', relationship: 'm.relationship', nationality: 'm.nationality', education: 'm.education', occupation: 'm.occupation', notes: 'm.notes' }
r.get('/members', async (req, res) => {
  const { size, offset } = paging(req.query)
  const conds = [], args = []
  const w = like({ name: 'm.name', number: 'm.donor_number', phone: 'm.contact', family: 'f.name', incharge: 'm.incharge' }, req.query)
  if (w) { conds.push(w.sql); args.push(w.arg) }
  colFilters(MEMBER_COLS, req.query, conds, args)
  scoped(req, 'm.incharge', conds, args)
  if (/^\d+$/.test(req.query.family_id || '')) { conds.push('m.family_id = ?'); args.push(Number(req.query.family_id)) }
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '')) { conds.push('m.membership_date >= ?'); args.push(req.query.from) }
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '')) { conds.push('m.membership_date <= ?'); args.push(req.query.to) }
  if (['Active', 'InActive'].includes(req.query.status)) { conds.push('m.status = ?'); args.push(req.query.status) }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM members m LEFT JOIN families f ON f.id = m.family_id ${where}`).get(...args)).c
  const sortBy = orderBy(req.query, { donor_number: 'm.donor_number', title: 'lower(m.title)', name: "lower(CONCAT_WS(' ', NULLIF(m.title, ''), m.name))", contact: 'm.contact', email: 'lower(m.email)', incharge: 'lower(m.incharge)', membership_date: 'm.membership_date', dob: 'm.dob', pan: 'm.pan', donor_type: 'lower(m.donor_type)', status: 'm.status' }, 'm.id ASC', 'm.id ASC')
  const rows = await db.prepare(`${MEMBER_SELECT} ${where} ORDER BY ${sortBy} LIMIT ? OFFSET ?`).all(...args, size, offset)
  res.json({ rows, total })
})
r.post('/members', async (req, res) => {
  const { data, error } = parse(req.body || {}, { needFamily: true })
  if (error) return bad(res, error)
  if (!scopeIncharge(req, res, data)) return
  if (!await llOk(req, res, data, 'members', null)) return
  const fid = Number(req.body.family_id)
  if (!await db.prepare('SELECT 1 FROM families WHERE id=?').get(fid) || !await inScope(db, req, 'families', fid)) return bad(res, 'Select a family.')
  const info = await db.prepare('INSERT INTO members (donor_number,family_id,name,contact,no_mobile,pan,incharge,lay_leader,communicate,dob,wedding_date,gender,magazine,title,first_name,middle_name,last_name,relationship,nationality,denomination,education,occupation,aadhar,mission_interest,notes,additional_contacts,email,membership_date,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(`TMP${Date.now()}${Math.random()}`, fid, data.name, data.contact, data.no_mobile, data.pan, data.incharge, data.lay_leader, data.communicate, data.dob, data.wedding_date, data.gender, data.magazine, data.title, data.first_name, data.middle_name, data.last_name, data.relationship, data.nationality, data.denomination, data.education, data.occupation, data.aadhar, data.mission_interest, data.notes, data.additional_contacts, data.email, data.membership_date || today(), req.user.email)
  await db.tx(async (t) => t.prepare('UPDATE members SET donor_number=? WHERE id=?').run(await nextNumber(t, 'members', 'donor_number', 'UM'), info.lastInsertRowid))
  res.status(201).json({ id: Number(info.lastInsertRowid) })
})
r.put('/members/:id', async (req, res) => {
  const n = id(req, res); if (n === null) return
  const { data, error } = parse(req.body || {}, { needFamily: true })
  if (error) return bad(res, error)
  if (!await inScope(db, req, 'members', n)) return bad(res, 'Not found', 404)
  if (!scopeIncharge(req, res, data)) return
  if (!await llOk(req, res, data, 'members', n)) return
  const fid = Number(req.body.family_id)
  if (!await db.prepare('SELECT 1 FROM families WHERE id=?').get(fid) || !await inScope(db, req, 'families', fid)) return bad(res, 'Select a family.')
  if (!canDelete(req.user.email)) { const was = await db.prepare('SELECT incharge, lay_leader FROM members WHERE id=?').get(n); if (was) { data.incharge = was.incharge; if (data.lay_leader && !(await layLeaders(was.incharge)).includes(data.lay_leader)) data.lay_leader = was.lay_leader } } // only the founder can change the incharge (a login linked to an incharge may still choose its own lay leaders)
  const info = await db.prepare('UPDATE members SET family_id=?,name=?,contact=?,no_mobile=?,pan=?,incharge=?,lay_leader=?,communicate=?,dob=?,wedding_date=?,gender=?,magazine=?,title=?,first_name=?,middle_name=?,last_name=?,relationship=?,nationality=?,denomination=?,education=?,occupation=?,aadhar=?,mission_interest=?,notes=?,additional_contacts=?,email=?,membership_date=COALESCE(?, membership_date) WHERE id=?')
    .run(fid, data.name, data.contact, data.no_mobile, data.pan, data.incharge, data.lay_leader, data.communicate, data.dob, data.wedding_date, data.gender, data.magazine, data.title, data.first_name, data.middle_name, data.last_name, data.relationship, data.nationality, data.denomination, data.education, data.occupation, data.aadhar, data.mission_interest, data.notes, data.additional_contacts, data.email, data.membership_date || null, n)
  info.changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' })
})
r.patch('/members/:id/status', async (req, res) => {
  const n = id(req, res); if (n === null) return
  if (!['Active', 'InActive'].includes(req.body?.status)) return bad(res, 'Invalid status')
  if (!await inScope(db, req, 'members', n)) return bad(res, 'Not found', 404)
  const info = await db.prepare('UPDATE members SET status=? WHERE id=?').run(req.body.status, n)
  info.changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' })
})

// Deleting is founder-only (see permissions.js). A member with donations or collection boxes cannot be deleted: the history must stay.
const inUse = async (t, ids) => {
  if (!ids.length) return false
  const ph = ids.map(() => '?').join(',')
  return !!(await t.prepare(`SELECT 1 FROM donations WHERE member_id IN (${ph}) LIMIT 1`).get(...ids)) || !!(await t.prepare(`SELECT 1 FROM box_allocations WHERE member_id IN (${ph}) LIMIT 1`).get(...ids))
}
r.delete('/members/:id', async (req, res) => {
  const n = id(req, res); if (n === null) return
  if (!await db.prepare('SELECT 1 FROM members WHERE id=?').get(n)) return bad(res, 'Not found', 404)
  if (await inUse(db, [n])) return bad(res, 'This member has donations or collection boxes, so it cannot be deleted. Mark it InActive instead.', 409)
  await db.prepare('DELETE FROM members WHERE id=?').run(n)
  res.json({ ok: true })
})
r.delete('/families/:id', async (req, res) => {
  const n = id(req, res); if (n === null) return
  if (!await db.prepare('SELECT 1 FROM families WHERE id=?').get(n)) return bad(res, 'Not found', 404)
  const ids = (await db.prepare('SELECT id FROM members WHERE family_id=?').all(n)).map((m) => m.id)
  if (await inUse(db, ids)) return bad(res, 'A member of this family has donations or collection boxes, so the family cannot be deleted.', 409)
  await db.tx(async (t) => { await t.prepare('DELETE FROM members WHERE family_id=?').run(n); await t.prepare('DELETE FROM families WHERE id=?').run(n) })
  res.json({ ok: true })
})

/* ---------- Organizations ---------- */
const ORG_COLS = { name: 'name', donor_number: 'donor_number', contact: 'contact', email: 'email', website: 'website', incharge: 'incharge', membership_date: 'membership_date', address: 'address', pan: 'pan', city: 'city', created_by: 'created_by', donor_type: 'donor_type', region: 'region' }
r.get('/organizations', async (req, res) => {
  const { size, offset } = paging(req.query)
  const w = like({ name: 'name', number: 'donor_number', phone: 'contact' }, req.query)
  const conds = w ? [w.sql] : [], args = w ? [w.arg] : []
  colFilters(ORG_COLS, req.query, conds, args)
  scoped(req, 'incharge', conds, args)
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (await db.prepare(`SELECT COUNT(*) c FROM organizations ${where}`).get(...args)).c
  const rows = await db.prepare(`SELECT * FROM organizations ${where} ORDER BY id ASC LIMIT ? OFFSET ?`).all(...args, size, offset)
  res.json({ rows, total })
})
r.post('/organizations', async (req, res) => {
  const { data, error } = parse(req.body || {}, { needType: true })
  if (error) return bad(res, error)
  if (!scopeIncharge(req, res, data)) return
  if (!await llOk(req, res, data, 'organizations', null)) return
  const info = await db.prepare('INSERT INTO organizations (donor_number,name,region,donor_type,contact,no_mobile,pan,incharge,lay_leader,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(`TMP${Date.now()}${Math.random()}`, data.name, data.region, data.donor_type, data.contact, data.no_mobile, data.pan, data.incharge, data.lay_leader, req.user.email)
  await db.prepare('UPDATE organizations SET donor_number=? WHERE id=?').run(`II${String(info.lastInsertRowid).padStart(5, '0')}`, info.lastInsertRowid)
  res.status(201).json({ id: Number(info.lastInsertRowid) })
})
r.put('/organizations/:id', async (req, res) => {
  const n = id(req, res); if (n === null) return
  const { data, error } = parse(req.body || {}, { needType: true })
  if (error) return bad(res, error)
  if (!await inScope(db, req, 'organizations', n)) return bad(res, 'Not found', 404)
  if (!scopeIncharge(req, res, data)) return
  if (!await llOk(req, res, data, 'organizations', n)) return
  const info = await db.prepare('UPDATE organizations SET name=?,region=?,donor_type=?,contact=?,no_mobile=?,pan=?,incharge=?,lay_leader=? WHERE id=?')
    .run(data.name, data.region, data.donor_type, data.contact, data.no_mobile, data.pan, data.incharge, data.lay_leader, n)
  info.changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' })
})

export default r
