import { useEffect } from 'react'
import { ClipboardCheck, Flag, MapPin, QrCode, ShieldCheck, Truck, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Brand } from '../../components/ui'
import { useAuth } from '../../auth/AuthContext'

const roles = [
  { name: 'Citizens', login: 'Citizen Login', path: '/login/citizen', icon: UsersRound, text: 'Find a nearby collection point, verify its QR code and report problems you see in your neighbourhood.' },
  { name: 'Collection workers', login: 'Worker Login', path: '/login/worker', icon: Truck, text: 'See assigned stops and estimated fill, navigate to each location, and update collection progress.' },
  { name: 'Administrators', login: 'Admin Login', path: '/login/admin', icon: ShieldCheck, text: 'Manage collection points, monitor deposits, assign workers and follow citizen reports through resolution.' },
]

const features = [
  { title: 'Find the right place to dispose of waste', text: 'Check which sites are active, the types of waste they accept and their estimated remaining capacity.', icon: MapPin },
  { title: 'Verify a collection point on arrival', text: 'Scan a posted QR code with your phone or enter the code by hand to confirm the location.', icon: QrCode },
  { title: 'Follow up on local issues', text: 'Report improper dumping or a missed collection and track your report as it is reviewed.', icon: Flag },
  { title: 'Coordinate each collection', text: 'Give crews the location and task details they need, and let administrators track completed work.', icon: ClipboardCheck },
]

export function Home() {
  const { session } = useAuth()
  const contactEmail = import.meta.env.VITE_CONTACT_EMAIL?.trim()
  useEffect(() => { document.title = 'Civora · Community waste management' }, [])

  return <div className="public-site" id="home">
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="public-header">
      <div className="public-width public-header-inner">
        <Link aria-label="Civora home" to="/"><Brand /></Link>
        <nav aria-label="Site navigation" className="public-nav">
          <a href="#home">Home</a><a href="#about">About</a>
          <a href="#how-it-works">How It Works</a><a href="#contact">Contact</a>
        </nav>
        <nav aria-label="Sign in options" className="public-logins">
          {roles.map(({ login, path }, index) => <Link key={path} to={path}
            className={index === 0 ? 'button button-primary' : 'button button-quiet'}>{login}</Link>)}
        </nav>
      </div>
    </header>
    <main id="main">
      <section className="public-hero public-width">
        <div className="hero-copy">
          <h1>Making waste management smarter, cleaner and more accountable.</h1>
          <p>Civora connects citizens, waste collection workers and administrators in one place, making it easier to dispose of waste, coordinate collections and follow up on problems.</p>
          <div className="public-actions">
            <Link className="button button-primary" to="/login/citizen">Citizen Login</Link>
            <a className="button button-secondary" href="#how-it-works">See how it works</a>
            {session.status === 'authenticated' && <Link className="button button-quiet" to={'/' + session.user.role}>Open dashboard</Link>}
          </div>
        </div>
        <figure className="hero-image"><img src="/images/community-collection.jpg"
          alt="A resident and a collection worker at a neighbourhood waste sorting station" width={1440} height={1080} /></figure>
      </section>
      <section id="about" className="public-band">
        <div className="public-width public-about">
          <div><span className="public-kicker">About Civora</span><h2>Better disposal starts close to home.</h2></div>
          <div><p>Residents can find organised drop-off sites and tell their local team about missed collections or improper dumping. Collection crews see where to go and what needs attention.</p><p>Administrators can track the same activity across the community, making it easier to coordinate services and account for how issues were handled.</p></div>
        </div>
      </section>
      <section id="how-it-works" className="public-width public-section">
        <span className="public-kicker">How it works</span>
        <h2>One platform, three ways to take part.</h2>
        <div className="role-grid">
          {roles.map(({ name, login, path, icon: Icon, text }) => <article className="role-card" key={path}>
            <span className="public-icon"><Icon aria-hidden="true" /></span><h3>{name}</h3><p>{text}</p>
            <Link to={path}>{login}</Link>
          </article>)}
        </div>
      </section>
      <section className="public-band">
        <div className="public-width public-section features-section">
          <div><span className="public-kicker">Platform features</span><h2>Tools for everyday waste management.</h2></div>
          <div className="feature-grid">
            {features.map(({ title, text, icon: Icon }) => <article key={title}><Icon aria-hidden="true" /><h3>{title}</h3><p>{text}</p></article>)}
          </div>
        </div>
      </section>
      <section id="contact" className="public-width public-section public-contact">
        <div><span className="public-kicker">Contact</span><h2>Need help with a collection?</h2></div>
        <div><p>{contactEmail ? 'Contact your Civora support team for account or service questions.' : 'For service or account questions, contact your local waste management office.'} You can also report a local waste issue through the Citizen portal.</p>
          <div className="public-actions">
            {contactEmail && <a className="button button-secondary" href={`mailto:${contactEmail}`}>Email support</a>}
            <Link className="button button-primary" to="/citizen/reports">Report an issue</Link>
          </div>
        </div>
      </section>
    </main>
    <footer className="public-footer"><div className="public-width public-footer-inner">
      <Link aria-label="Civora home" to="/"><Brand /></Link><span>Community waste management</span>
      <nav aria-label="Footer navigation"><a href="#about">About</a><a href="#how-it-works">How It Works</a><a href="#contact">Contact</a></nav>
    </div></footer>
  </div>
}
