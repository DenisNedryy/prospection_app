import { useEffect, useState } from 'react'
import { Link } from 'react-router'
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

export default function Campagnes() {
  const [departement, setDepartement] = useState('')
  const [objet, setObjet] = useState('')
  const [message, setMessage] = useState('')

  return (
    <>
      <h1>Campagnes</h1>

      <label>
        Département{' '}
        <select
          value={departement}
          onChange={(event) => setDepartement(event.target.value)}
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
          <input value={objet} onChange={(event) => setObjet(event.target.value)} />
        </label>
      </div>

      <div>
        <label>
          Message{' '}
          <textarea
            rows={8}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>
      </div>

      <p>
        Tu peux utiliser <code>{'{{entreprise}}'}</code> et{' '}
        <code>{'{{commune}}'}</code> dans l’objet et le message.
      </p>

      {departement && (
        <Destinataires
          key={departement}
          departement={departement}
          objet={objet}
          message={message}
        />
      )}
    </>
  )
}

function Destinataires({ departement, objet, message }) {
  const [page, setPage] = useState(1)
  const [selection, setSelection] = useState([])
  const [emailApercu, setEmailApercu] = useState('')

  function basculerContact(contact) {
    const email = contact.email_professionnel.trim().toLowerCase()

    setSelection((courante) => {
      if (courante.some((ligne) => ligne.email === email)) {
        return courante.filter((ligne) => ligne.email !== email)
      }

      return [...courante, { ...contact, email }]
    })
  }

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