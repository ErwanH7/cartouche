const { pousser } = require("../etat.cjs");

/** Chaque action de la liste renvoie l'état à la page une fois finie. */
const puisPousser = (actions) =>
  Object.fromEntries(
    Object.entries(actions).map(([nom, faire]) => [
      nom,
      async (...args) => {
        const resultat = await faire(...args);
        pousser();
        return resultat;
      },
    ]),
  );

module.exports = { puisPousser };
