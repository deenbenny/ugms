import { useEffect, useState } from 'react'
import { call } from '../api'
import { getUser } from '../auth'
import { Link } from 'react-router-dom'
import { Card, Empty, Table, Bars } from '../components/Card'
import { useUserAdmin } from '../hooks'
import { Spinner, inr, fmtDate } from '../components/ui'

// Things that need the founder's attention (only shown to the founder account).
function Alerts() {
  const [items, setItems] = useState(null)
  useEffect(() => { call('/api/admin/alerts').then((d) => setItems(d.items)).catch(() => setItems([])) }, [])
  const open = (items || []).filter((i) => i.count > 0)
  if (!items) return null
  return (
    <Card title="Needs your attention">
      {open.length === 0 ? <Empty>All clear. Nothing needs attention.</Empty> : (
        <ul className="grid md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
          {open.map((i) => <li key={i.key}><Link to={i.link} className="flex items-center justify-between gap-3 hover:text-brand"><span>{i.label}</span><span className="bg-brand text-white rounded-full px-2.5 py-0.5 text-xs font-semibold">{i.count}</span></Link></li>)}
        </ul>
      )}
    </Card>
  )
}

const thisMonth = () => new Date().toISOString().slice(0, 7)
// The current month when it falls inside the chosen financial year (April to March), else the whole year.
const defaultMonth = (fy) => { const y = Number(String(fy).slice(0, 4)), m = thisMonth(); return m >= `${y}-04` && m <= `${y + 1}-03` ? m : '' }
const nameOf = () => { const u = getUser(); return u?.name || (u?.email || '').split('@')[0] || 'User' }

