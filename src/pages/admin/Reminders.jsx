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
        <ul className="border border-slate-200 dark:border-slate-700 font-rows text-sm">
          {rows.map((x) => {
            const text = template.replace('{name}', x.name)
            const phone = x.contact ? `91${x.contact}` : ''
            return (
              <li key={x.id} className="flex items-start justify-between gap-3 px-4 py-3 border-t first:border-t-0 border-slate-200 dark:border-slate-700">
                <div className="min-w-0">
                  <p className="font-medium break-words"><span className="text-brand font-semibold">{when(x.days_away)}</span> · {x.name}</p>
                  <p className="text-slate-600 dark:text-slate-300 break-words">{x.donor_number} · {fmtDash(x.date)} ({x.years} yr{x.years === 1 ? '' : 's'}) · {x.contact || 'no phone'}</p>
                  <p className="text-xs text-slate-500 break-words">{x.incharge}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  {phone && <a title="Send on WhatsApp" aria-label="Send on WhatsApp" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="w-9 h-9 rounded-full flex items-center justify-center bg-emerald-50 text-emerald-600"><MessageCircle size={16} /></a>}
                  {x.email && <a title="Send an email" aria-label="Send an email" href={`mailto:${x.email}?subject=${encodeURIComponent(kind === 'birthday' ? 'Happy Birthday' : 'Happy Wedding Anniversary')}&body=${encodeURIComponent(text)}`} className="w-9 h-9 rounded-full flex items-center justify-center bg-indigo-50 text-brand"><Mail size={16} /></a>}
                </div>
              </li>
            )
          })}
        </ul>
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
      <div className="flex flex-wrap items-center gap-3 text-sm mb-4">Show the next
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
