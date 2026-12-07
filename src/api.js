import { api } from './auth'

export async function call(path, method = 'GET', body) {
  const res = await api(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed.')
  return data
}

// Uploads a scanned receipt (PDF/PNG/JPG, max 10 MB). Returns the stored file id.
export async function uploadScan(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('File is too large (max 10 MB).')
  const res = await api('/api/uploads', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name) }, body: file })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Upload failed.')
  return data.file
}
// Opens a protected file in a new tab (fetch with the token, then show it as a blob).
export async function openFile(path) {
  const res = await api(path)
  if (!res.ok) throw new Error('Could not open the file.')
  window.open(URL.createObjectURL(await res.blob()), '_blank', 'noopener')
}
export async function download(path, filename) {
  const res = await api(path)
  if (!res.ok) throw new Error('Download failed.')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(await res.blob()); a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
// POSTs a raw file and returns the JSON body even for 4xx (import reports row errors there).
export async function postFile(path, file) {
  const res = await api(path, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file })
  const data = await res.json().catch(() => ({ error: 'Unexpected response.' }))
  return { ok: res.ok, data }
}
