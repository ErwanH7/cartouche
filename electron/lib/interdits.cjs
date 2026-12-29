// Ce que les règles d'IronMon interdisent à ton Pokémon, selon le jeu et la difficulté. Mêmes seuils que
// regles.json.
// Sources : gist valiant-code (« Banned Abilities », « No Uber Strong Mons ») et gist UTDZac pour chaque
// jeu.
const { t } = require("./langue.cjs");
const { plafond } = require("./favoris.cjs");
const { generation } = require("./familles.cjs");
const PHYSIQUES = [37, 74];
const FORTS = [185, 168, 169];
const DEFENSIFS = [4, 75, 98]; // Coloforce, Force Pure ; Amour Filial, Protéen, Toison Épaisse ; Armurbaston, Coque Armure, Garde Magik

/** Un message court, ou null si tout va bien. « evolue » : il a encore une évolution devant lui. */
function alerte({ famille, niveau, talent, nomTalent, total, evolue }) {
  const survie = niveau === "survie";
  const six = generation(famille) === 6;
  if ((!survie && niveau !== "kaizo") || !total) return null;
  const interdit = six
    ? (PHYSIQUES.includes(talent) && total > 450) ||
      (FORTS.includes(talent) && total > 525) ||
      (survie && DEFENSIFS.includes(talent) && total >= 400)
    : survie && [...PHYSIQUES, ...FORTS, ...DEFENSIFS].includes(talent) && total >= 400;
  if (interdit) return t`Talent interdit : ${nomTalent}`;
  if (!six && PHYSIQUES.includes(talent) && total > (evolue ? 410 : 399))
    return t`${nomTalent} : pas d'attaque physique`;
  return total > plafond(famille) ? t`Trop fort : ${plafond(famille)} au plus, sauf par évolution` : null;
}

module.exports = { alerte };
