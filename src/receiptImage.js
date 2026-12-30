// Renders a donation receipt to a JPEG (client-side) for sharing.
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const below100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''))
const below1000 = (n) => (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + below100(n % 100) : '') : below100(n))

export function rupeesInWords(amount) {
  let rs = Math.floor(amount), ps = Math.round((amount - rs) * 100)
  if (ps === 100) { rs += 1; ps = 0 }
  if (rs === 0 && ps === 0) return 'Zero only'
  const parts = []
  for (const [div, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']]) {
    const q = Math.floor(rs / div); rs %= div
    if (q) parts.push(`${below1000(q)} ${name}`)
  }
  if (rs) parts.push(below1000(rs))
  let s = parts.join(' ')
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
export const UGMS_WEBSITE = 'https://www.ugms.org.in/'
export const UGMS_PHONES = '96 2059 1818 / 96 6363 1818'
const DEFAULTS = { UGMS_ADDRESS, REG_NO, UGMS_EMAIL, UGMS_WEBSITE, UGMS_PHONES } // the founder can override these in Admin > Settings
const money = (n) => Number(n).toLocaleString('en-IN', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src })

function wrap(ctx, text, maxW) {
  const lines = []; let cur = ''
  for (const w of String(text).split(/ +/)) {
    const t = cur ? cur + ' ' + w : w
    if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w } else cur = t
  }
  if (cur) lines.push(cur)
  return lines.length ? lines : ['']
}

const rr = (x, X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath() }

