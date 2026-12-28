// Règles du catalogue d'options, partagées par le moteur et par l'interface. Aucune dépendance à Node ici.
// Un identifiant sans « moteur » est le nom exact du réglage dans la classe Settings d'UPR FVX.
// « pour » : familles de jeux concernées (familles.cjs). Sans « pour », l'option existe partout.
const { categories, prereglages, conflits: CONFLITS } = require("./catalogue.json");
const { prereglages: officiels } = require("./ironmon.json");
const { generation, reglesDe } = require("./familles.cjs");
const TOUTES = categories.flatMap((c) => c.options.map((o) => ({ ...o, pour: o.pour ?? c.pour })));
const parId = new Map(TOUTES.map((o) => [o.id, o]));
const defaut = (o) => (o.type === "choix" ? o.choix[0][0] : o.defaut);
const DEFAUTS = Object.fromEntries(TOUTES.map((o) => [o.id, defaut(o)]));

const PREREGLAGES = Object.fromEntries(
  Object.entries(prereglages).map(([k, v]) => [k, { ...DEFAUTS, ...v }]),
);

/** Les quatre niveaux d'IronMon, avec les réglages officiels de chaque jeu. Ultra-Soleil et Ultra-Lune suivent ceux de Soleil et Lune. */
const IRONMON = { standard: "Standard", ultimate: "Ultimate", kaizo: "Kaizo", survie: "Survival" };

const reglesIronmon = (famille) => {
  const p = officiels[reglesDe(famille)];
  return Object.keys(IRONMON).map((niveau) => ({
    id: `ironmon-${niveau}`,
    niveau,
    nom: `IronMon ${IRONMON[niveau]}`,
    options: completer({ ...DEFAUTS, ...p.tous, ...p[niveau], ironmon: niveau, strict: true }),
  }));
};

const existe = (o, famille) => !o.pour || o.pour.includes(famille);

/** Catégories et options d'un jeu. Un choix peut porter un second nom pour les jeux d'avant Alola, qui n'ont pas d'îles. */
const pourJeu = (famille) =>
  categories
    .map((c) => ({
      ...c,
      options: c.options
        .map((o) => parId.get(o.id))
        .filter((o) => existe(o, famille))
        .map((o) =>
          o.choix
            ? { ...o, choix: o.choix.map(([v, n, n6]) => [v, n6 && generation(famille) < 7 ? n6 : n]) }
            : o,
        ),
    }))
    .filter((c) => c.options.length);

const permis = (o, v) =>
  o.type === "choix"
    ? o.choix.some(([x]) => x === v)
    : o.type === "oui"
      ? typeof v === "boolean"
      : Number.isInteger(v) && v >= o.min && v <= o.max;

/** Complète avec les valeurs par défaut et oublie ce qui n'existe plus : un préréglage reste utilisable d'une version à l'autre. */
const completer = (o) =>
  Object.fromEntries(
    TOUTES.map((d) => [d.id, Object.hasOwn(o, d.id) && permis(d, o[d.id]) ? o[d.id] : defaut(d)]),
  );

/** Une option ne compte que si elle existe dans ce jeu, si celle dont elle dépend est active (« si ») et si rien ne la contredit (« sauf »). */
const active = (d, o, famille) =>
  existe(d, famille) && (!d.si || remplie(d.si, o, famille)) && !d.sauf?.some((s) => remplie(s, o, famille));

/** « Option » (activée) ou « Option=VALEUR ». */
function remplie(si, o, famille) {
  const [id, v] = si.split("=");
  const p = parId.get(id);
  return active(p, o, famille) && (v ? o[id] === v : p.type === "oui" ? o[id] : o[id] !== defaut(p));
}

/** Associations que FVX ne supporte pas (il plante ou tourne sans fin) : l'appli les refuse avant de commencer. */
const conflits = (o, famille) =>
  CONFLITS.filter((c) => c.si.every((s) => remplie(s, o, famille))).map((c) => c.texte);

module.exports = {
  IRONMON,
  reglesIronmon,
  TOUTES,
  DEFAUTS,
  PREREGLAGES,
  defaut,
  pourJeu,
  permis,
  completer,
  active,
  remplie,
  conflits,
};
