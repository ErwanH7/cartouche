// Ce que l'appli fait quand une partie commence, change ou se termine.
const relance = require("../lib/relance.cjs");
const rom = require("../lib/rom.cjs");
const runs = require("../lib/runs.cjs");
const session = require("../lib/session.cjs");
const volume = require("../lib/volume.cjs");
const commun = require("./commun.cjs");
const { limiteDe, optionsDe, phraseLimite, reglesDe } = require("./defi.cjs");
const { envoyerFiche, pousser } = require("./etat.cjs");
const { tourFiche } = require("./fiche.cjs");
const { jeu } = require("./jeux.cjs");
const { reglages } = require("./reglages.cjs");
const { dire, direEnJeu, fermerPastille } = require("./messages.cjs");
const { arreterVeille, commencerVeille } = require("./raccourcis.cjs");

/** La partie déjà annoncée, reconnue à son programme. */
let annonce = 0;

session.ev.on("maj", () => {
  const c = session.courante();
  if (c) commencerVeille();
  pousser();
  if (!c?.pret || annonce === c.pid) return;
  annonce = c.pid;
  tourFiche(c.pid);
  const joue = runs.obtenir(c.run);
  if (reglesDe(joue))
    setTimeout(() => {
      if (session.courante()?.pid === c.pid)
        relance.preparer(jeu(joue.jeu), rom.famille(joue.jeu), optionsDe(joue));
    }, 45000);
  if (reglages().son)
    volume.surManette().then((oui) => {
      if (oui)
        setTimeout(() => {
          if (session.courante()?.pid === c.pid)
            direEnJeu("Le son sort sur ta manette. Choisis ton casque ou tes enceintes dans Windows.", 6000);
        }, 5500);
    });
  const l = limiteDe(runs.obtenir(c.run));
  if (l?.nom)
    setTimeout(() => {
      if (session.courante()?.pid === c.pid) direEnJeu(phraseLimite(l));
    }, 3000);
});

session.ev.on("souci", (x) => {
  dire(x, "erreur");
});

/** Une run IronMon perdue ne sert plus : on rend la place, les statistiques restent. En cas d'échec, la run suivante s'en charge. */
function effacerPerdue(id) {
  const r = id && runs.obtenir(id);
  if (!r?.finie || !runs.estEphemere(r)) return;
  try {
    runs.alleger(r);
  } catch (e) {
    console.error("Allègement :", e.message);
  }
}

session.ev.on("fin", (erreur, id) => {
  arreterVeille();
  // « enchaine » : le jeu va rouvrir tout de suite, ou la run suivante s'en charge.
  if (!erreur && !commun.enchaine) effacerPerdue(id);
  pousser();
  fermerPastille();
  envoyerFiche(null);
  if (erreur) dire(erreur, "erreur");
  if (commun.fen && !commun.fen.isDestroyed()) {
    commun.fen.show();
    commun.fen.focus();
  }
});
