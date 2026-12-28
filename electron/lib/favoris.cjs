// Favoris d'IronMon : le starter se prend au hasard, sauf si l'un d'eux est proposé. Utilisé aussi par la page.
// Sources : gist valiant-code (« Favorites Clause », « No Legendaries », « No Uber Strong Mons », « Favorite Limits ») et gist UTDZac pour chaque jeu.
const { generation } = require("./familles.cjs");
const NIVEAUX = ["standard", "ultimate", "kaizo", "survie"];
const six = (famille) => generation(famille) === 6;
/** Trois favoris jusqu'à la génération 3, puis un de plus par génération. */
const combien = generation;
const MAX = 7;
/** Plus haut total autorisé à partir de Kaizo, selon le jeu. */
const plafond = (famille) => ({ 6: 600, 7: 655 })[generation(famille)] ?? 598;

/** Starters d'origine : ils disent quelle place prendre, sans nommer celui qui s'y trouve vraiment. */
const ORIGINE = {
  dp: [387, 390, 393],
  pt: [387, 390, 393],
  hgss: [152, 155, 158],
  nb: [495, 498, 501],
  nb2: [495, 498, 501],
  xy: [650, 653, 656],
  oras: [252, 255, 258],
  sm: [722, 725, 728],
  usum: [722, 725, 728],
};

/** Pourquoi un favori ne compte pas dans ce jeu et à ce niveau, ou null s'il compte. */
function refus(famille, niveau, rang, { total, legendaire }) {
  const n = NIVEAUX.indexOf(niveau);
  if (rang >= combien(famille)) return "En trop pour ce jeu";
  if (n >= 3 && legendaire) return "Pas de légendaire en Survival";
  if (n >= 3 && total >= 580) return "Trop fort pour Survival";
  if (n >= 2 && (total > plafond(famille) || (legendaire && !six(famille) && total >= 600)))
    return "Trop fort pour Kaizo";
  return null;
}

/** Interdit même au hasard. En génération 6, Kaizo et Survival acceptent les légendaires sous le plafond. */
const interdit = (famille, niveau, { total, legendaire }) => {
  const k = NIVEAUX.indexOf(niveau) >= 2;
  return (legendaire && !(k && six(famille))) || (k && total > plafond(famille));
};

const espece = (especes, cle) => {
  const e = especes[cle] ?? especes[String(cle).split("-")[0]];
  return { total: e ? e.s.reduce((a, b) => a + b, 0) : 0, legendaire: !!e?.l };
};

/** Numéros valables, sans doublon, un seul légendaire. */
function valider(liste, especes) {
  const r = [];
  let legendaire = false;
  for (const n of Array.isArray(liste) ? liste : []) {
    const e = Number.isInteger(n) && especes[n];
    if (!e || r.includes(n) || r.length === MAX) continue;
    if (e.l) {
      if (legendaire) continue;
      legendaire = true;
    }
    r.push(n);
  }
  return r;
}

/** Hasard fixé par l'identifiant de la run : le même conseil tout au long de la partie. */
const des = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
};

/** Ce que les règles disent de faire devant les trois starters. Ne nomme un Pokémon que si c'est un favori. */
function tirage({ id, famille, niveau, starters, especes, favoris }) {
  if (!NIVEAUX.includes(niveau) || starters?.length !== 3) return null;
  const l = starters.map((cle, place) => {
    const e = espece(especes, cle);
    const num = Number(String(cle).split("-")[0]);
    const rang = favoris.indexOf(num);
    const favori = rang >= 0 && !refus(famille, niveau, rang, e);
    return { place, num, favori, interdit: !favori && interdit(famille, niveau, e) };
  });
  const permis = l.filter((x) => !x.interdit);
  const choix = permis.length ? permis : l;
  return {
    favoris: l.filter((x) => x.favori).map(({ place, num }) => ({ place, num })),
    hasard: choix[des(id) % choix.length].place,
    origine: ORIGINE[famille],
  };
}

module.exports = { MAX, combien, plafond, refus, valider, tirage };
