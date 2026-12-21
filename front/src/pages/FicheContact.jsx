import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

const formatDateVerification = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

export default function FicheContact({ etablissement, departement, onFermer, onEnregistre }) {
  const adresseEnregistree = etablissement.email_professionnel?.trim()
  const recherche = [etablissement.nom || etablissement.siret, etablissement.commune, 'site officiel']
    .filter(Boolean).join(' ')
  const lienRecherche = `https://www.google.com/search?${new URLSearchParams({ q: recherche })}`
  const [adresseSaisie, setAdresseSaisie] = useState(etablissement.email_professionnel ?? '')
  const [nePlusContacter, setNePlusContacter] = useState(Boolean(etablissement.ne_plus_contacter))
  const [statut, setStatut] = useState(etablissement.statut_email ?? 'a_verifier')
  const adresseStable = Boolean(adresseEnregistree && adresseSaisie.trim() === adresseEnregistree)
  const titre = useRef(null)
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState(false)

  useEffect(() => {
    titre.current?.focus()
  }, [])

  async function enregistrer(event) {
    event.preventDefault()
    const formulaire = new FormData(event.currentTarget)

    setEnCours(true)
    setMessage('')
    setErreur(false)

    try {
      const reponse = await fetch(`/api/etablissements/${etablissement.siret}/contact`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(formulaire), ne_plus_contacter: nePlusContacter }),
      })
      const resultat = await reponse.json().catch(() => null)

      if (reponse.status === 401 || reponse.status === 403) {
        throw new Error('Reconnecte-toi pour enregistrer le contact.')
      }

      if (!reponse.ok || !resultat) {
        throw new Error(resultat?.message ?? 'Impossible d’enregistrer le contact.')
      }

      setAdresseSaisie(resultat.email_professionnel ?? '')
      setStatut(resultat.statut_email)
      setNePlusContacter(Boolean(resultat.ne_plus_contacter))
      onEnregistre(resultat)
      setMessage('Contact enregistré.')
    } catch (error) {
      setErreur(true)
      setMessage(error.message)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <section aria-labelledby="titre-fiche-contact">
      <h2 id="titre-fiche-contact" ref={titre} tabIndex={-1}>
        Contact — {etablissement.nom || etablissement.siret}
      </h2>
      <p>SIRET {etablissement.siret}</p>

      <p>
        <a href={lienRecherche} target="_blank" rel="noopener noreferrer">
          Rechercher le site officiel
        </a>
      </p>

      <form onSubmit={enregistrer}>
        <fieldset disabled={enCours}>
          <div>
            <label>
              Site web{' '}
              <input
                name="site_web"
                type="url"
                maxLength={500}
                defaultValue={etablissement.site_web ?? ''}
              />
            </label>
          </div>
          <div>
            <label>
              E-mail professionnel{' '}
              <input
                name="email_professionnel"
                type="email"
                maxLength={254}
                value={adresseSaisie}
                onChange={(event) => {
                  setAdresseSaisie(event.target.value)
                  setStatut(event.target.value.trim() === adresseEnregistree
                    ? etablissement.statut_email ?? 'a_verifier'
                    : 'a_verifier')
                }}
              />
            </label>
          </div>
          <div>
            <label>
              Source de l’adresse{' '}
              <input
                name="source_email"
                maxLength={500}
                defaultValue={etablissement.source_email ?? ''}
              />
            </label>
          </div>
          <div>
            <label>
              Vérification de l’e-mail{' '}
              <select
                name="statut_email"
                value={statut}
                disabled={!adresseStable}
                onChange={(event) => setStatut(event.target.value)}
              >
                <option value="a_verifier">À vérifier</option>
                <option value="verifie">Vérifiée</option>
                <option value="invalide">Invalide</option>
              </select>
            </label>
            {!adresseStable && <p>Enregistre l’adresse avant de renseigner sa vérification.</p>}
            {adresseStable && etablissement.email_verifie_le && (
              <p>Dernière vérification {formatDateVerification.format(new Date(etablissement.email_verifie_le))}</p>
            )}
          </div>
          <div>
            <label>
              <input
                type="checkbox"
                checked={nePlusContacter}
                onChange={(event) => setNePlusContacter(event.target.checked)}
              />{' '}
              Ne plus contacter
            </label>
          </div>
          <div>
            <label>
              Date de relance{' '}
              <input
                name="date_relance"
                type="date"
                min="1000-01-01"
                max="9999-12-31"
                defaultValue={etablissement.date_relance ?? ''}
              />
            </label>
          </div>
          <div>
            <label>
              Réponse du prospect{' '}
              <select name="statut_reponse" defaultValue={etablissement.statut_reponse ?? 'sans_reponse'}>
                <option value="sans_reponse">Sans réponse</option>
                <option value="interesse">Intéressé</option>
                <option value="refuse">Refusé</option>
              </select>
            </label>
          </div>
          <div>
            <label>
              Notes{' '}
              <textarea
                name="notes_prospection"
                rows={4}
                maxLength={2000}
                defaultValue={etablissement.notes_prospection ?? ''}
              />
            </label>
          </div>
          <button type="submit">{enCours ? 'Enregistrement…' : 'Enregistrer'}</button>
          <button type="button" onClick={onFermer}>Fermer</button>
        </fieldset>
        {message && <p role={erreur ? 'alert' : 'status'}>{message}</p>}
      </form>

      {adresseEnregistree && !nePlusContacter && !etablissement.ne_plus_contacter && !enCours && (
        <Link
          to="/campagnes"
          state={{
            contactAPreparer: {
              departement,
              siret: etablissement.siret,
              nom: etablissement.nom,
              commune: etablissement.commune,
              email_professionnel: adresseEnregistree,
              statut_email: etablissement.statut_email,
            },
          }}
        >
          Préparer un e-mail
        </Link>
      )}
    </section>
  )
}
