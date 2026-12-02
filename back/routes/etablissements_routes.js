const express = require('express')
const auth = require('../middlewares/auth')
const {
  importerCsv,
  lister,
  marquerTraite,
  enregistrerContact,
} = require('../controllers/etablissements_ctrl')

const router = express.Router()

router.get('/', auth, lister)
router.patch('/:siret/traitement', auth, marquerTraite)
router.put('/:siret/contact', auth, enregistrerContact)

router.post(
  '/import',
  auth,
  express.text({ type: 'text/csv', limit: '2mb' }),
  importerCsv,
)

router.use((error, _req, res, next) => {
  if (error.type === 'entity.too.large') {
    return res.status(413).json({
      message: 'Le fichier CSV dépasse la limite de 2 Mo.',
    })
  }

  return next(error)
})

module.exports = router