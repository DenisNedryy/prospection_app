const pool = require('../connection/sqlConnection')

exports.getStats = async (_req, res) => {
  try {
    const [stats] = await pool.query(`
      SELECT
        departement,
        COUNT(*) AS total_importes,
        COUNT(traite_le) AS total_traites
      FROM etablissements
      GROUP BY departement
      ORDER BY departement
    `)

    res.json(stats)
  } catch (error) {
    console.error('Erreur SQL pendant le chargement des statistiques', error)
    res.status(500).json({
      message: 'Impossible de charger les statistiques des départements.',
    })
  }
}