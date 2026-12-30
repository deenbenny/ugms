const TOKEN = 'ugms_token'
const store = () => (localStorage.getItem(TOKEN) ? localStorage : sessionStorage)

export const getToken = () => localStorage.getItem(TOKEN) || sessionStorage.getItem(TOKEN)
export const isAuthed = () => !!getToken()
export const getUser = () => {
  try { const t = JSON.parse(atob(getToken().split('.')[1])); return { email: t.email, name: t.name } } catch { return null }
}
// Replaces the stored token (e.g. after the name changed) and tells the top bar to redraw.
export const setToken = (t) => { (localStorage.getItem(TOKEN) ? localStorage : sessionStorage).setItem(TOKEN, t); window.dispatchEvent(new Event('ugms:user')) }
export const logout = () => { localStorage.removeItem(TOKEN); sessionStorage.removeItem(TOKEN) }

// Signs the user out after 10 minutes without any activity. The last activity time is shared through localStorage,
// so use in another tab counts too, and coming back to a phone that slept for longer than that also signs out.
let IDLE_MS = 10 * 60 * 1000
const ACTIVE = 'ugms_last_active'
const touch = () => localStorage.setItem(ACTIVE, String(Date.now()))
export function startIdleLogout() {
  // the idle time is a setting (Admin > Settings); fetched now and refreshed every 10 minutes
  const loadLimit = () => { if (isAuthed()) fetch('/api/settings', { headers: { Authorization: `Bearer ${getToken()}` } }).then((r) => r.ok && r.json()).then((s) => { const m = Number(s?.idle_minutes); if (m >= 1 && m <= 480) IDLE_MS = m * 60 * 1000 }).catch(() => {}) }
  loadLimit(); setInterval(loadLimit, 600000)
  const check = () => {
    if (!isAuthed()) return
    if (Date.now() - Number(localStorage.getItem(ACTIVE) || Date.now()) > IDLE_MS) { logout(); location.hash = '#/auth/login'; location.reload() }
  }
  let last = 0
  const seen = () => { const n = Date.now(); if (n - last > 1000 && isAuthed()) { last = n; touch() } }
  for (const e of ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click']) window.addEventListener(e, seen, { passive: true, capture: true })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check() })
  check()
  if (isAuthed() && !localStorage.getItem(ACTIVE)) touch()
  setInterval(check, 15000)
}

export async function login(email, password, remember) {
  const res = await fetch('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, remember }),
  }).catch(() => null)
  if (!res) throw new Error('Cannot reach the server.')
  const data = await res.json().catch(() => null)
  // A non-JSON or 5xx reply means the dev proxy could not reach the API.
  if (!data || res.status >= 500) throw new Error('Cannot reach the API. Start it with "npm run dev:all" (or "npm run server").')
  if (!res.ok) throw new Error(data.error || 'Login failed.')
  logout();
  (remember ? localStorage : sessionStorage).setItem(TOKEN, data.token)
  touch()
}

// fetch wrapper for future API calls: adds the token, signs out on 401.
export async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { ...opts.headers, Authorization: `Bearer ${getToken()}` } })
  if (res.status === 401) { logout(); location.hash = '#/auth/login' }
  return res
}

// Reloads the page by itself when the server was restarted or a new build was published, so open browsers and phones always run the latest code.
// (After a restart everyone has to sign in again anyway: see BOOT_ID on the server.)
export function startAutoRefresh() {
  let known = null
  const check = async () => {
    try {
      const { version } = await (await fetch('/api/version', { cache: 'no-store' })).json()
      if (!version) return
      if (known === null) { known = version; return }
      if (version !== known) {
        const at = Number(sessionStorage.getItem('ugms_reloaded') || 0)
        if (Date.now() - at < 20000) return // just reloaded for this: never loop
        sessionStorage.setItem('ugms_reloaded', String(Date.now()))
        location.reload()
      }
    } catch { /* server unreachable (restarting): try again later */ }
  }
  check()
  setInterval(check, 30000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check() })
  window.addEventListener('online', check)
}
