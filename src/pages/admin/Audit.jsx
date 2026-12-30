import { useList, useUserAdmin } from '../../hooks'
import { ListPage } from '../../components/ui'

export default function Audit() {
  const allowed = useUserAdmin()
  const list = useList('/api/admin/audit', 'user')
  if (!allowed) return null
  return (
    <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize} onSort={list.setSort}
      crumb="Admin" title="Audit Log" searchOptions={[['user', 'User'], ['path', 'Page'], ['summary', 'Details']]} columnChooser
      columns={[
        { key: 'at', label: 'When', render: (r) => `${r.at} UTC` }, { key: 'user', label: 'User' }, { key: 'method', label: 'Action' },
        { key: 'path', label: 'Where' }, { key: 'summary', label: 'Details', render: (r) => <span className="block max-w-md break-words text-xs">{r.summary}</span> },
      ]}
      actions={() => null} />
  )
}
