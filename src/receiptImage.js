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

const rr = (x, X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath() }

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
  const H = 946 + (note ? 62 + (noteLines.length - 1) * 30 : 0) + rowH.reduce((a, b) => a + b, 0) + words.length * 30 + 100

  const c = document.createElement('canvas'); c.width = W * S; c.height = H * S
  const x = c.getContext('2d'); x.scale(S, S)
  // lavender page with soft waves (purple + gold) under the header and a purple wave at the bottom
  const PUR = '#7a1f86', GOLD = '#c9a24a'
  const bgg = x.createLinearGradient(0, 0, 0, H); bgg.addColorStop(0, '#f6e9fa'); bgg.addColorStop(0.5, '#fbf4fd'); bgg.addColorStop(1, '#efdcf5')
  x.fillStyle = bgg; x.fillRect(0, 0, W, H)
  const lw = x.createLinearGradient(0, 0, W * 0.6, 0); lw.addColorStop(0, 'rgba(140,60,160,0.45)'); lw.addColorStop(1, 'rgba(200,150,220,0.05)')
  x.fillStyle = lw; x.beginPath(); x.moveTo(0, 205); x.bezierCurveTo(110, 215, 200, 262, W * 0.6, 276); x.bezierCurveTo(W * 0.4, 282, 120, 275, 0, 250); x.closePath(); x.fill()
  x.strokeStyle = GOLD; x.lineWidth = 3; x.beginPath(); x.moveTo(W * 0.62, 276); x.bezierCurveTo(W * 0.78, 268, W * 0.9, 240, W, 222); x.stroke()
  x.fillStyle = 'rgba(160,90,185,0.30)'; x.beginPath(); x.moveTo(W * 0.62, 276); x.bezierCurveTo(W * 0.78, 268, W * 0.9, 240, W, 222); x.lineTo(W, 244); x.bezierCurveTo(W * 0.9, 262, W * 0.78, 284, W * 0.62, 276); x.closePath(); x.fill()
  // white card holding the details
  const CARD_Y = 296, CARD_B = H - 178
  rr(x, 14, CARD_Y, W - 28, CARD_B - CARD_Y, 28); x.fillStyle = 'rgba(255,255,255,0.62)'; x.fill(); x.strokeStyle = 'rgba(190,150,210,0.45)'; x.lineWidth = 1.5; x.stroke()
  if (logo) { x.globalAlpha = 0.11; x.drawImage(logo, W / 2 - 170, 390, 340, 340); x.globalAlpha = 1 }
  // bottom purple wave
  const bw = x.createLinearGradient(0, H - 160, 0, H); bw.addColorStop(0, '#9b36a9'); bw.addColorStop(1, '#4a0a5c')
  x.fillStyle = 'rgba(190,140,215,0.45)'; x.beginPath(); x.moveTo(0, H - 150); x.bezierCurveTo(W * 0.3, H - 185, W * 0.65, H - 120, W, H - 170); x.lineTo(W, H); x.lineTo(0, H); x.closePath(); x.fill()
  x.fillStyle = bw; x.beginPath(); x.moveTo(0, H - 140); x.bezierCurveTo(W * 0.3, H - 160, W * 0.6, H - 100, W, H - 140); x.lineTo(W, H); x.lineTo(0, H); x.closePath(); x.fill()
  x.strokeStyle = GOLD; x.lineWidth = 3; x.beginPath(); x.moveTo(0, H - 143); x.bezierCurveTo(W * 0.3, H - 163, W * 0.6, H - 103, W, H - 143); x.stroke()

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
  // title: purple pill with gold edge and a line either side
  const bx = W / 2 - 112, bw2 = 224, by = 232, bh = 46
  x.strokeStyle = PUR; x.lineWidth = 3; x.beginPath(); x.moveTo(PAD, by + bh / 2); x.lineTo(bx - 12, by + bh / 2); x.moveTo(bx + bw2 + 12, by + bh / 2); x.lineTo(W - PAD, by + bh / 2); x.stroke()
  const pill = (X, Y, w, h) => { x.beginPath(); x.moveTo(X + 14, Y); x.lineTo(X + w - 14, Y); x.lineTo(X + w, Y + h / 2); x.lineTo(X + w - 14, Y + h); x.lineTo(X + 14, Y + h); x.lineTo(X, Y + h / 2); x.closePath() }
  const pg = x.createLinearGradient(0, by, 0, by + bh); pg.addColorStop(0, '#9a3aa8'); pg.addColorStop(1, '#4f0b60')
  pill(bx, by, bw2, bh); x.fillStyle = pg; x.fill(); x.strokeStyle = '#e0b44e'; x.lineWidth = 2.5; x.stroke()
  x.fillStyle = '#fff'; x.font = `bold 33px Georgia, serif`; x.textAlign = 'center'; x.fillText('Receipt', W / 2, by + 34); x.textAlign = 'left'

  let y = 346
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
  // table: purple header, bordered body
  y += 8
  const tTop = y - 30, tH = 48 + rowH.reduce((a, b) => a + b, 0)
  rr(x, PAD, tTop, W - 2 * PAD, tH, 14); x.fillStyle = 'rgba(255,255,255,0.8)'; x.fill()
  x.save(); rr(x, PAD, tTop, W - 2 * PAD, tH, 14); x.clip()
  const hg = x.createLinearGradient(0, tTop, 0, tTop + 48); hg.addColorStop(0, '#8e2a9b'); hg.addColorStop(1, '#5a0f6b'); x.fillStyle = hg; x.fillRect(PAD, tTop, W - 2 * PAD, 48)
  x.restore()
  rr(x, PAD, tTop, W - 2 * PAD, tH, 14); x.strokeStyle = PUR; x.lineWidth = 2; x.stroke()
  x.font = `bold 21px ${FONT}`; x.fillStyle = '#fff'
  x.fillText('Program', PAD + 20, y); x.fillText('SubProgram', PAD + 20 + colW[0], y); x.textAlign = 'right'; x.fillText('Amount', W - PAD - 14, y); x.textAlign = 'left'
  y += 18
  x.fillStyle = '#222'; x.font = `20px ${FONT}`
  rows.forEach((r, i) => {
    r.p.forEach((t, j) => x.fillText(t, PAD + 20, y + 38 + j * 28))
    r.s.forEach((t, j) => x.fillText(t, PAD + 20 + colW[0], y + 38 + j * 28))
    x.textAlign = 'right'; x.fillText(r.a, W - PAD - 14, y + 38); x.textAlign = 'left'
    y += rowH[i]
  })
  y += 76
  const totalFont = `bold 42px ${FONT}`
  x.font = totalFont
  const w1 = x.measureText('Total').width, w2 = x.measureText(`₹ ${money(d.amount)}/-`).width, gap = 44
  const pw2 = w1 + w2 + gap + 70, px0 = (W - pw2) / 2, pcy = y - 15
  // gold ribbon tails, then the cream pill with a gold edge
  const rg = x.createLinearGradient(0, pcy - 24, 0, pcy + 24); rg.addColorStop(0, '#f1cf72'); rg.addColorStop(1, '#c9972f'); x.fillStyle = rg
  x.beginPath(); x.moveTo(px0 - 56, pcy - 20); x.lineTo(px0 + 20, pcy - 20); x.lineTo(px0 + 20, pcy + 20); x.lineTo(px0 - 56, pcy + 20); x.lineTo(px0 - 38, pcy); x.closePath(); x.fill()
  x.beginPath(); x.moveTo(px0 + pw2 + 56, pcy - 20); x.lineTo(px0 + pw2 - 20, pcy - 20); x.lineTo(px0 + pw2 - 20, pcy + 20); x.lineTo(px0 + pw2 + 56, pcy + 20); x.lineTo(px0 + pw2 + 38, pcy); x.closePath(); x.fill()
  rr(x, px0, pcy - 36, pw2, 72, 34); x.fillStyle = '#fbf3e3'; x.fill(); x.strokeStyle = '#d3a54a'; x.lineWidth = 2.5; x.stroke()
  x.textAlign = 'left'; x.fillStyle = '#4a0f5c'; x.fillText('Total', px0 + 35, y)
  x.strokeStyle = '#c9a24a'; x.lineWidth = 2; x.beginPath(); x.moveTo(px0 + 35 + w1 + gap / 2, pcy - 20); x.lineTo(px0 + 35 + w1 + gap / 2, pcy + 20); x.stroke()
  x.fillStyle = '#8b1020'; x.fillText(`₹ ${money(d.amount)}/-`, px0 + 35 + w1 + gap, y)
  x.textAlign = 'center'; x.font = `italic 24px Georgia, serif`; x.fillStyle = '#222'
  words.forEach((t, i) => x.fillText(t, W / 2, y + 62 + i * 30))
  // gold ornament
  const oy = y + 62 + words.length * 30 + 4
  x.strokeStyle = GOLD; x.lineWidth = 1.5; x.beginPath(); x.moveTo(W / 2 - 150, oy); x.lineTo(W / 2 - 16, oy); x.moveTo(W / 2 + 16, oy); x.lineTo(W / 2 + 150, oy); x.stroke()
  x.fillStyle = GOLD; x.beginPath(); x.moveTo(W / 2, oy - 7); x.lineTo(W / 2 + 7, oy); x.lineTo(W / 2, oy + 7); x.lineTo(W / 2 - 7, oy); x.fill()
  x.fillStyle = '#fff'; x.font = `italic bold 32px Georgia, serif`; x.fillText('Thank You For Your Support!', W / 2, H - 44)
  const tg = x.createLinearGradient(W * 0.2, 0, W * 0.8, 0); tg.addColorStop(0, 'rgba(230,190,90,0)'); tg.addColorStop(0.5, 'rgba(230,190,90,1)'); tg.addColorStop(1, 'rgba(230,190,90,0)')
  x.fillStyle = tg; x.fillRect(W * 0.2, H - 20, W * 0.6, 3)
  x.textAlign = 'left'

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not create the receipt image.'))), 'image/jpeg', 0.92))
}
