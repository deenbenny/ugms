import { useState, useEffect } from 'react'
import { Routes, Route, Navigate, Outlet } from 'react-router-dom'
import Login from './pages/Login'
import { isAuthed } from './auth'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import Dashboard from './pages/Dashboard'
import RecentActivity from './pages/RecentActivity'
import Profile from './pages/Profile'
import Placeholder from './pages/Placeholder'
import Family from './pages/donor/Family'
import Member from './pages/donor/Member'
import Organization from './pages/donor/Organization'
import Program from './pages/program/Program'
import SubProgram from './pages/program/SubProgram'
import Donation from './pages/receipt/Donation'
import DonationForm from './pages/receipt/DonationForm'
import Deposit from './pages/receipt/Deposit'
import DepositForm from './pages/receipt/DepositForm'
import Activity from './pages/task/Activity'
import Event from './pages/task/Event'
import EventForm from './pages/task/EventForm'
import ImportDonation from './pages/import/ImportDonation'
import { DonorReport, BirthdayReport, DonationReport, FamilyDonationReport, DepositReport, TallyReport, CollectionBoxReport } from './pages/report/Reports'
import MasterData from './pages/master/MasterData'
import UsersPage from './pages/users/Users'
import Incharges from './pages/users/Incharges'
import LayLeaders from './pages/users/LayLeaders'
import Bulk from './pages/admin/Bulk'
import Duplicates from './pages/admin/Duplicates'
import Reminders from './pages/admin/Reminders'
import Sessions from './pages/admin/Sessions'
import Audit from './pages/admin/Audit'
import Backup from './pages/admin/Backup'
import Settings from './pages/admin/Settings'
import Box from './pages/box/Box'
import Allocation from './pages/box/Allocation'

function Shell({ dark, setDark }) {
  const [menu, setMenu] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ugms.sidebar') === 'closed')
  const toggleSidebar = () => setCollapsed((c) => { localStorage.setItem('ugms.sidebar', c ? 'open' : 'closed'); return !c })
  if (!isAuthed()) return <Navigate to="/auth/login" replace />
  return (
    <div className="flex">
      <Sidebar collapsed={collapsed} open={menu} onClose={() => setMenu(false)} />
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Topbar dark={dark} setDark={setDark} onMenu={() => setMenu(true)} onCollapse={toggleSidebar} collapsed={collapsed} />
        <main className="flex-1 p-4 md:p-7"><Outlet /></main>
        <footer className="text-center text-sm py-5 bg-brand-band text-white dark:bg-slate-800">Copyright © 2026 UGMS. All rights reserved</footer>
      </div>
    </div>
  )
}

export default function App() {
  const [dark, setDark] = useState(false)
  useEffect(() => { document.documentElement.classList.toggle('dark', dark) }, [dark])
  return (
    <Routes>
      <Route path="/auth/login" element={<Login />} />
      <Route element={<Shell dark={dark} setDark={setDark} />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/recent-activity" element={<RecentActivity />} />
        <Route path="/donor/family" element={<Family />} />
        <Route path="/donor/member" element={<Member />} />
        <Route path="/donor/organization" element={<Organization />} />
        <Route path="/program/program" element={<Program />} />
        <Route path="/program/sub-program" element={<SubProgram />} />
        <Route path="/receipt/donation" element={<Donation />} />
        <Route path="/receipt/donation/add" element={<DonationForm />} />
        <Route path="/receipt/donation/:id/edit" element={<DonationForm />} />
        <Route path="/receipt/deposit" element={<Deposit />} />
        <Route path="/receipt/deposit/add" element={<DepositForm />} />
        <Route path="/task/activity" element={<Activity />} />
        <Route path="/task/event" element={<Event />} />
        <Route path="/task/event/add" element={<EventForm />} />
        <Route path="/task/event/:id/edit" element={<EventForm />} />
        <Route path="/import/donation" element={<ImportDonation />} />
        <Route path="/report/donor" element={<DonorReport />} />
        <Route path="/report/birthday" element={<BirthdayReport />} />
        <Route path="/report/donation" element={<DonationReport />} />
        <Route path="/report/family-donation" element={<FamilyDonationReport />} />
        <Route path="/report/deposit" element={<DepositReport />} />
        <Route path="/report/tally" element={<TallyReport />} />
        <Route path="/report/collection-box" element={<CollectionBoxReport />} />
        {['donor', 'receipt', 'task', 'general'].map((g) => <Route key={g} path={`/master-data/${g}`} element={<MasterData group={g} />} />)}
        <Route path="/users/users" element={<UsersPage />} />
        <Route path="/users/incharges" element={<Incharges />} />
        <Route path="/users/lay-leaders" element={<LayLeaders />} />
        <Route path="/admin/bulk" element={<Bulk />} />
        <Route path="/admin/duplicates" element={<Duplicates />} />
        <Route path="/admin/reminders" element={<Reminders />} />
        <Route path="/admin/sessions" element={<Sessions />} />
        <Route path="/admin/audit" element={<Audit />} />
        <Route path="/admin/backup" element={<Backup />} />
        <Route path="/admin/settings" element={<Settings />} />
        <Route path="/collection-box/box" element={<Box />} />
        <Route path="/collection-box/allocation" element={<Allocation />} />
        <Route path="*" element={<Placeholder />} />
      </Route>
    </Routes>
  )
}
