// Les messages au joueur, dans la page ou par-dessus le jeu, et les opérations longues.
const path = require("path");
const { BrowserWindow, screen } = require("electron");
const { t } = require("../lib/langue.cjs");
const { Souci } = require("../lib/util.cjs");
const { reglages } = require("./reglages.cjs");
const { pousser } = require("./etat.cjs");
const commun = require("./commun.cjs");

const dire = (texte, genre = "info") => {
  if (commun.fen && !commun.fen.isDestroyed())
    commun.fen.webContents.send("message", { texte: t(texte), genre });
};

/** Petit message par-dessus le jeu, dans le style de l'appli. Il ne prend ni le clavier ni la souris. */
let pastille;
let cachePastille;

function direEnJeu(texte) {
  if (!pastille || pastille.isDestroyed()) {
    pastille = new BrowserWindow({
      width: 460,
      height: 90,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      focusable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
    });
    pastille.setIgnoreMouseEvents(true);
    pastille.setAlwaysOnTop(true, "screen-saver");
  }
  const { x, y, width } = screen.getDisplayMatching(commun.fen.getBounds()).bounds;
  pastille.setBounds({ x: x + Math.round((width - 460) / 2), y: y + 14, width: 460, height: 90 });
  pastille
    .loadFile(path.join(__dirname, "..", "pastille.html"), {
      query: { texte: t(texte), theme: reglages().theme },
    })
    .then(() => {
      if (pastille && !pastille.isDestroyed()) pastille.showInactive();
    })
    .catch(() => {});
  clearTimeout(cachePastille);
  cachePastille = setTimeout(() => {
    if (pastille && !pastille.isDestroyed()) pastille.hide();
  }, 2300);
}

/** Une fenêtre cachée garde environ 60 Mo : elle est recréée à la prochaine partie. */
function fermerPastille() {
  clearTimeout(cachePastille);
  pastille?.destroy();
  pastille = null;
}

/** Fait une opération longue en affichant où elle en est. Une seule à la fois. */
async function travail(texte, f) {
  if (commun.tache) throw new Souci("Une opération est déjà en cours. Attends qu'elle se termine.");
  commun.tache = { texte, part: null };
  pousser();
  try {
    return await f((x) => {
      commun.tache = x;
      pousser();
    });
  } finally {
    commun.tache = null;
    pousser();
  }
}

module.exports = { dire, direEnJeu, fermerPastille, travail };
