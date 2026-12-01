import { Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { registerCitizen } from '../api/endpoints'
import type { Role } from '../api/types'
import { errorMessage } from '../api/client'
import { ErrorNotice, Loading } from '../components/feedback'
import { Brand } from '../components/ui'
import { useAuth } from './AuthContext'

function AuthShell({ children }: { children: React.ReactNode }) {
  return <main className="auth-shell">
    <div className="auth-cover">
      <Link to="/" aria-label="Civora home"><Brand /></Link>
      <div className="auth-cover-text">
        <h2>Cleaner cities.<br />Smarter communities.</h2>
        <p>Municipal waste operations, from collection points to citizen reports.</p>
      </div>
      <div className="cover-pattern" aria-hidden="true"><span /><span /><span /><span /></div>
    </div>
    <section className="auth-main"><div className="auth-content"><Link className="auth-home" to="/">Back to Civora</Link>{children}</div></section>
  </main>
}

const roleLabel = { admin: 'Admin', worker: 'Worker', citizen: 'Citizen' }

export function Login({ role, registration = false }: { role: Role; registration?: boolean }) {
  const { session, login } = useAuth()
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => {
    document.title = `${registration ? 'Citizen registration' : roleLabel[role] + ' sign in'} · Civora`
    return () => active.current?.abort()
  }, [registration, role])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (active.current) return
    const fields = new FormData(event.currentTarget)
    const email = String(fields.get('email')).trim()
    const password = String(fields.get('password'))
    const request = new AbortController()
    active.current = request
    setBusy(true)
    setError('')
    try {
      if (registration) {
        await registerCitizen({ full_name: String(fields.get('full_name')).trim(), email, password }, request.signal)
      }
      await login(email, password, request.signal)
    } catch (failure) {
      if (!request.signal.aborted) setError(errorMessage(failure))
    } finally {
      active.current = null
      if (!request.signal.aborted) setBusy(false)
    }
  }

  return <AuthShell>
    <span className="auth-icon"><LockKeyhole size={25} /></span>
    <h1>{registration ? 'Create a citizen account' : roleLabel[role] + ' sign in'}</h1>
    <p>{registration ? 'Register to find collection points and report waste issues.' :
      `Use your Civora ${role === 'admin' ? 'administrator' : role} account to continue.`}</p>
    {session.status === 'anonymous' && session.message && !error && <div role="status" className="notice">{session.message}</div>}
    {error && <ErrorNotice message={error} />}
    <form onSubmit={submit} className="form-stack">
      {registration && <label>Full name
        <input required name="full_name" minLength={2} maxLength={100} autoComplete="name" disabled={busy} />
      </label>}
      <label>Email address
        <input required name="email" type="email" autoComplete="username" placeholder="name@example.com" disabled={busy} />
      </label>
      <label>Password
        <span className="password-field">
          <input required name="password" type={visible ? 'text' : 'password'} autoComplete={registration ? 'new-password' : 'current-password'} minLength={registration ? 8 : undefined} maxLength={128} disabled={busy} />
          <button className="icon-button" type="button" aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </span>
      </label>
      <button className="button button-primary" type="submit" disabled={busy}>{registration ? (busy ? 'Creating account…' : 'Create account') : (busy ? 'Signing in…' : 'Sign in')}</button>
    </form>
    {role === 'citizen' && <p>{registration ? <Link to="/login/citizen">Sign in to an existing account</Link> :
      <>New to Civora? <Link to="/register">Create a citizen account</Link></>}</p>}
  </AuthShell>
}

export function SessionGate() {
  const { session, logout, retry } = useAuth()
  useEffect(() => {
    document.title = session.status === 'denied' ? 'Access denied · Civora' : 'Civora'
  }, [session.status])

  return <AuthShell>
    {session.status === 'checking' && <Loading label="Checking your session…" />}
    {session.status === 'denied' && <>
      <span className="auth-icon"><ShieldCheck size={26} /></span>
      <h1>Access denied</h1>
      <p>{session.message}</p>
      <button className="button button-primary" onClick={logout}>Return to sign in</button>
    </>}
    {session.status === 'error' && <>
      <h1>Session unavailable</h1>
      <ErrorNotice message={session.message} retry={retry} />
      <button className="button button-secondary" onClick={logout}>Return to sign in</button>
    </>}
  </AuthShell>
}
