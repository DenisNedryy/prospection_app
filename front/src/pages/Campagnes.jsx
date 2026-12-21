import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import HistoriqueEnvois from './HistoriqueEnvois.jsx'
import departements from '../data/departements.json'

const choixDepartements = Object.entries(departements)
  .sort(([codeA], [codeB]) => codeA.localeCompare(codeB))

function personnaliser(texte, contact) {
  const valeurs = {
    entreprise: contact.nom || 'votre entreprise',
    commune: contact.commune || '',
  }

  return texte.replace(
    /\{\{\s*(entreprise|commune)\s*\}\}/g,
    (_, champ) => valeurs[champ],
  )
}

const cleBrouillon = 'prospection.campagnes.brouillon.v1'

function lireBrouillon() {
  const vide = { departement: '', objet: '', message: '', selection: [] }

  try {
    const brouillon = JSON.parse(localStorage.getItem(cleBrouillon))
    if (!brouillon || typeof brouillon.objet !== 'string' ||
        typeof brouillon.message !== 'string' ||
        (brouillon.departement !== '' && !Object.hasOwn(departements, brouillon.departement)) ||
        !Array.isArray(brouillon.selection)) {
      return vide
    }

    return brouillon
  } catch {
    return vide
  }
}

export default function Campagnes() {
  const { key, state } = useLocation()
  const contact = state?.contactAPreparer
  const adresse = contact?.email_professionnel?.trim()

  if (adresse && /^\d{14}$/.test(contact.siret) &&
      Object.hasOwn(departements, contact.departement)) {
    const brouillon = {
      departement: contact.departement,
      objet: '',
      message: '',
      selection: [{
        siret: contact.siret,
        nom: contact.nom,
        commune: contact.commune,
        email_professionnel: adresse,
        email: adresse.toLowerCase(),
      }],
    }

    return <EditeurCampagne key={key} brouillonInitial={brouillon} />
  }

  return <EditeurCampagne key="brouillon" />
}

function EditeurCampagne({ brouillonInitial }) {
  const [versionHistorique, setVersionHistorique] = useState(0)
  const [brouillon, setBrouillon] = useState(() => brouillonInitial ?? lireBrouillon())
  const [retour, setRetour] = useState(null)
  const { departement, objet, message, selection } = brouillon

  function modifier(champs) {
    setRetour(null)
    setBrouillon((courant) => ({ ...courant, ...champs }))
  }

  function enregistrer() {
    try {
      localStorage.setItem(cleBrouillon, JSON.stringify(brouillon))
      setRetour({ texte: 'Brouillon enregistré.', erreur: false })
    } catch {
      setRetour({ texte: 'Impossible d’enregistrer le brouillon dans ce navigateur.', erreur: true })
    }
  }

  function basculerContact(contact) {
    const email = contact.email_professionnel.trim().toLowerCase()
    setRetour(null)
    setBrouillon((courant) => {
      const selection = courant.selection.some((ligne) => ligne.email === email)
        ? courant.selection.filter((ligne) => ligne.email !== email)
        : [...courant.selection, {
            siret: contact.siret,
            nom: contact.nom,
            commune: contact.commune,
            email_professionnel: contact.email_professionnel,
            email,
          }]

      return { ...courant, selection }
    })
  }

  return (
    <>
      <h1>Campagnes</h1>

      <label>
        Département{' '}
        <select
          value={departement}
          onChange={(event) => modifier({ departement: event.target.value, selection: [] })}
        >
          <option value="">Choisir un département</option>
          {choixDepartements.map(([code, nom]) => (
            <option key={code} value={code}>{code} — {nom}</option>
          ))}
        </select>
      </label>

      <div>
        <label>
          Objet{' '}
          <input value={objet} onChange={(event) => modifier({ objet: event.target.value })} />
        </label>
      </div>

      <div>
        <label>
          Message{' '}
          <textarea
            rows={8}
            value={message}
            onChange={(event) => modifier({ message: event.target.value })}
          />
        </label>
      </div>

      <p>
        Tu peux utiliser <code>{'{{entreprise}}'}</code> et{' '}
        <code>{'{{commune}}'}</code> dans l’objet et le message.
      </p>

      <button type="button" onClick={enregistrer}>Enregistrer le brouillon</button>
      {retour && <p role={retour.erreur ? 'alert' : 'status'}>{retour.texte}</p>}

      {departement && (
        <Destinataires
          key={departement}
          departement={departement}
          objet={objet}
          message={message}
          selection={selection}
          basculerContact={basculerContact}
          actualiserHistorique={() => setVersionHistorique((version) => version + 1)}
        />
      )}

      <HistoriqueEnvois key={versionHistorique} />
    </>
  )
}

function Destinataires({ departement, objet, message, selection, basculerContact, actualiserHistorique }) {
  const [page, setPage] = useState(1)
  const [emailApercu, setEmailApercu] = useState('')

  const apercu = selection.find(({ email }) => email === emailApercu) ?? selection[0]

  return (
    <>
      <h2>Destinataires</h2>
      <p aria-live="polite">{selection.length} adresse(s) sélectionnée(s)</p>

      <PageContacts
        key={page}
        departement={departement}
        page={page}
        setPage={setPage}
        selection={selection}
        basculerContact={basculerContact}
      />

      {apercu && (
        <section aria-labelledby="titre-apercu">
          <h2 id="titre-apercu">Aperçu du message</h2>
          <label>
            Destinataire{' '}
            <select
              value={apercu.email}
              onChange={(event) => setEmailApercu(event.target.value)}
            >
              {selection.map((contact) => (
                <option key={contact.email} value={contact.email}>
                  {contact.nom
                    ? `${contact.nom} — ${contact.email_professionnel}`
                    : contact.email_professionnel}
                </option>
              ))}
            </select>
          </label>
          <p><strong>Objet</strong> {personnaliser(objet, apercu)}</p>
          <p style={{ whiteSpace: 'pre-wrap' }}>{personnaliser(message, apercu)}</p>
          <EnvoiIndividuel
            key={apercu.siret}
            contact={apercu}
            actualiserHistorique={actualiserHistorique}
            objet={personnaliser(objet, apercu)}
            message={personnaliser(message, apercu)}
          />
          <EnvoiTest
            objet={personnaliser(objet, apercu)}
            message={personnaliser(message, apercu)}
          />
        </section>
      )}
    </>
  )
}

