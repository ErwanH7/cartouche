// Tout ce que la page affiche, envoyé d'un bloc à chaque changement.
const fs = require("fs");
const { app } = require("electron");
const runs = require("../lib/runs.cjs");
const touches = require("../lib/touches.cjs");
const combinaisons = require("../lib/combinaisons.cjs");
const outils = require("../lib/outils.cjs");
const session = require("../lib/session.cjs");
const prereglages = require("../lib/prereglages.cjs");
const obs = require("../lib/obs.cjs");
const visuels = require("../lib/visuels.cjs");
const rom = require("../lib/rom.cjs");
const { trier } = require("../lib/ordre.cjs");
const relance = require("../lib/relance.cjs");
const { t } = require("../lib/langue.cjs");
const { reglages, langueVoulue, nouveautesNonLues } = require("./reglages.cjs");
const { leDossier, consolesUtiles, jeux } = require("./jeux.cjs");
const { tirageDe, optionsDe, limiteDe, reglesDe, soinsDe } = require("./defi.cjs");
const { graphismesDe } = require("./graphismes.cjs");
const commun = require("./commun.cjs");

function etat() {
  // Un jeu sans sa ROM n'a pas de place dans le menu. Il revient avec ses runs dès que la ROM est là.
  const liste = runs.lister();
  const g = reglages();
  const lesTouches = touches.completer(g.touches);
  const d = leDossier();
  const la = (x) => fs.existsSync(x.chemin);
  return {
    reglages: {
      ...g,
      touches: lesTouches,
      raccourcis: combinaisons.completer(g.raccourcis, lesTouches.clavier),
    },
    langue: langueVoulue(),
    version: app.getVersion(),
    maj: commun.maj.etat(),
    nouveautes: nouveautesNonLues(),
    carte: commun.carte,
    prets: consolesUtiles().every((c) => outils.prets(c)),
    tache: commun.tache && { ...commun.tache, texte: t(commun.tache.texte) },
    session: session.courante(),
    tirage: tirageDe(session.courante()),
    enchaine: commun.enchaine,
    mesPrereglages: prereglages.lister(),
    supprimees: runs.supprimees(),
    adresseObs: obs.ADRESSE,
    outils: Object.values(outils.outils).map(({ nom, version, licence, depot }) => ({
      nom,
      version,
      licence,
      depot,
    })),
    dossier: d.chemin,
    absents: jeux()
      .filter((j) => !la(j))
      .map((j) => t(j.nom)),
    autres: d.autres
      .filter((x) => la(x) && !jeux().some((j) => j.chemin === x.chemin))
      .map(({ cle, console: c, nom }) => ({ cle, console: c, nom: t(nom), logo: visuels.versionLogo(cle) })),
    jeux: trier(jeux().filter(la), g.ordre, liste).map((j) => {
      const choix = g.fonds?.[j.cle] ?? "auto";
      const f = visuels.fond(j.cle, choix, liste);
      return {
        cle: j.cle,
        nom: t(j.nom),
        console: rom.consoleDe(j.cle),
        famille: rom.famille(j.cle),
        intacte: j.intacte,
        depart: relance.aDepart(j.cle),
        logo: visuels.versionLogo(j.cle),
        choixFond: choix,
        graphismes: graphismesDe(j.cle),
        illustration: !!visuels.deRom(j.cle, "fond"),
        fond: f && { genre: f.genre, version: f.version },
      };
    }),
    // La seed et le journal restent hors de l'interface tant que l'utilisateur ne les demande pas.
    runs: liste.map(({ seed, mod, niveaux, tombes, ...r }) => ({
      ...r,
      ephemere: runs.estEphemere(r),
      options: optionsDe(r),
      morts: r.morts ?? 0,
      limite: limiteDe({ ...r, niveaux }),
      regles: reglesDe(r),
      soins: soinsDe(r),
      meneur: r.meneur ? { nom: r.meneur.n[langueVoulue() === "en" ? 1 : 0], niveau: r.meneur.niveau } : null,
      emplacements: runs.emplacements(r),
    })),
  };
}

const pousser = () => {
  if (commun.fen && !commun.fen.isDestroyed()) commun.fen.webContents.send("etat", etat());
};

const envoyerFiche = (v) => {
  if (commun.fen && !commun.fen.isDestroyed()) commun.fen.webContents.send("fiche", v);
};

module.exports = { etat, pousser, envoyerFiche };
