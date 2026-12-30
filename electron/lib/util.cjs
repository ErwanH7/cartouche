const fs = require("fs");
const path = require("path");
const { t } = require("./langue.cjs");

/**
 * Erreur dont le message est destiné à l'utilisateur, dans sa langue. Un texte à trous se passe déjà
 * traduit, avec t`…`.
 */
class Souci extends Error {
  constructor(texte) {
    super(t(texte));
  }
}

function lire(fichier, defaut) {
  try {
    return JSON.parse(fs.readFileSync(fichier, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return defaut;
    throw new Souci(t`Le fichier ${fichier} est illisible. Rien n'a été modifié.`);
  }
}

/** Dans une liste, un fichier abîmé ne doit pas cacher tous les autres. */
function lireSansSouci(fichier, defaut) {
  try {
    return lire(fichier, defaut);
  } catch (e) {
    console.error(e.message);
    return defaut;
  }
}

/** Écriture par fichier temporaire : une coupure de courant ne laisse pas de fichier à moitié écrit. */
function ecrire(fichier, valeur) {
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  const tmp = fichier + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(valeur, null, 2), { flush: true });
  fs.renameSync(tmp, fichier);
}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

const horodatage = (date = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}_${p(date.getHours())}-${p(date.getMinutes())}-${p(date.getSeconds())}`;
};

module.exports = { Souci, lire, lireSansSouci, ecrire, attendre, horodatage };
