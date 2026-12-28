// Super Bonbons à volonté : un code au format Gateway, exécuté par le moteur de codes d'Azahar.
// Il garde un emplacement de la poche des soins à 999 Super Bonbons (objet n° 50). La ROM et le mod ne changent pas.
const fs = require("fs"), path = require("path");
/** « garde » : valeur nulle tant que la partie n'est pas chargée. Écrire dans le sac avant ferait échouer le contrôle de la sauvegarde par le jeu. */
const POCHES = {
  xy: { base: 0, garde: 0x8ce2850, soins: 0x8c67ebc, passages: 0x3f, masque: "FC000000", plein: "FC000032", valeur: "03E70032" },
  oras: { base: 0, garde: 0x8cf7df0, soins: 0x8c6b5f0, passages: 0x3f, masque: "FC000000", plein: "FC000032", valeur: "03E70032" },
  // Génération 7 : numéro d'objet sur 10 bits, puis quantité.
  usum: { base: 0x30000000, garde: 0x33f7fa44, soins: 0x330124a8, passages: 0x3b, masque: "FC000000", plein: "FC000032", valeur: "000F9C32", poche: 0x3301275c },
};
const existe = (famille) => Object.hasOwn(POCHES, famille);
const hexa = (n) => (n >>> 0).toString(16).toUpperCase().padStart(8, "0");
function code(famille) {
  const p = POCHES[famille], a = (type, adresse) => type + hexa(adresse - p.base).slice(1), l = [];
  if (p.base) l.push(["D3000000", hexa(p.base)]);
  // Le pointeur de la poche doit être celui attendu : sinon le jeu n'a pas encore rangé le sac en mémoire.
  if (p.poche) l.push([a("5", p.poche), hexa(p.soins)]);
  l.push([a("6", p.garde), "00000000"], ["C0000000", hexa(p.passages)]);
  // Place vide, ou place des Super Bonbons : on la remplit, et on y reste jusqu'à la fin de la boucle.
  l.push([a("9", p.soins), p.masque], [a("0", p.soins), p.valeur], ["D0000000", "00000000"]);
  l.push([a("9", p.soins), p.plein], [a("0", p.soins), p.valeur], ["DC000000", "FFFFFFFC"], ["D0000000", "00000000"], ["DC000000", "00000004"]);
  l.push(["D1000000", "00000000"], ["D0000000", "00000000"], ["D0000000", "00000000"], ["D2000000", "00000000"]);
  return `[Super Bonbons]\n*citra_enabled\n${l.map((x) => x.join(" ")).join("\n")}\n`;
}
/** Azahar ne lit ce fichier qu'au démarrage du jeu. */
function preparer(dossierUser, titre, famille, actif) {
  const f = path.join(dossierUser, "cheats", `${titre}.txt`);
  if (!actif || !existe(famille)) return fs.rmSync(f, { force: true });
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, code(famille));
}
module.exports = { existe, code, preparer };
