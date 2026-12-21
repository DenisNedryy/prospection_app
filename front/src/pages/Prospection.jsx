import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import libellesNaf from '../data/naf-rev2.json'
import departements from '../data/departements.json'
import FicheContact from './FicheContact.jsx'

const formatDateEnvoi = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

const statutsEnvoi = {
  en_cours: 'En cours',
  accepte: 'Accepté par le SMTP',
  incertain: 'Incertain',
}

const reponsesProspect = {
  sans_reponse: 'Sans réponse',
  interesse: 'Intéressé',
  refuse: 'Refusé',
}

function ListeEtablissements({ departement, page, statut, codeApe, tranche, filtreContact, filtreEmail, filtreRelance, filtreReponse }) {
  const [version, setVersion] = useState(0)
  const [siretContact, setSiretContact] = useState(null)
  const [resultat, setResultat] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [enCours, setEnCours] = useState(null)
  const [erreurTraitement, setErreurTraitement] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function charger() {
      try {
        const params = new URLSearchParams({ departement, page, statut, contact: filtreContact, email: filtreEmail, relance: filtreRelance, reponse: filtreReponse })
        if (codeApe) params.set('code_ape', codeApe)
        if (tranche) params.set('tranche_effectifs', tranche)

        const reponse = await fetch(`/api/etablissements?${params}`, {
          signal: controller.signal,
        })

        if (reponse.status === 401 || reponse.status === 403) {
          setErreur('connexion')
          return
        }

        if (!reponse.ok) throw new Error()

        const donnees = await reponse.json()
        if (!controller.signal.aborted) setResultat(donnees)
      } catch {
        if (!controller.signal.aborted) setErreur('chargement')
      }
    }

    charger()
    return () => controller.abort()
  }, [departement, page, statut, codeApe, tranche, filtreContact, filtreEmail, filtreRelance, filtreReponse, version])

  async function marquerTraite(siret) {
    setEnCours(siret)
    setErreurTraitement('')

    try {
      const reponse = await fetch(`/api/etablissements/${siret}/traitement`, {
        method: 'PATCH',
      })

      if (reponse.status === 401 || reponse.status === 403) {
        setErreur('connexion')
        return
      }

      if (!reponse.ok) throw new Error()

      if (statut === 'a-traiter') {
        setResultat(null)
        setVersion((courante) => courante + 1)
        return
      }

      setResultat((courant) => ({
        ...courant,
        etablissements: courant.etablissements.map((ligne) =>
          ligne.siret === siret ? { ...ligne, traite: true } : ligne,
        ),
      }))
    } catch {
      setErreurTraitement('Impossible de marquer cet établissement comme traité.')
    } finally {
      setEnCours(null)
    }
  }

  function lienPage(numero) {
    const params = new URLSearchParams({ departement, page: numero, statut, contact: filtreContact, email: filtreEmail, relance: filtreRelance, reponse: filtreReponse })
    if (codeApe) params.set('code_ape', codeApe)
    if (tranche) params.set('tranche_effectifs', tranche)
    return `/prospection?${params}`
  }

  if (erreur === 'connexion') {
    return <p><Link to="/connexion">Connecte-toi</Link> pour consulter la liste.</p>
  }

  if (erreur) return <p role="alert">Impossible de charger les établissements.</p>
  if (!resultat) return <p role="status">Chargement des établissements…</p>

  const contact = resultat.etablissements.find(({ siret }) => siret === siretContact)

  return (
    <>
      {erreurTraitement && <p role="alert">{erreurTraitement}</p>}

      {resultat.etablissements.length === 0 ? (
        <p>{page === 1 ? 'Aucun établissement pour ce filtre.' : 'Cette page est vide.'}</p>
      ) : (
        <table aria-label="Établissements importés">
          <thead>
            <tr>
              <th scope="col">SIRET</th>
              <th scope="col">Entreprise</th>
              <th scope="col">Commune</th>
              <th scope="col">Statut</th>
              <th scope="col">Dernier envoi</th>
              <th scope="col">Relance prévue</th>
              <th scope="col">Réponse du prospect</th>
              <th scope="col">Contact</th>
            </tr>
          </thead>
          <tbody>
            {resultat.etablissements.map(({
              siret, nom, commune, traite, dernier_envoi_le, dernier_envoi_statut, date_relance, statut_reponse,
            }) => (
              <tr key={siret}>
                <td>{siret}</td>
                <td>{nom || '—'}</td>
                <td>{commune || '—'}</td>
                <td>
                  {traite ? 'Traité' : (
                    <button
                      type="button"
                      disabled={enCours !== null}
                      onClick={() => marquerTraite(siret)}
                    >
                      {enCours === siret ? 'Enregistrement…' : 'Marquer comme traité'}
                    </button>
                  )}
                </td>
                <td>
                  {dernier_envoi_le ? (
                    <>
                      <time dateTime={dernier_envoi_le}>
                        {formatDateEnvoi.format(new Date(dernier_envoi_le))}
                      </time>
                      <br />
                      {statutsEnvoi[dernier_envoi_statut]}
                    </>
                  ) : 'Aucun envoi'}
                </td>
                <td>
                  {date_relance ? (
                    <time dateTime={date_relance}>{date_relance.split('-').reverse().join('/')}</time>
                  ) : '—'}
                </td>
                <td>{reponsesProspect[statut_reponse] ?? '—'}</td>
                <td>
                  <button type="button" onClick={() => setSiretContact(siret)}>
                    Fiche contact
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {contact && (
        <FicheContact
          key={contact.siret}
          etablissement={contact}
          departement={departement}
          onFermer={() => {
            setSiretContact(null)
            const adresse = contact.email_professionnel?.trim()
            if (
              filtreRelance === 'a-relancer' ||
              (filtreReponse !== 'tous' && contact.statut_reponse !== filtreReponse) ||
              (filtreEmail === 'sans-email' && adresse) ||
              (filtreEmail === 'verifie' && (!adresse || contact.statut_email !== 'verifie'))
            ) {
              setResultat(null)
              setVersion((courante) => courante + 1)
            }
          }}
          onEnregistre={(champs) => {
            setResultat((courant) => courant && ({
              ...courant,
              etablissements: courant.etablissements.map((ligne) =>
                ligne.siret === contact.siret ? { ...ligne, ...champs } : ligne,
              ),
            }))
          }}
        />
      )}

      {(page > 1 || resultat.pageSuivante) && (
        <nav aria-label="Pagination des établissements">
          {page > 1 && <Link to={lienPage(page - 1)}>Page précédente</Link>}
          {' · Page '}{page}{' · '}
          {resultat.pageSuivante && <Link to={lienPage(page + 1)}>Page suivante</Link>}
        </nav>
      )}
    </>
  )
}

export default function Prospection() {
  const [params, setParams] = useSearchParams()
  const departement = params.get('departement') ?? ''
  const codeApe = params.get('code_ape') ?? ''
  const tranche = params.get('tranche_effectifs') ?? ''
  const statutDemande = params.get('statut')
  const statut = ['a-traiter', 'traites'].includes(statutDemande)
    ? statutDemande
    : 'tous'
  const contactDemande = params.get('contact')
  const filtreContact = ['contactes', 'sans-envoi-accepte'].includes(contactDemande)
    ? contactDemande
    : 'tous'
  const emailDemande = params.get('email')
  const filtreEmail = ['sans-email', 'verifie'].includes(emailDemande) ? emailDemande : 'tous'
  const filtreRelance = params.get('relance') === 'a-relancer' ? 'a-relancer' : 'tous'
  const reponseDemandee = params.get('reponse')
  const filtreReponse = Object.hasOwn(reponsesProspect, reponseDemandee) ? reponseDemandee : 'tous'
  const pageDemandee = Number(params.get('page') ?? 1)
  const page = Number.isSafeInteger(pageDemandee) && pageDemandee > 0
    ? pageDemandee
    : 1
  const codeValide = Object.hasOwn(departements, departement)

  function changerFiltre(nom, valeur) {
    const nouveauxParams = new URLSearchParams(params)
    nouveauxParams.delete('page')
    if (valeur) nouveauxParams.set(nom, valeur)
    else nouveauxParams.delete(nom)
    setParams(nouveauxParams)
  }

  return (
    <>
      <h1>Prospection</h1>

      <label>
        Département{' '}
        <select
          value={codeValide ? departement : ''}
          onChange={(event) => {
            changerFiltre('departement', event.target.value)
          }}
        >
          <option value="">Choisir un département</option>
          {Object.entries(departements)
            .sort(([codeA], [codeB]) => codeA.localeCompare(codeB))
            .map(([code, nom]) => (
              <option key={code} value={code}>{code} — {nom}</option>
            ))}
        </select>
      </label>

      <label>
        Statut{' '}
        <select
          value={statut}
          disabled={!codeValide}
          onChange={(event) => {
            changerFiltre('statut', event.target.value)
          }}
        >
          <option value="tous">Tous</option>
          <option value="a-traiter">À traiter</option>
          <option value="traites">Traités</option>
        </select>
      </label>

      <label>
        Déjà contacté{' '}
        <select
          value={filtreContact}
          disabled={!codeValide}
          onChange={(event) => {
            const valeur = event.target.value
            changerFiltre('contact', valeur === 'tous' ? '' : valeur)
          }}
        >
          <option value="tous">Tous</option>
          <option value="contactes">Avec un envoi accepté</option>
          <option value="sans-envoi-accepte">Sans envoi accepté</option>
        </select>
      </label>

      <label>
        E-mail{' '}
        <select
          value={filtreEmail}
          disabled={!codeValide}
          onChange={(event) => {
            changerFiltre('email', event.target.value === 'tous' ? '' : event.target.value)
          }}
        >
          <option value="tous">Tous</option>
          <option value="sans-email">Sans e-mail</option>
          <option value="verifie">E-mail vérifié</option>
        </select>
      </label>

      <label>
        Relance{' '}
        <select
          value={filtreRelance}
          disabled={!codeValide}
          onChange={(event) => {
            changerFiltre('relance', event.target.value === 'tous' ? '' : event.target.value)
          }}
        >
          <option value="tous">Toutes</option>
          <option value="a-relancer">À relancer</option>
        </select>
      </label>

      <label>
        Réponse du prospect{' '}
        <select
          value={filtreReponse}
          disabled={!codeValide}
          onChange={(event) => {
            changerFiltre('reponse', event.target.value === 'tous' ? '' : event.target.value)
          }}
        >
          <option value="tous">Tous</option>
          <option value="sans_reponse">Sans réponse</option>
          <option value="interesse">Intéressés</option>
          <option value="refuse">Refusés</option>
        </select>
      </label>

      {(codeApe || tranche) && (
        <div>
          {codeApe && <p>Activité appliquée : {libellesNaf[codeApe] ?? codeApe} ({codeApe})</p>}
          {tranche && <p>Tranche d’effectifs appliquée : {tranche}</p>}
          <button type="button" onClick={() => {
            const nouveauxParams = new URLSearchParams(params)
            nouveauxParams.delete('code_ape')
            nouveauxParams.delete('tranche_effectifs')
            nouveauxParams.delete('page')
            setParams(nouveauxParams)
          }}>
            Effacer les critères de la carte
          </button>
        </div>
      )}

      {codeValide && (
        <ListeEtablissements
          key={`${departement}:${page}:${statut}:${codeApe}:${tranche}:${filtreContact}:${filtreEmail}:${filtreRelance}:${filtreReponse}`}
          departement={departement}
          page={page}
          statut={statut}
          codeApe={codeApe}
          tranche={tranche}
          filtreContact={filtreContact}
          filtreEmail={filtreEmail}
          filtreRelance={filtreRelance}
          filtreReponse={filtreReponse}
        />
      )}
    </>
  )
}
