// Codes à partager : les réglages d'un préréglage, sous forme de texte à coller. Jamais la seed : chacun a sa propre run.
// Seules les différences avec le jeu d'origine sont écrites, par empreinte de leur nom : le code reste lisible si le catalogue change d'ordre.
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

const u16 = (...n) => {
  const b = Buffer.alloc(n.length * 2);
  n.forEach((x, i) => b.writeUInt16LE(x, i * 2));
  return b;
};

const somme = (b) => crypto.createHash("sha256").update(b).digest().subarray(0, 3);

function ecrireCode({ nom, options: o }) {
  const n = Buffer.from(nom, "utf8");
  const diff = TOUTES.filter((d) => o[d.id] !== DEFAUTS[d.id]);
  const b = Buffer.concat([
    Buffer.from([VERSION, 0, n.length]),
    n,
    ...diff.map((d) => u16(h16(d.id), chiffrer(d, o[d.id]))),
  ]);
  return DEBUT + Buffer.concat([b, somme(b)]).toString("base64url");
}

const NEUF =
  "Ce code vient d'une version plus récente de Cartouche. Mets l'application à jour, puis recommence.";

function lireCode(texte) {
  // Une messagerie peut couper la ligne ou ajouter du texte autour.
  const m = String(texte ?? "")
    .replace(/\s+/g, "")
    .match(/CARTOUCHE-([A-Za-z0-9_-]+)/i);
  const tout = m ? Buffer.from(m[1], "base64url") : Buffer.alloc(0);
  const b = tout.subarray(0, -3);
  if (!m) throw new Souci("Ce n'est pas un code Cartouche. Il commence par « CARTOUCHE- ».");
  if (b.length < 3 || !somme(b).equals(tout.subarray(-3)))
    throw new Souci("Ce code est incomplet ou abîmé. Demande à ton ami de le copier de nouveau en entier.");
  if (b[0] !== VERSION) throw new Souci(NEUF);
  // Un essai de la 1.1.0 ajoutait ici une seed (9 octets) : elle est ignorée, seuls les réglages comptent.
  let p = 3 + b[2];
  const r = { nom: b.subarray(3, p).toString("utf8").trim().slice(0, 30) || "Sans nom" };
  if (b[1] === 1) p += 9;
  const o = {};
  for (; p + 4 <= b.length; p += 4) {
    if (RETIREES.has(b.readUInt16LE(p))) continue;
    const d = options.get(b.readUInt16LE(p));
    const v = d && dechiffrer(d, b.readUInt16LE(p + 2));
    if (v === undefined) throw new Souci(NEUF);
    o[d.id] = v;
  }
  r.options = completer(o);
  if (Object.keys(o).some((k) => r.options[k] !== o[k])) throw new Souci(NEUF);
  return r;
}

module.exports = { ecrireCode, lireCode, h16 };
