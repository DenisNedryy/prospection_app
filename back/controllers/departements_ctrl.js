const pool = require('../connection/sqlConnection')

exports.getStats = async (req, res) => {
  const { code_ape: ape = '', tranche_effectifs: tranche = '' } = req.query

  if (typeof ape !== 'string' || (ape && !/^\d{2}\.?\d{2}[a-z]$/i.test(ape))) {
    return res.status(400).json({ message: 'Code APE invalide.' })
  }

  if (typeof tranche !== 'string' || (tranche && !/^(?:\d{2}|NN)$/.test(tranche))) {
    return res.status(400).json({ message: 'Tranche d’effectifs invalide.' })
  }

  const codeApe = ape.toUpperCase().replace(/^(\d{2})\.?(\d{2}[A-Z])$/, '$1.$2')
  try {
    const [stats] = await pool.query(`
      SELECT
        departement,
        COUNT(*) AS total_importes,
        COUNT(traite_le) AS total_traites
      FROM etablissements
      WHERE (? = '' OR code_ape = ?)
        AND (? = '' OR tranche_effectifs = ?)
      GROUP BY departement
      ORDER BY departement
    `, [codeApe, codeApe, tranche, tranche])

    res.json(stats)
  } catch (error) {
    console.error('Erreur SQL pendant le chargement des statistiques', error)
    res.status(500).json({
      message: 'Impossible de charger les statistiques des départements.',
    })
  }
}
exports.listerActivites = async (_req, res) => {
  try {
    const [lignes] = await pool.query(`
      SELECT DISTINCT code_ape
      FROM etablissements
      WHERE code_ape IS NOT NULL AND code_ape <> ''
      ORDER BY code_ape
    `)

    return res.json(lignes.map(({ code_ape }) => code_ape))
  } catch (error) {
    console.error('Erreur SQL pendant le chargement des activités', error)
    return res.status(500).json({
      message: 'Impossible de charger les activités.',
    })
  }
}
