// Langue de la console virtuelle : les jeux s'en servent pour présélectionner la leur au premier démarrage.
// Fichier « config » d'Azahar (src/core/hle/service/cfg/cfg.cpp) : en-tête de 4 octets, puis blocs de 12 octets
// (numéro, valeur ou position, taille, droits). Les blocs absents sont recréés par Azahar avec ses valeurs de départ.
const fs = require("fs");
const path = require("path");
const LANGUES = { fr: 2, en: 1 };
const BLOC = 0x000a0002;
const TAILLE = 0x8000;
const OU = ["nand", "data", "0".repeat(32), "sysdata", "00010017", "00000000", "config"];

function reglerLangue(dossierUser, langue) {
  const f = path.join(dossierUser, ...OU);
  const v = LANGUES[langue] ?? LANGUES.en;
  let b;
  try {
    b = fs.readFileSync(f);
  } catch {
    b = Buffer.alloc(TAILLE);
    b.writeUInt16LE(1, 0);
    b.writeUInt16LE(0x455c, 2);
    b.writeUInt32LE(BLOC, 4);
    b.writeUInt16LE(1, 12);
    b.writeUInt16LE(0xe, 14);
  }
  if (b.length !== TAILLE) return;
  for (let i = 0, n = b.readUInt16LE(0); i < n && 16 + i * 12 <= TAILLE; i++) {
    const p = 4 + i * 12;
    if (b.readUInt32LE(p) !== BLOC || b[p + 4] === v) continue;
    b[p + 4] = v;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, b);
    return;
  }
}

module.exports = { reglerLangue, OU };
