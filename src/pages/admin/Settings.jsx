import { useEffect, useState } from 'react'
import { call } from '../../api'
import { useUserAdmin } from '../../hooks'
import { PageHeader, Panel, Spinner, Field, inputCls } from '../../components/ui'

const FIELDS = [
  ['receipt_address', 'Receipt address', 'Shown in the receipt header. Leave empty to use the built-in address.', 'area'],
  ['receipt_phones', 'Receipt phone numbers', 'e.g. 96 2059 1818 / 96 6363 1818'],
  ['receipt_email', 'Receipt email', ''], ['receipt_website', 'Receipt website', 'e.g. https://www.ugms.org.in/'], ['receipt_reg_no', 'Registration line', 'e.g. Karnataka Society Registration No. ...'],
  ['idle_minutes', 'Sign out after idle (minutes)', 'Whole number from 1 to 480. Applies the next time each person opens the app.'],
  ['birthday_msg', 'Birthday message', 'Use {name} for the person\'s name.', 'area'], ['anniversary_msg', 'Anniversary message', 'Use {name} for the family or person\'s name.', 'area'],
]

export default function Settings() {
  const allowed = useUserAdmin()
  const [f, setF] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => { call('/api/settings').then(setF).catch((e) => setError(e.message)) }, [])
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaved(false)
    try { await call('/api/admin/settings', 'PUT', f); setSaved(true) } catch (err) { setError(err.message) }
  }
  if (!allowed) return null
  return (
    <>
      <PageHeader title="Settings" crumb="Admin" />
      <Panel>
        {!f ? (error ? <p role="alert" className="text-sm text-red-600">{error}</p> : <Spinner />) : (
          <form onSubmit={submit} noValidate className="max-w-2xl">
            {FIELDS.map(([k, label, hint, kind]) => (
              <Field key={k} label={label}>
                {kind === 'area' ? <textarea rows={3} className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /> : <input className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}
                {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
              </Field>
            ))}
            {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
            {saved && <p className="text-sm text-emerald-600 mb-3">Saved. New receipts use these details straight away.</p>}
            <button type="submit" className="bg-brand hover:bg-brand-dark text-white text-sm font-semibold rounded px-5 py-2.5 transition duration-200">Save Settings</button>
          </form>
        )}
      </Panel>
    </>
  )
}
