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
      <div className="flex-1 flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-indigo-50 p-6">
        <form onSubmit={submit} className="bg-white w-full max-w-[420px] shadow-2xl rounded-2xl px-10 pb-10 pt-24 relative mt-16">
          <div className="absolute -top-14 left-1/2 -translate-x-1/2 w-28 h-28 rounded-full bg-white shadow-lg ring-4 ring-white overflow-hidden">
            <img src="/logo.png" alt="UGMS logo" className="w-full h-full object-cover scale-[1.08]" />
          </div>
          <h1 className="text-2xl font-semibold text-center">Welcome</h1>
          <div className="mb-8" />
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
        <p className="text-xs text-slate-400 mt-8">Copyright © 2026 UGMS. All rights reserved</p>
      </div>
    </div>
  )
}

/** Left panel: dusk sky, a village church with a cross, hills and a guiding star, with the mission verse. */
function Scene() {
  const stars = [[40, 50, 1.6], [120, 90, 1.2], [210, 40, 1.4], [300, 110, 1], [380, 60, 1.6], [90, 160, 1], [450, 150, 1.2], [260, 170, 1], [160, 30, 1], [420, 20, 1.2], [20, 130, 1.2], [340, 20, 1]]
  return (
    <div className="hidden md:block w-1/2 relative overflow-hidden text-white" aria-hidden="false">
      <svg viewBox="0 0 500 700" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full" role="img" aria-label="A village church with a cross at dusk under a bright star">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1e1b4b" /><stop offset=".45" stopColor="#4338ca" /><stop offset=".75" stopColor="#c4789a" /><stop offset="1" stopColor="#fbbf77" /></linearGradient>
          <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fff7d6" stopOpacity=".95" /><stop offset="1" stopColor="#fff7d6" stopOpacity="0" /></radialGradient>
          <radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fde68a" stopOpacity=".9" /><stop offset="1" stopColor="#fde68a" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="500" height="700" fill="url(#sky)" />
        {stars.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity=".85" />)}
        <circle cx="250" cy="120" r="70" fill="url(#glow)" />
        <path d="M250 80 L255 115 L290 120 L255 125 L250 160 L245 125 L210 120 L245 115 Z" fill="#fffbe6" />
        <circle cx="250" cy="470" r="230" fill="url(#sun)" />
        {/* light rays */}
        <g opacity=".12" fill="#fff"><path d="M250 120 L120 560 L180 560Z" /><path d="M250 120 L320 560 L380 560Z" /><path d="M250 120 L230 560 L270 560Z" /></g>
        {/* far hills */}
        <path d="M0 470 Q90 420 180 455 T360 440 T500 450 V700 H0Z" fill="#5b4b8a" opacity=".75" />
        <path d="M0 520 Q120 470 240 510 T500 495 V700 H0Z" fill="#3b2f6b" />
        {/* church */}
        <g fill="#150f33">
          <rect x="205" y="395" width="90" height="125" />
          <path d="M195 395 L250 345 L305 395Z" />
          <rect x="241" y="270" width="18" height="90" />
          <path d="M238 275 L250 235 L262 275Z" />
          <rect x="247" y="195" width="6" height="45" /><rect x="236" y="208" width="28" height="6" />
          <rect x="150" y="440" width="60" height="80" /><path d="M145 440 L180 410 L215 440Z" />
          <rect x="290" y="440" width="60" height="80" /><path d="M285 440 L320 410 L355 440Z" />
        </g>
        <g fill="#fde68a"><path d="M240 520 V470 a10 10 0 0 1 20 0 V520Z" /><rect x="168" y="460" width="10" height="22" rx="5" /><rect x="322" y="460" width="10" height="22" rx="5" /><circle cx="250" cy="415" r="9" /></g>
        {/* foreground hill, path and trees */}
        <path d="M0 560 Q150 520 250 540 T500 540 V700 H0Z" fill="#1f1747" />
        <path d="M232 700 Q246 620 250 528 Q256 620 300 700Z" fill="#f3c98b" opacity=".55" />
        <g fill="#0f0a2a"><path d="M40 560 L70 470 L100 560Z" /><path d="M55 560 L75 500 L95 560Z" /><path d="M410 565 L440 475 L470 565Z" /><path d="M425 565 L445 505 L465 565Z" /><path d="M-10 580 L20 500 L50 580Z" /></g>
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-[#150f33] via-[#150f33]/80 to-transparent" />
      <div className="relative z-10 h-full flex flex-col items-center justify-end text-center px-12 pb-10">
        <div className="max-w-md">
          <p className="font-serif italic text-base leading-relaxed">“…everyone who believes in him may not perish but may have eternal life.”</p>
          <p className="text-sm mt-2 text-amber-200 font-medium">John 3:16</p>
        </div>
        <h2 className="text-xl font-bold tracking-wide mt-4">United Gospel Missionary Society</h2>
        <p className="text-sm text-indigo-100 mt-1">Support a Child · Strengthen a Mission · Share the Love of Christ</p>
      </div>
    </div>
  )
}
