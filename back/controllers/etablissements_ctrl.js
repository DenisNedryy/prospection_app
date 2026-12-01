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