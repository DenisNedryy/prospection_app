const pool = require('../connection/sqlConnection')
const { importer } = require('../import-etablissements')

const statutsEmail = ['a_verifier', 'verifie', 'invalide']
const statutsReponse = ['sans_reponse', 'interesse', 'refuse']

const jourEnFrance = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function dateSqlValide(date) {
  if (typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) {
    return false
  }

  const instant = new Date(`${date}T00:00:00Z`)
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === date
}

exports.importerCsv = async (req, res) => {
  if (typeof req.body !== 'string' || !req.body.trim()) {
    return res.status(400).json({
      message: 'Sélectionne un fichier CSV non vide.',
    })
  }

  try {
    const nombre = await importer(req.body)
    return res.json({ nombre })
  } catch (error) {
    if (error.code === 'CSV_INVALIDE') {
      return res.status(400).json({ message: error.message })
    }

    console.error('Erreur SQL pendant l’import des établissements', error)
    return res.status(500).json({
      message: 'Impossible d’enregistrer le CSV.',
    })
  }
}

exports.lister = async (req, res) => {
  const {
    departement,
    page = '1',
    statut = 'tous',
    contact = 'tous',
    relance = 'tous',
    reponse = 'tous',
    email = 'tous',
    code_ape: ape = '',
    tranche_effectifs: tranche = '',
  } = req.query

  const taillePage = 50
  const numeroPage = Number(page)
  const offset = (numeroPage - 1) * taillePage

  if (typeof departement !== 'string' || !/^(?:[0-9]{2,3}|2[AB])$/.test(departement)) {
    return res.status(400).json({ message: 'Code département invalide.' })
  }

  if (
    typeof page !== 'string' || !/^[1-9][0-9]*$/.test(page) ||
    !Number.isSafeInteger(offset)
  ) {
    return res.status(400).json({ message: 'Numéro de page invalide.' })
  }

  if (!['tous', 'a-traiter', 'traites'].includes(statut)) {
    return res.status(400).json({ message: 'Statut invalide.' })
  }

  if (!['tous', 'contactes', 'sans-envoi-accepte'].includes(contact)) {
    return res.status(400).json({ message: 'Filtre de contact invalide.' })
  }

  if (!['tous', 'sans-email', 'verifie'].includes(email)) {
    return res.status(400).json({ message: 'Filtre e-mail invalide.' })
  }

  if (!['tous', 'a-relancer'].includes(relance)) {
    return res.status(400).json({ message: 'Filtre de relance invalide.' })
  }

  if (reponse !== 'tous' && !statutsReponse.includes(reponse)) {
    return res.status(400).json({ message: 'Filtre de réponse invalide.' })
  }

  if (typeof ape !== 'string' || (ape && !/^\d{2}\.?\d{2}[a-z]$/i.test(ape))) {
    return res.status(400).json({ message: 'Code APE invalide.' })
  }

  if (typeof tranche !== 'string' || (tranche && !/^(?:\d{2}|NN)$/.test(tranche))) {
    return res.status(400).json({ message: 'Tranche d’effectifs invalide.' })
  }

  const codeApe = ape.toUpperCase().replace(/^(\d{2})\.?(\d{2}[A-Z])$/, '$1.$2')

  const filtreContact = contact === 'tous' ? '' : `
    AND ${contact === 'contactes' ? 'EXISTS' : 'NOT EXISTS'} (
      SELECT 1
      FROM campagnes_envois AS envoi
      WHERE envoi.siret = e.siret
        AND envoi.utilisateur_id = ?
        AND envoi.statut = 'accepte'
    )`
  const parametresContact = contact === 'tous' ? [] : [req.auth.userId]

  try {
    const [lignes] = await pool.query(
      `SELECT e.siret, e.commune, en.nom, e.traite_le IS NOT NULL AS traite,
              e.site_web, e.email_professionnel, e.source_email,
              e.statut_email, e.email_verifie_le, e.ne_plus_contacter,
              DATE_FORMAT(e.date_relance, '%Y-%m-%d') AS date_relance,
              e.statut_reponse, e.notes_prospection,
              dernier.cree_le AS dernier_envoi_le,
              dernier.statut AS dernier_envoi_statut
       FROM etablissements AS e
       JOIN entreprises AS en ON en.siren = e.siren
       LEFT JOIN campagnes_envois AS dernier ON dernier.cle = (
         SELECT historique.cle
         FROM campagnes_envois AS historique
         WHERE historique.siret = e.siret AND historique.utilisateur_id = ?
         ORDER BY historique.cree_le DESC, historique.cle DESC
         LIMIT 1
       )
       WHERE e.departement = ?
         AND (? = '' OR e.code_ape = ?)
         AND (? = '' OR e.tranche_effectifs = ?)
         AND (
           ? = 'tous'
           OR (? = 'a-traiter' AND e.traite_le IS NULL)
           OR (? = 'traites' AND e.traite_le IS NOT NULL)
         )
         AND (
           ? = 'tous'
           OR (? = 'sans-email' AND NULLIF(TRIM(e.email_professionnel), '') IS NULL)
           OR (? = 'verifie' AND e.statut_email = 'verifie'
               AND NULLIF(TRIM(e.email_professionnel), '') IS NOT NULL)
         )
         AND (
           ? = 'tous'
           OR (e.date_relance <= ? AND e.ne_plus_contacter = 0)
         )
         AND (? = 'tous' OR e.statut_reponse = ?)
         ${filtreContact}
       ORDER BY e.siret
       LIMIT ? OFFSET ?`,
      [
        req.auth.userId, departement, codeApe, codeApe, tranche, tranche,
        statut, statut, statut, email, email, email, relance, jourEnFrance.format(new Date()), reponse, reponse,
        ...parametresContact, taillePage + 1, offset,
      ],
    )

    return res.json({
      etablissements: lignes.slice(0, taillePage),
      pageSuivante: lignes.length > taillePage,
    })
  } catch (error) {
    console.error('Erreur SQL pendant la lecture des établissements', error)
    return res.status(500).json({
      message: 'Impossible de charger les établissements.',
    })
  }
}

