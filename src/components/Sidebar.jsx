import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { nav } from '../nav'
import { call } from '../api'

const base = 'flex items-center gap-3 px-6 py-3 text-[15px] font-semibold tracking-wide text-white/95 hover:text-[#f3c6ec] font-menu'

function Group({ item }) {
  const { pathname } = useLocation()
  const active = item.children.some(([, to]) => pathname === to || pathname.startsWith(`${to}/`))
  const [open, setOpen] = useState(active)
  useEffect(() => { if (active) setOpen(true) }, [active])
  const Icon = item.icon
  return (
    <div>
      <button onClick={() => setOpen(!open)} className={`${base} w-full ${active ? '!text-[#f3c6ec]' : ''}`}>
        <Icon size={18} /><span className="flex-1 text-left">{item.label}</span>
        <ChevronRight size={14} className={`transition ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && item.children.map(([label, to]) => (
        <NavLink key={to} to={to} className={({ isActive }) => `block pl-14 pr-6 py-2 text-sm font-medium font-menu hover:text-white ${isActive ? 'text-[#f3c6ec] font-semibold' : 'text-pink-100/85'}`}>{label}</NavLink>
      ))}
    </div>
  )
}

export default function Sidebar({ open, onClose, collapsed }) {
  const { pathname } = useLocation()
  const [master, setMaster] = useState(false)
  const [box, setBox] = useState(false)
  const [userAdmin, setUserAdmin] = useState(false)
  useEffect(() => { call('/api/auth/me').then((d) => { setMaster(!!d.user?.master); setBox(!!d.user?.box); setUserAdmin(!!d.user?.userAdmin) }).catch(() => {}) }, [])
  useEffect(() => { onClose?.() }, [pathname]) // close the drawer after navigating
  return (
    <>
    {open && <div className="fixed inset-0 z-30 bg-slate-900/50 md:hidden" onClick={onClose} aria-hidden="true" />}
    <aside className={`w-64 shrink-0 bg-gradient-to-b from-[#3d0f38] to-[#6a1b61] dark:from-slate-900 dark:to-slate-800 border-r border-[#3d0f38] dark:border-slate-700 min-h-screen fixed inset-y-0 left-0 z-40 overflow-y-auto transition-transform md:static md:translate-x-0 md:overflow-visible ${collapsed ? 'md:hidden' : ''} ${open ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="h-[70px] flex items-center justify-center border-b border-white/10">
        <img src="/logo.png" alt="UGMS logo" className="w-11 h-11 rounded-full object-cover scale-[1.08] mr-3" /><span className="text-2xl font-bold text-white tracking-tight">UGMS</span>
      </div>
      <nav className="py-3">
        {nav.filter((i) => (master || i.label !== 'Master Data') && (box || i.label !== 'Collection Box') && (userAdmin || (i.label !== 'Users' && i.label !== 'Admin'))).map((i) => (box || i.label !== 'Report' ? i : { ...i, children: i.children.filter(([l]) => l !== 'Collection Box') })).map((item) => item.children ? <Group key={item.label} item={item} /> : (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => `${base} ${isActive ? '!text-[#f3c6ec] font-semibold bg-white/10' : ''}`}>
            <item.icon size={18} />{item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
    </>
  )
}
