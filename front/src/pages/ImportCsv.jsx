import { useRef, useState } from 'react'

export default function ImportCsv({ onImporte }) {
  const champFichier = useRef(null)
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState('')

  async function envoyerCsv(event) {
    const champ = event.currentTarget
    const fichier = champ.files?.[0]
    champ.value = ''

    if (!fichier) return

    setEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch('/api/etablissements/import', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'text/csv; charset=utf-8' },
        body: fichier,
      })

      if (reponse.status === 401 || reponse.status === 403) {
        throw new Error('Connecte-toi pour importer un CSV.')
      }

      const resultat = await reponse.json().catch(() => null)

      if (!reponse.ok) {
        throw new Error(resultat?.message ?? 'L’import a échoué.')
      }

      if (!Number.isInteger(resultat?.nombre)) {
        throw new Error('Le serveur a renvoyé une réponse inattendue.')
      }

      setMessage(
        `Import terminé. ${resultat.nombre} SIRET distincts dans le fichier.`,
      )
      onImporte()
    } catch (error) {
      setMessage(error.message)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div>
      <input
        ref={champFichier}
        type="file"
        accept=".csv,text/csv"
        onChange={envoyerCsv}
        disabled={enCours}
        hidden
      />

      <button
        type="button"
        onClick={() => champFichier.current?.click()}
        disabled={enCours}
      >
        {enCours ? 'Import en cours…' : 'Importer un CSV'}
      </button>

      {message && <p role="status">{message}</p>}
    </div>
  )
}