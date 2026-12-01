import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { createReport, listMyReports, listPoints } from '../../api/endpoints'
import type { Report, ReportType } from '../../api/types'
import { Empty, ErrorNotice, Loading } from '../../components/feedback'
import { useSave } from '../../components/Modal'
import { useToast } from '../../components/Toast'
import { Badge, PageHeading, SelectField } from '../../components/ui'
import { formatDate, humanize, reportTypes, upsert } from '../../lib/data'
import { useResource } from '../../lib/useResource'

export function ReportRows({ reports }: { reports: Report[] }) {
  return reports.length ? <ul aria-label="Submitted reports">
    {reports.map((report) => <li key={report.id} className="portal-item">
      <div className="portal-panel-title"><h3>{humanize(report.report_type)}</h3><Badge value={report.status} /></div>
      <p>{report.description}</p>
      <p className="portal-note">{report.collection_point_name ??
        (report.collection_point_id === null ? 'No collection point specified' : `Collection point #${report.collection_point_id}`)}</p>
      <p className="portal-note"><time dateTime={report.reported_at}>{formatDate(report.reported_at)}</time>
        {report.resolved_at && <> · Resolved <time dateTime={report.resolved_at}>{formatDate(report.resolved_at)}</time></>}</p>
    </li>)}
  </ul> : <Empty title="No reports submitted" />
}

export function RecentReports() {
  const reports = useResource(listMyReports)
  return <section className="portal-card portal-section">
    <div className="portal-panel-title"><h2>Recent reports</h2><Link to="/citizen/reports">View report history</Link></div>
    {reports.status === 'loading' && <Loading label="Loading recent reports…" />}
    {reports.error && <ErrorNotice message={reports.error} retry={reports.retry} />}
    {reports.data && <ReportRows reports={reports.data.slice(0, 3)} />}
  </section>
}

export function CitizenReports() {
  const [searchParams] = useSearchParams()
  const points = useResource(listPoints)
  const reports = useResource(listMyReports)
  const notify = useToast()
  const { save, error, setError, busy } = useSave()
  const [type, setType] = useState<ReportType>('improper_dumping')
  const [selectedPoint, setSelectedPoint] = useState(searchParams.get('point') ?? '')
  const [description, setDescription] = useState('')
  const available = points.data?.some(({ id }) => String(id) === selectedPoint) ?? false
  const pointRequired = type === 'waste_not_collected'
  const unresolvedPoint = selectedPoint !== '' && !available

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const details = description.trim()
    if (details.length < 10) { setError('Describe the issue in at least 10 characters.'); return }
    if (unresolvedPoint) { setError('Check the selected collection point before submitting.'); return }
    const pointId = available ? Number(selectedPoint) : null
    if (pointRequired && pointId === null) { setError('Choose a collection point for a missed collection.'); return }
    void save(() => createReport({ report_type: type, collection_point_id: pointId, description: details }), (report) => {
      if (reports.status === 'ready') reports.update((all) => upsert(all, report))
      else reports.retry()
      notify('Report submitted.')
      setDescription('')
    })
  }

  return <>
    <PageHeading title="Report a problem" description="Tell your local waste team about improper dumping or a missed collection." />
    <div className="portal-grid">
      <section className="portal-card">
        <h2>New report</h2>
        <form onSubmit={submit} className="form-stack">
          {error && <ErrorNotice message={error} />}
          <fieldset disabled={busy} className="form-stack">
            <SelectField label="Report category" value={type} onChange={(event) => setType(event.target.value as ReportType)}>
              {reportTypes.map((value) => <option key={value} value={value}>{humanize(value)}</option>)}
            </SelectField>
            <SelectField label={pointRequired ? 'Collection point' : 'Collection point (optional)'} required={pointRequired}
              value={selectedPoint} disabled={points.status !== 'ready'} onChange={(event) => { setSelectedPoint(event.target.value); setError('') }}>
              <option value="">{points.status === 'loading' ? 'Loading collection points…' : 'Choose a collection point'}</option>
              {unresolvedPoint && <option value={selectedPoint} disabled>Selected collection point</option>}
              {points.data?.map(({ id, name, address }) => <option key={id} value={id}>{name} · {address}</option>)}
            </SelectField>
            {points.error && <ErrorNotice message={points.error} retry={points.retry} />}
            {unresolvedPoint && points.status === 'ready' && <p className="portal-note" role="status">The selected collection point is unavailable. Choose another point or update the report.</p>}
            {unresolvedPoint && !pointRequired && <button type="button" className="button button-secondary"
              onClick={() => { setSelectedPoint(''); setError('') }}>Remove collection point</button>}
            {pointRequired && points.data?.length === 0 && <p className="portal-note">No active collection points are available for a missed collection report.</p>}
            <label>Description<textarea required minLength={10} maxLength={2000} rows={5} value={description}
              onChange={(event) => setDescription(event.target.value)} placeholder="Describe what happened and where you saw it." /></label>
          </fieldset>
          <button type="submit" className="button button-primary" disabled={busy || unresolvedPoint || (pointRequired && !available)}>
            {busy ? 'Submitting…' : 'Submit report'}
          </button>
        </form>
      </section>
      <section className="portal-card"><h2>My report history</h2>
        {reports.status === 'loading' && <Loading label="Loading reports…" />}
        {reports.error && <ErrorNotice message={reports.error} retry={reports.retry} />}
        {reports.data && <ReportRows reports={reports.data} />}
      </section>
    </div>
  </>
}
