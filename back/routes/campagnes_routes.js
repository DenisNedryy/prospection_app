const { createHash } = require('node:crypto')
const pool = require('../connection/sqlConnection')
const express = require('express')
const nodemailer = require('nodemailer')
const auth = require('../middlewares/auth')

const router = express.Router()
let transport

function contenuValide(objet, message) {
  return typeof objet === 'string' && objet.trim() && objet.length <= 200 &&
    !/[\r\n]/.test(objet) &&
    typeof message === 'string' && message.trim() && message.length <= 10000
}

function smtp() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD } = process.env
  const port = Number(process.env.SMTP_PORT || 465)

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || ![465, 587].includes(port)) {
    return null
  }

  transport ??= nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  })

  return transport
}

const adresseValide = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/

router.post('/test', auth, async (req, res) => {
  const { objet, message } = req.body ?? {}

  if (!contenuValide(objet, message)) {
    return res.status(400).json({
      message: 'Renseigne un objet de 200 caractères maximum et un message de 10 000 caractères maximum.',
    })
  }

  const { SMTP_USER, SMTP_TEST_TO } = process.env

  if (!SMTP_TEST_TO || !adresseValide.test(SMTP_TEST_TO) || !smtp()) {
    return res.status(503).json({ message: 'Le serveur SMTP de test est à configurer.' })
  }

  try {
    await transport.sendMail({
      from: { address: SMTP_USER },
      to: { address: SMTP_TEST_TO },
      subject: `[TEST] ${objet.trim()}`,
      text: message,
    })

    return res.json({ message: 'E-mail de test accepté par le serveur SMTP.' })
  } catch (error) {
    console.error('Échec du test SMTP', error.code)
    return res.status(502).json({ message: 'Le serveur SMTP a refusé ou interrompu l’envoi.' })
  }
})

router.get('/historique', auth, async (req, res) => {
  try {
    const [envois] = await pool.execute(
      `SELECT cle, destinataire, objet, statut, cree_le
       FROM campagnes_envois
       WHERE utilisateur_id = ?
       ORDER BY cree_le DESC, cle DESC
       LIMIT 50`,
      [req.auth.userId],
    )

    res.set('Cache-Control', 'no-store')
    return res.json({ envois })
  } catch (error) {
    console.error('Erreur SQL de lecture de l’historique', error.code)
    return res.status(500).json({ message: 'Impossible de charger l’historique.' })
  }
})

const jourEnFrance = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

router.post('/envoi-individuel', auth, async (req, res) => {
  const { siret, adresseConfirmee, objet, message, autoriserNonVerifie } = req.body ?? {}
  const utilisateur = req.auth.userId

  if (typeof siret !== 'string' || !/^\d{14}$/.test(siret) ||
      typeof adresseConfirmee !== 'string' || !contenuValide(objet, message)) {
    return res.status(400).json({ message: 'Destinataire, objet ou message invalide.' })
  }

  const expediteur = smtp()
  if (!expediteur) {
    return res.status(503).json({ message: 'Le serveur SMTP est à configurer.' })
  }

  const sujet = objet.trim()
  let cle
  let adresse
  let dateRelanceAEffacer = null

  try {
    const [[contact]] = await pool.execute(
      `SELECT e.email_professionnel, e.statut_email,
              DATE_FORMAT(e.date_relance, '%Y-%m-%d') AS date_relance,
              (e.ne_plus_contacter = 1 OR EXISTS (
                SELECT 1 FROM etablissements AS opposition
                WHERE opposition.ne_plus_contacter = 1
                  AND LOWER(TRIM(opposition.email_professionnel)) = LOWER(TRIM(e.email_professionnel))
              )) AS envoi_bloque
       FROM etablissements AS e WHERE e.siret = ?`,
      [siret],
    )
    adresse = contact?.email_professionnel?.trim()

    if (!adresse || !adresseValide.test(adresse) || adresse !== adresseConfirmee.trim()) {
      return res.status(409).json({
        message: 'L’adresse a changé ou est absente. Recharge les contacts et vérifie le destinataire.',
      })
    }

    if (Number(contact.envoi_bloque) === 1) {
      return res.status(409).json({
        message: 'Envoi bloqué. Cet établissement ou cette adresse est marqué « Ne plus contacter ».',
      })
    }

    if (contact.statut_email === 'invalide') {
      return res.status(409).json({
        message: 'Cette adresse est marquée invalide. Corrige-la dans la fiche contact.',
      })
    }

    if (contact.statut_email !== 'verifie' && autoriserNonVerifie !== true) {
      return res.status(409).json({
        message: 'Cette adresse est à vérifier. Recharge les contacts pour confirmer son statut.',
      })
    }

    if (contact.date_relance && contact.date_relance <= jourEnFrance.format(new Date())) {
      dateRelanceAEffacer = contact.date_relance
    }

    cle = createHash('sha256')
      .update(JSON.stringify([utilisateur, siret, adresse, sujet, message]))
      .digest('hex')

    await pool.execute(
      `INSERT INTO campagnes_envois
       (cle, utilisateur_id, siret, destinataire, objet, statut)
       VALUES (?, ?, ?, ?, ?, 'en_cours')`,
      [cle, utilisateur, siret, adresse, sujet],
    )
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'Un envoi identique figure déjà dans l’historique. Aucun nouvel envoi effectué.',
      })
    }

    console.error('Erreur SQL de préparation de l’envoi', error.code)
    return res.status(500).json({ message: 'Impossible de préparer l’envoi.' })
  }

  let statut = 'incertain'
  try {
    const resultat = await expediteur.sendMail({
      from: { address: process.env.SMTP_USER },
      to: { address: adresse },
      subject: sujet,
      text: message,
    })
    if (resultat.accepted?.length === 1) statut = 'accepte'
  } catch (error) {
    console.error('Échec de l’envoi individuel SMTP', error.code)
  }

  try {
    if (statut === 'accepte' && dateRelanceAEffacer) {
      await pool.execute(
        `UPDATE campagnes_envois AS envoi
         LEFT JOIN etablissements AS e ON e.siret = envoi.siret
         SET envoi.statut = ?,
             e.date_relance = CASE
               WHEN e.date_relance = ? AND BINARY TRIM(e.email_professionnel) = BINARY ?
                 THEN NULL
               ELSE e.date_relance
             END
         WHERE envoi.cle = ?`,
        [statut, dateRelanceAEffacer, adresse, cle],
      )
    } else {
      await pool.execute('UPDATE campagnes_envois SET statut = ? WHERE cle = ?', [statut, cle])
    }
  } catch (error) {
    console.error('Erreur SQL de mise à jour de l’envoi', error.code)
    return res.status(500).json({
      message: 'Impossible d’enregistrer le résultat. Vérifie la boîte avant toute nouvelle tentative.',
    })
  }

  if (statut !== 'accepte') {
    return res.status(502).json({
      message: 'Résultat SMTP incertain. Vérifie la boîte avant toute nouvelle tentative.',
    })
  }

  return res.json({ message: 'Message accepté par le serveur SMTP.' })
})

module.exports = router
