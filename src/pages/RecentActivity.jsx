import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { call } from '../api'
import { PageHeader, Panel, Spinner, inr, fmtDate } from '../components/ui'

function Block({ title, more, columns, rows }) {
  const th = 'px-4 py-3 text-xs font-semibold uppercase text-left tracking-wide'
  return (
    <section className="bg-white dark:bg-slate-800 rounded shadow-sm mb-8">
      <h3 className="px-4 py-4 font-semibold border-b border-slate-200 dark:border-slate-700">{title}</h3>
      <div className="p-6">
        {!rows ? <Spinner /> : (
          <div className="border border-slate-200 dark:border-slate-700 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/40"><tr><th className={th}>S.No</th>{columns.map(([l]) => <th key={l} className={th}>{l}</th>)}</tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={columns.length + 1} className="text-center py-8 text-slate-500">No records found</td></tr>}
                {rows.map((r, i) => <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700 h-[53px]"><td className="px-4">{i + 1}</td>{columns.map(([l, f]) => <td key={l} className="px-4">{f(r)}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-700"><Link to={more} className="text-brand text-sm">More</Link></div>
    </section>
  )
}

export default function RecentActivity() {
  const [dep, setDep] = useState(null)
  const [don, setDon] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    call('/api/recent/deposits').then(setDep).catch((e) => setError(e.message))
    call('/api/recent/donations').then(setDon).catch((e) => setError(e.message))
  }, [])
  return (
    <>
      <PageHeader title="Recent Activity" desc="Recent Activity page which shows latest deposits and donations for quick review" crumb="Dashboard" />
      {error && <Panel><p role="alert" className="text-sm text-red-600">{error}</p></Panel>}
      <Block title="Recent Deposit" more="/receipt/deposit" rows={dep}
        columns={[['Deposit Date', (r) => fmtDate(r.deposit_date)], ['Account Name', (r) => r.account_name], ['Bank', (r) => r.bank], ['Amount', (r) => inr(r.amount)]]} />
      <Block title="Recent Donation" more="/receipt/donation" rows={don}
        columns={[['Receipt No', (r) => r.receipt_number], ['Donation Date', (r) => fmtDate(r.donation_date)], ['Donor', (r) => r.donor], ['Payment Type', (r) => r.payment_type], ['Status', (r) => r.status], ['Amount', (r) => inr(r.amount)]]} />
    </>
  )
}
