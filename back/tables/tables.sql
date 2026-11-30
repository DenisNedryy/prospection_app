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

  PRIMARY KEY (siret),
  KEY idx_etablissements_siren (siren),
  KEY idx_etablissements_departement (departement),

  CONSTRAINT fk_etablissements_entreprise
    FOREIGN KEY (siren) REFERENCES entreprises (siren)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;