exports.marquerTraite = async (req, res) => {
  const { siret } = req.params

  if (!/^\d{14}$/.test(siret)) {
    return res.status(400).json({ message: 'SIRET invalide.' })
  }

  try {
    await pool.execute(
      'UPDATE etablissements SET traite_le = CURRENT_TIMESTAMP WHERE siret = ? AND traite_le IS NULL',
      [siret],
    )

    const [[ligne]] = await pool.execute(
      'SELECT traite_le FROM etablissements WHERE siret = ?',
      [siret],
    )

    if (!ligne) {
      return res.status(404).json({ message: 'Établissement introuvable.' })
    }

    return res.json({ siret, traite_le: ligne.traite_le })
  } catch (error) {
    console.error('Erreur SQL pendant la mise à jour du traitement', error)
    return res.status(500).json({
      message: 'Impossible de mettre à jour le statut.',
    })
  }
}

exports.enregistrerContact = async (req, res) => {
  const { siret } = req.params
  if (!/^\d{14}$/.test(siret)) {
    return res.status(400).json({ message: 'SIRET invalide.' })
  }

  const valeurs = [
    req.body?.site_web,
    req.body?.email_professionnel,
    req.body?.source_email,
  ]

  if (!valeurs.every((valeur) => typeof valeur === 'string')) {
    return res.status(400).json({ message: 'Champs de contact invalides.' })
  }

  const [siteWeb, email, source] = valeurs.map((valeur) => valeur.trim())
  if (siteWeb.length > 500 || email.length > 254 || source.length > 500) {
    return res.status(400).json({
      message: 'Un champ dépasse sa longueur maximale.',
    })
  }

  if (siteWeb) {
    try {
      const url = new URL(siteWeb)
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error()
    } catch {
      return res.status(400).json({
        message: 'Indique une adresse web commençant par http:// ou https://.',
      })
    }
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'Adresse e-mail invalide.' })
  }

  const statut = req.body.statut_email
  if (statut !== undefined && !statutsEmail.includes(statut)) {
    return res.status(400).json({ message: 'Statut de vérification invalide.' })
  }

  const nePlusContacter = req.body.ne_plus_contacter
  if (nePlusContacter !== undefined && typeof nePlusContacter !== 'boolean') {
    return res.status(400).json({ message: 'Valeur « Ne plus contacter » invalide.' })
  }

  const dateRelance = req.body.date_relance
  if (dateRelance !== undefined && dateRelance !== '' && !dateSqlValide(dateRelance)) {
    return res.status(400).json({ message: 'Date de relance invalide.' })
  }

  const { statut_reponse: statutReponse, notes_prospection: notes } = req.body

  if (statutReponse !== undefined && !statutsReponse.includes(statutReponse)) {
    return res.status(400).json({ message: 'Statut de réponse invalide.' })
  }

  if (notes !== undefined && (typeof notes !== 'string' || notes.length > 2000)) {
    return res.status(400).json({ message: 'Les notes doivent contenir au maximum 2 000 caractères.' })
  }

  const adresse = email || null

  try {
    await pool.execute(
      `UPDATE etablissements
       SET email_verifie_le = CASE
             WHEN ? IS NULL OR NOT (BINARY email_professionnel <=> BINARY ?)
               OR ? = 'a_verifier' THEN NULL
             WHEN ? IS NOT NULL AND ? <> statut_email THEN CURRENT_TIMESTAMP
             ELSE email_verifie_le
           END,
           statut_email = CASE
             WHEN ? IS NULL OR NOT (BINARY email_professionnel <=> BINARY ?)
               THEN 'a_verifier'
             ELSE COALESCE(?, statut_email)
           END,
           site_web = ?, source_email = ?, email_professionnel = ?,
           ne_plus_contacter = COALESCE(?, ne_plus_contacter),
           date_relance = CASE WHEN ? THEN ? ELSE date_relance END,
           statut_reponse = COALESCE(?, statut_reponse),
           notes_prospection = CASE WHEN ? THEN ? ELSE notes_prospection END
       WHERE siret = ?`,
      [
        adresse, adresse, statut ?? null, statut ?? null, statut ?? null,
        adresse, adresse, statut ?? null, siteWeb || null, source || null, adresse, nePlusContacter ?? null,
        dateRelance !== undefined, dateRelance || null,
        statutReponse ?? null, notes !== undefined, notes?.trim() || null, siret,
      ],
    )

    const [[contact]] = await pool.execute(
      `SELECT site_web, email_professionnel, source_email, statut_email, email_verifie_le, ne_plus_contacter,
              DATE_FORMAT(date_relance, '%Y-%m-%d') AS date_relance, statut_reponse, notes_prospection
       FROM etablissements WHERE siret = ?`,
      [siret],
    )

    if (!contact) {
      return res.status(404).json({ message: 'Établissement introuvable.' })
    }

    return res.json(contact)
  } catch (error) {
    console.error('Erreur SQL pendant la mise à jour du contact', error)
    return res.status(500).json({
      message: 'Impossible d’enregistrer le contact.',
    })
  }
}
