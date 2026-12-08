const express = require('express')
const nodemailer = require('nodemailer')
const auth = require('../middlewares/auth')

const router = express.Router()
let transport

router.post('/test', auth, async (req, res) => {
  const { objet, message } = req.body ?? {}

  if (
    typeof objet !== 'string' || !objet.trim() || objet.length > 200 ||
    /[\r\n]/.test(objet) ||
    typeof message !== 'string' || !message.trim() || message.length > 10000
  ) {
    return res.status(400).json({
      message: 'Renseigne un objet de 200 caractères maximum et un message de 10 000 caractères maximum.',
    })
  }

  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_TEST_TO } = process.env
  const port = Number(process.env.SMTP_PORT || 465)

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD ||
      !SMTP_TEST_TO || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(SMTP_TEST_TO) ||
      ![465, 587].includes(port)) {
    return res.status(503).json({ message: 'Le serveur SMTP de test est à configurer.' })
  }

  try {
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

module.exports = router
