import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, Check, X, Ban } from 'lucide-react'
import { call, openFile } from '../../api'
import { useList, useCanDelete, useCanApprove } from '../../hooks'
import { ListPage, RoundBtn, Modal, fmtDash, inr } from '../../components/ui'
import { FilterModal, StatusPill } from './Donation'

function Details({ id, onClose }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { call(`/api/deposits/${id}`).then(setD).catch((e) => setErr(e.message)) }, [id])
  const items = d && [['Deposit Number', d.deposit_number], ['Deposit Date', fmtDash(d.deposit_date)], ['Reference', d.reference], ['Account', d.account_name], ['Bank', d.bank], ['Payment Type', d.payment_type], ['User', d.created_by], ['Status', d.status], ['Description', d.description]]
  return (
    <Modal title="Deposit Details" onClose={onClose}>
      <div className="p-4 text-sm">
        {err && <p role="alert" className="text-red-600">{err}</p>}
        {!d && !err && <p>Loading…</p>}
        {d && (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{items.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium break-words">{v || '—'}</dd></div>)}</dl>
            <table className="w-full mt-5 border border-slate-200 dark:border-slate-700">
              <thead className="bg-slate-50 dark:bg-slate-700/40 text-xs uppercase"><tr><th className="text-left px-3 py-2">Rec No</th><th className="text-left px-3 py-2">Date</th><th className="text-left px-3 py-2">Donor</th><th className="text-right px-3 py-2">Amount</th></tr></thead>
              <tbody>
                {d.items.map((i) => <tr key={i.id} className="border-t border-slate-200 dark:border-slate-700"><td className="px-3 py-2">{i.receipt_number}</td><td className="px-3 py-2">{fmtDash(i.donation_date)}</td><td className="px-3 py-2">{i.donor_name}</td><td className="px-3 py-2 text-right">{inr(i.amount)}</td></tr>)}
                <tr className="border-t border-slate-200 dark:border-slate-700 font-semibold"><td colSpan={3} className="px-3 py-2">Total</td><td className="px-3 py-2 text-right">{inr(d.amount)}</td></tr>
              </tbody>
            </table>
            {d.scan_file && <button className="text-brand font-medium mt-4" onClick={() => openFile(`/api/uploads/${d.scan_file}`).catch((e) => setErr(e.message))}>View scanned copy</button>}
          </>
        )}
      </div>
    </Modal>
  )
}

export default function Deposit() {
  const founder = useCanDelete()
  const approver = useCanApprove()
  const nav = useNavigate()
  const [filter, setFilter] = useState({ from: '', to: '', status: '', user: '' })
  const [showFilter, setShowFilter] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [error, setError] = useState('')
  const active = Object.fromEntries(Object.entries(filter).filter(([, v]) => v))
  const list = useList('/api/deposits', 'number', active)
  const del = async (row) => {
    if (!window.confirm(`Delete deposit ${row.deposit_number}? Its donations become available for deposit again.`)) return
    setError(''); try { await call(`/api/deposits/${row.id}`, 'DELETE'); list.reload() } catch (e) { setError(e.message) }
  }
  const decide = async (row, action, ask) => {
    if (!window.confirm(ask)) return
    setError(''); try { await call(`/api/deposits/${row.id}/${action}`, 'PATCH'); list.reload() } catch (e) { setError(e.message) }
  }
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} error={list.error || error} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize}
        crumb="Receipt" title="Deposit" desc="Deposit list which helps you to add/ update/ maintain the deposit" addLabel="Add Deposit" onAdd={() => nav('/receipt/deposit/add')}
        onFilter={() => setShowFilter(true)} filterActive={Object.keys(active).length > 0} placeholder={`Search by ${list.field === 'number' ? 'deposit number' : list.field}`}
        searchOptions={[['number', 'Deposit Number'], ['bank', 'Bank'], ['amount', 'Amount']]}
        columns={[
          { key: 'deposit_number', label: 'Deposit Number', render: (r) => <button className="text-brand" onClick={() => setViewing(r.id)}>{r.deposit_number}</button> },
          { key: 'deposit_date', label: 'Deposit Date', render: (r) => fmtDash(r.deposit_date) },
          { key: 'reference', label: 'Deposit Reference' },
          { key: 'account_name', label: 'Account Name' },
          { key: 'bank', label: 'Bank' },
          { key: 'payment_type', label: 'Payment Type' },
          { key: 'user', label: 'User' },
          { key: 'amount', label: 'Amount', render: (r) => inr(r.amount) },
          { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
          { key: 'description', label: 'Description', default: false },
        ]}
        actions={(row) => (
          <>
            <RoundBtn tone="indigo" label="View" onClick={() => setViewing(row.id)}><Eye size={14} /></RoundBtn>
            {approver && <RoundBtn tone="green" label="Approve" onClick={() => ['Pending', 'Disabled'].includes(row.status) && decide(row, 'approve', `Approve deposit ${row.deposit_number}?`)}><Check size={14} className={['Pending', 'Disabled'].includes(row.status) ? '' : 'opacity-40'} /></RoundBtn>}
            {approver && <RoundBtn tone="red" label="Reject" onClick={() => row.status === 'Pending' && decide(row, 'reject', `Reject deposit ${row.deposit_number}? Its donations become available for deposit again.`)}><X size={14} className={row.status === 'Pending' ? '' : 'opacity-40'} /></RoundBtn>}
            {approver && <RoundBtn tone="slate" label="Disable" onClick={() => row.status === 'Approved' && decide(row, 'disable', `Disable deposit ${row.deposit_number}? It will no longer count as deposited and its donations become available again.`)}><Ban size={14} className={row.status === 'Approved' ? '' : 'opacity-40'} /></RoundBtn>}
            {founder && row.status === 'Pending' && <button className="text-xs text-red-600 font-medium px-2" onClick={() => del(row)}>Delete</button>}
          </>
        )} />
      {showFilter && <FilterModal title="Filter Deposit" statusLabel="Deposit Status:" statuses={['Pending', 'Approved', 'Rejected', 'Disabled']} value={filter} onClose={() => setShowFilter(false)} onApply={(v) => { setFilter(v); list.setPage(1); setShowFilter(false) }} />}
      {viewing && <Details id={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
