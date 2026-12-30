// La banque : les Pokémon gardés hors des sauvegardes, dans des boîtes à part. Chacun garde ses octets
// d'origine, et ce que sa run avait changé, car la run peut disparaître.
const path = require("path");
const { execFile } = require("child_process");
const chemins = require("./chemins.cjs");
const { nature, seuilShiny } = require("./suivi.cjs");
const { Souci, lire, ecrire } = require("./util.cjs");

const PLACES = 30;
const fichier = path.join(chemins.base, "banque.json");
const outil = path
  .join(__dirname, "..", "outil-banque.exe")
  .replace("app.asar" + path.sep, "app.asar.unpacked" + path.sep);
const REPONSE_MAX = 200 * 2 ** 20;

/** Fait lire des sauvegardes et des Pokémon rangés par PKHeX (dossier banque). */
const interroger = (demande) =>
  new Promise((resoudre, rejeter) => {
    const lecture = execFile(outil, { maxBuffer: REPONSE_MAX, windowsHide: true }, (erreur, sortie) => {
      if (!erreur) return resoudre(JSON.parse(sortie));
      console.error("Banque :", erreur.message);
      rejeter(new Souci("Impossible de lire tes sauvegardes."));
    });
    lecture.stdin.on("error", () => {}); // l'outil arrêté : l'erreur arrive au-dessus
    lecture.stdin.end(JSON.stringify(demande));
  });

/* ---- Ce que la run a changé ---- */

const courbeCommune = (options) => !!options?.StandardizeEXPCurves || options?.EvolutionsMod === "RANDOM";

/** Avec une courbe commune : n³ points au niveau n, et un quart de plus pour les légendaires. */
const pointsCommuns = (niveau, legendaire) => (legendaire ? Math.floor((5 * niveau ** 3) / 4) : niveau ** 3);

function niveauCommun(experience, legendaire) {
  let niveau = 1;
  while (niveau < 100 && pointsCommuns(niveau + 1, legendaire) <= experience) niveau++;
  return niveau;
}

const especeDe = (fiche, { espece, forme }) => fiche?.especes[`${espece}-${forme}`] ?? fiche?.especes[espece];

/** Les points qui gardent son niveau à un Pokémon envoyé, ou null si le jeu a ses courbes d'origine. */
function experienceDansLeJeu({ niveau, experience, ...pokemon }, fiche, options) {
  const espece = especeDe(fiche, pokemon);
  if (!espece || !courbeCommune(options)) return null;
  if (niveauCommun(experience, !!espece.l) === niveau) return experience;
  return pointsCommuns(niveau, !!espece.l);
}

/** « fiche » : les données de la version randomisée. Null si le jeu est celui d'origine. */
function changements(pokemon, fiche, options) {
  const espece = especeDe(fiche, pokemon);
  if (!espece) return null;
  const attaques = pokemon.attaques.map(({ id }) => fiche.attaques[id]);
  return {
    types: espece.t,
    base: espece.s,
    // Ailleurs que sur GBA, le Pokémon porte déjà le numéro de son vrai talent.
    talent: espece.k ? espece.k[pokemon.secondTalent ? 1 : 0] || espece.k[0] : null,
    attaques: attaques.map((a) => (a ? { type: a[2], pp: a[6] } : null)),
    niveau: courbeCommune(options) ? niveauCommun(pokemon.experience, !!espece.l) : null,
  };
}

function statistiques({ espece, base, individuelles, effort, niveau, numeroNature }) {
  const effet = nature(numeroNature);
  return base.map((valeur, i) => {
    const brute = Math.floor(((2 * valeur + individuelles[i] + Math.floor(effort[i] / 4)) * niveau) / 100);
    if (i === 0) return espece === MUNJA ? 1 : brute + niveau + 10;
    const pourcent = effet?.haut === i ? 110 : effet?.bas === i ? 90 : 100;
    return Math.floor(((brute + 5) * pourcent) / 100);
  });
}
const MUNJA = 292;

/** Le Pokémon tel que son jeu le montre. « talents » : tous les noms, dans la langue de l'appli. */
function decrire(pokemon, propre, { famille, chromatiques, talents }) {
  const { octets: _octets, secondTalent: _second, ...reste } = pokemon;
  const vu = {
    ...reste,
    types: propre?.types ?? pokemon.types,
    base: propre?.base ?? pokemon.base,
    talent: talents[propre?.talent] ?? pokemon.talent,
    niveau: propre?.niveau ?? pokemon.niveau,
    shiny: pokemon.eclat < seuilShiny(famille, chromatiques),
    effetNature: nature(pokemon.numeroNature),
    attaques: pokemon.attaques.map(({ plus, ...attaque }, i) => {
      const changee = propre?.attaques[i];
      if (!changee) return attaque;
      return { ...attaque, type: changee.type, ppMax: changee.pp + Math.floor((changee.pp * plus) / 5) };
    }),
  };
  return { ...vu, stats: statistiques(vu) };
}

/* ---- Les boîtes ---- */

const boiteVide = () => ({ nom: "", places: Array(PLACES).fill(null) });
const pleine = (boite) => boite.places.every(Boolean);

const inutilisee = (boite) => !boite.nom && !boite.places.some(Boolean);

/** Il y a toujours une boîte vide à la fin, et une seule, pour ranger la suite. */
function completer(boites) {
  while (boites.length > 1 && boites.slice(-2).every(inutilisee)) boites.pop();
  if (!boites.length || boites.at(-1).places.some(Boolean)) boites.push(boiteVide());
  return boites;
}

const boites = () => completer(lire(fichier, { boites: [] }).boites);
const garder = (liste) => ecrire(fichier, { version: 1, boites: completer(liste) });

function placeDe(liste, { boite, place }) {
  if (!liste[boite] || !Number.isInteger(place) || place < 0 || place >= PLACES)
    throw new Souci("Cette place n'existe pas.");
  return liste[boite].places;
}

/** Range les Pokémon aux premières places libres, sans reprendre ceux qui y sont déjà tels quels. */
function ranger(pokemon) {
  const liste = boites();
  const connus = new Set(liste.flatMap((b) => b.places).map((p) => p?.octets));
  const nouveaux = pokemon.filter((p) => !connus.has(p.octets));
  for (const nouveau of nouveaux) {
    const boite = liste.find((b) => !pleine(b)) ?? completer(liste).at(-1);
    boite.places[boite.places.indexOf(null)] = nouveau;
  }
  if (nouveaux.length) garder(liste);
  return nouveaux.length;
}

/** Deux Pokémon échangent leur place si l'arrivée est prise. */
function deplacer(de, vers) {
  const liste = boites();
  const depart = placeDe(liste, de);
  const arrivee = placeDe(liste, vers);
  [depart[de.place], arrivee[vers.place]] = [arrivee[vers.place], depart[de.place]];
  garder(liste);
}

function relacher(ou) {
  const liste = boites();
  placeDe(liste, ou)[ou.place] = null;
  garder(liste);
}

function nommer(numero, nom) {
  const liste = boites();
  if (!liste[numero]) throw new Souci("Cette place n'existe pas.");
  liste[numero].nom = String(nom ?? "")
    .trim()
    .slice(0, 24);
  garder(liste);
}

module.exports = {
  interroger,
  changements,
  experienceDansLeJeu,
  decrire,
  boites,
  ranger,
  deplacer,
  relacher,
  nommer,
};
