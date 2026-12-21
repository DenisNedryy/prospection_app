import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import HistoriqueEnvois from './HistoriqueEnvois.jsx'
import departements from '../data/departements.json'

const choixDepartements = Object.entries(departements)
  .sort(([codeA], [codeB]) => codeA.localeCompare(codeB))

const libellesStatutEmail = {
  a_verifier: 'À vérifier',
  verifie: 'Vérifiée',
  invalide: 'Invalide',
}

function libelleStatutEmail(statut) {
  return libellesStatutEmail[statut] ?? libellesStatutEmail.a_verifier
}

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
        statut_email: contact.statut_email,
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
            statut_email: contact.statut_email,
            ne_plus_contacter: contact.ne_plus_contacter,
            email,
          }]

      return { ...courant, selection }
    })
  }

  const actualiserStatuts = useCallback((contacts) => {
    const parSiret = new Map(contacts.map((contact) => [contact.siret, contact]))

    setBrouillon((courant) => {
      let changement = false
      const selection = courant.selection.map((contact) => {
        const actuel = parSiret.get(contact.siret)
        if (!actuel || actuel.email_professionnel?.trim().toLowerCase() !== contact.email ||
            (actuel.statut_email === contact.statut_email &&
              actuel.ne_plus_contacter === contact.ne_plus_contacter)) return contact

        changement = true
        return {
          ...contact,
          statut_email: actuel.statut_email,
          ne_plus_contacter: actuel.ne_plus_contacter,
        }
      })

      return changement ? { ...courant, selection } : courant
    })
  }, [])

  function actualiserHistorique() {
    setVersionHistorique((version) => version + 1)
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
          actualiserStatuts={actualiserStatuts}
          actualiserHistorique={actualiserHistorique}
        />
      )}

      <EnvoiGroupe
        selection={selection}
        objet={objet}
        message={message}
        actualiserHistorique={actualiserHistorique}
      />
      <HistoriqueEnvois key={versionHistorique} />
    </>
  )
}

function Destinataires({ departement, objet, message, selection, basculerContact, actualiserHistorique, actualiserStatuts }) {
  const [page, setPage] = useState(1)
  const [emailApercu, setEmailApercu] = useState('')
  const [verifiesUniquement, setVerifiesUniquement] = useState(false)
  const destinataires = verifiesUniquement
    ? selection.filter((contact) => contact.statut_email === 'verifie' && !contact.ne_plus_contacter)
    : selection
  const apercu = destinataires.find(({ email }) => email === emailApercu) ?? destinataires[0]

  return (
    <>
      <h2>Destinataires</h2>
      <label>
        <input
          type="checkbox"
          checked={verifiesUniquement}
          onChange={(event) => {
            setVerifiesUniquement(event.target.checked)
            setPage(1)
          }}
        />{' '}
        E-mails vérifiés uniquement
      </label>
      <p aria-live="polite">{destinataires.length} adresse(s) sélectionnée(s)</p>

      <PageContacts
        key={`${page}:${verifiesUniquement}`}
        verifiesUniquement={verifiesUniquement}
        actualiserStatuts={actualiserStatuts}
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
              {destinataires.map((contact) => (
                <option key={contact.email} value={contact.email}>
                  {contact.nom
                    ? `${contact.nom} — ${contact.email_professionnel}`
                    : contact.email_professionnel}
                </option>
              ))}
            </select>
          </label>
          <p><strong>Statut de l’adresse</strong> {apercu.ne_plus_contacter ? 'Ne plus contacter' : libelleStatutEmail(apercu.statut_email)}</p>
          <p><strong>Objet</strong> {personnaliser(objet, apercu)}</p>
          <p style={{ whiteSpace: 'pre-wrap' }}>{personnaliser(message, apercu)}</p>
          <EnvoiIndividuel
            key={apercu.siret}
            contact={apercu}
            verifiesUniquement={verifiesUniquement}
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

function PageContacts({ departement, page, setPage, selection, basculerContact, verifiesUniquement, actualiserStatuts }) {
  const [resultat, setResultat] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function chargerContacts() {
      try {
        const params = new URLSearchParams({ departement, page })
        if (verifiesUniquement) params.set('email', 'verifie')
        const reponse = await fetch(`/api/etablissements?${params}`, {
          signal: controller.signal,
        })

        if (!reponse.ok) {
          throw new Error([401, 403].includes(reponse.status) ? 'connexion' : 'chargement')
        }

        const donnees = await reponse.json()
        if (!controller.signal.aborted) {
          actualiserStatuts(donnees.etablissements)
          setResultat(donnees)
        }
      } catch (error) {
        if (!controller.signal.aborted) setErreur(error.message)
      }
    }

    chargerContacts()
    return () => controller.abort()
  }, [departement, page, verifiesUniquement, actualiserStatuts])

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
        <p>{verifiesUniquement
          ? 'Aucun e-mail vérifié sur cette page.'
          : 'Aucun e-mail renseigné parmi les établissements de cette page.'}</p>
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
                    disabled={doublon || (!choisi && (contact.statut_email === 'invalide' || contact.ne_plus_contacter))}
                    onChange={() => basculerContact(contact)}
                  />
                  {' '}{contact.nom || contact.siret} — {contact.email_professionnel}
                  {' '}({contact.ne_plus_contacter ? 'Ne plus contacter' : libelleStatutEmail(contact.statut_email)})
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


function EnvoiIndividuel({ contact, objet, message, actualiserHistorique, verifiesUniquement }) {
  const [enCours, setEnCours] = useState(false)
  const [retour, setRetour] = useState(null)

  async function envoyer() {
    const adresse = contact.email_professionnel
    const autoriserNonVerifie = !verifiesUniquement && contact.statut_email !== 'verifie'
    const avertissement = autoriserNonVerifie ? 'Adresse à vérifier. ' : ''
    if (!window.confirm(`${avertissement}Envoyer « ${objet} » à ${adresse} ?`)) return

    setEnCours(true)
    setRetour(null)

    try {
      const texte = await envoyerMessage(contact, objet, message, autoriserNonVerifie)
      setRetour({ texte, erreur: false })
    } catch (error) {
      setRetour({ texte: error.message, erreur: true })
    } finally {
      setEnCours(false)
      actualiserHistorique()
    }
  }

  return (
    <div>
      <button type="button" onClick={envoyer} disabled={enCours || contact.ne_plus_contacter || contact.statut_email === 'invalide' || !objet.trim() || !message.trim()}>
        {enCours ? 'Envoi en cours…' : 'Envoyer à ce destinataire'}
      </button>
      {retour && <p role={retour.erreur ? 'alert' : 'status'}>{retour.texte}</p>}
    </div>
  )
}


async function envoyerMessage(contact, objet, message, autoriserNonVerifie) {
  const reponse = await fetch('/api/campagnes/envoi-individuel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      siret: contact.siret,
      adresseConfirmee: contact.email_professionnel,
      objet,
      message,
      autoriserNonVerifie,
    }),
  })
  const resultat = await reponse.json().catch(() => null)

  if (reponse.status === 401 || reponse.status === 403) {
    throw new Error('Reconnecte-toi pour envoyer le message.')
  }

  if (!reponse.ok || !resultat?.message) {
    throw new Error(resultat?.message ?? 'Impossible de confirmer le résultat de l’envoi.')
  }

  return resultat.message
}

