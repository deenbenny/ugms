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
const IDLE_MS = 10 * 60 * 1000, ACTIVE = 'ugms_last_active'
const touch = () => localStorage.setItem(ACTIVE, String(Date.now()))
export function startIdleLogout() {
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
