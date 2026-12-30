import { useEffect, useState } from 'react'
import { MessageCircle, Mail } from 'lucide-react'
import { call } from '../../api'
import { useUserAdmin } from '../../hooks'
import { PageHeader, Panel, Spinner, fmtDash } from '../../components/ui'

const when = (n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`)
function List({ title, rows, template, kind }) {
  return (
    <Panel>
      <h2 className="font-semibold mb-3">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-slate-500">None in this period.</p> : (
        <div className="border border-slate-200 dark:border-slate-700 overflow-x-auto">
          <table className="w-full text-sm font-rows">
            <tbody>
              {rows.map((x) => {
                const text = template.replace('{name}', x.name)
                const phone = x.contact ? `91${x.contact}` : ''
                return (
                  <tr key={x.id} className="border-t first:border-t-0 border-slate-200 dark:border-slate-700 h-14">
                    <td className="px-4 font-semibold">{when(x.days_away)}</td>
                    <td className="px-4 font-medium">{x.name}</td><td className="px-4">{x.donor_number}</td>
                    <td className="px-4">{fmtDash(x.date)} ({x.years} yr{x.years === 1 ? '' : 's'})</td>
                    <td className="px-4">{x.contact || '—'}</td><td className="px-4">{x.incharge}</td>
                    <td className="px-4"><div className="flex gap-2">
                      {phone && <a title="Send on WhatsApp" aria-label="Send on WhatsApp" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="w-8 h-8 rounded-full flex items-center justify-center bg-emerald-50 text-emerald-600"><MessageCircle size={14} /></a>}
                      {x.email && <a title="Send an email" aria-label="Send an email" href={`mailto:${x.email}?subject=${encodeURIComponent(kind === 'birthday' ? 'Happy Birthday' : 'Happy Wedding Anniversary')}&body=${encodeURIComponent(text)}`} className="w-8 h-8 rounded-full flex items-center justify-center bg-indigo-50 text-brand"><Mail size={14} /></a>}
                    </div></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

export default function Reminders() {
  const allowed = useUserAdmin()
  const [days, setDays] = useState(7)
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { setD(null); call(`/api/admin/reminders?days=${days}`).then(setD).catch((e) => setError(e.message)) }, [days])
  if (!allowed) return null
  return (
    <>
      <PageHeader title="Reminders" crumb="Admin" />
      <div className="flex items-center gap-3 text-sm mb-4">Show the next
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 bg-transparent">{[0, 3, 7, 14, 30].map((n) => <option key={n} value={n}>{n === 0 ? 'Today only' : `${n} days`}</option>)}</select>
        <span className="text-slate-500">Buttons open WhatsApp or your email app with the message ready to send. Edit the messages in Settings.</span>
      </div>
      {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
      {!d ? <Spinner /> : (
        <>
          <List title="Birthdays" rows={d.birthdays} template={d.templates.birthday} kind="birthday" />
          <List title="Wedding anniversaries" rows={d.anniversaries} template={d.templates.anniversary} kind="anniversary" />
        </>
      )}
    </>
  )
}
