// Rassemble pour la page la banque et les Pokémon de chaque partie sauvegardée.
const path = require("path");
const banque = require("../lib/banque.cjs");
const { GENERATION, dernierPokemon, generation } = require("../lib/familles.cjs");
const { langue, t } = require("../lib/langue.cjs");
const pokedex = require("../lib/pokedex.cjs");
const relance = require("../lib/relance.cjs");
const rom = require("../lib/rom.cjs");
const runs = require("../lib/runs.cjs");
const { seuilShiny } = require("../lib/suivi.cjs");
const { Souci, lireSansSouci } = require("../lib/util.cjs");
const { jeux } = require("./jeux.cjs");

/** Lu à l'ouverture de la page : aucun jeu ne tourne pendant qu'elle est affichée. */
let parties = new Map(); // run → { run, fiche, sauvegarde }
let ranges = new Map(); // octets → description
let talents = [];
let langueLue = "";

/**
 * Les runs dont la partie existe encore, la dernière jouée d'abord. Pas les hacks : PKHeX ne connaît ni
 * leurs Pokémon ni leur numérotation, il les lirait de travers.
 */
const sauvegardees = () =>
  runs
    .lister()
    .filter((run) => !run.allegee && !rom.estHack(run.jeu) && jeux().some((jeu) => jeu.cle === run.jeu))
    .map((run) => ({ run, chemin: relance.fichierSauvegarde(run) }))
    .filter(({ chemin }) => chemin)
    .sort((a, b) => (b.run.jouee ?? 0) - (a.run.jouee ?? 0));

const dansLaBanque = () =>
  banque
    .boites()
    .flatMap((b) => b.places)
    .filter(Boolean);

/** Seuls les Pokémon pas encore décrits passent par l'outil. */
async function completerLecture(sauvegardes = []) {
  if (langueLue !== langue()) ranges = new Map();
  langueLue = langue();
  const inconnus = dansLaBanque().filter((p) => !ranges.has(p.octets));
  if (!inconnus.length && !sauvegardes.length) return [];
  const reponse = await banque.interroger({
    langue: langue(),
    sauvegardes: sauvegardes.map(({ run, chemin }) => ({ id: run.id, chemin })),
    pokemon: inconnus.map((p, i) => ({ id: String(i), generation: p.generation, octets: p.octets })),
  });
  talents = reponse.talents;
  inconnus.forEach((p, i) => ranges.set(p.octets, reponse.pokemon[i]));
  return reponse.sauvegardes;
}

async function ouvrir() {
  const trouvees = sauvegardees();
  const lues = await completerLecture(trouvees);
  parties = new Map(
    trouvees
      .map(({ run }, i) => ({ run, sauvegarde: lues[i] }))
      .filter(({ sauvegarde }) => sauvegarde.etat === "lue")
      .map(({ run, sauvegarde }) => {
        const fiche = run.options ? lireSansSouci(path.join(runs.dossier(run.id), "fiche.json"), null) : null;
        return [run.id, { run, fiche, sauvegarde }];
      }),
  );
  return vue();
}

/** Les jeux du joueur qui connaissent ce Pokémon : le sien d'abord, puis les plus récents. */
function jeuxDuPokemon(espece, cle) {
  const rang = (jeu) => (jeu.cle === cle ? Infinity : generation(jeu.famille));
  return jeux()
    .map((jeu) => ({ cle: jeu.cle, chemin: jeu.chemin, famille: rom.famille(jeu.cle) }))
    .filter((jeu) => !rom.estHack(jeu.cle) && espece <= dernierPokemon(jeu.famille))
    .sort((a, b) => rang(b) - rang(a));
}

/** Un Pokémon importé n'a pas de jeu : seule sa génération compte. */
const familleDe = (jeu, numero) =>
  jeu ? rom.famille(jeu) : Object.keys(GENERATION).find((famille) => GENERATION[famille] === numero);

function montrer(pokemon, propre, jeu, chromatiques) {
  const vu = banque.decrire(pokemon, propre, {
    famille: familleDe(jeu, pokemon.generation),
    chromatiques,
    talents,
  });
  const femelle = vu.sexe === "♀" ? 1 : 0;
  return {
    ...vu,
    image: {
      jeu: jeuxDuPokemon(vu.espece, jeu)[0]?.cle ?? null,
      nom: `${vu.espece}-${vu.forme}-${femelle}-${vu.shiny ? 1 : 0}`,
    },
  };
}

