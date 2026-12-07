import { useLocation } from 'react-router-dom'
import { Card, Empty } from '../components/Card'
export default function Placeholder() {
  const { pathname } = useLocation()
  return <Card title={pathname.slice(1).replace(/[/-]/g, ' ')}><Empty>Page not built yet.</Empty></Card>
}
