import { useEffect, useState } from 'react'
import { Link } from 'react-router'

const statuts = {
  en_cours: 'En cours',
  accepte: 'Accepté par le SMTP',
  incertain: 'Incertain',
}

const formatDate = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

export default function HistoriqueEnvois() {
  const [envois, setEnvois] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function chargerHistorique() {
      try {
        const reponse = await fetch('/api/campagnes/historique', {
          signal: controller.signal,
        })

        if (reponse.status === 401 || reponse.status === 403) {
          throw new Error('connexion')
        }

        if (!reponse.ok) throw new Error('chargement')

        const donnees = await reponse.json()
        if (!controller.signal.aborted) setEnvois(donnees.envois)
      } catch (error) {
        if (!controller.signal.aborted) setErreur(error.message)
      }
    }

    chargerHistorique()
    return () => controller.abort()
  }, [])

  return (
    <section aria-labelledby="titre-historique-envois">
      <h2 id="titre-historique-envois">Historique des envois</h2>

      {erreur === 'connexion' && (
        <p><Link to="/connexion">Connecte-toi</Link> pour consulter tes envois.</p>
      )}
      {erreur && erreur !== 'connexion' && (
        <p role="alert">Impossible de charger l’historique.</p>
      )}
      {!erreur && envois === null && <p role="status">Chargement de l’historique…</p>}
      {envois?.length === 0 && <p>Aucun envoi individuel enregistré.</p>}

      {envois?.length > 0 && (
        <table>
          <caption>Les 50 derniers envois au maximum</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Destinataire</th>
              <th scope="col">Objet</th>
              <th scope="col">Statut</th>
            </tr>
          </thead>
          <tbody>
            {envois.map(({ cle, cree_le, destinataire, objet, statut }) => (
              <tr key={cle}>
                <td>{formatDate.format(new Date(cree_le))}</td>
                <td>{destinataire}</td>
                <td>{objet}</td>
                <td>{statuts[statut]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
