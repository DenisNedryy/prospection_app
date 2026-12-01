const pool = require('../connection/sqlConnection')
const { importer } = require('../import-etablissements')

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
  const { departement, page = '1' } = req.query
  const taillePage = 50
  const numeroPage = Number(page)
  const offset = (numeroPage - 1) * taillePage

  if (typeof departement !== 'string' || !/^(?:[0-9]{2,3}|2[AB])$/.test(departement)) {
    return res.status(400).json({ message: 'Code département invalide.' })
  }

  if (typeof page !== 'string' || !/^[1-9][0-9]*$/.test(page) ||
      !Number.isSafeInteger(offset)) {
    return res.status(400).json({ message: 'Numéro de page invalide.' })
  }

  try {
    const [lignes] = await pool.query(
      `SELECT e.siret, e.commune, en.nom, e.traite_le IS NOT NULL AS traite
       FROM etablissements AS e
       JOIN entreprises AS en ON en.siren = e.siren
       WHERE e.departement = ?
       ORDER BY e.siret
       LIMIT ? OFFSET ?`,
      [departement, taillePage + 1, offset],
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