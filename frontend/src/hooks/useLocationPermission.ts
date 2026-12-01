import { useCallback, useEffect, useRef, useState } from 'react'

export type Coordinates = { latitude: number; longitude: number }
type LocationState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; coordinates: Coordinates }
  | { status: 'error'; message: string }

export function useLocationPermission(automatic = false) {
  const [location, setLocation] = useState<LocationState>({ status: 'idle' })
  const requestId = useRef(0)
  const requestLocation = useCallback(() => {
    const id = ++requestId.current
    if (!navigator.geolocation || !window.isSecureContext) {
      setLocation({ status: 'error', message: 'Location requires a supported browser over HTTPS.' })
      return
    }
    setLocation({ status: 'loading' })
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (requestId.current === id) setLocation({ status: 'ready', coordinates: { latitude: coords.latitude, longitude: coords.longitude } })
    }, (error) => {
      if (requestId.current !== id) return
      setLocation({
        status: 'error',
        message: error.code === 1 ? 'Location access is off. Enable it in your browser to see your position.' :
          'Your location could not be found. Try again when you have a stronger connection.',
      })
    }, { timeout: 10000, maximumAge: 60000 })
  }, [])

  useEffect(() => {
    if (automatic) requestLocation()
    return () => { requestId.current += 1 }
  }, [automatic, requestLocation])

  return { location, requestLocation }
}
