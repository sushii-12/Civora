import { useEffect } from 'react'
import { LogOut } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Brand } from './ui'

export function PortalLayout({ role }: { role: 'citizen' | 'worker' }) {
  const { logout } = useAuth()
  const label = role === 'citizen' ? 'Citizen' : 'Worker'
  useEffect(() => { document.title = `${label} portal · Civora` }, [label])

  return <div className="portal">
    <a className="skip-link" href="#portal-content">Skip to content</a>
    <header className="portal-header">
      <div className="portal-width portal-header-inner">
        <Link className="portal-brand" to="/" aria-label="Civora home"><Brand /></Link>
        <nav aria-label={`${label} navigation`}>
          <NavLink to={`/${role}`} end>{role === 'citizen' ? 'Collection points' : 'Assignments'}</NavLink>
          {role === 'citizen' && <NavLink to="/citizen/reports">My reports</NavLink>}
        </nav>
        <button type="button" className="button button-quiet portal-logout" onClick={logout}><LogOut size={17} />Log out</button>
      </div>
    </header>
    <main id="portal-content" className="portal-width portal-main"><Outlet /></main>
  </div>
}
