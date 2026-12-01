const express = require('express')
const departementsCtrl = require('../controllers/departements_ctrl')

const router = express.Router()

router.get('/stats', departementsCtrl.getStats)
router.get('/activites', departementsCtrl.listerActivites)

module.exports = router