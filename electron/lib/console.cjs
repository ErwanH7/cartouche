// Langue de la console virtuelle : les jeux s'en servent pour présélectionner la leur au premier démarrage.
// Fichier « config » d'Azahar (src/core/hle/service/cfg/cfg.cpp) : en-tête de 4 octets, puis blocs de 12
// octets
// (numéro, valeur ou position, taille, droits). Les blocs absents sont recréés par Azahar avec ses
// valeurs de départ.
const fs = require("fs");
const path = require("path");
const LANGUES = { fr: 2, en: 1 };
const BLOC = 0x000a0002;
const TAILLE = 0x8000;
const CHEMIN = ["nand", "data", "0".repeat(32), "sysdata", "00010017", "00000000", "config"];

function reglerLangue(dossierUser, langue) {
  const fichier = path.join(dossierUser, ...CHEMIN);
  const valeur = LANGUES[langue] ?? LANGUES.en;
  let octets;
  try {
    octets = fs.readFileSync(fichier);
  } catch {
    octets = Buffer.alloc(TAILLE);
    octets.writeUInt16LE(1, 0);
    octets.writeUInt16LE(0x455c, 2);
    octets.writeUInt32LE(BLOC, 4);
    octets.writeUInt16LE(1, 12);
    octets.writeUInt16LE(0xe, 14);
  }
  if (octets.length !== TAILLE) return;
  for (let i = 0, n = octets.readUInt16LE(0); i < n && 16 + i * 12 <= TAILLE; i++) {
    const place = 4 + i * 12;
    if (octets.readUInt32LE(place) !== BLOC || octets[place + 4] === valeur) continue;
    octets[place + 4] = valeur;
    fs.mkdirSync(path.dirname(fichier), { recursive: true });
    fs.writeFileSync(fichier, octets);
    return;
  }
}

module.exports = { reglerLangue, OU: CHEMIN };
