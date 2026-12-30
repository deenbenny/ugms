import { LayoutDashboard, Clock, User, CalendarDays, FileText, CheckSquare, Upload, BarChart3, Database, Package, Users, ShieldCheck } from 'lucide-react'
export const nav = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Recent Activity', to: '/recent-activity', icon: Clock },
  { label: 'Donor', icon: User, children: [['Family', '/donor/family'], ['Member', '/donor/member'], ['Organization', '/donor/organization']] },
  { label: 'Program', icon: CalendarDays, children: [['Program', '/program/program'], ['Sub Program', '/program/sub-program']] },
  { label: 'Receipt', icon: FileText, children: [['Donation', '/receipt/donation'], ['Deposit', '/receipt/deposit']] },
  { label: 'Task', icon: CheckSquare, children: [['Activity', '/task/activity'], ['Event', '/task/event']] },
  { label: 'Import', icon: Upload, children: [['Donation', '/import/donation']] },
  { label: 'Report', icon: BarChart3, children: [['Donor', '/report/donor'], ['BirthDay & Wedding', '/report/birthday'], ['Donation', '/report/donation'], ['Family Donation', '/report/family-donation'], ['Deposit', '/report/deposit'], ['Report For Tally', '/report/tally'], ['Collection Box', '/report/collection-box']] },
  { label: 'Master Data', icon: Database, children: [['Donor', '/master-data/donor'], ['Receipt', '/master-data/receipt'], ['Task', '/master-data/task'], ['General', '/master-data/general']] },
  { label: 'Users', icon: Users, children: [['Users', '/users/users'], ['Incharges', '/users/incharges'], ['Lay Leaders', '/users/lay-leaders']] },
  { label: 'Admin', icon: ShieldCheck, children: [['Bulk Update', '/admin/bulk'], ['Duplicates', '/admin/duplicates'], ['Reminders', '/admin/reminders'], ['Sessions', '/admin/sessions'], ['Audit Log', '/admin/audit'], ['Backup & Restore', '/admin/backup'], ['Settings', '/admin/settings']] },
  { label: 'Collection Box', icon: Package, children: [['Collection Box', '/collection-box/box'], ['Collection Box Allocation', '/collection-box/allocation']] },
]
