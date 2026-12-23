// Renders a donation receipt to a JPEG (client-side) for sharing.
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const below100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''))
const below1000 = (n) => (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + below100(n % 100) : '') : below100(n))

export function rupeesInWords(amount) {
  let rs = Math.floor(amount), ps = Math.round((amount - rs) * 100)
  if (ps === 100) { rs += 1; ps = 0 }
  if (rs === 0 && ps === 0) return 'Zero rupees only'
  const parts = []
  for (const [div, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']]) {
    const q = Math.floor(rs / div); rs %= div
    if (q) parts.push(`${below1000(q)} ${name}`)
  }
  if (rs) parts.push(below1000(rs))
  let s = parts.join(' ')
  if (s) s += ' rupees'
  if (ps) s += `${s ? ' and ' : ''}${below100(ps)} paise`
  return (s + ' only').replace(/^./, (c) => c.toUpperCase())
}

const fmtDate = (iso) => {
  const [y, m, d] = String(iso).split('-').map(Number)
  return `${String(d).padStart(2, '0')} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`
}
export const UGMS_ADDRESS = 'No. 10, 2nd Cross, Annayappa Block, Benson Town, Bangalore\u00A0–\u00A0560\u00A0046.'
export const VERSE_A = '“... Every one who believes in Him may not perish'
export const VERSE_B = 'but may have eternal life.”  – John 3:16'
export const REG_NO = 'Karnataka Society Registration No. DRB4/SOR/89/2026-27'
export const UGMS_EMAIL = 'ugmsfoundergs@gmail.com'
export const UGMS_PHONES = '96 2059 1818 / 96 6363 1818'
const money = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2))

const loadLogo = () => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/logo.png' })

function wrap(ctx, text, maxW) {
  const lines = []; let cur = ''
  for (const w of String(text).split(/ +/)) {
    const t = cur ? cur + ' ' + w : w
    if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w } else cur = t
  }
  if (cur) lines.push(cur)
  return lines.length ? lines : ['']
}

