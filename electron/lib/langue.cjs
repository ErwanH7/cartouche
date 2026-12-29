// Langue de l'appli. Le français écrit dans le code est la clé ; en.json donne l'anglais. Partagé avec
// l'interface, sans dépendance à Node.
// t("Texte") ou t`Texte ${valeur}` (clé « Texte {0} »). Une clé absente reste en français.
const ANGLAIS = require("./en.json");
let courante = "fr";

const definir = (l) => {
  courante = l === "en" ? "en" : "fr";
};

function t(s, ...valeurs) {
  const cle = typeof s === "string" ? s : s.reduce((a, p, i) => `${a}{${i - 1}}${p}`);
  const m = courante === "en" && Object.hasOwn(ANGLAIS, cle) ? ANGLAIS[cle] : cle;
  return valeurs.length ? m.replace(/\{(\d)\}/g, (_, i) => valeurs[i]) : m;
}

/** 0 mort, 1 mort, 2 morts ; mais 0 deaths, 1 death, 2 deaths. */
const compter = (n, mot) => `${n} ${t(mot)}${(courante === "en" ? n !== 1 : n > 1) ? "s" : ""}`;
const region = () => (courante === "en" ? "en-GB" : "fr-FR");
module.exports = { t, definir, compter, region, langue: () => courante, EN: ANGLAIS };
