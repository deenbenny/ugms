import { db } from './db.js'

// Admins have full access (read, create, edit, approve, delete) on every table.
// Everyone else is a moderator: can read everything and create records, can edit only records they created,
// and can never approve or delete. Override the admin list with UGMS_ADMIN_EMAILS (comma separated).
const ADMINS = (process.env.UGMS_ADMIN_EMAILS || 'ugmsfoundergs@gmail.com')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
export const roleOf = (email) => (ADMINS.includes(String(email || '').trim().toLowerCase()) ? 'admin' : 'moderator')

// Records a moderator may edit when they created them. For families, members and organizations (4th item true) the incharge of the record may edit it too. Table names are fixed here, never taken from the request.
const OWNED = [
  [/^\/families\/(\d+)$/, 'families', 'created_by', true],
  [/^\/members\/(\d+)(\/status)?$/, 'members', 'created_by', true],
  [/^\/organizations\/(\d+)$/, 'organizations', 'created_by', true],
  [/^\/donations\/(\d+)$/, 'donations', 'created_by'],
  [/^\/events\/(\d+)(\/status)?$/, 'events', 'created_by'],
  [/^\/allocations\/(\d+)\/(reschedule|return)$/, 'box_allocations', 'created_by'],
]
// Handlers that already limit themselves to the signed-in user's own activities.
const SELF_SCOPED = [/^\/activities\/\d+\/status$/, /^\/activities\/\d+\/reminders$/, /^\/donations\/\d+\/lay-leader$/]
// Shared configuration with no owner: admins only for any change, including creating.
const ADMIN_ONLY = /^\/(master|programs|sub-programs)(\/|$)/

// Approving, rejecting, disabling or deleting a donation receipt is limited to these users only, other admins included.
// Override with UGMS_DONATION_APPROVERS (comma separated).
const DONATION_APPROVERS = (process.env.UGMS_DONATION_APPROVERS || 'ugmsfoundergs@gmail.com')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
export const canApprove = (email) => DONATION_APPROVERS.includes(String(email || '').trim().toLowerCase())
const DONATION_DECISION = (req) => (req.method === 'PATCH' && /^\/(donations|deposits)\/\d+\/(approve|reject|disable)$/.test(req.path)) || (req.method === 'DELETE' && /^\/donations\/\d+$/.test(req.path))

// Master Data can be viewed and changed by these users only (reads included). Override with UGMS_MASTER_EMAILS (comma separated).
const MASTER_USERS = (process.env.UGMS_MASTER_EMAILS || 'ugmsfoundergs@gmail.com')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
export const canMaster = (email) => MASTER_USERS.includes(String(email || '').trim().toLowerCase())

// Users and Lay Leaders management is limited to these users. Override with UGMS_USER_ADMIN_EMAILS (comma separated).
const USER_ADMINS = (process.env.UGMS_USER_ADMIN_EMAILS || 'ugmsfoundergs@gmail.com')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
export const canUserAdmin = (email) => USER_ADMINS.includes(String(email || '').trim().toLowerCase())

// Collection Box is switched off for everyone for now. Set UGMS_COLLECTION_BOX=on on the host to turn it back on.
export const BOX_ENABLED = String(process.env.UGMS_COLLECTION_BOX || '').toLowerCase() === 'on'
const BOX_PATH = /^\/(boxes|allocations|reports\/collection-box)(\/|$)/

// Deleting families and members is limited to these users. Override with UGMS_DELETE_EMAILS (comma separated).
const DELETE_USERS = (process.env.UGMS_DELETE_EMAILS || 'ugmsfoundergs@gmail.com')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
export const canDelete = (email) => DELETE_USERS.includes(String(email || '').trim().toLowerCase())
const DONOR_DELETE = (req) => req.method === 'DELETE' && /^\/(families|members)\/\d+$/.test(req.path)