export async function receiptBlob(d) {
  const W = 610, S = 2, PAD = 24, FONT = '"Helvetica Neue", Arial, sans-serif', TX = PAD + 164
  const logo = await loadLogo()
  const probe = document.createElement('canvas').getContext('2d')
  probe.font = `20px ${FONT}`
  const colW = [190, 190, 170]
  const rows = d.lines.map((l) => ({ p: wrap(probe, l.program, colW[0] - 10), s: wrap(probe, l.sub_program, colW[1] - 10), a: money(l.amount) }))
  const rowH = rows.map((r) => Math.max(r.p.length, r.s.length) * 28 + 20)
  const words = wrap(probe, rupeesInWords(d.amount), W - 2 * PAD)
  const note = String(d.notes || '').replace(/\s+/g, ' ').trim()
  probe.font = `bold 24px ${FONT}`
  const noteLines = note ? wrap(probe, note, W - PAD * 2 - 100 - 14).slice(0, 6) : [] // Notes row, only when there is a note
  const H = 946 + (note ? 62 + (noteLines.length - 1) * 30 : 0) + rowH.reduce((a, b) => a + b, 0) + words.length * 30 + 190

  const c = document.createElement('canvas'); c.width = W * S; c.height = H * S
  const x = c.getContext('2d'); x.scale(S, S)
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H)
  // soft header + footer tint
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, '#f5e8f5')
  x.fillStyle = g; x.fillRect(0, 0, W, 218)
  const g2 = x.createLinearGradient(0, H - 150, W, H); g2.addColorStop(0, '#f5e8f5'); g2.addColorStop(1, '#fff')
  x.fillStyle = g2; x.fillRect(0, H - 150, W, 150)
  if (logo) { x.globalAlpha = 0.11; x.drawImage(logo, W / 2 - 170, 390, 340, 340); x.globalAlpha = 1 }

  x.textBaseline = 'alphabetic'
  const CX = (TX + W - PAD) / 2, AW = W - TX - PAD, NAVY = '#1b2a5c', RED = '#a4232b', GREEN = '#1f6b3a'
  const fit = (txt, font, max, start, min = 10) => { let f = start; for (;;) { x.font = font(f); if (x.measureText(txt).width <= max || f <= min) return f; f -= 0.5 } }
  x.textAlign = 'center'
  // Bible verse (2 lines), gold divider, title, registration, address, contact — laid out like the UGMS letterhead
  x.fillStyle = NAVY
  const vf = fit(VERSE_A, (f) => `bold ${f}px Georgia, serif`, AW, 15)
  x.fillText(VERSE_A, CX, 34); x.fillText(VERSE_B, CX, 34 + vf + 6)
  const gy = 34 + vf + 20
  x.strokeStyle = '#c9a24a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(CX - 130, gy); x.lineTo(CX - 10, gy); x.moveTo(CX + 10, gy); x.lineTo(CX + 130, gy); x.stroke()
  x.fillStyle = '#c9a24a'; x.beginPath(); x.moveTo(CX, gy - 6); x.lineTo(CX + 6, gy); x.lineTo(CX, gy + 6); x.lineTo(CX - 6, gy); x.fill()
  x.fillStyle = RED
  const tf = fit('UNITED GOSPEL MISSIONARY SOCIETY', (f) => `bold ${f}px Georgia, serif`, AW, 24, 12)
  const ty = gy + 4 + tf; x.fillText('UNITED GOSPEL MISSIONARY SOCIETY', CX, ty)
  x.fillStyle = NAVY; x.font = `14px Georgia, serif`; x.fillText(REG_NO, CX, ty + 24)
  x.fillStyle = GREEN
  let af = 15, addr
  for (;;) { x.font = `${af}px Georgia, serif`; addr = wrap(x, UGMS_ADDRESS, AW); if (addr.length <= 2 || af <= 10) break; af -= 0.5 }
  addr.forEach((t, i) => x.fillText(t, CX, ty + 48 + i * 19))
  // contact row: email | phones, each with a red round icon
  const cy = ty + 48 + addr.length * 19 + 8
  const cf = fit(`${UGMS_EMAIL}   |   ${UGMS_PHONES}`, (f) => `${f}px Georgia, serif`, AW - 60, 14)
  x.font = `${cf}px Georgia, serif`
  const ew = x.measureText(UGMS_EMAIL).width, pw = x.measureText(UGMS_PHONES).width, ic = 11
  const cx0 = CX - (ic * 2 + 6 + ew + 26 + ic * 2 + 6 + pw) / 2
  const icon = (cx, glyph) => { x.fillStyle = RED; x.beginPath(); x.arc(cx, cy - 4, ic, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `bold ${ic + 1}px ${FONT}`; x.fillText(glyph, cx, cy); x.font = `${cf}px Georgia, serif` }
  icon(cx0 + ic, '@'); x.fillStyle = NAVY; x.textAlign = 'left'; x.fillText(UGMS_EMAIL, cx0 + ic * 2 + 6, cy)
  x.textAlign = 'center'; x.fillStyle = '#9a9a9a'; x.fillText('|', cx0 + ic * 2 + 6 + ew + 13, cy)
  const px = cx0 + ic * 2 + 6 + ew + 26
  icon(px + ic, '☎'); x.fillStyle = NAVY; x.textAlign = 'left'; x.fillText(UGMS_PHONES, px + ic * 2 + 6, cy)
  x.textAlign = 'left'
  if (logo) { x.save(); x.beginPath(); x.arc(PAD + 74, 109, 74, 0, Math.PI * 2); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(logo, PAD, 35, 148, 148); x.restore() }

  x.textAlign = 'left'
  // title bar
  x.fillStyle = '#9a3d97'; x.fillRect(PAD, 234, 205, 38); x.fillRect(W - PAD - 205, 234, 205, 38)
  x.fillStyle = '#111'; x.font = `bold 34px ${FONT}`; x.textAlign = 'center'; x.fillText('Receipt', W / 2, 264); x.textAlign = 'left'

  let y = 328
  for (const [k, v] of [['Date', fmtDate(d.donation_date)], ['Receipt No', d.receipt_number], ['Received From', d.received_from || d.donor_name], ['Received By', d.received_by || d.created_by], ['Payment Type', d.payment_type]]) {
    x.font = `22px ${FONT}`; x.fillStyle = '#333'; x.fillText(`${k} :`, PAD, y)
    const kw = x.measureText(`${k} :`).width
    x.font = `bold 24px ${FONT}`; x.fillStyle = '#000'
    const val = wrap(x, v || '—', W - PAD * 2 - kw - 14)
    x.fillText(val[0], PAD + kw + 14, y)
    y += 62
  }
  if (note) {
    x.font = `22px ${FONT}`; x.fillStyle = '#333'; x.fillText('Notes :', PAD, y)
    const kw = x.measureText('Notes :').width
    x.font = `bold 24px ${FONT}`; x.fillStyle = '#000'
    noteLines.forEach((t, i) => x.fillText(t, PAD + kw + 14, y + i * 30))
    y += 62 + (noteLines.length - 1) * 30
  }
  // table
  y += 8
  x.font = `bold 21px ${FONT}`; x.fillStyle = '#111'
  x.fillText('Program', PAD + 20, y); x.fillText('SubProgram', PAD + 20 + colW[0], y); x.textAlign = 'right'; x.fillText('Amount', W - PAD - 10, y); x.textAlign = 'left'
  y += 18; x.fillStyle = '#cdb6cf'; x.fillRect(PAD, y, W - 2 * PAD, 3)
  x.fillStyle = '#222'; x.font = `20px ${FONT}`
  rows.forEach((r, i) => {
    r.p.forEach((t, j) => x.fillText(t, PAD + 20, y + 38 + j * 28))
    r.s.forEach((t, j) => x.fillText(t, PAD + 20 + colW[0], y + 38 + j * 28))
    x.textAlign = 'right'; x.fillText(r.a, W - PAD - 10, y + 38); x.textAlign = 'left'
    y += rowH[i]
  })
  x.fillStyle = '#cdb6cf'; x.fillRect(PAD, y, W - 2 * PAD, 3)
  y += 72
  x.textAlign = 'center'; x.fillStyle = '#000'; x.font = `bold 42px ${FONT}`; x.fillText(`Total  ₹ ${money(d.amount)}/-`, W / 2, y)
  x.font = `21px ${FONT}`; x.fillStyle = '#333'
  words.forEach((t, i) => x.fillText(t, W / 2, y + 48 + i * 30))
  x.fillStyle = '#9a3d97'; x.fillRect(PAD, H - 120, W - 2 * PAD, 5)
  x.fillStyle = '#111'; x.font = `italic bold 32px Georgia, serif`; x.fillText('Thank You For Your Support!', W / 2, H - 52)
  x.textAlign = 'left'

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not create the receipt image.'))), 'image/jpeg', 0.92))
}
