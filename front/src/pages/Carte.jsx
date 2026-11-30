import { GeoJSON, MapContainer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import departements from '../data/departements.json'

const styleDepartement = {
  color: '#d0d7de',
  weight: 1,
  fillColor: '#ddf4ff',
  fillOpacity: 0.85,
}

export default function Carte() {
  return (
    <>
      <h1>Carte des départements</h1>

      <MapContainer
        center={[46.6, 2.5]}
        zoom={5}
        style={{ height: 'min(65vh, 600px)', width: '100%' }}
      >
        <GeoJSON data={departements} style={styleDepartement} />
      </MapContainer>
    </>
  )
}