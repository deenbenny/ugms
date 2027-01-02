import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { logout, getUser } from '../auth'
import GlobalSearch from './GlobalSearch'
import { Moon, Sun, Maximize, Settings, PlayCircle, Menu } from 'lucide-react'

export default function Topbar({ dark, setDark, onMenu, onCollapse, collapsed }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const ubox = useRef(null)
  const [umenu, setUmenu] = useState(false)
  useEffect(() => {
    const h = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); if (ubox.current && !ubox.current.contains(e.target)) setUmenu(false) }
    const k = (e) => e.key === 'Escape' && (setOpen(false), setUmenu(false))
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [])
  const [, redraw] = useState(0)
  useEffect(() => { const h = () => redraw((n) => n + 1); window.addEventListener('ugms:user', h); return () => window.removeEventListener('ugms:user', h) }, [])
  const user = getUser()
  const fullscreen = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  return (
    <header className="h-[70px] bg-gradient-to-r from-[#3d0f38] to-[#6a1b61] dark:from-slate-800 dark:to-slate-800 border-b-4 border-brand-accent dark:border-slate-700 relative flex items-center justify-between px-4 md:px-6">
      <button onClick={onMenu} aria-label="Open menu" className="md:hidden text-pink-100"><Menu size={22} /></button>
      <button onClick={onCollapse} aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'} title={collapsed ? 'Show sidebar' : 'Hide sidebar'} className="hidden md:block text-pink-200 hover:text-white"><PlayCircle size={20} className={`transition ${collapsed ? '' : 'rotate-180'}`} /></button>
      <h1 className="hidden sm:block absolute inset-x-0 mx-auto w-fit max-w-[45%] truncate pointer-events-none text-base md:text-lg font-semibold text-white">United Gospel Missionary Society</h1>
      <div className="flex items-center gap-3 md:gap-5 text-pink-100">
        <GlobalSearch />
        <button onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
        <button onClick={fullscreen} aria-label="Fullscreen" className="hidden md:block"><Maximize size={18} /></button>
        <div className="relative" ref={ubox}>
          <button onClick={() => setUmenu(!umenu)} aria-expanded={umenu} className="h-9 px-3 rounded-full bg-brand-accent text-[#3d0f38] text-sm font-semibold flex items-center justify-center whitespace-nowrap max-w-[11rem] sm:max-w-none truncate">{user?.name || (user?.email || 'User').split('@')[0]}</button>
          {umenu && (
            <div role="menu" className="absolute right-0 mt-3 w-40 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded shadow-lg z-30 py-1 text-sm">
              <button onClick={() => { setUmenu(false); navigate('/profile') }} className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-700">Profile</button>
              <button onClick={() => { logout(); navigate('/auth/login') }} className="w-full text-left px-4 py-2.5 text-red-600 hover:bg-slate-50 dark:hover:bg-slate-700">Logout</button>
            </div>
          )}
        </div>
        <div className="relative hidden sm:block" ref={box}>
          <button onClick={() => setOpen(!open)} aria-label="Settings" aria-expanded={open} className="hover:text-white"><Settings size={18} /></button>
          {open && (
            <div role="menu" className="absolute right-0 mt-4 w-60 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded shadow-lg z-30 py-2 text-sm">
              <p className="px-4 py-2 text-xs uppercase text-slate-400">Settings</p>
              <label className="flex items-center justify-between px-4 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700">Dark mode
                <input type="checkbox" checked={dark} onChange={() => setDark(!dark)} /></label>
              <label className="hidden md:flex items-center justify-between px-4 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700">Show sidebar
                <input type="checkbox" checked={!collapsed} onChange={onCollapse} /></label>
              <div className="border-t border-slate-200 dark:border-slate-700 mt-2 pt-2">
                <p className="px-4 py-1 text-xs text-slate-400 truncate">{user?.email}</p>
                <button onClick={() => { logout(); navigate('/auth/login') }} className="w-full text-left px-4 py-2.5 text-red-600 hover:bg-slate-50 dark:hover:bg-slate-700">Sign out</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
