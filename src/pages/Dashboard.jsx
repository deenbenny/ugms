import { useEffect, useState } from 'react'
import { call } from '../api'
import { getUser } from '../auth'
import { Card, Empty, Table, Bars } from '../components/Card'
import { Spinner, inr, fmtDate } from '../components/ui'

const nameOf = () => { const u = getUser(); return u?.name || (u?.email || '').split('@')[0] || 'User' }

export default function Dashboard() {
  const [fy, setFy] = useState('')
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let dead = false
    setError('')
    call(`/api/dashboard${fy ? `?fy=${fy}` : ''}`).then((x) => { if (!dead) { setD(x); if (!fy) setFy(x.fy) } }).catch((e) => !dead && setError(e.message))
    return () => { dead = true }
  }, [fy])
  const people = (rows) => rows.map((r) => [r.name, r.donor_number, fmtDate(r.date), r.contact || '-', r.incharge])
  const pcols = ['Name', 'Donor No', 'Date', 'Contact', 'Incharge']
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <p className="text-lg">Hello, {nameOf()}!</p>
          <h1 className="text-3xl font-semibold">Welcome to UGMS</h1>
        </div>
        <label className="flex items-center gap-3 text-sm">Select Fiscal Year
          <select value={fy} onChange={(e) => setFy(e.target.value)} className="border border-brand text-brand rounded px-3 py-2 bg-transparent">
            {(d?.fiscal_years || [fy]).filter(Boolean).map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-red-600 mb-4">{error}</p>}
      {!d ? (error ? null : <Spinner />) : (
        <>
          <Card title="Donation based on User - In This Financial Year">{d.by_incharge.length ? <Bars rows={d.by_incharge} /> : <Empty>No data available.</Empty>}</Card>
          <Card title="Donation based on Region - In This Financial Year">{d.by_region.length ? <Bars rows={d.by_region} /> : <Empty>No data available.</Empty>}</Card>
          <Card title="Donation based on Program - In This Financial Year">{d.by_program?.length ? <Bars rows={d.by_program} /> : <Empty>No data available.</Empty>}</Card>
          <Card title="Donation based on Payment Type - In This Financial Year">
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