const limiteEnvoiGroupe = 5

function EnvoiGroupe({ selection, objet, message, actualiserHistorique }) {
  const [enCours, setEnCours] = useState(false)
  const [resultats, setResultats] = useState([])
  const contacts = selection.filter((contact) => contact.statut_email === 'verifie' && !contact.ne_plus_contacter)
  const lot = contacts.map((contact) => ({
    contact,
    objet: personnaliser(objet, contact),
    message: personnaliser(message, contact),
  }))
  const lotValide = lot.length > 0 && lot.length <= limiteEnvoiGroupe &&
    lot.every((envoi) => envoi.objet.trim() && envoi.message.trim())

  async function envoyerLot() {
    if (enCours || !lotValide) return

    const adresses = lot.map(({ contact }) => contact.email_professionnel).join('\n')
    if (!window.confirm(`Envoyer un e-mail individuel à chacune de ces adresses ?\n\n${adresses}`)) {
      return
    }

    setEnCours(true)
    setResultats([])

    try {
      for (const envoi of lot) {
        const { contact, objet, message } = envoi
        let texte

        try {
          texte = await envoyerMessage(contact, objet, message, false)
        } catch (error) {
          texte = error.message
        }

        setResultats((courants) => [
          ...courants,
          { siret: contact.siret, adresse: contact.email_professionnel, texte },
        ])
      }
    } finally {
      setEnCours(false)
      actualiserHistorique()
    }
  }

  if (selection.length === 0 && resultats.length === 0 && !enCours) return null

  return (
    <section aria-labelledby="titre-envoi-groupe">
      <h2 id="titre-envoi-groupe">Envoi groupé</h2>

      {contacts.length === 0 && <p>Sélectionne des destinataires dont l’adresse est vérifiée.</p>}
      {contacts.length > limiteEnvoiGroupe && (
        <p>Réduis la sélection à {limiteEnvoiGroupe} adresses vérifiées maximum.</p>
      )}

      <button type="button" onClick={envoyerLot} disabled={enCours || !lotValide}>
        {enCours ? 'Envoi en cours…' : `Envoyer à ${contacts.length} adresse(s) vérifiée(s)`}
      </button>

      <ul aria-live="polite">
        {resultats.map(({ siret, adresse, texte }) => (
          <li key={siret}><strong>{adresse}</strong> — {texte}</li>
        ))}
      </ul>
    </section>
  )
}
