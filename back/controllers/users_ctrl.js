require('dotenv').config()

const pool = require('../connection/sqlConnection')
const { v4: uuidv4 } = require('uuid')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const fs = require('fs').promises

exports.getUsers = async (req, res, next) => {
  try {
    const [users] = await pool.execute('SELECT * FROM users')
    if (users.length === 0) return res.status(200).json({ users: [] })

    return res.status(200).json({ users })
  } catch (err) {
    return res.status(500).json({ error: err })
  }
}

exports.getOneUser = async (req, res, next) => {
  try {
    const id = req.params.id
    const [users] = await pool.execute(
      'SELECT id, name, img_url, role FROM users WHERE id = ?',
      [id],
    )

    if (users.length === 0) return res.status(200).json({ users: [] })

    return res.status(200).json({ user: users[0] })
  } catch (err) {
    return res.status(500).json({ error: err })
  }
}

exports.getMyPfofil = async (req, res, next) => {
  try {
    const id = req.auth.userId
    const [users] = await pool.execute(
      'SELECT name, img_url, id, role FROM users WHERE id = ?',
      [id],
    )

    if (users.length === 0) return res.status(200).json({ users: [] })

    return res.status(200).json({ user: users[0] })
  } catch (err) {
    return res.status(500).json({ error: err })
  }
}

exports.inscription = async (req, res, next) => {
  try {
    const magicWord = req.body.magicWord

    if (!magicWord || magicWord !== process.env.MAGIC_WORD) {
      return res.status(400).json({ msg: 'Invalid magic word' })
    }

    if (!req.body.name || !req.body.password || !req.body.magicWord) {
      return res.status(400).json({ msg: 'All fields are required' })
    }

    const hash = await bcrypt.hash(req.body.password, 10)
    const user = {
      id: uuidv4(),
      name: req.body.name,
      password: hash,
      img_url: req.file ? req.file.filename : 'smiley_sans_fond.png',
    }

    const [existingUser] = await pool.execute(
      'SELECT * FROM users WHERE name = ?',
      [req.body.name],
    )

    if (existingUser.length > 0) {
      return res.status(400).json({ msg: 'Name is already taken' })
    }

    const [results] = await pool.execute(
      'INSERT INTO users (id, name, password, img_url) VALUES (?, ?, ?, ?)',
      [user.id, user.name, user.password, user.img_url],
    )

    return res.status(201).json({ msg: 'user created', id: results.insertId })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ msg: 'Internal server error' })
  }
}

const isProduction = process.env.NODE_ENV === 'production'
const authCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? 'None' : 'Lax',
  partitioned: isProduction,
  path: '/',
}

exports.connection = async (req, res) => {
  const { name, password } = req.body ?? {}

  if (
    typeof name !== 'string' || !name.trim() ||
    typeof password !== 'string' || !password
  ) {
    return res.status(400).json({
      msg: 'Renseigne ton nom et ton mot de passe.',
    })
  }

  try {
    const [[user]] = await pool.execute(
      'SELECT * FROM users WHERE name = ?',
      [name.trim()],
    )

    if (!user || !(await bcrypt.compare(password, user.password))) {
      res.clearCookie('authToken', authCookieOptions)
      return res.status(401).json({ msg: 'Nom ou mot de passe incorrect.' })
    }

    const token = jwt.sign(
      { userId: user.id, isAdmin: user._isAdmin },
      process.env._SECRET_KEY,
      { expiresIn: '24h' },
    )

    await pool.execute(
      'UPDATE users SET isConnected = ? WHERE id = ?',
      [1, user.id],
    )

    res.cookie('authToken', token, {
      ...authCookieOptions,
      maxAge: 24 * 60 * 60 * 1000,
    })

    return res.json({ msg: 'Connexion réussie.' })
  } catch (error) {
    console.error('Erreur de connexion', error)
    return res.status(500).json({ msg: 'Impossible de se connecter.' })
  }
}

exports.isConnected = async (req, res, next) => {
  try {
    if (req.auth.userId) return res.status(200).json({ isUser: true })
  } catch (err) {
    return res.status(500).json({ error: err })
  }
}

exports.disconnect = async (req, res, next) => {
  try {
    res.clearCookie('authToken', authCookieOptions)
    return res.status(200).json({ msg: 'Vous êtes désormais déconnecté' })
  } catch (err) {
    return res.status(500).json({
      error: 'Erreur serveur lors de la déconnexion',
    })
  }
}

exports.updateUser = async (req, res, next) => {
  try {
    const authId = req.auth.userId
    const { name, password, role } = req.body

    const [userArr] = await pool.execute(
      'SELECT img_url FROM users WHERE id = ?',
      [authId],
    )
    const user = userArr[0]

    const data = {
      name: name || null,
      password: password || null,
      role: role || null,
      img_url: req.file ? req.file.filename : null,
    }

    const keys = Object.keys(data).filter((key) => data[key] !== null)
    const values = Object.values(data).filter((value) => value !== null)
    const placeholder = keys.map((key) => `${key} = ?`).join(', ')
    values.push(authId)

    await pool.execute(`UPDATE users SET ${placeholder} WHERE ID = ?`, values)

    if (data.img_url) {
      try {
        if (
          data.img_url !== 'smiley_sans_fond.png' &&
          user.img_url !== 'smiley_sans_fond.png'
        ) {
          await fs.unlink(`uploads/pictures/avatars/${user.img_url}`)
        }
      } catch (err) {
        console.error('Erreur lors de la suppression de l’ancienne image', err)
        return res.status(500).json({
          msg: 'Error deleting old image',
          error: err,
        })
      }
    }

    return res.status(200).json({ msg: 'User updated' })
  } catch (err) {
    return res.status(500).json({ error: err })
  }
}

exports.updatePassword = async (req, res, next) => {
  try {
    const { oldPassword, newPassword, passwordConfirmation } = req.body

    if (!oldPassword || !newPassword || !passwordConfirmation) {
      return res.status(400).json({ msg: 'all fields required' })
    }

    const [userArr] = await pool.execute(
      'SELECT * FROM users WHERE id = ?',
      [req.auth.userId],
    )
    const user = userArr[0]
    const isPassword = await bcrypt.compare(oldPassword, user.password)

    if (!isPassword) {
      return res.status(400).json({ msg: 'Password incorect' })
    }

    if (newPassword !== passwordConfirmation) {
      return res.status(400).json({ msg: 'The passwords do not match' })
    }

    const hash = await bcrypt.hash(newPassword, 10)

    await pool.execute(
      'UPDATE users SET password = ? WHERE id = ?',
      [hash, user.id],
    )

    return res.status(200).json({ msg: 'Password modified' })
  } catch (err) {
    return res.status(500).json({ msg: 'Impossible de modifier le mot de passe.' })
  }
}