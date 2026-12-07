import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { call } from '../../api'
import { useLookups } from '../../hooks'
import { Field, inputCls, Select, Spinner, fmtDash, inr } from '../../components/ui'
import { PageCard, FileField, useUsers } from '../../components/ui2'

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function DepositForm() {
  const nav = useNavigate()
  const { paymentTypes, accounts } = useLookups()
  const users = useUsers()
  const [user, setUser] = useState('')
  const [q, setQ] = useState('')
  const [avail, setAvail] = useState(null)
  const [picked, setPicked] = useState([]) // donation objects
  const [f, setF] = useState({ account_name: '', payment_type: '', reference: '', deposit_date: todayIso(), description: '', scan_file: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => {
    let dead = false
    const t = setTimeout(() => {
      setAvail(null)
      call(`/api/donations/available?${new URLSearchParams({ user, q })}`).then((d) => !dead && setAvail(d)).catch((e) => !dead && (setError(e.message), setAvail([])))
    }, 250)
    return () => { dead = true; clearTimeout(t) }
  }, [user, q])

  const isPicked = (id) => picked.some((p) => p.id === id)
  const lockedType = picked[0]?.payment_type || f.payment_type // all deposited donations share one payment type
  const toggle = (d) => {
    if (isPicked(d.id)) return setPicked((p) => p.filter((x) => x.id !== d.id))
    setPicked((p) => [...p, d]); if (!f.payment_type) set('payment_type')(d.payment_type)
  }
  const selectable = (avail || []).filter((d) => !lockedType || d.payment_type === lockedType)
  const allSelected = selectable.length > 0 && selectable.every((d) => isPicked(d.id))
  const toggleAll = () => {
    if (allSelected) return setPicked((p) => p.filter((x) => !selectable.some((d) => d.id === x.id)))
    const add = selectable.filter((d) => !isPicked(d.id))
    setPicked((p) => [...p, ...add]); if (!f.payment_type && add[0]) set('payment_type')(add[0].payment_type)
  }
  const total = picked.reduce((s, d) => s + d.amount, 0)

  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await call('/api/deposits', 'POST', { ...f, donation_ids: picked.map((p) => p.id) }); nav('/receipt/deposit') }
    catch (err) { setError(err.message); setSaving(false) }
  }

  return (
    <PageCard title="Add Deposit" backTo="/receipt/deposit">
      <form onSubmit={submit} noValidate className="grid lg:grid-cols-2 gap-8">
        <div>
          <div className="flex border border-slate-200 dark:border-slate-600 rounded mb-6">
            <select value={user} onChange={(e) => setUser(e.target.value)} aria-label="User" className="px-3 py-3 text-sm bg-transparent border-r border-slate-200 dark:border-slate-600 focus:outline-none max-w-[14rem]">
              <option value="">All Incharge/Users</option>{users.map((u) => <option key={u}>{u}</option>)}
            </select>
            <div className="relative flex-1">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by Receipt" className="w-full h-full px-4 text-sm bg-transparent focus:outline-none" />
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
          </div>
          <div className="flex items-center justify-between text-sm mb-3">
            <h2 className="font-semibold">Donation Receipt Available for Deposit:</h2>
            <label className="flex items-center gap-2"><input type="checkbox" checked={allSelected} onChange={toggleAll} disabled={!selectable.length} />Select All</label>
          </div>
          {avail === null ? <Spinner /> : avail.length === 0 ? <p className="text-center text-sm text-slate-500 py-6">No approved donations are waiting for deposit.</p> : (
            <ul className="max-h-[28rem] overflow-y-auto border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
              {avail.map((d) => {
                const blocked = !!lockedType && d.payment_type !== lockedType
                return (
                  <li key={d.id}>
                    <label className={`flex items-center gap-3 px-4 py-3 text-sm ${blocked ? 'opacity-40' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/40'}`} title={blocked ? `Only ${lockedType} donations can be added to this deposit` : ''}>
                      <input type="checkbox" checked={isPicked(d.id)} disabled={blocked} onChange={() => toggle(d)} />
                      <span className="flex-1"><span className="font-medium text-brand">{d.receipt_number}</span><span className="block text-slate-500">{d.donor_name} · {fmtDash(d.donation_date)} · {d.payment_type}</span></span>
                      <span className="font-medium">{inr(d.amount)}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div>
          <h2 className="font-semibold text-lg mb-3">Selected Donations</h2>
          <div className="border border-slate-200 dark:border-slate-700 mb-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/40 text-xs uppercase"><tr>{['Rec No', 'Date', 'Donor', 'Amount', 'Action'].map((h) => <th key={h} className="px-3 py-3 text-left">{h}</th>)}</tr></thead>
              <tbody>
                {picked.length === 0 && <tr><td colSpan={5} className="text-center py-4 text-slate-500">No donations selected.</td></tr>}
                {picked.map((d) => (
                  <tr key={d.id} className="border-t border-slate-200 dark:border-slate-700">
                    <td className="px-3 py-2">{d.receipt_number}</td><td className="px-3 py-2">{fmtDash(d.donation_date)}</td><td className="px-3 py-2">{d.donor_name}</td><td className="px-3 py-2">{inr(d.amount)}</td>
                    <td className="px-3 py-2"><button type="button" aria-label={`Remove ${d.receipt_number}`} onClick={() => toggle(d)} className="text-red-500"><X size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border border-slate-200 dark:border-slate-700 p-6">
            <Field label="Account Name" required><Select value={f.account_name} onChange={set('account_name')} options={(accounts || []).map((a) => a.name)} placeholder="Select Account" /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Total Amount"><input className={`${inputCls} bg-slate-50 dark:bg-slate-700/40`} readOnly value={inr(total)} aria-label="Total amount" /></Field>
              <Field label="Payment Type" required><Select value={f.payment_type} disabled={picked.length > 0} onChange={set('payment_type')} options={paymentTypes || []} placeholder="Select Type" /></Field>
              <Field label="Deposit Reference" required><input className={inputCls} placeholder="Enter Reference No" value={f.reference} onChange={(e) => set('reference')(e.target.value)} /></Field>
              <Field label="Deposit Date" required><input type="date" max={todayIso()} className={inputCls} value={f.deposit_date} onChange={(e) => set('deposit_date')(e.target.value)} /></Field>
            </div>
            <Field label="Description"><textarea rows={3} className={inputCls} placeholder="Add some notes..." value={f.description} onChange={(e) => set('description')(e.target.value)} /></Field>
            <Field label="Upload Scanned Copy"><FileField file={f.scan_file} onChange={set('scan_file')} label="Upload" /></Field>
            {error && <p role="alert" className="text-sm text-red-600 text-center mb-3">{error}</p>}
            <div className="flex justify-center gap-3 mt-2">
              <button type="submit" disabled={saving || !picked.length} className="bg-brand hover:bg-brand-dark disabled:opacity-60 text-white text-sm font-semibold rounded px-8 py-3">{saving ? 'Saving…' : 'Deposit'}</button>
              <button type="button" onClick={() => nav('/receipt/deposit')} className="bg-indigo-50 text-brand text-sm font-medium rounded px-8 py-3">Cancel</button>
            </div>
          </div>
        </div>
      </form>
    </PageCard>
  )
}
