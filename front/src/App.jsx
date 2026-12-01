import { NavLink, Route, Routes } from 'react-router'
import Connexion from './pages/Connexion.jsx'
import Carte from './pages/Carte.jsx'
import Prospection from './pages/Prospection.jsx'
import Campagnes from './pages/Campagnes.jsx'

export default function App() {
  return (
    <>
      <nav aria-label="Navigation principale">
        <ul>
          <li><NavLink to="/" end>Carte</NavLink></li>
          <li><NavLink to="/prospection">Prospection</NavLink></li>
          <li><NavLink to="/campagnes">Campagnes</NavLink></li>
          <li><NavLink to="/connexion">Connexion</NavLink></li>
        </ul>
      </nav>

      <main>
        <Routes>
          <Route path="/" element={<Carte />} />
          <Route path="/prospection" element={<Prospection />} />
          <Route path="/campagnes" element={<Campagnes />} />
          <Route path="/connexion" element={<Connexion />} />
        </Routes>
      </main>
    </>
  )
}