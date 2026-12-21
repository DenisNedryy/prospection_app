import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

export default function FicheContact({ etablissement, departement, onFermer, onEnregistre }) {
  const adresseEnregistree = etablissement.email_professionnel?.trim()
  const recherche = [etablissement.nom || etablissement.siret, etablissement.commune, 'site officiel']
    .filter(Boolean).join(' ')
  const lienRecherche = `https://www.google.com/search?${new URLSearchParams({ q: recherche })}`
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
        body: JSON.stringify(Object.fromEntries(formulaire)),
      })
      const resultat = await reponse.json().catch(() => null)

      if (reponse.status === 401 || reponse.status === 403) {
        throw new Error('Reconnecte-toi pour enregistrer le contact.')
      }

      if (!reponse.ok || !resultat) {
        throw new Error(resultat?.message ?? 'Impossible d’enregistrer le contact.')
      }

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
                defaultValue={etablissement.email_professionnel ?? ''}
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
          <button type="submit">{enCours ? 'Enregistrement…' : 'Enregistrer'}</button>
          <button type="button" onClick={onFermer}>Fermer</button>
        </fieldset>
        {message && <p role={erreur ? 'alert' : 'status'}>{message}</p>}
      </form>

      {adresseEnregistree && !enCours && (
        <Link
          to="/campagnes"
          state={{
            contactAPreparer: {
              departement,
              siret: etablissement.siret,
              nom: etablissement.nom,
              commune: etablissement.commune,
              email_professionnel: adresseEnregistree,
            },
          }}
        >
          Préparer un e-mail
        </Link>
      )}
    </section>
  )
}
