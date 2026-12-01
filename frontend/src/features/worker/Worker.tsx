import { Navigation } from 'lucide-react'
import { useMemo, useState } from 'react'
import { listMyAssignments, updateTask } from '../../api/endpoints'
import type { WorkerTask } from '../../api/types'
import { Empty, ErrorNotice, Loading } from '../../components/feedback'
import { Modal, useSave } from '../../components/Modal'
import { PointCapacity } from '../../components/PointCapacity'
import { PointMap, navigationUrl } from '../../components/PointMap'
import { useToast } from '../../components/Toast'
import { Badge, PageHeading } from '../../components/ui'
import { useLocationPermission } from '../../hooks/useLocationPermission'
import { formatDate } from '../../lib/data'
import { useResource } from '../../lib/useResource'

function NavigationDialog({ task, close }: { task: WorkerTask; close: () => void }) {
  const point = task.collection_point
  const mapped = point.latitude !== null && point.longitude !== null
  const { location, requestLocation } = useLocationPermission(mapped)
  const coordinates = location.status === 'ready' ? location.coordinates : undefined
  const points = useMemo(() => [point], [point])
  const destination = navigationUrl(point, coordinates)

  return <Modal title={`Navigate to ${point.name}`} close={close}>
    <div className="modal-body portal-stack">
      <p>{point.address}</p>
      <PointMap points={points} location={coordinates} />
      {coordinates && <div className="map-legend"><span><i />Destination</span><span><i className="location-swatch" />Your location</span></div>}
      {!mapped && <p className="portal-note">Coordinates have not been recorded. Use the address above to find the site.</p>}
      {location.status === 'loading' && <p className="portal-note" role="status">Finding your location…</p>}
      {location.status === 'error' && <p className="portal-note" role="status">{location.message} You can still open the destination.</p>}
      <div className="portal-actions">
        {mapped && location.status !== 'ready' && <button type="button" className="button button-secondary"
          onClick={requestLocation} disabled={location.status === 'loading'}>Use my location</button>}
        {destination && <a className="button button-primary" href={destination} target="_blank" rel="noopener noreferrer">Open in Google Maps</a>}
      </div>
    </div>
  </Modal>
}

function TaskCard({ task, updated }: { task: WorkerTask; updated: (task: WorkerTask) => void }) {
  const [navigating, setNavigating] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const { busy, error, save, setError } = useSave()
  const notify = useToast()
  const point = task.collection_point
  const request = task.collection_request

  function change(action: 'start' | 'complete') {
    void save(() => updateTask(task.id, action), (result) => {
      updated(result)
      setConfirming(false)
      notify(action === 'start' ? 'Collection started.' : 'Collection completed. Estimated fill was reset.')
    })
  }

  return <article className="portal-card" aria-label={`Assignment at ${point.name}`}>
    <div className="portal-panel-title"><h3>{point.name}</h3><Badge value={request.status} /></div>
    <p className="portal-note">{point.address}</p>
    <p className="portal-note">Request #{request.id} · Assigned {formatDate(task.assigned_at)}</p>
    <div className="portal-badges"><span className="badge">Point {point.is_active ? 'active' : 'inactive'}</span></div>
    {request.notes && <p><strong>Collection notes</strong><br />{request.notes}</p>}
    {request.completed_at && <p className="portal-note">Completed {formatDate(request.completed_at)}</p>}
    <PointCapacity point={point} detailed />
    {error && !confirming && <ErrorNotice message={error} />}
    <div className="portal-actions">
      <button type="button" className="button button-secondary" onClick={() => setNavigating(true)}><Navigation size={17} />Navigate</button>
      {request.status === 'assigned' && <button type="button" className="button button-primary" disabled={busy}
        onClick={() => change('start')}>{busy ? 'Starting…' : 'Start collection'}</button>}
      {request.status === 'in_progress' && <button type="button" className="button button-primary"
        onClick={() => { setError(''); setConfirming(true) }}>Complete collection</button>}
    </div>
    {navigating && <NavigationDialog task={task} close={() => setNavigating(false)} />}
    {confirming && <Modal title="Complete collection?" close={() => setConfirming(false)} busy={busy}>
      <div className="modal-body portal-stack">
        <p>Confirm that you’ve collected the waste at {point.name}. This will close your assignment and reset the estimated fill to zero.</p>
        {error && <ErrorNotice message={error} />}
        <div className="portal-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
          <button type="button" className="button button-primary" disabled={busy}
            onClick={() => change('complete')}>{busy ? 'Completing…' : 'Confirm completion'}</button>
        </div>
      </div>
    </Modal>}
  </article>
}

export function WorkerDashboard() {
  const assignments = useResource(listMyAssignments)
  const tasks = assignments.data ?? []
  const current = tasks.filter((task) => task.collection_request.status !== 'completed')
  const completed = tasks.filter((task) => task.collection_request.status === 'completed')

  function updated(result: WorkerTask) {
    assignments.update((all) => all.map((task) => task.id === result.id ? result :
      task.collection_point.id === result.collection_point.id ? { ...task, collection_point: result.collection_point } : task))
  }

  return <>
    <PageHeading title="Collection assignments" description="Check your stops, review estimated capacity and update collection progress."
      action={<button type="button" className="button button-secondary" onClick={assignments.retry}
        disabled={assignments.status === 'loading'}>Refresh assignments</button>} />
    {assignments.status === 'loading' && <Loading label="Loading assignments…" />}
    {assignments.error && <ErrorNotice message={assignments.error} retry={assignments.retry} />}
    {assignments.data && <>
      <section className="portal-section" aria-labelledby="current-tasks">
        <div className="portal-panel-title"><h2 id="current-tasks">Current assignments</h2></div>
        {current.length ? <div className="worker-grid">{current.map((task) => <TaskCard key={task.id} task={task} updated={updated} />)}</div> :
          <div className="portal-card"><Empty title="No current assignments">New assignments will appear here when a dispatcher assigns them.</Empty></div>}
      </section>
      <section className="portal-section" aria-labelledby="completed-tasks">
        <div className="portal-panel-title"><h2 id="completed-tasks">Completed assignments</h2></div>
        {completed.length ? <div className="worker-grid">{completed.map((task) => <TaskCard key={task.id} task={task} updated={updated} />)}</div> :
          <div className="portal-card"><Empty title="No completed assignments" /></div>}
      </section>
    </>}
  </>
}
