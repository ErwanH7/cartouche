// Écrit dans la mémoire d'un jeu 3DS de la génération 7. Azahar sait la lire, mais refuse d'y écrire : ces
// jeux rangent tout dans la mémoire ajoutée par la New 3DS. On passe alors par celle de l'émulateur.
const processus = require("./processus.cjs");
const rpc = require("./rpc.cjs");

/** Là où commence cette mémoire pour le jeu. */
const DEBUT = 0x30000000;
/** Une 3DS a 128 Mo, une New 3DS 256. */
const MINIMUM = 0x8000000;
const PAGE = 4096;
const MORCEAU = 16 * 1024 * 1024;
const REPERE = 484;
/** L'en-tête que le système met devant : 16 octets sous Linux, 64 sous Windows. */
const ENTETE = 256;

let pid = null;
let base = null;
let repere = null;

/** « place » : l'adresse de l'équipe. Chiffrée, elle ne ressemble à rien d'autre : elle sert de repère. */
function viser(programme, place) {
  if (programme !== pid) base = null;
  pid = programme;
  repere = place;
}

/** Où l'émulateur garde la mémoire de la console, ou null. */
function chercher(ouvert, signe) {
  const ecart = repere - DEBUT;
  const zones = [...processus.zones(ouvert, MINIMUM)];
  // D'habitude, elle a sa propre zone.
  for (const { base: debut } of zones)
    for (let i = 0; i < ENTETE; i += 16)
      if (processus.lire(ouvert, debut + i + ecart, REPERE)?.equals(signe)) return debut + i;
  for (const zone of zones) {
    for (let i = 0; i < zone.taille; i += MORCEAU) {
      const taille = Math.min(MORCEAU + REPERE, zone.taille - i);
      const octets = processus.lire(ouvert, zone.base + i, taille);
      if (!octets) break;
      for (let j = octets.indexOf(signe); j >= 0; j = octets.indexOf(signe, j + 1)) {
        const trouve = zone.base + i + j - ecart;
        // Une copie de l'équipe, ailleurs, ne tomberait pas au début d'une page.
        if (trouve >= zone.base && trouve + MINIMUM <= zone.base + zone.taille && trouve % PAGE < ENTETE)
          return trouve;
      }
    }
  }
  return null;
}

/** Rend faux, sans rien écrire, si cette mémoire n'est pas sûre d'être la bonne. */
async function ecrire(adresse, donnees) {
  if (adresse < DEBUT) {
    await rpc.ecrireMemoire(adresse, donnees);
    return true;
  }
  if (!pid) return false;
  const signe = await rpc.lireMemoire(repere, REPERE);
  if (signe.every((x) => !x)) return false;
  const ouvert = processus.ouvrir(pid);
  try {
    const juste = () => processus.lire(ouvert, base + repere - DEBUT, REPERE)?.equals(signe);
    if (base === null || !juste()) base = chercher(ouvert, signe);
    return base !== null && !!processus.ecrire(ouvert, base + adresse - DEBUT, donnees);
  } finally {
    processus.fermer(ouvert);
  }
}

module.exports = { viser, ecrire };
