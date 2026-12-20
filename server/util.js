export const SIZES = [10, 25, 50, 100]
export const str = (v) => (typeof v === 'string' ? v.trim() : '')
export const bad = (res, error, status = 400) => res.status(status).json({ error })

export const paging = (q) => {
  const size = SIZES.includes(Number(q.size)) ? Number(q.size) : 10
  const page = Math.max(1, parseInt(q.page) || 1)
  return { size, offset: (page - 1) * size }
}
// "col ILIKE ?" (case-insensitive) built from a whitelist of columns, never from user-supplied names.
export const like = (cols, q) => {
  const text = str(q.q)
  const col = cols[q.field] || Object.values(cols)[0]
  return text ? { sql: `${col} ILIKE ? ESCAPE '\\'`, arg: `%${text.replace(/[\\%_]/g, '\\$&')}%` } : null
}
// ORDER BY built from a whitelist of columns (never from user-supplied names); `dflt` applies when no known column is asked for.
export const orderBy = (q, cols, dflt, tie) => {
  const col = typeof q.sort === 'string' && Object.hasOwn(cols, q.sort) ? cols[q.sort] : null
  return col ? `${col} ${q.dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, ${tie}` : dflt
}
export const idParam = (req, res) => {
  const n = Number(req.params.id)
  if (!Number.isInteger(n) || n < 1) { bad(res, 'Bad id'); return null }
  return n
}
export const isDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}
export const today = () => new Date().toISOString().slice(0, 10)
export const toPaise = (v) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 && n <= 1e9 ? Math.round(n * 100) : null
}
export const asRupees = (p) => p / 100
