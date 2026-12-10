import { useEffect, useState } from 'react'
import { call } from '../api'
import { Card } from '../components/Card'
import { Spinner, fmtDate } from '../components/ui'

export default function Profile() {
  const [u, setU] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { call('/api/auth/me').then((d) => setU(d.user)).catch((e) => setErr(e.message)) }, [])
  if (err) return <Card title="Profile"><p className="text-red-600">{err}</p></Card>
  if (!u) return <Spinner />
  const rows = [['Name', u.name], ['Email', u.email], ['Sex', u.sex ? u.sex[0].toUpperCase() + u.sex.slice(1) : ''], ['Member since', u.created_at && fmtDate(String(u.created_at).slice(0, 10))]]
  return (
    <Card title="Profile">
      <dl className="grid grid-cols-[8rem_1fr] gap-y-3 text-sm">
        {rows.map(([k, v]) => (<><dt key={k} className="text-slate-500">{k}</dt><dd key={k + 'v'} className="font-medium">{v || '-'}</dd></>))}
      </dl>
    </Card>
  )
}
