import { useState } from 'react'
import { useNavigate } from 'react-router'

export default function Connexion() {
  const navigate = useNavigate()
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')

  async function seConnecter(event) {
    event.preventDefault()
    const formulaire = new FormData(event.currentTarget)

    setEnCours(true)
    setErreur('')

    try {
      const reponse = await fetch('/api/auth/connection', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formulaire.get('name'),
          password: formulaire.get('password'),
        }),
      })
      const resultat = await reponse.json().catch(() => null)

      if (!reponse.ok || !resultat) {
        throw new Error(resultat?.msg ?? 'Impossible de se connecter.')
      }

      const session = await fetch('/api/auth/isConnected', {
        credentials: 'same-origin',
      })
      const statut = await session.json().catch(() => null)

      if (!session.ok || statut?.isUser !== true) {
        throw new Error('La session n’a pas été ouverte. Vérifie le cookie de connexion.')
      }

      navigate('/', { replace: true })
    } catch (error) {
      setErreur(error.message)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <>
      <h1>Connexion</h1>
      <form onSubmit={seConnecter}>
        <label>
          Nom d’utilisateur
          <input name="name" autoComplete="username" required />
        </label>
        <label>
          Mot de passe
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <button type="submit" disabled={enCours}>
          {enCours ? 'Connexion…' : 'Se connecter'}
        </button>
        {erreur && <p role="alert">{erreur}</p>}
      </form>
    </>
  )
}