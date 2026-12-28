// L'ordre des jeux à l'accueil : celui choisi par le joueur, sinon le plus joué en premier.
const rom = require("./rom.cjs");

const place = (l, x) => (l.includes(x) ? l.indexOf(x) : l.length);

function trier(jeux, choisi, runs) {
  const temps = {};
  for (const r of runs) temps[r.jeu] = (temps[r.jeu] ?? 0) + (r.temps ?? 0);
  return [...jeux].sort(
    (a, b) =>
      place(choisi, a.cle) - place(choisi, b.cle) ||
      (temps[b.cle] ?? 0) - (temps[a.cle] ?? 0) ||
      rom.ordre(a.cle) - rom.ordre(b.cle),
  );
}

/** Une console à la fois est rangée : l'ordre des autres ne bouge pas. */
const ranger = (choisi, cles) => [...cles, ...choisi.filter((c) => !cles.includes(c))];

module.exports = { trier, ranger };
