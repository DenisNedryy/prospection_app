require('dotenv').config()

const cors = require('cors')
const express = require('express')
const cookieParser = require('cookie-parser')
const userRoutes = require('./routes/users_routes')
const departementRoutes = require('./routes/departements_routes')
const etablissementRoutes = require('./routes/etablissements_routes')

const campagneRoutes = require('./routes/campagnes_routes')

const app = express()

app.use(cors({
  origin: 'http://localhost:3000',
  methods: 'GET, POST, PUT, PATCH, DELETE',
  allowedHeaders: 'Content-Type, Authorization',
  credentials: true,
}))

app.use(cookieParser())
app.use(express.json())

app.use('/api/welcome', (_req, res) => {
  res.status(200).json({ msg: 'Les cors marchent ! ' })
})

app.use('/api/auth', userRoutes)
app.use('/api/departements', departementRoutes)
app.use('/api/etablissements', etablissementRoutes)

app.use('/api/campagnes', campagneRoutes)

module.exports = app
