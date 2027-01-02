const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const below100 = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`)
const below1000 = (n) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', below100(n % 100)].filter(Boolean).join(' ')
const whole = (n) => { // Indian grouping: crore, lakh, thousand
  if (n === 0) return 'Zero'
  return [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand']].reduce((acc, [size, name]) => {
    const part = Math.floor(acc.rest / size)
    return { rest: acc.rest % size, out: part ? [...acc.out, `${whole(part)} ${name}`] : acc.out }
  }, { rest: n, out: [] }).out.concat(n % 1000 ? [below1000(n % 1000)] : []).join(' ')
}
// 1250.5 -> "Rupees One Thousand Two Hundred Fifty and Fifty Paise Only"; '' when there is no valid amount.
export function amountInWords(value) {
  const paise = Math.round(Number(value) * 100)
  if (!Number.isFinite(paise) || paise <= 0 || paise >= 1e11) return ''
  const rupees = Math.floor(paise / 100), ps = paise % 100
  return `Rupees ${rupees ? whole(rupees) : ''}${rupees && ps ? ' and ' : ''}${ps ? `${below100(ps)} Paise` : ''} Only`.replace('Rupees  ', 'Rupees ')
}