// ---- small drawing helpers (navy + gold theme) ----
const GOLD = '#c9a24a', NAVYD = '#0c2250', NAVYL = '#1a3a73', ICON = '#a8761f'
function sprig(x, cx, cy, dir, sc, col) {
  x.save(); x.translate(cx, cy); x.scale(dir * sc, sc); x.fillStyle = col; x.strokeStyle = col; x.lineWidth = 1.6
  x.beginPath(); x.moveTo(0, 8); x.quadraticCurveTo(14, 6, 30, -8); x.stroke()
  for (const t of [0.12, 0.32, 0.52, 0.72, 0.92]) {
    const px = 2 * (1 - t) * t * 14 + t * t * 30, py = (1 - t) * (1 - t) * 8 + 2 * (1 - t) * t * 6 + t * t * -8
    x.beginPath(); x.ellipse(px - 1, py - 5, 7, 2.8, -1.0, 0, Math.PI * 2); x.fill()
    x.beginPath(); x.ellipse(px + 1, py + 4.5, 7, 2.8, 0.2, 0, Math.PI * 2); x.fill()
  }
  x.restore()
}
const ICONS = {
  calendar: (x, cx, cy) => { rr(x, cx - 10, cy - 9, 20, 19, 3); x.stroke(); x.beginPath(); x.moveTo(cx - 10, cy - 3); x.lineTo(cx + 10, cy - 3); x.moveTo(cx - 5, cy - 12); x.lineTo(cx - 5, cy - 7); x.moveTo(cx + 5, cy - 12); x.lineTo(cx + 5, cy - 7); x.stroke(); for (const [a, b] of [[-5, 2], [0, 2], [5, 2], [-5, 6.5], [0, 6.5]]) x.fillRect(cx + a - 1.2, cy + b - 1, 2.4, 2) },
  doc: (x, cx, cy) => { rr(x, cx - 8, cy - 11, 16, 22, 3); x.stroke(); x.beginPath(); for (const dy of [-4, 1, 6]) { x.moveTo(cx - 4, cy + dy); x.lineTo(cx + 4, cy + dy) } x.stroke() },
  person: (x, cx, cy) => { x.beginPath(); x.arc(cx, cy - 5, 4.6, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.moveTo(cx - 9, cy + 10); x.bezierCurveTo(cx - 9, cy + 1, cx + 9, cy + 1, cx + 9, cy + 10); x.stroke() },
  people: (x, cx, cy) => { x.beginPath(); x.arc(cx - 3, cy - 5, 4, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.moveTo(cx - 11, cy + 10); x.bezierCurveTo(cx - 11, cy + 2, cx + 5, cy + 2, cx + 5, cy + 10); x.stroke(); x.beginPath(); x.arc(cx + 6, cy - 3, 3.4, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.moveTo(cx + 3, cy + 4); x.bezierCurveTo(cx + 10, cy + 3, cx + 12, cy + 7, cx + 12, cy + 10); x.stroke() },
  rupee: (x, cx, cy) => { x.beginPath(); x.arc(cx, cy, 11, 0, Math.PI * 2); x.stroke(); x.save(); x.fillStyle = x.strokeStyle; x.font = 'bold 14px Arial, sans-serif'; x.textAlign = 'center'; x.fillText('₹', cx, cy + 5); x.restore() },
  book: (x, cx, cy) => { x.beginPath(); x.moveTo(cx - 11, cy - 7); x.lineTo(cx, cy - 4); x.lineTo(cx, cy + 8); x.lineTo(cx - 11, cy + 5); x.closePath(); x.moveTo(cx + 11, cy - 7); x.lineTo(cx, cy - 4); x.lineTo(cx, cy + 8); x.lineTo(cx + 11, cy + 5); x.closePath(); x.stroke() },
  layers: (x, cx, cy) => { x.beginPath(); x.moveTo(cx, cy - 10); x.lineTo(cx + 10, cy - 5); x.lineTo(cx, cy); x.lineTo(cx - 10, cy - 5); x.closePath(); x.moveTo(cx - 10, cy); x.lineTo(cx, cy + 5); x.lineTo(cx + 10, cy); x.moveTo(cx - 10, cy + 5); x.lineTo(cx, cy + 10); x.lineTo(cx + 10, cy + 5); x.stroke() },
}
const drawIcon = (x, name, cx, cy, col) => { x.save(); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 1.8; x.lineJoin = 'round'; x.lineCap = 'round'; ICONS[name](x, cx, cy); x.restore() }

export async function receiptBlob(d) {
  const ST = d.settings || {} // header details from Admin > Settings (empty = built-in text)
  const UGMS_ADDRESS = ST.address || DEFAULTS.UGMS_ADDRESS, REG_NO = ST.reg_no || DEFAULTS.REG_NO, UGMS_EMAIL = ST.email || DEFAULTS.UGMS_EMAIL
  const UGMS_WEBSITE = ST.website || DEFAULTS.UGMS_WEBSITE, UGMS_PHONES = ST.phones || DEFAULTS.UGMS_PHONES
  const W = 610, S = 2, PAD = 24, FONT = '"Helvetica Neue", Arial, sans-serif', SERIF = 'Georgia, serif', TX = PAD + 164
  const logo = await loadImg('/logo.png')
  const probe = document.createElement('canvas').getContext('2d')
  const colW = [216, 208, 138]
  probe.font = `20px ${SERIF}`
  const rows = d.lines.map((l) => ({ p: wrap(probe, l.program, colW[0] - 22), s: wrap(probe, l.sub_program, colW[1] - 22), a: money(l.amount) }))
  const rowH = rows.map((r) => Math.max(r.p.length, r.s.length) * 26 + 26)
  const R = rowH.reduce((a, b) => a + b, 0)
  probe.font = `italic 25px ${SERIF}`
  const words = wrap(probe, rupeesInWords(d.amount), W - 2 * PAD - 20)
  const VX = PAD + 252, VW = W - PAD - 18 - VX
  const note = String(d.notes || '').replace(/\s+/g, ' ').trim()
  probe.font = `bold 24px ${FONT}`
  const noteLines = note ? wrap(probe, note, VW).slice(0, 6) : [] // Notes row, only when there is a note
  // vertical layout, top to bottom
  const FY = 352, STEP = 58
  const fieldsEnd = FY + (d.lay_leader && d.incharge ? 6 : 5) * STEP + (note ? STEP + (noteLines.length - 1) * 30 : 0)
  const tTop = fieldsEnd - 16, tBot = tTop + 46 + R
  const totalY = tBot + 116, oy = totalY + 62 + 30 * words.length
  const H = oy + 164, cardB = H - 70 // the card runs down behind the footer wave

  const c = document.createElement('canvas'); c.width = W * S; c.height = H * S
  const x = c.getContext('2d'); x.scale(S, S)
  // page: white to warm cream
  const bgg = x.createLinearGradient(0, 0, 0, H); bgg.addColorStop(0, '#ffffff'); bgg.addColorStop(0.65, '#fcf8f0'); bgg.addColorStop(1, '#f6ecd9')
  x.fillStyle = bgg; x.fillRect(0, 0, W, H)
  // navy + gold waves beside the title
  const nv = x.createLinearGradient(0, 190, 0, 280); nv.addColorStop(0, NAVYL); nv.addColorStop(1, NAVYD)
  x.fillStyle = nv
  x.beginPath(); x.moveTo(0, 198); x.bezierCurveTo(60, 204, 130, 226, 188, 246); x.bezierCurveTo(130, 262, 60, 274, 0, 270); x.closePath(); x.fill()
  x.beginPath(); x.moveTo(W, 196); x.bezierCurveTo(W - 70, 204, W - 150, 228, W - 190, 246); x.bezierCurveTo(W - 140, 262, W - 60, 270, W, 264); x.closePath(); x.fill()
  x.strokeStyle = GOLD; x.lineWidth = 3
  x.beginPath(); x.moveTo(0, 194); x.bezierCurveTo(60, 200, 130, 222, 188, 242); x.stroke()
  x.beginPath(); x.moveTo(W, 192); x.bezierCurveTo(W - 70, 200, W - 150, 224, W - 190, 242); x.stroke()
  x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, 188); x.bezierCurveTo(60, 194, 130, 216, 188, 236); x.stroke()
  x.beginPath(); x.moveTo(W, 186); x.bezierCurveTo(W - 70, 194, W - 150, 218, W - 190, 236); x.stroke()
  // white card holding the details and the table
  const CARD_Y = 298
  rr(x, 14, CARD_Y, W - 28, cardB - CARD_Y, 26); x.fillStyle = 'rgba(255,255,255,0.8)'; x.fill(); x.strokeStyle = '#d4a94c'; x.lineWidth = 1.8; x.stroke()
  if (logo) { x.globalAlpha = 0.1; x.drawImage(logo, W / 2 - 150, CARD_Y + 40, 300, 300); x.globalAlpha = 1 }
  // navy footer wave with gold edge
  const fw = x.createLinearGradient(0, H - 120, 0, H); fw.addColorStop(0, NAVYL); fw.addColorStop(1, NAVYD)
  const wave = (dy) => { x.beginPath(); x.moveTo(0, H - 104 + dy); x.bezierCurveTo(W * 0.3, H - 126 + dy, W * 0.6, H - 70 + dy, W, H - 120 + dy) }
  wave(0); x.lineTo(W, H); x.lineTo(0, H); x.closePath(); x.fillStyle = fw; x.fill()
  x.strokeStyle = GOLD; x.lineWidth = 3; wave(-3); x.stroke(); x.lineWidth = 1.2; wave(-9); x.stroke()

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
  { x.font = `${af}px Georgia, serif`; const px0 = CX - x.measureText(addr[0]).width / 2 - 12, py0 = ty + 48 - 5; x.fillStyle = RED; x.beginPath(); x.arc(px0, py0 - 2, 5, Math.PI, 0); x.lineTo(px0, py0 + 8); x.closePath(); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(px0, py0 - 2, 1.8, 0, Math.PI * 2); x.fill() }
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
  // leaves in the top-left corner, over the edge of the seal
  const leaf = (cx, cy, rx, ry, rot, a, b) => { const g = x.createLinearGradient(cx - rx, cy, cx + rx, cy); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); x.fill() }
  leaf(22, 18, 24, 9, 0.95, '#4c7d2c', '#86b04a'); leaf(10, 44, 22, 8, 1.35, '#5f8f3a', '#7aa646'); leaf(44, 9, 20, 7.5, 0.4, '#6a9a3c', '#98c05a')

  // title: navy pill with a gold edge and laurel sprigs
  const bx = W / 2 - 112, bw2 = 224, by = 232, bh = 46
  sprig(x, bx - 8, by + bh / 2 + 8, -1, 1.15, GOLD); sprig(x, bx + bw2 + 8, by + bh / 2 + 8, 1, 1.15, GOLD)
  const pill = (X, Y, w, h) => { x.beginPath(); x.moveTo(X + 16, Y); x.lineTo(X + w - 16, Y); x.lineTo(X + w, Y + h / 2); x.lineTo(X + w - 16, Y + h); x.lineTo(X + 16, Y + h); x.lineTo(X, Y + h / 2); x.closePath() }
  const pg = x.createLinearGradient(0, by, 0, by + bh); pg.addColorStop(0, NAVYL); pg.addColorStop(1, NAVYD)
  pill(bx, by, bw2, bh); x.fillStyle = pg; x.fill(); x.strokeStyle = '#e0b44e'; x.lineWidth = 2.5; x.stroke()
  sprig(x, bx + 26, by + bh / 2 + 6, 1, 0.55, '#e0b44e'); sprig(x, bx + bw2 - 26, by + bh / 2 + 6, -1, 0.55, '#e0b44e')
  x.fillStyle = '#fff'; x.font = `bold 33px ${SERIF}`; x.textAlign = 'center'; x.fillText('Receipt', W / 2, by + 34); x.textAlign = 'left'

  // details: icon, label, colon, value
  const fields = [['calendar', 'Date', fmtDate(d.donation_date)], ['doc', 'Receipt No', d.receipt_number], ['person', 'Received From', d.received_from || d.donor_name], ['people', 'Received By', d.received_by || d.created_by], ...(d.lay_leader && d.incharge ? [['person', 'Incharge', d.incharge]] : []), ['rupee', 'Payment Type', d.payment_type]]
  let y = FY
  fields.forEach(([ic, k, v], i) => {
    drawIcon(x, ic, PAD + 30, y - 7, ICON)
    x.font = `21px ${SERIF}`; x.fillStyle = '#3b2a22'; x.fillText(k, PAD + 60, y)
    x.fillText(':', PAD + 232, y)
    let f = 24; const txt = v || '—'
    for (; f > 14; f -= 0.5) { x.font = `bold ${f}px ${FONT}`; if (x.measureText(txt).width <= VW) break }
    x.fillStyle = '#000'; x.fillText(txt, VX, y)
    if (i < fields.length - 1 || note) { x.strokeStyle = 'rgba(201,162,74,0.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(PAD + 56, y + 21); x.lineTo(W - PAD - 14, y + 21); x.stroke() }
    y += STEP
  })
  if (note) {
    drawIcon(x, 'doc', PAD + 30, y - 7, ICON)
    x.font = `21px ${SERIF}`; x.fillStyle = '#3b2a22'; x.fillText('Notes', PAD + 60, y); x.fillText(':', PAD + 232, y)
    x.font = `bold 24px ${FONT}`; x.fillStyle = '#000'
    noteLines.forEach((t, i) => x.fillText(t, VX, y + i * 30))
  }

  // table: navy header with icons, gold-bordered body
  const tw = W - 2 * PAD, c0 = PAD + colW[0] / 2, c1 = PAD + colW[0] + colW[1] / 2, c2 = PAD + colW[0] + colW[1] + colW[2] / 2
  rr(x, PAD, tTop, tw, tBot - tTop, 14); x.fillStyle = 'rgba(255,255,255,0.92)'; x.fill()
  x.save(); rr(x, PAD, tTop, tw, tBot - tTop, 14); x.clip()
  const hg = x.createLinearGradient(0, tTop, 0, tTop + 46); hg.addColorStop(0, NAVYL); hg.addColorStop(1, NAVYD); x.fillStyle = hg; x.fillRect(PAD, tTop, tw, 46)
  x.restore()
  rr(x, PAD, tTop, tw, tBot - tTop, 14); x.strokeStyle = GOLD; x.lineWidth = 1.8; x.stroke()
  x.font = `bold 20px ${SERIF}`; x.fillStyle = '#fff'
  for (const [ic, label, cx] of [['book', 'Program', c0], ['layers', 'SubProgram', c1], ['rupee', 'Amount', c2]]) {
    const w = x.measureText(label).width, sx = cx - (28 + w) / 2
    drawIcon(x, ic, sx + 11, tTop + 23, '#e8c36a'); x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(label, sx + 30, tTop + 30)
  }
  x.strokeStyle = 'rgba(232,195,106,0.7)'; x.lineWidth = 1
  for (const lx of [PAD + colW[0], PAD + colW[0] + colW[1]]) { x.beginPath(); x.moveTo(lx, tTop + 10); x.lineTo(lx, tTop + 36); x.stroke() }
  x.strokeStyle = 'rgba(201,162,74,0.55)'
  for (const lx of [PAD + colW[0], PAD + colW[0] + colW[1]]) { x.beginPath(); x.moveTo(lx, tTop + 54); x.lineTo(lx, tBot - 8); x.stroke() }
  x.fillStyle = '#222'; x.font = `20px ${SERIF}`; x.textAlign = 'center'
  let ry = tTop + 46
  rows.forEach((r, i) => {
    r.p.forEach((t, j) => x.fillText(t, c0, ry + 32 + j * 26))
    r.s.forEach((t, j) => x.fillText(t, c1, ry + 32 + j * 26))
    x.fillText(r.a, c2, ry + 32)
    ry += rowH[i]
  })

  // total: maroon pill with a gold edge and laurel sprigs
  const totalTxt = `₹ ${money(d.amount)}/-`
  let tfs = 40; for (; tfs > 20; tfs -= 1) { x.font = `bold ${tfs}px ${SERIF}`; if (x.measureText('Total').width + x.measureText(totalTxt).width + 110 <= 400) break }
  x.font = `bold ${tfs}px ${SERIF}`
  const w1 = x.measureText('Total').width, w2 = x.measureText(totalTxt).width, pw2 = w1 + w2 + 110, px0 = (W - pw2) / 2, pcy = totalY - tfs * 0.35
  sprig(x, px0 - 4, pcy + 12, -1, 1.35, GOLD); sprig(x, px0 + pw2 + 4, pcy + 12, 1, 1.35, GOLD)
  const mg = x.createLinearGradient(0, pcy - 36, 0, pcy + 36); mg.addColorStop(0, '#a82147'); mg.addColorStop(1, '#5a0c22')
  const tp = (X, Y, w, h) => { x.beginPath(); x.moveTo(X + 22, Y); x.lineTo(X + w - 22, Y); x.lineTo(X + w, Y + h / 2); x.lineTo(X + w - 22, Y + h); x.lineTo(X + 22, Y + h); x.lineTo(X, Y + h / 2); x.closePath() }
  tp(px0, pcy - 36, pw2, 72); x.fillStyle = mg; x.fill(); x.strokeStyle = '#e0b44e'; x.lineWidth = 3; x.stroke()
  x.textAlign = 'left'; x.fillStyle = '#fff'; x.fillText('Total', px0 + 38, totalY)
  x.strokeStyle = '#e0b44e'; x.lineWidth = 2; x.beginPath(); x.moveTo(px0 + 38 + w1 + 17, pcy - 24); x.lineTo(px0 + 38 + w1 + 17, pcy + 24); x.stroke()
  x.fillText(totalTxt, px0 + 38 + w1 + 34, totalY)
  x.textAlign = 'center'; x.font = `italic 25px ${SERIF}`; x.fillStyle = '#222'
  words.forEach((t, i) => x.fillText(t, W / 2, totalY + 62 + i * 30))
  // gold ornament
  x.strokeStyle = GOLD; x.lineWidth = 1.5; x.beginPath(); x.moveTo(W / 2 - 130, oy); x.lineTo(W / 2 - 18, oy); x.moveTo(W / 2 + 18, oy); x.lineTo(W / 2 + 130, oy); x.stroke()
  x.fillStyle = GOLD; x.beginPath(); x.moveTo(W / 2, oy - 8); x.lineTo(W / 2 + 8, oy); x.lineTo(W / 2, oy + 8); x.lineTo(W / 2 - 8, oy); x.fill()
  // thank-you line on the footer wave
  x.fillStyle = '#fff'; x.font = `italic bold 33px ${SERIF}`; x.fillText('Thank You For Your Support!', W / 2, H - 52)
  x.fillStyle = '#e8c36a'; x.font = `16px ${SERIF}`; x.fillText(UGMS_WEBSITE, W / 2, H - 29)
  x.strokeStyle = GOLD; x.lineWidth = 1.5; x.beginPath(); x.moveTo(W / 2 - 150, H - 11); x.lineTo(W / 2 - 12, H - 11); x.moveTo(W / 2 + 12, H - 11); x.lineTo(W / 2 + 150, H - 11); x.stroke()
  x.fillStyle = GOLD; x.beginPath(); x.moveTo(W / 2, H - 16); x.lineTo(W / 2 + 5, H - 11); x.lineTo(W / 2, H - 6); x.lineTo(W / 2 - 5, H - 11); x.fill()
  x.textAlign = 'left'

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not create the receipt image.'))), 'image/jpeg', 0.92))
}
