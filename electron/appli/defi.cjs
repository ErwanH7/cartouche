// Ce qui dépend des règles choisies pour une run : limites de niveau, IronMon, starter, soins.
const path = require("path");
const fs = require("fs");
const rom = require("../lib/rom.cjs");
const options = require("../lib/options.cjs");
const REGLES = require("../lib/regles.json");
const runs = require("../lib/runs.cjs");
const favoris = require("../lib/favoris.cjs");
const chemins = require("../lib/chemins.cjs");
const fvx = require("../lib/fvx.cjs");
const { BOSS, limites } = require("../lib/boss.cjs");
const { t } = require("../lib/langue.cjs");
const { reglesDe: reglesJeu } = require("../lib/familles.cjs");
const { lire, Souci } = require("../lib/util.cjs");
const { reglages, langueVoulue } = require("./reglages.cjs");
const { jeux } = require("./jeux.cjs");

/** Prochain boss et niveau à ne pas dépasser, pour les runs qui jouent avec des limites. */
function limiteDe(run) {
  if (!run.options?.limites || !run.niveaux?.length) return null;
  const rang = run.boss ?? 0;
  const liste = BOSS[rom.famille(run.jeu)];
  const b = liste[rang];
  return {
    rang,
    total: liste.length,
    niveau: b ? limites(run.niveaux)[rang] : 100,
    nom: b ? t(b.nom) : null,
    lieu: b ? t(...b.lieu) : "",
  };
}

/** Règles d'IronMon d'une run : chaque niveau reprend celles des précédents. */
function reglesDe(run) {
  const n = ["standard", "ultimate", "kaizo", "survie"].indexOf(run.options?.ironmon);
  if (n < 0) return null;
  const f = rom.famille(run.jeu);
  const l = ["standard", "ultimate", "kaizo", "survie"].slice(0, n + 1).map((k) => ({
    nom: options.IRONMON[k],
    regles: [...REGLES[k], ...(REGLES.jeux[reglesJeu(f)][k] ?? [])].map((x) => t(x)),
  }));
  return l.reverse();
}

/** Le starter à prendre selon les règles d'IronMon, pour la partie en cours. Gardé en mémoire : la fiche de la run est un gros fichier. */
let dernierTirage = { cle: "" };

function tirageDe(c) {
  if (!c) return null;
  const run = runs.obtenir(c.run);
  const miens = reglages().favoris;
  const cle = JSON.stringify([run.id, run.options?.ironmon, miens, langueVoulue()]);
  if (dernierTirage.cle === cle) return dernierTirage.v;
  let v = null;
  if (reglesDe(run)) {
    const famille = rom.famille(run.jeu);
    const d = lire(path.join(runs.dossier(run.id), "fiche.json"), null);
    const x =
      d &&
      favoris.tirage({
        id: run.id,
        famille,
        niveau: run.options.ironmon,
        starters: d.starters,
        especes: d.especes,
        favoris: miens,
      });
    const nom = (n) => d.especes[n]?.n[langueVoulue() === "en" ? 1 : 0] ?? "";
    if (x)
      v = {
        favoris: x.favoris.map((f) => ({
          nom: nom(f.num),
          place: f.place,
          origine: nom(x.origine[f.place]),
        })),
        hasard: { place: x.hasard, origine: nom(x.origine[x.hasard]) },
      };
  }
  dernierTirage = { cle, v };
  return v;
}

/** Tous les Pokémon, pour choisir ses favoris : de préférence d'un jeu de la génération 7, qui les connaît tous. */
async function especes() {
  const l = jeux().filter((j) => fs.existsSync(j.chemin));
  const j = l.find((x) => ["sm", "usum"].includes(rom.famille(x.cle))) ?? l[0];
  if (!j) throw new Souci("Ajoute d'abord un jeu.");
  const f = path.join(chemins.commun, `fiche-${rom.famille(j.cle)}.json`);
  await fvx.ficheOrigine(j.chemin, rom.famille(j.cle), f);
  return { jeu: j.cle, l: lire(f, { especes: {} }).especes };
}

/** Les runs créées avant les options détaillées n'ont que leur préréglage : on reprend celui d'aujourd'hui. */
const optionsDe = (r) =>
  r.options
    ? Object.hasOwn(r.options, "starters")
      ? (options.PREREGLAGES[r.prereglage] ?? options.PREREGLAGES.hardcore)
      : options.completer(r.options)
    : null;

/** Survival : 10 soins au Centre Pokémon, un de plus après le 8e badge, et sept pour Kanto après la Ligue de Johto. */
const soinsDe = (r) =>
  r.options?.ironmon === "survie"
    ? {
        faits: r.soins ?? 0,
        max: 10 + (r.soinPlus ? 1 : 0) + (r.soinLigue ? 7 : 0),
        plus: !!r.soinPlus,
        ligue: rom.famille(r.jeu) === "hgss" ? !!r.soinLigue : null,
      }
    : null;

const phraseLimite = (l) =>
  l.nom ? t`Niveau max ${l.niveau} avant ${l.nom}` : t("Dernier boss battu. Bravo !");

module.exports = { limiteDe, phraseLimite, reglesDe, tirageDe, especes, optionsDe, soinsDe };