// Editing and deleting programs, sub programs, donations and deposits is limited to the same founder list (UGMS_DELETE_EMAILS).
const FOUNDER_EDIT = (req) => (req.method === 'POST' && /^\/(programs|sub-programs)$/.test(req.path))
  || (req.method === 'PUT' && /^\/(programs|sub-programs|donations)\/\d+$/.test(req.path))
  || (req.method === 'DELETE' && /^\/(programs|sub-programs|donations|deposits)\/\d+$/.test(req.path))
  || (req.method === 'PATCH' && /^\/(programs|sub-programs)\/\d+\/restore$/.test(req.path))

// Remember when a login was last active (at most once a minute per login), for the Sessions page.
const seenAt = new Map()
const touchSeen = (id) => {
  const n = Date.now()
  if (n - (seenAt.get(id) || 0) < 60000) return
  seenAt.set(id, n)
  db.prepare("UPDATE users SET last_seen=to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') WHERE id=?").run(id).catch(() => {})
}
const deny = (res, msg) => res.status(403).json({ error: msg })

export const guard = async (req, res, next) => {
  const role = roleOf(req.user?.email)
  req.user.role = role
  // Admins see everything. Everyone else only sees the families, members, donors and receipts of the incharge linked to their login ('' = none linked, sees nothing).
  const me = req.me
  touchSeen(req.user.sub)
  req.scope = role === 'admin' ? null : (me.incharge || '')
  if (!BOX_ENABLED && BOX_PATH.test(req.path)) return deny(res, 'Collection Box is not available yet.')
  if (/^\/master(\/|$)/.test(req.path) && !canMaster(req.user?.email)) return deny(res, 'Master Data is available to the founder account only.')
  if (/^\/(user-admin|admin)(\/|$)/.test(req.path)) return canUserAdmin(req.user?.email) ? next() : deny(res, 'Users and Lay Leaders are available to the founder account only.')
  if (FOUNDER_EDIT(req) && !canDelete(req.user?.email)) return deny(res, 'Only the founder account can edit or delete this.')
  if (DONOR_DELETE(req) && !canDelete(req.user?.email)) return deny(res, 'Only the founder account can delete families and members.')
  if (DONATION_DECISION(req) && !DONATION_APPROVERS.includes(String(req.user?.email || '').trim().toLowerCase())) return deny(res, 'Only the founder account can approve, reject, disable or delete donation receipts and deposits.')
  if (DONOR_DELETE(req) || FOUNDER_EDIT(req)) return next() // founder only (checked above)
  if (role === 'admin' || req.method === 'GET' || req.method === 'HEAD') return next()

  const p = req.path
  if (req.method === 'DELETE') return deny(res, 'Moderators cannot delete records.')
  if (/\/approve$/.test(p)) return deny(res, 'Moderators cannot approve records.')
  if (ADMIN_ONLY.test(p)) return deny(res, 'Only admins can change this.')
  if (req.method === 'POST') return next() // creating is allowed; the new record is owned by the creator
  if (SELF_SCOPED.some((re) => re.test(p))) return next()

  if (req.method === 'PUT' || req.method === 'PATCH') {
    for (const [re, table, col, byIncharge] of OWNED) {
      const m = re.exec(p)
      if (!m) continue
      const row = await db.prepare(`SELECT ${col} AS owner${byIncharge ? ', incharge' : ''} FROM ${table} WHERE id=?`).get(Number(m[1]))
      if (!row) return res.status(404).json({ error: 'Not found' })
      const mine = String(row.owner || '').toLowerCase() === req.user.email.toLowerCase()
      const myIncharge = byIncharge && req.scope && row.incharge === req.scope // a login linked to an incharge may edit that incharge's records
      if (!mine && !myIncharge) return deny(res, 'You can only edit records you created or that belong to your incharge.')
      return next()
    }
  }
  return deny(res, 'Not allowed.') // anything not listed above is refused for moderators
}
