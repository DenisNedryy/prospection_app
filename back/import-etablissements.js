const { readFile } = require('node:fs/promises')
const { parse } = require('csv-parse/sync')
const pool = require('./connection/sqlConnection')

function lireEtablissements(contenu) {
  const lignes = parse(contenu, {
    bom: true,
    delimiter: ';',
    skip_empty_lines: true,
    trim: true,
    columns(entetes) {
      const obligatoires = ['siren', 'siret', 'departement']
      const manquantes = obligatoires.filter(
        (colonne) => !entetes.includes(colonne),
      )

      if (manquantes.length > 0) {
        throw new Error(`Colonnes manquantes : ${manquantes.join(', ')}`)
      }

      return entetes
    },
  })

  if (lignes.length === 0) {
    throw new Error('Le CSV ne contient aucun établissement.')
  }

  return lignes.map((ligne, index) => {
    const { siren, siret, departement } = ligne
    const numero = index + 1
    const nom = ligne.nom?.trim() || null
    const commune = ligne.commune?.trim() || null
    const codeDepartement = departement.toUpperCase()
    const apeSaisi = (ligne.code_ape ?? '').trim().toUpperCase()
    const trancheEffectifs =
      (ligne.tranche_effectifs ?? '').trim().toUpperCase() || null

    if ([nom, commune].some((valeur) => valeur && [...valeur].length > 255)) {
      throw new Error(`Enregistrement ${numero} : nom ou commune trop long.`)
    }

    if (!/^\d{9}$/.test(siren)) {
      throw new Error(`Enregistrement ${numero} : SIREN invalide.`)
    }

    if (!/^\d{14}$/.test(siret) || !siret.startsWith(siren)) {
      throw new Error(
        `Enregistrement ${numero} : SIRET incompatible avec le SIREN.`,
      )
    }

    if (!/^(?:\d{2,3}|2[AB])$/.test(codeDepartement)) {
      throw new Error(`Enregistrement ${numero} : code département invalide.`)
    }

    if (apeSaisi && !/^\d{2}\.?\d{2}[A-Z]$/.test(apeSaisi)) {
      throw new Error(`Enregistrement ${numero} : format du code APE invalide.`)
    }

    if (trancheEffectifs && !/^(?:\d{2}|NN)$/.test(trancheEffectifs)) {
      throw new Error(
        `Enregistrement ${numero} : format de la tranche d’effectifs invalide.`,
      )
    }

    const codeApe = apeSaisi
      ? apeSaisi.replace(/^(\d{2})\.?(\d{2}[A-Z])$/, '$1.$2')
      : null

    return {
      siren,
      siret,
      departement: codeDepartement,
      codeApe,
      trancheEffectifs,
      nom,
      commune,
    }
  })
}

async function importer(contenu) {
  let etablissements

  try {
    etablissements = lireEtablissements(contenu)
  } catch (error) {
    const erreurCsv = new Error(error.message, { cause: error })
    erreurCsv.code = 'CSV_INVALIDE'
    throw erreurCsv
  }

  const connexion = await pool.getConnection()

  try {
    await connexion.beginTransaction()

    const entreprises = new Map()

    for (const { siren, nom } of etablissements) {
      entreprises.set(siren, nom ?? entreprises.get(siren) ?? null)
    }

    for (const [siren, nom] of entreprises) {
      await connexion.execute(
        `INSERT INTO entreprises (siren, nom)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE nom = COALESCE(?, nom)`,
        [siren, nom, nom],
      )
    }

    for (const etablissement of etablissements) {
      const { siren, siret, departement, codeApe, trancheEffectifs, commune } =
        etablissement

      await connexion.execute(
        `INSERT INTO etablissements
           (siret, siren, departement, code_ape, tranche_effectifs, commune)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           departement = ?,
           code_ape = COALESCE(?, code_ape),
           tranche_effectifs = COALESCE(?, tranche_effectifs),
           commune = COALESCE(?, commune)`,
        [
          siret, siren, departement, codeApe, trancheEffectifs, commune,
          departement, codeApe, trancheEffectifs, commune,
        ],
      )
    }

    await connexion.commit()

    return new Set(etablissements.map(({ siret }) => siret)).size
  } catch (error) {
    await connexion.rollback()
    throw error
  } finally {
    connexion.release()
  }
}

async function main() {
  const chemin = process.argv[2]

  try {
    if (!chemin) {
      throw new Error('Usage : node import-etablissements.js <fichier.csv>')
    }

    const contenu = await readFile(chemin, 'utf8')
    const nombre = await importer(contenu)
    console.log(`Import terminé. ${nombre} SIRET distincts dans le fichier.`)
  } finally {
    await pool.end()
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Import échoué. ${error.message}`)
    process.exitCode = 1
  })
}

module.exports = { importer }