import express, { Router } from 'express'
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate'
import { db } from './db.js'
import { INCHARGES, REFERENCE_REQUIRED, paymentTypes } from './lookups.js'
import { bad, isDate, today, toPaise } from './util.js'
import { saveUpload, sniff } from './files.js'
import { insertDonation } from './receipts.js'

const r = Router()
const MAX_BYTES = 50 * 1024 * 1024
const MAX_ROWS = 5000
const MAX_ERRORS = 100
const COLS = {
  manual: ['DonationDate', 'DonorNumber', 'Program', 'SubProgram', 'Amount', 'PaymentType', 'ReceiptNumber', 'TransactionNumber', 'ChequeDate', 'Incharge'],
  digital: ['DonationDate', 'DonorNumber', 'Program', 'SubProgram', 'Amount', 'PaymentType', 'TransactionNumber', 'Incharge'],
}
const DIGITAL_TYPES = ['UPI', 'Online Transfer']
const SAMPLE = {
  manual: ['31/12/2026,UM00001,Program Name,Sub Program Name,1000,Cash,REC-1001,,,Mr. T. Vijaya Sankar', '31/12/2026,UM00002,Program Name,Sub Program Name,2500,Cheque,REC-1002,123456,30/12/2026,Mr. T. Vijaya Sankar'],
  digital: ['31/12/2026,UM00001,Program Name,Sub Program Name,1000,UPI,TXN-0001,Mr. T. Vijaya Sankar'],
}

// Minimal RFC 4180 parser: quoted fields, escaped quotes, CRLF/LF.
export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false
  const s = text.replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); f = ''; rows.push(row); row = [] }
    else f += c
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row) }
  return rows.filter((x) => x.some((v) => v.trim() !== ''))
}
const dmy = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : '' }
const ci = (list, v) => list.find((x) => x.toLowerCase() === v.toLowerCase())

// Validates a CSV; returns { errors, receipts }. `images` is a Map(lowercase receipt no -> {name, buf}) or null.
export async function analyse(csv, type, images) {
  const errors = []
  const err = (row, message) => { errors.push({ row, message }) }
  const rows = parseCsv(csv)
  if (!rows.length) return { errors: [{ row: 0, message: 'The CSV file is empty.' }], receipts: [] }
  const head = rows[0].map((h) => h.trim())
  const want = COLS[type]
  if (head.length !== want.length || head.some((h, i) => h.toLowerCase() !== want[i].toLowerCase())) {
    return { errors: [{ row: 1, message: `Header row must be exactly: ${want.join(',')}` }], receipts: [] }
  }
  if (rows.length - 1 > MAX_ROWS) return { errors: [{ row: 0, message: `Too many rows (maximum ${MAX_ROWS}).` }], receipts: [] }
  const find = async (num) => {
    const m = await db.get('SELECT id FROM members WHERE donor_number=?', num)
    if (m) return { source: 'Member', id: m.id }
    const o = await db.get('SELECT id FROM organizations WHERE donor_number=?', num)
    return o ? { source: 'Organization', id: o.id } : null
  }
  const receipts = new Map()
  for (const [i, cells] of rows.slice(1).entries()) await (async () => {
    const line = i + 2
    const v = Object.fromEntries(want.map((k, j) => [k, (cells[j] ?? '').trim()]))
    if (cells.length > want.length) return err(line, 'Too many columns on this row.')
    const missing = want.filter((k) => !v[k] && !(k === 'TransactionNumber' && type === 'manual') && !(k === 'ChequeDate'))
    if (missing.length) return err(line, `Missing: ${missing.join(', ')}.`)
    const date = dmy(v.DonationDate)
    if (!isDate(date)) return err(line, 'DonationDate must be a real date in DD/MM/YYYY format.')
    if (date > today()) return err(line, 'DonationDate cannot be in the future.')
    const donor = await find(v.DonorNumber)
    if (!donor) return err(line, `Donor number ${v.DonorNumber} was not found.`)
    const sp = await db.prepare('SELECT s.id FROM sub_programs s JOIN programs p ON p.id=s.program_id WHERE lower(p.name)=lower(?) AND lower(s.name)=lower(?) AND s.active=1 AND p.active=1 ORDER BY s.id DESC').get(v.Program, v.SubProgram)
    if (!sp) return err(line, `No active sub program "${v.SubProgram}" under program "${v.Program}".`)
    const amount = toPaise(v.Amount)
    if (amount === null) return err(line, "Donation amount must be a number greater than zero.")
    const pay = ci(paymentTypes(), v.PaymentType)
    if (!pay) return err(line, `PaymentType must be one of: ${paymentTypes().join(', ')}.`)
    if (type === 'digital' && !DIGITAL_TYPES.includes(pay)) return err(line, `Digital donations must use: ${DIGITAL_TYPES.join(', ')}.`)
    const incharge = ci(INCHARGES, v.Incharge)
    if (!incharge) return err(line, `Incharge "${v.Incharge}" was not found.`)
    const needRef = REFERENCE_REQUIRED.includes(pay)
    let chequeDate = ''
    if (needRef) {
      if (!v.TransactionNumber) return err(line, `TransactionNumber is required for ${pay}.`)
      chequeDate = dmy(v.ChequeDate)
      if (!isDate(chequeDate)) return err(line, `ChequeDate (DD/MM/YYYY) is required for ${pay}.`)
    }
    let key, receipt = null
    if (type === 'manual') {
      receipt = v.ReceiptNumber
      if (!/^[A-Za-z0-9\-/]{1,30}$/.test(receipt)) return err(line, 'ReceiptNumber may only contain letters, digits, - and /.')
      key = receipt.toLowerCase()
    } else key = `row${line}`
    const header = { date, donor: `${donor.source}:${donor.id}`, pay, ref: v.TransactionNumber, chequeDate, incharge }
    const ex = receipts.get(key)
    if (ex) {
      if (JSON.stringify(ex.header) !== JSON.stringify(header)) return err(line, 'Rows sharing a receipt number must have identical details except Program and SubProgram.')
      if (ex.lines.some((l) => l.sub_program_id === sp.id)) return err(line, 'The same sub program appears twice on one receipt.')
      ex.lines.push({ sub_program_id: sp.id, amount })
      return
    }
    if (receipt && await db.prepare('SELECT 1 FROM donations WHERE receipt_number=?').get(receipt)) return err(line, `Receipt number ${receipt} already exists.`)
    receipts.set(key, { header, receipt, donor, line, lines: [{ sub_program_id: sp.id, amount }] })
  })()
  if (type === 'manual' && images) {
    for (const [key, rc] of receipts) if (!images.has(key)) err(rc.line, `No image named "${rc.receipt}" found in the Receipt folder.`)
  }
  return { errors, receipts: [...receipts.values()] }
}
const summary = (a) => ({ ok: a.errors.length === 0, receipts: a.receipts.length, errors: a.errors.slice(0, MAX_ERRORS), total_errors: a.errors.length })

