CREATE TABLE entreprises (
  siren CHAR(9) NOT NULL,
  nom VARCHAR(255) NULL,
  PRIMARY KEY (siren)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE etablissements (
  siret CHAR(14) NOT NULL,
  siren CHAR(9) NOT NULL,
  departement VARCHAR(3) NOT NULL,
  commune VARCHAR(255) NULL,
  code_ape VARCHAR(6) NULL,
  tranche_effectifs CHAR(2) NULL,
  traite_le DATETIME NULL,
  site_web VARCHAR(500) NULL,
  email_professionnel VARCHAR(254) NULL,
  source_email VARCHAR(500) NULL,
  statut_email ENUM('a_verifier', 'verifie', 'invalide') NOT NULL DEFAULT 'a_verifier',
  email_verifie_le DATETIME NULL,
  ne_plus_contacter BOOLEAN NOT NULL DEFAULT FALSE,
  date_relance DATE NULL,
  statut_reponse ENUM('sans_reponse', 'interesse', 'refuse') NOT NULL DEFAULT 'sans_reponse',
  notes_prospection TEXT NULL,

  PRIMARY KEY (siret),
  KEY idx_etablissements_siren (siren),
  KEY idx_etablissements_departement (departement),

  CONSTRAINT fk_etablissements_entreprise
    FOREIGN KEY (siren) REFERENCES entreprises (siren)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE users (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  password VARCHAR(500) NOT NULL,
  img_url VARCHAR(500),
  _isAdmin BOOLEAN DEFAULT FALSE,
  isConnected BOOLEAN DEFAULT FALSE,
  role VARCHAR(100) DEFAULT 'Employe'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS campagnes_envois (
  cle CHAR(64) CHARACTER SET ascii PRIMARY KEY,
  utilisateur_id VARCHAR(255) NOT NULL,
  siret CHAR(14) NOT NULL,
  destinataire VARCHAR(254) NOT NULL,
  objet VARCHAR(200) NOT NULL,
  statut ENUM('en_cours', 'accepte', 'incertain') NOT NULL,
  cree_le TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
