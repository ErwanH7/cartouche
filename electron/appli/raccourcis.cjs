// Les raccourcis en jeu, actifs seulement quand la fenêtre du jeu est au premier plan.
const { globalShortcut } = require("electron");
const session = require("../lib/session.cjs");
const runs = require("../lib/runs.cjs");
const cadre = require("../lib/cadre.cjs");
const premierPlan = require("../lib/premier-plan.cjs");
const { t } = require("../lib/langue.cjs");
const { charger, relancerEnJeu } = require("./parties.cjs");
const { dossierCaptures, reglages } = require("./reglages.cjs");
const { regler } = require("./changements.cjs");
const { morts, boss } = require("./compteurs.cjs");
const { direEnJeu } = require("./messages.cjs");
const commun = require("./commun.cjs");

const EN_JEU = {
  sauver: () => session.sauver(runs.RAPIDE).then(() => "Sauvegarde rapide faite"),
  charger: async () => charger(runs.RAPIDE).then(() => "Sauvegarde rapide chargée"),
  capture: () => session.capturer(dossierCaptures()).then(() => "Capture enregistrée dans Images, Cartouche"),
  vitesse: () => t`Vitesse x${session.changerVitesse()}`,
  son: () => {
    const v = !reglages().son;
    regler("son", v);
    return v ? t("Son remis") : t("Son coupé");
  },
  pause: () => session.pause(),
  mort: () => morts(session.courante().run, 1),
  boss: () => boss(session.courante().run, 1),
  menu: () => session.quitter(),
  pauseMenu: () => {
    session.ouvrirMenu().catch((e) => direEnJeu(e.message));
  },
  relancer: () => relancerEnJeu(),
  disposition: () => {
    session.changerDisposition();
  },
  inverser: () => {
    session.inverser();
  },
  pleinEcran: () => {
    commun.fen.setFullScreen(!commun.fen.isFullScreen());
  },
};

/** F12 est exclu : Windows le réserve. */
const RACCOURCIS = {
  F2: "mort",
  "Shift+F2": "boss",
  F3: "son",
  F5: "sauver",
  F6: "vitesse",
  F8: "capture",
  F9: "charger",
  F1: "menu",
  "Shift+F1": "relancer",
  F4: "pause",
  F7: "inverser",
  F10: "disposition",
  F11: "pleinEcran",
  Escape: "pauseMenu",
};

const executer = async (nom) => {
  try {
    const x = await EN_JEU[nom]();
    if (x) direEnJeu(x);
  } catch (e) {
    direEnJeu(e.message);
  }
};

let raccourcisActifs = false;

function surveiller() {
  cadre.poser();
  const c = session.courante();
  const voulu = !!c && premierPlan.pid() === c.pid;
  if (voulu === raccourcisActifs) return;
  raccourcisActifs = voulu;
  if (!voulu) return globalShortcut.unregisterAll();
  const prises = Object.entries(RACCOURCIS)
    .filter(([k, nom]) => !globalShortcut.register(k, () => executer(nom)))
    .map(([k]) => k);
  if (prises.length) direEnJeu(t`${prises.join(", ")} : touche déjà utilisée par un autre logiciel.`);
}

// Le premier plan n'est surveillé que pendant une partie.
let veille = null;

function commencerVeille() {
  veille ??= setInterval(surveiller, 250);
}

function arreterVeille() {
  surveiller();
  clearInterval(veille);
  veille = null;
}

module.exports = { EN_JEU, executer, commencerVeille, arreterVeille };