// Reads the CSV and Receipt/ images out of a ZIP, with caps against zip bombs.
function readZip(buf) {
  let total = 0, tooBig = false
  const files = unzipSync(new Uint8Array(buf), { filter: (f) => { total += f.originalSize; if (f.originalSize > 10e6 || total > 100e6) { tooBig = true; return false } return true } })
  if (tooBig) throw Object.assign(new Error('The ZIP contains files that are too large.'), { status: 400 })
  let csv = null; const images = new Map()
  for (const [rawName, data] of Object.entries(files)) {
    const parts = rawName.replace(/\\/g, '/').split('/').filter(Boolean)
    const base = parts[parts.length - 1]
    if (!base || rawName.endsWith('/') || parts[0] === '__MACOSX' || base.startsWith('.') || parts.includes('..')) continue
    const inReceipt = parts.slice(0, -1).some((p) => p.toLowerCase() === 'receipt')
    if (!inReceipt && /\.csv$/i.test(base)) { if (csv) throw Object.assign(new Error('The ZIP must contain exactly one CSV file.'), { status: 400 }); csv = strFromU8(data) }
    else if (inReceipt) images.set(base.replace(/\.[^.]+$/, '').toLowerCase(), { name: base, buf: Buffer.from(data) })
  }
  if (!csv) throw Object.assign(new Error('The ZIP does not contain a CSV file.'), { status: 400 })
  return { csv, images }
}
const typeOf = (req) => (req.query.type === 'digital' ? 'digital' : 'manual')

r.get('/import/donations/sample', async (req, res) => {
  const type = typeOf(req)
  const csv = `${COLS[type].join(',')}\n${SAMPLE[type].join('\n')}\n`
  if (type === 'digital') {
    res.set({ 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="digital-donation-sample.csv"' })
    return res.send(csv)
  }
  const zip = zipSync({ 'donations.csv': strToU8(csv), 'Receipt/README.txt': strToU8('Save one image (PNG, JPG) or PDF per receipt here. Name each file exactly as its ReceiptNumber, e.g. REC-1001.jpg\n') })
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="manual-donation-sample.zip"' })
  res.send(Buffer.from(zip))
})

const body = express.raw({ type: '*/*', limit: MAX_BYTES })
r.post('/import/donations/validate', body, async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, 'Choose a CSV file.')
  res.json({ ...summary(await analyse(req.body.toString('utf8'), typeOf(req), null)), imagesChecked: false })
})

r.post('/import/donations', body, async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, 'Choose a file to upload.')
  const type = typeOf(req)
  let csv, images = null
  try {
    if (type === 'manual') ({ csv, images } = readZip(req.body)); else csv = req.body.toString('utf8')
  } catch (e) { return bad(res, /^The /.test(e.message) ? e.message : 'The file is not a valid ZIP archive.') }
  const a = await analyse(csv, type, images)
  if (a.errors.length) return res.status(400).json({ error: 'The file has errors. Nothing was imported.', ...summary(a) })
  const saved = []
  try {
    // Save receipt images first (validated by content), then insert everything in one transaction.
    for (const rc of a.receipts) {
      let scan = ''
      if (type === 'manual') { const img = images.get(rc.receipt.toLowerCase()); if (!sniff(img.buf)) throw Object.assign(new Error(`${img.name} is not a PDF, PNG or JPG file.`), { status: 400 }); scan = await saveUpload(img.buf, img.name, req.user.email); saved.push(scan) }
      rc.scan = scan
    }
    const created = await db.tx(async (t) => { const out = []; for (const rc of a.receipts) {
        const h = rc.header
        const [source, donorId] = h.donor.split(':')
        out.push((await insertDonation(t, { source, donor_id: Number(donorId), donation_date: h.date, incharge: h.incharge, payment_type: h.pay, reference_no: h.ref, cheque_date: h.chequeDate, collection_box: 0, collection_box_no: '', scan_file: rc.scan, notes: 'Imported', receipt: rc.receipt, lines: rc.lines, total: rc.lines.reduce((s, l) => s + l.amount, 0) }, req.user.email)).receipt)
    } return out })
    res.status(201).json({ created: created.length, receipts: created })
  } catch (e) {
    for (const f of saved) { try { await db.prepare('DELETE FROM uploads WHERE file=?').run(f) } catch { /* ignore */ } }
    bad(res, e.status ? e.message : 'Import failed. Nothing was imported.', e.status || 500)
  }
})

export default r
