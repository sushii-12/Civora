import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import type { Role } from './api/types'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { Login, SessionGate } from './auth/Login'
import { Layout } from './components/Layout'
import { ToastProvider } from './components/Toast'
import { Loading } from './components/feedback'
import { PortalLayout } from './components/PortalLayout'
import { Home } from './features/public/Home'
import './styles.css'
import './features/public/public.css'
import './components/portal.css'

const Dashboard = lazy(() => import('./features/Dashboard').then(({ Dashboard }) => ({ default: Dashboard })))
const CitizenDashboard = lazy(() => import('./features/citizen/Citizen').then(({ CitizenDashboard }) => ({ default: CitizenDashboard })))
const CollectionPointPage = lazy(() => import('./features/citizen/Citizen').then(({ CollectionPointPage }) => ({ default: CollectionPointPage })))
const CitizenReports = lazy(() => import('./features/citizen/CitizenReports').then(({ CitizenReports }) => ({ default: CitizenReports })))
const WorkerDashboard = lazy(() => import('./features/worker/Worker').then(({ WorkerDashboard }) => ({ default: WorkerDashboard })))
const CollectionPoints = lazy(() => import('./features/CollectionPoints').then(({ CollectionPoints }) => ({ default: CollectionPoints })))
const WasteDeposits = lazy(() => import('./features/WasteDeposits').then(({ WasteDeposits }) => ({ default: WasteDeposits })))
const CollectionRequests = lazy(() => import('./features/CollectionRequests').then(({ CollectionRequests }) => ({ default: CollectionRequests })))
const WorkerAssignments = lazy(() => import('./features/WorkerAssignments').then(({ WorkerAssignments }) => ({ default: WorkerAssignments })))
const Reports = lazy(() => import('./features/Reports').then(({ Reports }) => ({ default: Reports })))

function RoleGate({ role }: { role: Role }) {
  const { session } = useAuth()
  const location = useLocation()
  if (session.status === 'anonymous') return <Navigate to={`/login/${role}`} state={{ from: location }} replace />
  if (session.status !== 'authenticated') return <SessionGate />
  if (session.user.role !== role) return <Navigate to={`/${session.user.role}`} replace />
  return <Outlet />
}

function LoginRoute({ role, registration = false }: { role: Role; registration?: boolean }) {
  const { session } = useAuth()
  const location = useLocation()
  if (session.status === 'authenticated') {
    const home = `/${session.user.role}`
    const from = location.state?.from
    const destination = from && typeof from.pathname === 'string' &&
      (from.pathname === home || from.pathname.startsWith(home + '/')) ? from : home
    return <Navigate to={destination} replace />
  }
  return session.status === 'anonymous' ? <Login key={registration ? 'registration' : role} role={role} registration={registration} /> : <SessionGate />
}

function AdminLayout() {
  const { session } = useAuth()
  return session.status === 'authenticated' ? <Layout user={session.user} /> : null
}

function Missing({ home = '/' }: { home?: string }) {
  return <main className="portal-width missing-page"><h1>Page unavailable</h1>
    <Link className="button button-secondary" to={home}>Back to {home === '/' ? 'home' : 'dashboard'}</Link>
  </main>
}

const legacyAdminPaths = ['collection-points', 'waste-deposits', 'collection-requests', 'worker-assignments', 'reports']

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider><ToastProvider>
        <Suspense fallback={<Loading label="Loading Civora…" />}>
        <Routes>
          <Route index element={<Home />} />
          <Route path="login" element={<Navigate to="/login/admin" replace />} />
          <Route path="login/citizen" element={<LoginRoute role="citizen" />} />
          <Route path="login/worker" element={<LoginRoute role="worker" />} />
          <Route path="login/admin" element={<LoginRoute role="admin" />} />
          <Route path="register" element={<LoginRoute role="citizen" registration />} />
          {legacyAdminPaths.map((path) => <Route key={path} path={path} element={<Navigate to={`/admin/${path}`} replace />} />)}
          <Route element={<RoleGate role="citizen" />}>
            <Route path="citizen" element={<PortalLayout role="citizen" />}>
              <Route index element={<CitizenDashboard />} />
              <Route path="points/:id" element={<CollectionPointPage />} />
              <Route path="reports" element={<CitizenReports />} />
              <Route path="*" element={<Missing home="/citizen" />} />
            </Route>
          </Route>
          <Route element={<RoleGate role="worker" />}>
            <Route path="worker" element={<PortalLayout role="worker" />}>
              <Route index element={<WorkerDashboard />} />
              <Route path="*" element={<Missing home="/worker" />} />
            </Route>
          </Route>
          <Route element={<RoleGate role="admin" />}>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="collection-points" element={<CollectionPoints />} />
              <Route path="waste-deposits" element={<WasteDeposits />} />
              <Route path="collection-requests" element={<CollectionRequests />} />
              <Route path="worker-assignments" element={<WorkerAssignments />} />
              <Route path="reports" element={<Reports />} />
              <Route path="*" element={<Missing home="/admin" />} />
            </Route>
          </Route>
          <Route path="*" element={<Missing />} />
        </Routes>
        </Suspense>
      </ToastProvider></AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