export default function Dashboard() {
  const userAdmin = useUserAdmin()
  const [fy, setFy] = useState('')
  const [month, setMonth] = useState(thisMonth()) // starts on the current month; '' = the whole financial year, else YYYY-MM
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let dead = false
    setError('')
    call(`/api/dashboard${fy ? `?fy=${fy}${month ? `&month=${month}` : ''}` : ''}`).then((x) => { if (!dead) { setD(x); if (!fy) setFy(x.fy) } }).catch((e) => !dead && setError(e.message))
    return () => { dead = true }
  }, [fy, month])
  const people = (rows) => rows.map((r) => [r.name, r.donor_number, fmtDate(r.date), r.contact || '-', r.incharge])
  const pcols = ['Name', 'Donor No', 'Date', 'Contact', 'Incharge']
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <p className="text-lg">Hello, {nameOf()}!</p>
          <h1 className="text-3xl font-semibold">Welcome to UGMS</h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label className="flex items-center gap-3 text-sm">Select Fiscal Year
            <select value={fy} onChange={(e) => { setMonth(defaultMonth(e.target.value)); setFy(e.target.value) }} className="border border-brand text-brand rounded px-3 py-2 bg-transparent">
              {(d?.fiscal_years || [fy]).filter(Boolean).map((y) => <option key={y}>{y}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-3 text-sm">Month
            <select value={month} onChange={(e) => setMonth(e.target.value)} className="border border-brand text-brand rounded px-3 py-2 bg-transparent">
              <option value="">Whole year</option>
              {fy && Array.from({ length: 12 }, (_, i) => { const y0 = Number(fy.slice(0, 4)), m = ((i + 3) % 12) + 1, y = m >= 4 ? y0 : y0 + 1; return [`${y}-${String(m).padStart(2, '0')}`, new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })] }).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-600 mb-4">{error}</p>}
      {userAdmin && <Alerts />}
      {!d ? (error ? null : <Spinner />) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            {[[d.month ? 'Collected' : 'Total Collected', d.summary.collected, d.month ? `${new Date(`${d.month}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })} · ${d.summary.count} donation${d.summary.count === 1 ? '' : 's'}` : `Financial year ${d.fy}`, 'from-[#6a1b61] to-[#8e3a94]'],
              ['Deposited', d.summary.deposited, 'Approved deposits', 'from-[#047857] to-[#10b981]'],
              ['Balance', d.summary.balance, 'Collected but not yet deposited', 'from-[#b45309] to-[#f59e0b]']].map(([label, amount, note, tone]) => (
              <div key={label} className={`rounded shadow-sm text-white p-4 md:p-5 bg-gradient-to-br ${tone}`}>
                <p className="text-xs md:text-sm font-semibold uppercase tracking-wider opacity-90 font-menu">{label}</p>
                <p className="text-xl md:text-2xl font-bold mt-1 break-words">{inr(amount)}</p>
                <p className="text-xs opacity-80 mt-1">{note}</p>
              </div>
            ))}
          </div>
          <Card title={`Donation based on User - ${month ? "In This Month" : "In This Financial Year"}`}>{d.by_incharge.length ? <Bars rows={d.by_incharge} /> : <Empty>No data available.</Empty>}</Card>
          <Card title={`Donation based on Region - ${month ? "In This Month" : "In This Financial Year"}`}>{d.by_region.length ? <Bars rows={d.by_region} /> : <Empty>No data available.</Empty>}</Card>
          <Card title={`Donation based on Program - ${month ? "In This Month" : "In This Financial Year"}`}>{d.by_program?.length ? <Bars rows={d.by_program} /> : <Empty>No data available.</Empty>}</Card>
          <Card title={`Donation based on Payment Type - ${month ? "In This Month" : "In This Financial Year"}`}>
            <Table columns={['Payment Type', 'Collected (INR)', 'Deposited (INR)', 'Balance (INR)']}
              rows={[...d.by_payment.map((p) => [p.payment_type, inr(p.collected), inr(p.deposited), inr(p.balance)]),
                ['Total', inr(d.by_payment.reduce((s, p) => s + p.collected, 0)), inr(d.by_payment.reduce((s, p) => s + p.deposited, 0)), inr(d.by_payment.reduce((s, p) => s + p.balance, 0))]]} />
          </Card>
          <Card title="Recent and Repeated donors">
            <Table columns={['', 'Donation Amount', 'Donor Count']} rows={d.donors.map((x) => [x.label, inr(x.amount), x.count])} />
          </Card>
          <Card title="Family Member Birthdays (next 7 days)">{d.birthdays.length ? <Table pager footer={`Total no of rows: ${d.birthdays.length}`} columns={pcols} rows={people(d.birthdays)} /> : <Empty>No Family Member Birthday found</Empty>}</Card>
          <Card title="User Birthdays"><Empty>No User Birthday Found</Empty></Card>
          <Card title="Family Member Wedding Anniversaries (next 7 days)">{d.anniversaries.length ? <Table pager footer={`Total no of rows: ${d.anniversaries.length}`} columns={pcols} rows={people(d.anniversaries)} /> : <Empty>No Family Member Wedding Anniversary Found</Empty>}</Card>
          <Card title="User Wedding Anniversaries"><Empty>No User Wedding Anniversary Found</Empty></Card>
          {d.box_enabled && <Card title="Today Opening Collection Boxes">
            <Table pager footer={`Total no of rows: ${d.boxes_today.length}`} columns={['Donor Name', 'Collection Box No / Series', 'Incharge Name', 'Assigned Date', 'Opening Date']}
              rows={d.boxes_today.map((b) => [b.donor, b.box_number, b.incharge, fmtDate(b.assigned_date), fmtDate(b.opening_date)])} />
          </Card>}
          {d.box_enabled && <Card title="Collection Box Management">
            {(() => {
              const k = ['boxes', 'distributed', 'opened', 'not_opened', 'returned', 'times_opened', 'damaged', 'available']
              const tot = k.map((key) => d.box_mgmt.reduce((s, r) => s + r[key], 0))
              return <Table pager footer={`Total no of rows: ${d.box_mgmt.length}`} columns={['Incharge Name', 'Total Boxes Assigned', 'Distributed Count', 'Opened As Of Now', 'Not Yet Opened', 'Box Return Count', 'Times Opened', 'Damaged', 'Balance Available']}
                rows={[...d.box_mgmt.map((r) => [r.incharge, ...k.map((key) => r[key])]), ['Collection Box total', ...tot]]} />
            })()}
          </Card>}
        </>
      )}
    </>
  )
}
