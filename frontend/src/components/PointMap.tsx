import L from 'leaflet'
import { useEffect, useRef, useState } from 'react'
import type { Coordinates } from '../hooks/useLocationPermission'
import 'leaflet/dist/leaflet.css'

export type MapPoint = { id: number; name: string; latitude: number | null; longitude: number | null }

const tileUrl = import.meta.env.VITE_MAP_TILE_URL?.trim() || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const attribution = import.meta.env.VITE_MAP_ATTRIBUTION?.trim() ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const pointIcon = L.divIcon({ className: 'civora-map-pin', iconSize: [19, 19], iconAnchor: [9, 9] })
const locationIcon = L.divIcon({ className: 'civora-location-pin', iconSize: [16, 16], iconAnchor: [8, 8] })

function MapCanvas({ points, location, onSelect }: {
  points: MapPoint[]; location?: Coordinates; onSelect?: (id: number) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map>(null)
  const [tileError, setTileError] = useState(false)

  useEffect(() => {
    if (!container.current) return
    const instance = L.map(container.current, { scrollWheelZoom: false })
    map.current = instance
    L.tileLayer(tileUrl, { attribution, maxZoom: 19 }).on('tileerror', () => setTileError(true))
      .on('tileload', () => setTileError(false)).addTo(instance)
    instance.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>')
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }))
    observer.observe(container.current)
    return () => { observer.disconnect(); instance.remove(); map.current = null }
  }, [])

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const layers = L.featureGroup().addTo(instance)
    const markers: L.LatLng[] = []
    for (const point of points) {
      if (point.latitude === null || point.longitude === null) continue
      const label = document.createElement('span')
      label.textContent = point.name
      const marker = L.marker([point.latitude, point.longitude], {
        icon: pointIcon, title: point.name, alt: point.name,
      }).bindTooltip(label).addTo(layers)
      marker.getElement()?.setAttribute('aria-label', point.name)
      if (onSelect) marker.on('click', () => onSelect(point.id))
      markers.push(marker.getLatLng())
    }
    if (location) {
      const marker = L.marker([location.latitude, location.longitude], {
        icon: locationIcon, title: 'Your location', alt: 'Your location', interactive: false,
      }).addTo(layers)
      markers.push(marker.getLatLng())
    }
    if (markers.length) {
      instance.fitBounds(L.latLngBounds(markers), { padding: [28, 28], maxZoom: 15, animate: false })
    }
    return () => { layers.remove() }
  }, [points, location, onSelect])

  return <>
    <div className="point-map" ref={container} role="region" aria-label="Collection point map" />
    {tileError && <p className="portal-note" role="status">The base map is unavailable. Collection-point markers and addresses are still available.</p>}
  </>
}

export function PointMap(props: Parameters<typeof MapCanvas>[0]) {
  if (!props.points.some((point) => point.latitude !== null && point.longitude !== null)) {
    return <div className="map-empty">No mapped collection points to display. Check the list for available addresses.</div>
  }
  return <MapCanvas {...props} />
}

export function navigationUrl(point: MapPoint, location?: Coordinates) {
  if (point.latitude === null || point.longitude === null) return undefined
  const params = new URLSearchParams({ api: '1', destination: `${point.latitude},${point.longitude}` })
  if (location) params.set('origin', `${location.latitude},${location.longitude}`)
  return `https://www.google.com/maps/dir/?${params}`
}
