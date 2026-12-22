import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { call } from '../../api'
import { useLookups } from '../../hooks'
import { Field, inputCls, Select, Spinner } from '../../components/ui'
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
  const [lines, setLines] = useState([emptyLine()])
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
  const setLine = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    const body = { ...f, donor_id: f.donor?.id, lines: lines.map((l) => ({ sub_program_id: l.sub_program_id, amount: l.amount })) }
    try { await (id ? call(`/api/donations/${id}`, 'PUT', body) : call('/api/donations', 'POST', body)); nav('/receipt/donation') }
    catch (err) { setError(err.message); setSaving(false) }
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
        {lines.map((l, i) => (
          <div key={i} className="grid md:grid-cols-[1fr_1fr_9rem_2rem] gap-x-4 items-end mb-1">
            <Field label={i === 0 ? 'Program:' : ''} required={i === 0}>
              <Select value={l.program_id} onChange={(v) => setLine(i, { program_id: v, sub_program_id: '' })} options={programs.map((p) => ({ value: String(p.id), label: p.name }))} placeholder="Select Program" />
            </Field>
            <Field label={i === 0 ? 'Sub Program:' : ''} required={i === 0}>
              <Select value={l.sub_program_id} onChange={(v) => setLine(i, { sub_program_id: v })} options={subs.filter((s) => String(s.program_id) === l.program_id).map((s) => ({ value: String(s.id), label: s.name }))} placeholder="Select Sub Program" />
            </Field>
            <Field label={i === 0 ? 'Amount:' : ''}><input type="number" min="0" step="0.01" className={inputCls} placeholder="0" aria-label="Amount" value={l.amount} onChange={(e) => setLine(i, { amount: e.target.value })} /></Field>
            <div className="mb-4">{lines.length > 1 && <button type="button" aria-label="Remove allocation" className="text-red-500 p-2" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 size={16} /></button>}</div>
          </div>
        ))}
        <div className="flex items-center justify-between mb-6">
          <button type="button" onClick={() => setLines((ls) => [...ls, emptyLine()])} disabled={lines.length >= 20} className="flex items-center gap-1 text-brand text-sm font-medium"><Plus size={14} />Add allocation</button>
          <p className="text-sm font-semibold">Total: ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
        </div>

        <div className="grid md:grid-cols-2 gap-x-6 border-t border-slate-200 dark:border-slate-700 pt-6">
          <Field label="Payment Type:" required><Select value={f.payment_type} onChange={set('payment_type')} options={paymentTypes || []} placeholder="Select Payment Type" /></Field>
          <div>
            <Field label="Receipt Number:" required>
              <input className={`${inputCls} disabled:bg-slate-50`} placeholder="Enter Receipt Number" value={f.auto_receipt ? '' : f.receipt_number} disabled={f.auto_receipt} onChange={(e) => set('receipt_number')(e.target.value)} />
            </Field>
            {!id && <label className="flex items-center gap-3 text-sm -mt-2 mb-4"><input type="checkbox" checked={f.auto_receipt} onChange={(e) => set('auto_receipt')(e.target.checked)} />Auto Generate Receipt Number</label>}
          </div>
          <div className="mb-4">
            <p className="text-sm font-medium mb-2">Collection Box Allocation No:</p>
            <div className="flex gap-6 text-sm mb-3">
              {[['Yes', true], ['No', false]].map(([l, v]) => <label key={l} className="flex items-center gap-2"><input type="radio" name="box" checked={f.collection_box === v} onChange={() => set('collection_box')(v)} />{l}</label>)}
            </div>
            {f.collection_box && <input className={inputCls} placeholder="Enter allocation number" aria-label="Collection box allocation number" value={f.collection_box_no} onChange={(e) => set('collection_box_no')(e.target.value)} />}
          </div>
          <Field label="Cheque/DD Number:" required={needRef}><input className={inputCls} placeholder="Enter number" value={f.reference_no} onChange={(e) => set('reference_no')(e.target.value)} /></Field>
          <Field label="Cheque/DD Date:" required={needRef}><input type="date" className={inputCls} value={f.cheque_date} onChange={(e) => set('cheque_date')(e.target.value)} /></Field>
          <Field label="Scanned Copy of Receipt:" required={needRef}><FileField file={f.scan_file} onChange={set('scan_file')} /></Field>
          <Field label="Notes:"><textarea rows={3} className={inputCls} placeholder="Enter additional notes..." value={f.notes} onChange={(e) => set('notes')(e.target.value)} /></Field>
        </div>

        {error && <p role="alert" className="text-sm text-red-600 text-center mb-3">{error}</p>}
        <div className="flex justify-center gap-2 mt-4">
          <button type="submit" disabled={saving} className="bg-brand hover:bg-brand-dark disabled:opacity-60 text-white text-sm font-semibold rounded px-5 py-2.5">{saving ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={() => nav('/receipt/donation')} className="border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-5 py-2.5">Close</button>
        </div>
      </form>
    </PageCard>
  )
}