function PageContacts({ departement, page, setPage, selection, basculerContact }) {
  const [resultat, setResultat] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function chargerContacts() {
      try {
        const params = new URLSearchParams({ departement, page })
        const reponse = await fetch(`/api/etablissements?${params}`, {
          signal: controller.signal,
        })

        if (!reponse.ok) {
          throw new Error([401, 403].includes(reponse.status) ? 'connexion' : 'chargement')
        }

        const donnees = await reponse.json()
        if (!controller.signal.aborted) setResultat(donnees)
      } catch (error) {
        if (!controller.signal.aborted) setErreur(error.message)
      }
    }

    chargerContacts()
    return () => controller.abort()
  }, [departement, page])

  if (erreur === 'connexion') {
    return <p><Link to="/connexion">Connecte-toi</Link> pour accéder aux contacts.</p>
  }

  if (erreur) return <p role="alert">Impossible de charger les contacts.</p>
  if (!resultat) return <p role="status">Chargement des contacts…</p>

  const contacts = resultat.etablissements.filter(
    (contact) => contact.email_professionnel?.trim(),
  )

  return (
    <>
      {contacts.length === 0 ? (
        <p>Aucun e-mail renseigné parmi les établissements de cette page.</p>
      ) : (
        <ul>
          {contacts.map((contact) => {
            const email = contact.email_professionnel.trim().toLowerCase()
            const choisi = selection.find((ligne) => ligne.email === email)
            const doublon = Boolean(choisi && choisi.siret !== contact.siret)

            return (
              <li key={contact.siret}>
                <label>
                  <input
                    type="checkbox"
                    checked={choisi?.siret === contact.siret}
                    disabled={doublon}
                    onChange={() => basculerContact(contact)}
                  />
                  {' '}{contact.nom || contact.siret} — {contact.email_professionnel}
                  {doublon && ' (adresse déjà sélectionnée)'}
                </label>
              </li>
            )
          })}
        </ul>
      )}

      {(page > 1 || resultat.pageSuivante) && (
        <nav aria-label="Pagination des contacts">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Page précédente
          </button>
          {' '}Page {page}{' '}
          <button
            type="button"
            disabled={!resultat.pageSuivante}
            onClick={() => setPage(page + 1)}
          >
            Page suivante
          </button>
        </nav>
      )}
    </>
  )
}

function EnvoiTest({ objet, message }) {
  const [enCours, setEnCours] = useState(false)
  const [retour, setRetour] = useState(null)

  async function envoyerTest() {
    setEnCours(true)
    setRetour(null)

    try {
      const reponse = await fetch('/api/campagnes/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ objet, message }),
      })
      const resultat = await reponse.json().catch(() => null)

      if (reponse.status === 401 || reponse.status === 403) {
        throw new Error('Reconnecte-toi pour envoyer le test.')
      }

      if (!reponse.ok || !resultat?.message) {
        throw new Error(resultat?.message ?? 'Impossible d’envoyer le test.')
      }

      setRetour({ texte: resultat.message, erreur: false })
    } catch (error) {
      setRetour({ texte: error.message, erreur: true })
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={envoyerTest}
        disabled={enCours || !objet.trim() || !message.trim()}
      >
        {enCours ? 'Envoi en cours…' : 'Envoyer un test'}
      </button>
      {retour && <p role={retour.erreur ? 'alert' : 'status'}>{retour.texte}</p>}
    </div>
  )
}


function EnvoiIndividuel({ contact, objet, message, actualiserHistorique }) {
  const [enCours, setEnCours] = useState(false)
  const [retour, setRetour] = useState(null)

  async function envoyer() {
    const adresse = contact.email_professionnel
    if (!window.confirm(`Envoyer « ${objet} » à ${adresse} ?`)) return

    setEnCours(true)
    setRetour(null)

    try {
      const reponse = await fetch('/api/campagnes/envoi-individuel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siret: contact.siret, adresseConfirmee: adresse, objet, message }),
      })
      const resultat = await reponse.json().catch(() => null)

      if (reponse.status === 401 || reponse.status === 403) {
        throw new Error('Reconnecte-toi pour envoyer le message.')
      }

      if (!reponse.ok || !resultat?.message) {
        throw new Error(resultat?.message ?? 'Impossible de confirmer le résultat de l’envoi.')
      }

      setRetour({ texte: resultat.message, erreur: false })
    } catch (error) {
      setRetour({ texte: error.message, erreur: true })
    } finally {
      setEnCours(false)
      actualiserHistorique()
    }
  }

  return (
    <div>
      <button type="button" onClick={envoyer} disabled={enCours || !objet.trim() || !message.trim()}>
        {enCours ? 'Envoi en cours…' : 'Envoyer à ce destinataire'}
      </button>
      {retour && <p role={retour.erreur ? 'alert' : 'status'}>{retour.texte}</p>}
    </div>
  )
}
