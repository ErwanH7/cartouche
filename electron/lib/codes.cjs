// Codes à partager : les réglages d'un préréglage, sous forme de texte à coller. Jamais la seed : chacun
// a sa propre run.
// Seules les différences avec le jeu d'origine sont écrites, par empreinte de leur nom : le code reste
// lisible si le catalogue change d'ordre.
const crypto = require("crypto");
const { Souci } = require("./util.cjs");
const { TOUTES, DEFAUTS, completer } = require("./catalogue.cjs");
const DEBUT = "CARTOUCHE-";
const VERSION = 1;
const h16 = (s) => crypto.createHash("sha256").update(s).digest().readUInt16LE(0);
const options = new Map(TOUTES.map((d) => [h16(d.id), d]));
/** Options retirées : un ancien code reste lisible, elles sont seulement ignorées. */
const RETIREES = new Set(["bonbons", "RandomizeIntroMon", "RETAIN_ALT_FORMES"].map(h16));
const chiffrer = (d, v) => (d.type === "choix" ? h16(v) : d.type === "oui" ? Number(v) : v + 32768);

const dechiffrer = (d, n) =>
  d.type === "choix" ? d.choix.find(([v]) => h16(v) === n)?.[0] : d.type === "oui" ? n === 1 : n - 32768;

const u16 = (...valeurs) => {
  const octets = Buffer.alloc(valeurs.length * 2);
  valeurs.forEach((x, i) => octets.writeUInt16LE(x, i * 2));
  return octets;
};

const somme = (b) => crypto.createHash("sha256").update(b).digest().subarray(0, 3);

function ecrireCode({ nom, options: choisies }) {
  const nomCode = Buffer.from(nom, "utf8");
  const diff = TOUTES.filter((d) => choisies[d.id] !== DEFAUTS[d.id]);
  const octets = Buffer.concat([
    Buffer.from([VERSION, 0, nomCode.length]),
    nomCode,
    ...diff.map((d) => u16(h16(d.id), chiffrer(d, choisies[d.id]))),
  ]);
  return DEBUT + Buffer.concat([octets, somme(octets)]).toString("base64url");
}

const NEUF =
  "Ce code vient d'une version plus récente de Cartouche. Mets l'application à jour, puis recommence.";

function lireCode(texte) {
  // Une messagerie peut couper la ligne ou ajouter du texte autour.
  const trouve = String(texte ?? "")
    .replace(/\s+/g, "")
    .match(/CARTOUCHE-([A-Za-z0-9_-]+)/i);
  const tout = trouve ? Buffer.from(trouve[1], "base64url") : Buffer.alloc(0);
  const octets = tout.subarray(0, -3);
  if (!trouve) throw new Souci("Ce n'est pas un code Cartouche. Il commence par « CARTOUCHE- ».");
  if (octets.length < 3 || !somme(octets).equals(tout.subarray(-3)))
    throw new Souci("Ce code est incomplet ou abîmé. Demande à ton ami de le copier de nouveau en entier.");
  if (octets[0] !== VERSION) throw new Souci(NEUF);
  // Un essai de la 1.1.0 ajoutait ici une seed (9 octets) : elle est ignorée, seuls les réglages comptent.
  let place = 3 + octets[2];
  const lu = { nom: octets.subarray(3, place).toString("utf8").trim().slice(0, 30) || "Sans nom" };
  if (octets[1] === 1) place += 9;
  const choisies = {};
  for (; place + 4 <= octets.length; place += 4) {
    if (RETIREES.has(octets.readUInt16LE(place))) continue;
    const option = options.get(octets.readUInt16LE(place));
    const valeur = option && dechiffrer(option, octets.readUInt16LE(place + 2));
    if (valeur === undefined) throw new Souci(NEUF);
    choisies[option.id] = valeur;
  }
  lu.options = completer(choisies);
  if (Object.keys(choisies).some((k) => lu.options[k] !== choisies[k])) throw new Souci(NEUF);
  return lu;
}

module.exports = { ecrireCode, lireCode, h16 };
