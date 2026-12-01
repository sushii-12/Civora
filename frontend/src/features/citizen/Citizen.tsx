import { Crosshair, Flag, MapPin, QrCode } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getPoint, listPoints, nearbyPoints } from '../../api/endpoints'
import type { CollectionPoint } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { Empty, ErrorNotice, Loading } from '../../components/feedback'
import { PointCapacity } from '../../components/PointCapacity'
import { PointMap } from '../../components/PointMap'
import { Badge, PageHeading, SearchBox } from '../../components/ui'
import { useLocationPermission } from '../../hooks/useLocationPermission'
import { formatNumber, matches } from '../../lib/data'
import { useResource } from '../../lib/useResource'
import { RecentReports } from './CitizenReports'
import { QrScanner } from './QrScanner'

function WasteAndAvailability({ point }: { point: CollectionPoint }) {
  return <div className="portal-badges"><Badge value={point.is_active ? 'active' : 'inactive'} />
    <span className="badge">{point.waste_type === 'mixed' ? 'Accepts wet and dry waste' : `Accepts ${point.waste_type} waste`}</span>
    {point.current_fill_level >= point.capacity && <span className="badge badge-pending">At capacity</span>}
  </div>
}

export function CitizenDashboard() {
  const { session } = useAuth()
  const user = session.status === 'authenticated' ? session.user : undefined
  const navigate = useNavigate()
  const selectPoint = useCallback((id: number) => { void navigate(`/citizen/points/${id}`) }, [navigate])
  const { location, requestLocation } = useLocationPermission(true)
  const coordinates = location.status === 'ready' ? location.coordinates : undefined
  const latitude = coordinates?.latitude
  const longitude = coordinates?.longitude
  const points = useResource(listPoints)
  const loadNearby = useCallback((signal: AbortSignal) =>
    latitude === undefined || longitude === undefined ? Promise.resolve([]) : nearbyPoints(latitude, longitude, signal),
  [latitude, longitude])
  const nearby = useResource(loadNearby)
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'both' | 'list' | 'map'>('both')
  const [scanning, setScanning] = useState(false)

  const [visiblePoints, distances] = useMemo(() => {
    const knownDistances = new Map(nearby.data?.map((point) => [point.id, point.distance_km]))
    const orderedPoints = (points.data ?? []).filter((point) => matches(query, point.name, point.address))
      .sort((a, b) => (knownDistances.get(a.id) ?? Infinity) - (knownDistances.get(b.id) ?? Infinity) || a.id - b.id)
    return [orderedPoints, knownDistances] as const
  }, [points.data, nearby.data, query])

  return <>
    <PageHeading title={user ? `Welcome, ${user.full_name}` : 'Collection points'}
      description="Find a place to drop off waste or report an issue in your area."
      action={<div className="portal-actions">
        <button type="button" className="button button-primary" onClick={() => setScanning(true)}><QrCode size={18} />Scan QR code</button>
        <Link className="button button-secondary" to="/citizen/reports"><Flag size={17} />Report a problem</Link>
      </div>} />
    <section aria-labelledby="nearby-title">
      <div className="portal-panel-title"><h2 id="nearby-title">Nearby collection points</h2>
        <button type="button" className="button button-quiet" disabled={location.status === 'loading'}
          onClick={requestLocation}><Crosshair size={17} />{location.status === 'loading' ? 'Finding your location…' : 'Use my location'}</button>
      </div>
      <div className="portal-toolbar">
        <SearchBox value={query} change={setQuery} placeholder="Search by point name or address" />
        <div className="portal-actions" aria-label="Collection point views">
          <button className="button button-secondary" aria-pressed={view === 'list'} onClick={() => setView(view === 'list' ? 'both' : 'list')}>List view</button>
          <button className="button button-secondary" aria-pressed={view === 'map'} onClick={() => setView(view === 'map' ? 'both' : 'map')}>Map view</button>
        </div>
      </div>
      {location.status === 'error' && <p className="portal-note" role="status">{location.message} Location sorts points by distance. You can browse or search their addresses below.</p>}
      {coordinates && nearby.status === 'loading' && <p className="portal-note" role="status">Calculating distances…</p>}
      {coordinates && nearby.error && <ErrorNotice message={nearby.error} retry={nearby.retry} />}
      {points.status === 'loading' && <Loading label="Loading collection points…" />}
      {points.error && <ErrorNotice message={points.error} retry={points.retry} />}
      {points.data && <div className={`portal-grid portal-section ${view}-only`}>
        {view !== 'map' && <div className="portal-card" aria-label="Collection point list">
          {visiblePoints.length ? <ul>{visiblePoints.map((point) => {
            const distance = distances.get(point.id)
            return <li key={point.id} className="portal-item">
              <div className="portal-panel-title"><h3>{point.name}</h3>
                {distance !== undefined && <span className="portal-note">{formatNumber(distance)} km away</span>}
              </div>
              <p className="portal-note">{point.address}</p>
              <WasteAndAvailability point={point} />
              <PointCapacity point={point} />
              <Link className="button button-quiet" to={`/citizen/points/${point.id}`} aria-label={`View ${point.name}`}>View details</Link>
            </li>
          })}</ul> : <Empty title={query ? 'No matching collection points' : 'No active collection points'} />}
        </div>}
        {view !== 'list' && <div className="portal-card">
          <h3>Collection point map</h3>
          <PointMap points={visiblePoints} location={coordinates} onSelect={selectPoint} />
          <div className="map-legend"><span><i />Collection point</span>
            {coordinates && <span><i className="location-swatch" />Your location</span>}</div>
        </div>}
      </div>}
    </section>
    <RecentReports />
    {scanning && <QrScanner close={() => setScanning(false)} />}
  </>
}

export function CollectionPointPage() {
  const { id } = useParams()
  const pointId = Number(id)
  const load = useCallback((signal: AbortSignal) => getPoint(pointId, signal), [pointId])
  const point = useResource(load)
  const mapPoints = useMemo(() => point.data ? [point.data] : [], [point.data])

  return <>
    <Link className="button button-quiet" to="/citizen"><MapPin size={16} />Collection points</Link>
    {point.status === 'loading' && <Loading label="Loading collection point…" />}
    {point.error && <ErrorNotice message={point.error} retry={point.retry} />}
    {point.data && <>
      <PageHeading title={point.data.name} description={point.data.address}
        action={<Link className="button button-secondary" to={`/citizen/reports?point=${point.data.id}`}><Flag size={17} />Report a problem</Link>} />
      <div className="portal-grid">
        <section className="portal-card"><h2>Disposal information</h2>
          <WasteAndAvailability point={point.data} /><PointCapacity point={point.data} detailed />
        </section>
        <section className="portal-card"><h2>Location</h2><PointMap points={mapPoints} /></section>
      </div>
    </>}
  </>
}
