// La fenêtre de Cartouche.
const path = require("path");
const { app, BrowserWindow } = require("electron");
const cadre = require("../lib/cadre.cjs");
const session = require("../lib/session.cjs");
const commun = require("./commun.cjs");
const { reglesDe } = require("./defi.cjs");
const { dire, fermerPastille } = require("./messages.cjs");
const { reglages } = require("./reglages.cjs");

const ICONE = path.join(__dirname, "..", "icone.ico");
/** Windows retient une icône par identifiant : la version de développement a le sien, sinon le logo d'Electron reste dans la barre des tâches. */
const ID = app.isPackaged ? "Ismalav.Cartouche.Console" : "Ismalav.Cartouche.Dev";

const basculerPleinEcran = () => commun.fen.setFullScreen(!commun.fen.isFullScreen());

function ouvrirFenetre() {
  const fen = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#101418",
    autoHideMenuBar: true,
    title: "Cartouche",
    icon: ICONE,
    fullscreen: !process.env.CARTOUCHE_FENETRE,
    webPreferences: {
      preload: path.join(__dirname, "..", "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  if (app.isPackaged)
    fen.setAppDetails({
      appId: ID,
      appIconPath: process.execPath,
      appIconIndex: 0,
      relaunchCommand: `"${process.execPath}"`,
      relaunchDisplayName: "Cartouche",
    });
  else fen.setAppDetails({ appId: ID, appIconPath: ICONE, appIconIndex: 0 });
  fen.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  fen.webContents.on("will-navigate", (e) => e.preventDefault());
  fen.loadFile(path.join(__dirname, "..", "..", "dist", "index.html"));
  fen.on("close", (e) => {
    if (session.courante()) {
      e.preventDefault();
      dire(
        "Une partie est en cours. Appuie sur Échap, puis Retour à l'accueil, avant de fermer Cartouche.",
        "erreur",
      );
    } else if (commun.tache) {
      e.preventDefault();
      dire("Une opération est en cours. Attends qu'elle se termine.", "erreur");
    }
  });
  // Sans IronMon, le jeu prend toute la place.
  session.accueillir({ fen, fiche: (run) => reglages().fiche && !!reglesDe(run) });
  // Un clic sur la fiche ne doit pas priver le jeu du clavier.
  fen.on("focus", () => {
    const c = session.courante();
    if (c?.pret && !c.menu && !c.fin) setTimeout(() => commun.saisie || cadre.viser(), 60);
  });
  for (const x of ["move", "resize", "restore", "enter-full-screen", "leave-full-screen"])
    fen.on(x, () => cadre.poser());
  fen.on("closed", () => fermerPastille());
  fen.webContents.on("before-input-event", (e, i) => {
    if (i.type === "keyDown" && i.key === "F11") {
      e.preventDefault();
      basculerPleinEcran();
    }
  });

  commun.fen = fen;
}

module.exports = { ID, basculerPleinEcran, ouvrirFenetre };
