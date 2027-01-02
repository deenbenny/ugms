import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Check, Trash2 } from 'lucide-react'
import { call } from '../../api'
import { useLookups } from '../../hooks'
import { Field, inputCls, Select, Spinner, Modal } from '../../components/ui'
import { amountInWords } from '../../words'
import { ShareBar } from './Donation'
import { PageCard, SearchSelect, FileField } from '../../components/ui2'

const todayIso = () => new Date().toISOString().slice(0, 10)
const emptyLine = () => ({ program_id: '', sub_program_id: '', amount: '' })

export default function DonationForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const { donationIncharges = [], paymentTypes, referenceRequired } = useLookups()
  const [programs, setPrograms] = useState([])
  const [subs, setSubs] = useState([])
  const [loading, setLoading] = useState(!!id)
  const [f, setF] = useState({ source: 'Member', donor: null, donation_date: todayIso(), incharge: '', payment_type: '', receipt_number: '', auto_receipt: false, collection_box: false, collection_box_no: '', reference_no: '', cheque_date: '', scan_file: '', notes: '' })
  const [sent, setSent] = useState(null) // the donation just saved, shown with the share buttons
  const [shareErr, setShareErr] = useState('')
  const [lines, setLines] = useState([]) // the allocations added with the tick button
  const [entry, setEntry] = useState(emptyLine()) // the row being filled in
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => {
    call('/api/programs/options').then(setPrograms).catch(() => {})
    call('/api/sub-programs/options').then(setSubs).catch(() => {})
  }, [])
  useEffect(() => { if (!id && donationIncharges.length) setF((x) => (x.incharge ? x : { ...x, incharge: donationIncharges[0] })) }, [id, donationIncharges]) // new receipts start on the first incharge in the list
  useEffect(() => {
    if (!id) return
    call(`/api/donations/${id}`).then((d) => {
      setF({ source: d.source, donor: { id: d.donor_id, label: d.donor_name }, donation_date: d.donation_date, incharge: d.lay_leader ? `${d.incharge}_LL_${d.lay_leader}` : d.incharge, payment_type: d.payment_type, receipt_number: d.receipt_number, auto_receipt: false, collection_box: d.collection_box, collection_box_no: d.collection_box_no, reference_no: d.reference_no, cheque_date: d.cheque_date, scan_file: d.scan_file, notes: d.notes })
      setLines(d.lines.map((l) => ({ program_id: String(l.program_id), sub_program_id: String(l.sub_program_id), amount: String(l.amount) })))
      setLoading(false)
    }).catch((e) => { setError(e.message); setLoading(false) })
  }, [id])

  const fetchDonors = useCallback((q) => call(`/api/${f.source === 'Member' ? 'members' : 'organizations'}?field=name&q=${encodeURIComponent(q)}&size=10`).then((d) => d.rows.map((r) => ({ id: r.id, label: `${r.name} (${r.donor_number})` }))), [f.source])
  const needRef = (referenceRequired || []).includes(f.payment_type)
  const total = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0)
  const ready = !!(entry.program_id && entry.sub_program_id) // the amount can only be typed once both are chosen
  const canAdd = ready && Number(entry.amount) > 0
  const setEntryField = (patch) => setEntry((e) => { const n = { ...e, ...patch }; return n.program_id && n.sub_program_id ? n : { ...n, amount: '' } })
  const addLine = () => {
    if (!canAdd) return
    setError('')
    setLines((ls) => (ls.some((l) => l.sub_program_id === entry.sub_program_id)
      ? ls.map((l) => (l.sub_program_id === entry.sub_program_id ? { ...l, amount: String(Math.round((Number(l.amount) + Number(entry.amount)) * 100) / 100) } : l)) // same sub program again: add to it
      : [...ls, { ...entry }]))
    setEntry(emptyLine())
  }
  const nameOf = (list, id) => list.find((x) => String(x.id) === String(id))?.name || ''

  const submit = async (e) => {
    e.preventDefault(); setError('')
    if (canAdd) return setError('Click the tick button to add the program allocation you filled in.')
    if (!lines.length) return setError('Add at least one program allocation: choose a program and sub program, enter the amount and click the tick button.')
    setSaving(true)
    const body = { ...f, donor_id: f.donor?.id, lines: lines.map((l) => ({ sub_program_id: l.sub_program_id, amount: l.amount })) }
    try {
      if (id) { await call(`/api/donations/${id}`, 'PUT', body); nav('/receipt/donation'); return }
      const made = await call('/api/donations', 'POST', body)
      setSent(await call(`/api/donations/${made.id}`)) // offer to send the receipt straight away
      setSaving(false)
    } catch (err) { setError(err.message); setSaving(false) }
  }
  if (loading) return <PageCard title="Edit Donation" backTo="/receipt/donation"><Spinner /></PageCard>

  return (
    <PageCard title={id ? 'Edit Donation' : 'Add Donation'} backTo="/receipt/donation">
      <form onSubmit={submit} noValidate>
        <div className="grid md:grid-cols-2 gap-x-6">
          <Field label="Donation Source:" required><Select value={f.source} onChange={(v) => setF((s) => ({ ...s, source: v || 'Member', donor: null }))} options={['Member', 'Organization']} placeholder="Select Source" /></Field>
          <Field label={f.source === 'Member' ? 'Family Member:' : 'Organization:'} required>
            <SearchSelect key={f.source} value={f.donor} onChange={set('donor')} fetcher={fetchDonors} placeholder={f.source === 'Member' ? 'Search member...' : 'Search organization...'} />
          </Field>
          <Field label="Donation Date:" required><input type="date" max={todayIso()} className={inputCls} value={f.donation_date} onChange={(e) => set('donation_date')(e.target.value)} /></Field>
          <Field label="Incharge:" required><Select value={f.incharge} onChange={set('incharge')} options={donationIncharges} placeholder="Select Incharge" /></Field>
        </div>

        <h2 className="font-semibold border-t border-slate-200 dark:border-slate-700 pt-6 mt-2 mb-4">Program Allocation</h2>
        <div className="grid md:grid-cols-[1fr_1fr_9rem_2.75rem] gap-x-4 items-end">
          <Field label="Program:" required>
            <Select value={entry.program_id} onChange={(v) => setEntryField({ program_id: v, sub_program_id: '' })} options={programs.map((p) => ({ value: String(p.id), label: p.name }))} placeholder="Select Program" />
          </Field>
          <Field label="Sub Program:" required>
            <Select value={entry.sub_program_id} onChange={(v) => setEntryField({ sub_program_id: v })} options={subs.filter((s) => String(s.program_id) === entry.program_id).map((s) => ({ value: String(s.id), label: s.name }))} placeholder="Select Sub Program" />
          </Field>
          <Field label="Amount:">
            <input type="number" min="0" step="0.01" className={`${inputCls} disabled:bg-slate-50 dark:disabled:bg-slate-700/40 disabled:cursor-not-allowed`} placeholder="0" aria-label="Amount" value={entry.amount} disabled={!ready}
              onChange={(e) => setEntryField({ amount: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLine() } }} />
          </Field>
          <div className="mb-4">
            <button type="button" onClick={addLine} disabled={!canAdd} aria-label="Add this allocation to the list" title="Add to the program list"
              className="w-11 h-[46px] rounded flex items-center justify-center bg-indigo-50 text-brand hover:bg-brand hover:text-white disabled:opacity-40 disabled:hover:bg-indigo-50 disabled:hover:text-brand disabled:cursor-not-allowed transition duration-200"><Check size={18} /></button>
          </div>
        </div>
        {amountInWords(entry.amount) && <p className="text-sm text-brand font-medium text-right -mt-1 mb-5">{amountInWords(entry.amount)}</p>}

        <div className="grid md:grid-cols-2 gap-x-6 border-t border-slate-200 dark:border-slate-700 pt-6">
          <Field label="Payment Type:" required><Select value={f.payment_type} onChange={set('payment_type')} options={paymentTypes || []} placeholder="Select Payment Type" /></Field>
          <div>
            <Field label="Receipt Number:" required>
              <input className={`${inputCls} disabled:bg-slate-50`} placeholder="Enter Receipt Number" value={f.auto_receipt ? '' : f.receipt_number} disabled={f.auto_receipt} onChange={(e) => set('receipt_number')(e.target.value)} />
            </Field>
            {!id && <label className="flex items-center gap-3 text-sm -mt-2 mb-4"><input type="checkbox" checked={f.auto_receipt} onChange={(e) => set('auto_receipt')(e.target.checked)} />Auto Generate Receipt Number</label>}
          </div>
          <Field label="Cheque/DD Number:" required={needRef}><input className={inputCls} placeholder="Enter number" value={f.reference_no} onChange={(e) => set('reference_no')(e.target.value)} /></Field>
          <Field label="Cheque/DD Date:" required={needRef}><input type="date" className={inputCls} value={f.cheque_date} onChange={(e) => set('cheque_date')(e.target.value)} /></Field>
          <Field label="Scanned Copy of Receipt:" required={needRef}><FileField file={f.scan_file} onChange={set('scan_file')} /></Field>
          <Field label="Notes:"><textarea rows={3} className={inputCls} placeholder="Enter additional notes..." value={f.notes} onChange={(e) => set('notes')(e.target.value)} /></Field>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-700 pt-6 mt-2" />
        <h3 className="font-semibold mt-2 mb-3">Program List</h3>
        <div className="border border-slate-200 dark:border-slate-700 overflow-x-auto mb-6">
          <table className="w-full text-sm">
            <thead><tr className="bg-gradient-to-r from-[#3d0f38] to-[#6a1b61] dark:from-slate-700 dark:to-slate-700 text-white">
              <th className="px-4 py-3 text-[13px] font-bold font-menu uppercase tracking-wider text-left">Program</th>
              <th className="px-4 py-3 text-[13px] font-bold font-menu uppercase tracking-wider text-left">Sub Program</th>
              <th className="px-4 py-3 text-[13px] font-bold font-menu uppercase tracking-wider text-right">Amount</th>
              <th className="w-12" />
            </tr></thead>
            <tbody className="font-rows">
              {lines.length === 0 && <tr><td colSpan={4} className="text-center py-6 text-slate-500">No program added yet</td></tr>}
              {lines.map((l, i) => (
                <tr key={l.sub_program_id} className="border-t border-slate-200 dark:border-slate-700 h-12">
                  <td className="px-4 font-medium">{nameOf(programs, l.program_id)}</td>
                  <td className="px-4 font-medium">{nameOf(subs, l.sub_program_id)}</td>
                  <td className="px-4 text-right font-medium">₹{Number(l.amount).toLocaleString('en-IN')}</td>
                  <td className="px-2"><button type="button" aria-label="Remove allocation" className="text-red-500 p-2" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 size={16} /></button></td>
                </tr>
              ))}
            </tbody>
            {lines.length > 0 && <tfoot><tr className="border-t border-slate-200 dark:border-slate-700 font-semibold"><td className="px-4 py-3" colSpan={2}>Total</td><td className="px-4 text-right">₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td><td /></tr><tr><td className="px-4 pb-3 text-xs text-brand font-medium" colSpan={4}>{amountInWords(total)}</td></tr></tfoot>}
          </table>
        </div>

        {error && <p role="alert" className="text-sm text-red-600 text-center mb-3">{error}</p>}
        <div className="flex justify-center gap-2 mt-4">
          <button type="submit" disabled={saving} className="bg-brand hover:bg-brand-dark disabled:opacity-60 text-white text-sm font-semibold rounded px-5 py-2.5">{saving ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={() => nav('/receipt/donation')} className="border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-5 py-2.5">Close</button>
        </div>
      </form>
      {sent && (
        <Modal title="Donation saved" onClose={() => nav('/receipt/donation')}>
          <div className="p-4 text-sm">
            <p>Receipt <b>{sent.receipt_number}</b> for <b>₹{Number(sent.amount).toLocaleString('en-IN')}</b> from <b>{sent.donor_name}</b> is saved.</p>
            {shareErr && <p role="alert" className="text-red-600 mt-2">{shareErr}</p>}
            <ShareBar d={sent} setErr={setShareErr} />
            <div className="flex justify-end gap-3 mt-5">
              <button type="button" onClick={() => nav('/receipt/donation')} className="bg-brand hover:bg-brand-dark text-white text-sm font-semibold rounded px-5 py-2.5">Done</button>
            </div>
          </div>
        </Modal>
      )}
    </PageCard>
  )
}
