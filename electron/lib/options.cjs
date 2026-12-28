// Contrôle des options et traduction pour le moteur.
const { Souci } = require("./util.cjs");
const { t: dire } = require("./langue.cjs");
const catalogue = require("./catalogue.cjs");
const ironmon = require("./ironmon.json");
const { consoleDe, reglesDe } = require("./familles.cjs");
const { TOUTES, active, conflits, completer, permis, remplie } = catalogue;

function valider(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) throw new Souci("Ce préréglage est illisible.");
  for (const d of TOUTES)
    if (Object.hasOwn(o, d.id) && !permis(d, o[d.id]))
      throw new Souci(dire`Le réglage « ${dire(d.nom)} » a une valeur invalide.`);
  return completer(o);
}

/** Arguments de OutilCartouche : { fvx: réglages d'UPR FVX, cartouche: portes, dialogues et chromatiques }. */
function traduire(o, famille) {
  const [souci] = conflits(o, famille);
  if (souci) throw new Souci(souci);
  const f = [];
  const c = [];
  const ds = consoleDe(famille) === "ds";
  for (const d of TOUTES) {
    if (!active(d, o, famille)) continue;
    const v = o[d.id];
    if (d.moteur === "regle") continue;
    if (d.moteur === "cartouche") c.push(`${d.id}=${v}`);
    else if (d.moteur === "tweak") {
      if (v) f.push(`tweak:${d.id}=true`);
    } else {
      f.push(`${d.id}=${v}`);
      if (d.actif && v) f.push(`${d.actif}=true`);
    }
  }
  // FVX ne relie que des Pokémon de même courbe d'expérience : sans courbe commune, il ne trouve parfois aucune évolution.
  if (f.includes("EvolutionsMod=RANDOM")) f.push("StandardizeEXPCurves=true");
  // Le Pokémon que le professeur montre au début suit les autres. FVX ne sait le changer que dans X, Y et les jeux DS.
  const hasard = ["RandomizeWildPokemon", "StartersMod"].some((k) => remplie(k, o, famille));
  if ((famille === "xy" || ds) && hasard) f.push("RandomizeIntroMon=true");
  // Une Méga attrapée ou reçue garde sa forme au rechargement ; une Méga-Évolution faite en combat s'arrête toujours après le combat.
  if (!ds && (hasard || remplie("StaticPokemonMod", o, famille))) f.push("tweak:RETAIN_ALT_FORMES=true");
  // Sur DS, cette aide n'existe que pour certaines cartouches : FVX l'ignore pour les autres, l'appli ne la promet donc pas.
  if (ds) f.push("tweak:FASTEST_TEXT=true");
  // Réglages officiels d'IronMon qui n'ont pas d'équivalent dans le catalogue.
  if (o.ironmon !== "non") {
    const m = ironmon.moteur[reglesDe(famille)];
    for (const [k, v] of Object.entries({ ...m.tous, ...m[o.ironmon] })) f.push(`${k}=${v}`);
  }
  return { fvx: f, cartouche: c };
}

module.exports = { ...catalogue, valider, traduire };
