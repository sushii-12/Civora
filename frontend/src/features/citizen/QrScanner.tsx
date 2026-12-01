import { Camera } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { IScannerControls } from '@zxing/browser'
import { errorMessage } from '../../api/client'
import { verifyPointCode } from '../../api/endpoints'
import type { CollectionPoint } from '../../api/types'
import { ErrorNotice } from '../../components/feedback'
import { Modal } from '../../components/Modal'

export function QrScanner({ close }: { close: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const cameraRun = useRef<AbortController | null>(null)
  const verification = useRef<AbortController | null>(null)
  const [camera, setCamera] = useState<'off' | 'starting' | 'on'>('off')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [point, setPoint] = useState<CollectionPoint>()

  useEffect(() => () => {
    cameraRun.current?.abort()
    verification.current?.abort()
  }, [])

  function stopCamera() {
    cameraRun.current?.abort()
    cameraRun.current = null
    setCamera('off')
  }

  async function verify(code: string) {
    if (verification.current) return
    stopCamera()
    const request = new AbortController()
    verification.current = request
    setChecking(true)
    setError('')
    setPoint(undefined)
    try {
      const verified = await verifyPointCode(code, request.signal)
      if (!request.signal.aborted) setPoint(verified)
    } catch (failure) {
      if (!request.signal.aborted) setError(errorMessage(failure))
    } finally {
      verification.current = null
      if (!request.signal.aborted) setChecking(false)
    }
  }

  async function startCamera() {
    if (cameraRun.current || !video.current) return
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      setError('Camera scanning requires a supported browser over HTTPS. Enter the code below instead.')
      return
    }
    const request = new AbortController()
    const preview = video.current
    let stream: MediaStream | undefined
    let controls: IScannerControls | undefined
    const release = () => {
      controls?.stop()
      stream?.getTracks().forEach((track) => track.stop())
      if (preview.srcObject === stream) preview.srcObject = null
    }
    request.signal.addEventListener('abort', release, { once: true })
    cameraRun.current = request
    setError('')
    setPoint(undefined)
    setCamera('starting')
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      if (request.signal.aborted) { release(); return }
      const { BrowserQRCodeReader } = await import('@zxing/browser')
      if (request.signal.aborted) return
      setCamera('on')
      controls = await new BrowserQRCodeReader().decodeFromStream(stream, preview, (result) => {
        if (result && !request.signal.aborted) void verify(result.getText())
      })
      if (request.signal.aborted) release()
    } catch (failure) {
      if (request.signal.aborted) return
      stopCamera()
      const denied = failure instanceof DOMException && failure.name === 'NotAllowedError'
      setError(denied ? 'Camera access was denied. Enter the code below or enable camera access in your browser.' :
        'The camera could not start. Check that it is available, or enter the code below.')
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void verify(String(new FormData(event.currentTarget).get('code')).trim())
  }

  return <Modal title="Scan collection point QR code" close={close}>
    <div className="modal-body portal-stack">
      <p>Point your camera at the QR code on the collection point, or enter the code printed beside it.</p>
      <div className="portal-actions">
        {camera === 'off' ? <button type="button" className="button button-secondary" disabled={checking}
          onClick={() => void startCamera()}><Camera size={17} />Open camera</button> :
          <button type="button" className="button button-secondary" onClick={stopCamera}>{camera === 'starting' ? 'Cancel camera request' : 'Stop camera'}</button>}
      </div>
      <video ref={video} className="qr-video" hidden={camera !== 'on'} muted playsInline aria-label="QR camera preview" />
      {error && <ErrorNotice message={error} />}
      <form onSubmit={submit} className="form-stack">
        <label>Collection point code<input required name="code" maxLength={80} placeholder="CIVORA-CP-123"
          autoComplete="off" autoCapitalize="characters" disabled={checking} /></label>
        <button type="submit" className="button button-primary" disabled={checking}>{checking ? 'Verifying…' : 'Verify code'}</button>
      </form>
      {point && <div className="notice portal-success" role="status">
        <div><strong>Collection point verified</strong><p>{point.name} · {point.address}</p>
          <Link className="button button-quiet" to={`/citizen/points/${point.id}`} onClick={close}>View collection point</Link></div>
      </div>}
    </div>
  </Modal>
}