/** La run est dans un salon Soul Link que le joueur n'a pas quitté. */
function enSoulLink(run) {
  if (!run.id) return false;
  const lien = lireSansSouci(path.join(runs.dossier(run.id), "soullink.json"), null);
  return !!lien?.code && !lien.quitte;
}

/** Une run dont les règles interdisent les Pokémon venus d'ailleurs. */
function refusDeRecevoir(run) {
  if (runs.estIronmon(run.options)) return "Une run IronMon ne reçoit pas de Pokémon.";
  if (run.strict) return "Une run en mode strict ne reçoit pas de Pokémon.";
  if (enSoulLink(run)) return "Une run en Soul Link ne reçoit pas de Pokémon.";
  return null;
}

function vueDePartie({ run, fiche, sauvegarde }, connus) {
  const place = (pokemon) =>
    pokemon && {
      ...montrer(
        pokemon,
        banque.changements(pokemon, fiche, run.options),
        run.jeu,
        run.options?.chromatiques,
      ),
      garde: connus.has(pokemon.octets),
    };
  return {
    run: run.id,
    jeu: run.jeu,
    nom: run.nom,
    dresseur: sauvegarde.dresseur,
    generation: generation(rom.famille(run.jeu)),
    seuilShiny: seuilShiny(rom.famille(run.jeu), run.options?.chromatiques),
    refus: refusDeRecevoir(run) && t(refusDeRecevoir(run)),
    reprise: !!runs.obtenir(run.id).reprise,
    equipe: sauvegarde.equipe.map(place),
    boites: sauvegarde.boites.map((b) => ({ nom: b.nom, places: b.places.map(place) })),
  };
}

function vueDeBanque() {
  return banque.boites().map((boite) => ({
    nom: boite.nom,
    places: boite.places.map((range) => {
      const pokemon = range && ranges.get(range.octets);
      if (!pokemon) return null;
      return {
        ...montrer(pokemon, range.propre, range.jeu, range.chromatiques),
        venu: { jeu: range.jeu, run: range.nomRun, date: range.date },
      };
    }),
  }));
}

function vue() {
  const connus = new Set(dansLaBanque().map((p) => p.octets));
  return { boites: vueDeBanque(), parties: [...parties.values()].map((p) => vueDePartie(p, connus)) };
}

function partie(id) {
  const trouvee = parties.get(id);
  if (!trouvee) throw new Souci("Cette run n'existe plus.");
  return trouvee;
}

/** Après un ajout dans la banque : seuls les nouveaux Pokémon sont lus. */
async function relire() {
  await completerLecture();
  return vue();
}

const notice = (espece, jeu) => pokedex.notice(jeuxDuPokemon(espece, jeu), espece, langue());

/** « boite » null : l'équipe. « place » null : tous ceux de la boîte. */
async function copier(id, boite, place) {
  const { run, fiche, sauvegarde } = partie(id);
  const places = boite === null ? sauvegarde.equipe : (sauvegarde.boites[boite]?.places ?? []);
  const choisis = (place === null ? places : [places[place]]).filter(Boolean);
  const copies = banque.ranger(
    choisis.map((pokemon) => ({
      octets: pokemon.octets,
      generation: pokemon.generation,
      jeu: run.jeu,
      run: run.id,
      nomRun: run.nom,
      date: Date.now(),
      chromatiques: run.options?.chromatiques,
      propre: banque.changements(pokemon, fiche, run.options),
    })),
  );
  return { copies, vue: await relire() };
}

const puisVoir =
  (faire) =>
  (...args) => {
    faire(...args);
    return vue();
  };

module.exports = {
  ouvrir,
  vue,
  relire,
  partie,
  refusDeRecevoir,
  jeuxDuPokemon,
  notice,
  copier,
  deplacer: puisVoir(banque.deplacer),
  relacher: puisVoir(banque.relacher),
  nommer: puisVoir(banque.nommer),
};
