import { useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { login, isAuthed } from '../auth'

export default function Login() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [remember, setRem] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (isAuthed()) return <Navigate to="/dashboard" replace />

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.')
    if (!password) return setError('Password is required.')
    setBusy(true)
    try { await login(email.trim().toLowerCase(), password, remember) }
    catch (err) { setBusy(false); return setError(err.message) }
    nav('/dashboard', { replace: true })
  }

  const input = 'w-full border border-slate-300 rounded-lg px-4 py-3 text-sm bg-white focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20'
  return (
    <div className="min-h-screen flex">
      <Scene />
      <div className="flex-1 flex flex-col items-center justify-center bg-white md:bg-gradient-to-b md:from-slate-50 md:to-indigo-50 p-6">
        {/* Phone layout, same look as the splash screen: big seal, app name and version above the form */}
        <div className="md:hidden text-center mb-6">
          <img src="/logo.png" alt="UGMS logo" className="w-40 h-40 mx-auto" />
          <h1 className="text-5xl font-bold text-black mt-5 tracking-wide">uDOMS</h1>
          <p className="text-base text-slate-500 mt-1.5">Version: 1.0.0</p>
        </div>
        <form onSubmit={submit} className="bg-white w-full max-w-[420px] md:shadow-2xl rounded-2xl px-2 md:px-10 pb-6 md:pb-10 pt-2 md:pt-24 relative md:mt-16">
          <div className="hidden md:block absolute -top-14 left-1/2 -translate-x-1/2 w-28 h-28 rounded-full bg-white shadow-lg ring-4 ring-white overflow-hidden">
            <img src="/logo.png" alt="UGMS logo" className="w-full h-full object-cover" />
          </div>
          <h1 className="hidden md:block text-2xl font-semibold text-center">Welcome</h1>
          <div className="md:mb-8" />
          <label className="block text-sm mb-1.5">Email address</label>
          <input className={`${input} mb-4`} type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          <div className="flex justify-between text-sm mb-1.5"><label>Password</label><a href="#/auth/login" className="text-brand font-medium">Forgot password?</a></div>
          <div className="relative mb-4">
            <input className={input} type={show ? 'text' : 'password'} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label="Show password">{show ? <Eye size={16} /> : <EyeOff size={16} />}</button>
          </div>
          <label className="flex items-center gap-3 text-sm mb-6"><input type="checkbox" checked={remember} onChange={(e) => setRem(e.target.checked)} />Remember me</label>
          {error && <p role="alert" className="text-sm text-red-600 mb-4">{error}</p>}
          <button disabled={busy} className="w-full disabled:opacity-60 bg-brand hover:bg-brand-dark text-white font-semibold text-sm rounded-lg py-3 shadow-md shadow-indigo-200">{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="hidden md:block text-xs text-slate-400 mt-8">Copyright © 2026 UGMS. All rights reserved</p>
        <div className="md:hidden text-center mt-8">
          <p className="text-sm text-slate-500">Powered by</p>
          <p className="text-lg font-bold text-[#0a0a5c]">United Gospel Missionary Society</p>
          <div className="w-1/3 h-[3px] bg-red-600 rounded mx-auto mt-2" />
        </div>
      </div>
    </div>
  )
}

/** Left panel: the whole UGMS banner picture (public/login-banner.jpg), centred and uncropped; its top and bottom edges fade into a matching pink background. */
function Scene() {
  const fade = 'linear-gradient(to bottom, transparent, #000 9%, #000 91%, transparent)'
  return (
    <div className="hidden md:flex items-center justify-center w-1/2 relative overflow-hidden" style={{ background: 'linear-gradient(to bottom, #f9d7e1 0%, #f9d7e1 34%, #ea7aa2 62%, #c23c6c 100%)' }}>
      <img src="/login-banner.jpg" alt="United Gospel Missionary Society" className="w-full h-auto max-h-full object-contain" style={{ WebkitMaskImage: fade, maskImage: fade }} />
    </div>
  )
}
