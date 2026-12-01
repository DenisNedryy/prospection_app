import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { geoPath, geoTransform } from 'd3-geo'
import contours from '../data/contours-departements.json'
import ImportCsv from './ImportCsv.jsx'

const departements = contours.features.filter(
  ({ properties }) => String(properties.code).length === 2,
)

const echelleLongitude = Math.cos((46.5 * Math.PI) / 180)

const projection = geoTransform({
  point(longitude, latitude) {
    this.stream.point(longitude * echelleLongitude, -latitude)
  },
})

const tracer = geoPath(projection).digits(5)

const [[xMin, yMin], [xMax, yMax]] = tracer.bounds({
  type: 'FeatureCollection',
  features: departements,
})

const marge = 0.3
const viewBox = [
  xMin - marge,
  yMin - marge,
  xMax - xMin + 2 * marge,
  yMax - yMin + 2 * marge,
].join(' ')

const formes = departements.map((departement) => ({
  ...departement.properties,
  trace: tracer(departement),
}))

export default function Carte() {
  const [infobulle, setInfobulle] = useState(null)
  const [selection, setSelection] = useState(null)
  const [stats, setStats] = useState(null)
  const [erreurStats, setErreurStats] = useState(false)
  const [versionStats, setVersionStats] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function chargerStats() {
      try {
        const reponse = await fetch('/api/departements/stats', {
          signal: controller.signal,
        })

        if (!reponse.ok) {
          throw new Error(`Erreur HTTP ${reponse.status}`)
        }

        const lignes = await reponse.json()
        const statsParDepartement = new Map(
          lignes.map((ligne) => [String(ligne.departement), ligne]),
        )

        if (!controller.signal.aborted) {
          setStats(statsParDepartement)
          setErreurStats(false)
        }
      } catch {
        if (!controller.signal.aborted) {
          setErreurStats(true)
        }
      }
    }

    chargerStats()

    return () => controller.abort()
  }, [versionStats])

  function actualiserStats() {
    setErreurStats(false)
    setStats(null)
    setVersionStats((version) => version + 1)
  }

  function libelleStats(code) {
    if (erreurStats) return 'Statistiques indisponibles'
    if (stats === null) return 'Chargement des statistiques…'

    const ligne = stats.get(String(code))
    const total = Number(ligne?.total_importes ?? 0)
    const traites = Number(ligne?.total_traites ?? 0)

    if (total === 0) return 'Aucun établissement importé'
    if (total === 1) return `${traites} sur 1 établissement traité`

    return `${traites} sur ${total} établissements traités`
  }

  function afficherInfobulle(departement, x, y) {
    setInfobulle({ departement, x, y })
  }

  return (
    <>
      <h1>Carte des départements</h1>
      <ImportCsv onImporte={actualiserStats} />

      <div className="carte">
        <svg
          viewBox={viewBox}
          aria-label="Départements de France métropolitaine"
        >
          {formes.map((departement) => (
            <path
              key={departement.code}
              d={departement.trace}
              className="carte__departement"
              vectorEffect="non-scaling-stroke"
              fillRule="evenodd"
              role="button"
              tabIndex={0}
              aria-label={`${departement.nom} (${departement.code})`}
              aria-pressed={selection?.code === departement.code}
              onPointerMove={(event) => {
                if (event.pointerType === 'touch') return

                afficherInfobulle(
                  departement,
                  event.clientX,
                  event.clientY,
                )
              }}
              onPointerLeave={() => setInfobulle(null)}
              onFocus={(event) => {
                if (!event.currentTarget.matches(':focus-visible')) return

                const { right, top, height } =
                  event.currentTarget.getBoundingClientRect()

                afficherInfobulle(departement, right, top + height / 2)
              }}
              onBlur={() => setInfobulle(null)}
              onClick={() => setSelection(departement)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setInfobulle(null)
                }

                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  setSelection(departement)
                }
              }}
            />
          ))}
        </svg>

        <aside className="carte__selection" aria-label="Détail du département">
          <h2 aria-live="polite">
            {selection
              ? `${selection.nom} (${selection.code})`
              : 'Département'}
          </h2>

          {selection ? (
            <>
              <p className="carte__statut" aria-live="polite">
                {libelleStats(selection.code)}
              </p>

              <Link to={`/prospection?departement=${selection.code}`}>
                Voir les établissements
              </Link>

              <h3>Étapes de prospection</h3>
              <ol>
                <li>Importer les établissements (SIRET)</li>
                <li>Rechercher les contacts</li>
                <li>Vérifier les adresses e-mail</li>
                <li>Préparer la campagne</li>
              </ol>
            </>
          ) : (
            <p>Sélectionne un département pour afficher son détail.</p>
          )}
        </aside>
      </div>

      {infobulle &&
        createPortal(
          <div
            className="carte__info"
            aria-hidden="true"
            style={{
              left: infobulle.x + 12,
              top: infobulle.y + 12,
            }}
          >
            <strong>
              {infobulle.departement.nom} ({infobulle.departement.code})
            </strong>
            <div>{libelleStats(infobulle.departement.code)}</div>
          </div>,
          document.body,
        )}
    </>
  )
}