// Les familles de jeux : ceux d'une même famille partagent leurs fichiers, leurs options et leurs
// règles. Utilisé aussi par la page.
const GENERATION = {
  rs: 3,
  e: 3,
  el: 3,
  ie: 3,
  sg: 3,
  wt: 3,
  frlg: 3,
  rr: 3,
  dp: 4,
  pt: 4,
  rp: 4,
  hgss: 4,
  nb: 5,
  nb2: 5,
  bb2: 5,
  bz: 5,
  xy: 6,
  oras: 6,
  sm: 7,
  usum: 7,
};
const generation = (famille) => GENERATION[famille];
const consoleDe = (famille) => (generation(famille) < 4 ? "gba" : generation(famille) < 6 ? "ds" : "3ds");
/** Numéro du dernier Pokémon connu de ces jeux. */
const DERNIERS = {
  3: 386,
  4: 493,
  5: 649,
  6: 721,
  sm: 802,
  usum: 807,
  ie: 898,
  sg: 1025,
  wt: 1034,
  rr: 1026,
  bb2: 1025,
};
const dernierPokemon = (famille) => DERNIERS[famille] ?? DERNIERS[generation(famille)];
/**
 * Les règles d'IronMon sont communes à certains jeux : Diamant et Perle suivent Platine, Ultra-Soleil et
 * Ultra-Lune suivent Soleil et Lune. Un hack suit le jeu dont il est tiré : Boundless Black 2 et
 * Blaze Black 2 Redux suivent Noir 2, Renegade Platinum suit Platine, Emerald Legacy et
 * Inclement Emerald et Wishes of Tomorrow suivent Émeraude, SoulGold suit HeartGold, Radical Red suit Rouge Feu.
 */
const REGLES = {
  usum: "sm",
  dp: "pt",
  bb2: "nb2",
  bz: "nb2",
  rp: "pt",
  el: "e",
  ie: "e",
  sg: "hgss",
  wt: "e",
  rr: "frlg",
};
const reglesDe = (famille) => REGLES[famille] ?? famille;
module.exports = { GENERATION, generation, dernierPokemon, consoleDe, reglesDe };
