const TOKEN = 'ugms_token'
const store = () => (localStorage.getItem(TOKEN) ? localStorage : sessionStorage)

export const getToken = () => localStorage.getItem(TOKEN) || sessionStorage.getItem(TOKEN)
export const isAuthed = () => !!getToken()
export const getUser = () => {
  try { const t = JSON.parse(atob(getToken().split('.')[1])); return { email: t.email, name: t.name } } catch { return null }
}
export const logout = () => { localStorage.removeItem(TOKEN); sessionStorage.removeItem(TOKEN) }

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
}

// fetch wrapper for future API calls: adds the token, signs out on 401.
export async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { ...opts.headers, Authorization: `Bearer ${getToken()}` } })
  if (res.status === 401) { logout(); location.hash = '#/auth/login' }
  return res
}
