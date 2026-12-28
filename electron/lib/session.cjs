// Lance l'émulateur d'une run et le pilote : Azahar pour la 3DS, melonDS pour la DS. Une seule partie à la fois.
const fs = require("fs");
const path = require("path");
const { spawn, execFile } = require("child_process");
const { EventEmitter } = require("events");
const rom = require("./rom.cjs");
const runs = require("./runs.cjs");
const qt = require("./qtconfig.cjs");
const cadre = require("./cadre.cjs");
const azahar = require("./azahar.cjs");
const melon = require("./melon.cjs");
const { Souci, attendre, horodatage } = require("./util.cjs");
const { t } = require("./langue.cjs");

const ev = new EventEmitter();
let s = null; // { run, pilote, proc, pret, occupe, finVoulue, menu, image, dispo, inverse, attente }
let hote = null; // { fen, fiche(run) } : la fenêtre qui accueille le jeu. Absente dans les essais du moteur.

const accueillir = (h) => {
  hote = h;
};

const piloteDe = (run) => (rom.consoleDe(run.jeu) === "ds" ? melon : azahar);

/** Relie le dossier de données de l'émulateur à la run : il ne voit alors qu'elle. */
function brancher(run, pilote = piloteDe(run)) {
  const lien = path.join(pilote.dossier(), pilote.lien);
  const cible = runs.dossierUser(run.id);
  fs.mkdirSync(path.join(cible, "states"), { recursive: true });
  let st = null;
  try {
    st = fs.lstatSync(lien);
  } catch {}
  if (st?.isSymbolicLink()) fs.unlinkSync(lien);
  else if (st) fs.renameSync(lien, `${lien}-ancien-${horodatage()}`);
  fs.symlinkSync(cible, lien, "junction");
  if (fs.realpathSync(lien).toLowerCase() !== fs.realpathSync(cible).toLowerCase())
    throw new Souci("Impossible d'isoler la run. Le jeu n'a pas été lancé, pour protéger tes sauvegardes.");
}

const dejaOuvert = (exe) =>
  new Promise((ok) =>
    execFile(
      "tasklist",
      ["/FI", `IMAGENAME eq ${exe}`, "/NH", "/FO", "CSV"],
      { windowsHide: true },
      (e, out) => ok(String(out).toLowerCase().includes(exe.toLowerCase())),
    ),
  );

async function lancer(run, origine, { etat = null, ...choix } = {}) {
  if (s) throw new Souci("Une partie est déjà en cours.");
  const pilote = piloteDe(run);
  if (await dejaOuvert(pilote.exe))
    throw new Souci(t`${pilote.nom} est déjà ouvert. Ferme-le, puis relance la partie.`);
  if (runs.empreinteMod(run.id, run.titre) !== run.mod)
    throw new Souci(
      "Les fichiers randomisés de cette run ont été modifiés ou sont incomplets. Le jeu n'a pas été lancé, pour protéger tes sauvegardes.",
    );
  if (etat !== null) runs.verifierEtat(run, etat);
  const jeu = pilote.rom(run, origine);
  const { son = true, volume = "moyen" } = choix;
  brancher(run, pilote);
  const prepare = pilote.preparer(run, jeu, { ...choix, etat });
  // La reprise automatique n'est valable qu'après un retour au menu : sinon elle pourrait être plus vieille que la sauvegarde du jeu.
  run = runs.modifier(run.id, { jouee: Date.now(), reprise: false });
  const proc = spawn(path.join(pilote.dossier(), pilote.exe), pilote.args(jeu, !!hote), {
    cwd: pilote.depuis?.(jeu) ?? pilote.dossier(),
    stdio: "ignore",
  });
  s = {
    run,
    pilote,
    proc,
    pret: false,
    occupe: false,
    vitesse: 1,
    volume,
    muet: !son,
    menu: false,
    attente: [],
    dispo: choix.disposition ?? "large",
    inverse: false,
    ...prepare,
  };
  const moi = s;
  proc.once("error", () =>
    finir(moi, t`${pilote.nom} n'a pas pu démarrer. Ton antivirus l'a peut-être bloqué.`),
  );
  proc.once("exit", () => {
    if (moi.finVoulue) return finir(moi, null);
    finir(
      moi,
      moi.pret
        ? t`${pilote.nom} s'est fermé tout seul. Tes sauvegardes sont toujours là.`
        : t`${pilote.nom} s'est fermé avant le début du jeu. Réessaie ; si cela continue, vérifie la ROM.`,
    );
  });
  ev.emit("maj");
  Promise.resolve(pilote.demarrer(moi, () => s === moi)).catch((e) =>
    console.error("Démarrage :", e.message),
  );
  integrer(moi);
  suivre(moi, etat);
}

/** Dès que les fenêtres de l'émulateur existent, elles entrent dans celle de Cartouche, invisibles jusqu'au début du jeu. */
async function integrer(moi) {
  while (hote && s === moi) {
    const l = await moi.pilote.fenetres(moi, () => s === moi);
    if (l) {
      if (s === moi)
        cadre.attacher(l, hote.fen, () => ({
          disposition: moi.dispo,
          fiche: hote.fiche(moi.run),
          ds: !!moi.pilote.ds,
          inverse: moi.inverse,
        }));
      return;
    }
    await attendre(40);
  }
}

function finir(moi, erreur) {
  if (s !== moi) return;
  s = null;
  cadre.oublier();
  moi.pilote.fini(moi.run, moi);
  ev.emit("fin", erreur, moi.run.id);
}

async function suivre(moi, etat) {
  let dernier = 0;
  while (s === moi) {
    const m = await moi.pilote.mesures(moi);
    if (s !== moi) return;
    const t = Date.now();
    if (m?.marche && (!hote || cadre.actif())) {
      if (!moi.pret) {
        moi.pret = true;
        if (cadre.actif()) cadre.montrer();
        ev.emit("maj");
        if (etat !== null) {
          await attendre(1500);
          if (s === moi) await lireEtat(etat).catch((e) => ev.emit("souci", e.message));
        }
      } else if (dernier) {
        // Temps réel passé en jeu. Un trou de plus de 5 s (veille du PC) n'est pas compté.
        const d = t - dernier;
        if (d < 5000) moi.run.temps += d;
        if (t - (moi.note || 0) > 5000) {
          moi.note = t;
          runs.modifier(moi.run.id, { temps: moi.run.temps });
        }
      }
      dernier = t;
    } else dernier = 0;
    await attendre(1000);
  }
}

async function seul(action) {
  if (!s?.pret) throw new Souci("Le jeu n'est pas encore prêt.");
  if (s.occupe) throw new Souci("Une sauvegarde est déjà en cours.");
  const moi = s;
  moi.occupe = true;
  try {
    return await action(moi);
  } finally {
    moi.occupe = false;
  }
}

/** Les émulateurs n'exécutent pas ces demandes pendant une pause. */
const enPause = async () => {
  const m = s && (await s.pilote.mesures(s));
  return !!m && !m.marche;
};

const refuserPause = async () => {
  if (await enPause()) throw new Souci("Le jeu est en pause. Reprends-le, puis recommence.");
};

/** Fait tourner le jeu sans le montrer, le temps d'une action demandée dans le menu. */
async function horsMenu(action, { rester }) {
  const moi = s;
  if (!moi?.menu) return action();
  await reveiller();
  try {
    return await action();
  } finally {
    if (s === moi && rester) {
      await basculerPause();
      await attendre(80);
      hote?.fen.focus();
    }
  }
}

const basculerPause = () => s.pilote.pause(s);

/** L'émulateur n'écoute ses touches qu'au premier plan : on le vise, on envoie ce qui attendait, puis on lève la pause. */
async function reveiller() {
  const moi = s;
  await cadre.viser();
  await attendre(120);
  for (const f of moi.attente.splice(0)) f();
  for (let essai = 0; essai < 3 && s === moi; essai++) {
    await basculerPause();
    await enPause();
    // Le compteur de l'émulateur ne change qu'une fois par seconde : rappuyer plus tôt remettrait la pause.
    for (let i = 0; i < 18; i++) {
      await attendre(100);
      if (!(await enPause())) return;
    }
    await cadre.viser();
    await attendre(120);
  }
}

/** Le menu par-dessus le jeu : image figée, pause, puis la fenêtre du jeu s'efface. */
async function ouvrirMenu() {
  const moi = s;
  if (!moi?.pret || moi.menu || moi.occupe || !cadre.actif()) return false;
  moi.menu = true;
  if (!(await enPause())) {
    moi.image = await moi.pilote.capture(moi).catch(() => null);
    if (s !== moi) return false;
    await basculerPause();
    await attendre(80);
  }
  await cadre.cacher();
  if (s !== moi) return false;
  hote.fen.focus();
  ev.emit("maj");
  return true;
}

async function reprendre() {
  const moi = s;
  if (!moi?.menu) return;
  await cadre.montrer();
  await reveiller();
  if (s !== moi) return;
  moi.menu = false;
  ev.emit("maj");
}

/** Passe d'une disposition des écrans à la suivante. */
function changerDisposition() {
  const l = Object.keys(qt.DISPOSITIONS);
  const v = l[(l.indexOf(s.dispo) + 1) % l.length];
  envoyer("disposition");
  s.dispo = v;
  cadre.poser(true);
  ev.emit("maj");
  return v;
}

/** L'émulateur ne sait que passer à la disposition suivante : on avance jusqu'à la bonne. */
function choisirDisposition(voulue) {
  if (!s?.pret || !Object.hasOwn(qt.DISPOSITIONS, voulue)) return;
  while (s.dispo !== voulue) changerDisposition();
}

/** Échange les deux écrans. */
function inverser() {
  if (!s?.pret) return;
  envoyer("inverser");
  s.inverse = !s.inverse;
  cadre.poser(true);
  ev.emit("maj");
}

const sauver = (n) => horsMenu(() => ecrireEtat(n), { rester: true });

async function charger(n) {
  if (s) runs.verifierEtat(s.run, n);
  await horsMenu(() => lireEtat(n), { rester: false });
  if (s?.menu) {
    cadre.montrer();
    s.menu = false;
    ev.emit("maj");
  }
}

async function ecrireEtat(n) {
  return seul(async (moi) => {
    await refuserPause();
    const f = runs.fichierEtat(moi.run, n);
    const prec = f + ".prec";
    let png = null;
    // Juste après une autre sauvegarde, Azahar peut refuser la première demande.
    for (let i = 0; i < 3 && !png; i++) {
      try {
        png = await moi.pilote.capture(moi);
      } catch {
        await attendre(400);
      }
    }
    const existait = fs.existsSync(f);
    if (existait) {
      fs.rmSync(prec, { force: true });
      fs.renameSync(f, prec);
    }
    let bon = false;
    try {
      bon = await moi.pilote.sauver(moi, n, f);
    } catch {}
    if (!bon) {
      if (existait) {
        fs.rmSync(f, { force: true });
        fs.renameSync(prec, f);
      }
      throw new Souci("La sauvegarde a échoué. L'ancienne a été conservée.");
    }
    runs.noterEtat(moi.run, n, png);
    ev.emit("maj");
  });
}

async function lireEtat(n) {
  return seul(async (moi) => {
    await refuserPause();
    runs.verifierEtat(moi.run, n);
    let bon = false;
    try {
      bon = await moi.pilote.charger(moi, n);
    } catch {}
    if (!bon) throw new Souci(t`${moi.pilote.nom} a refusé de charger cette sauvegarde.`);
  });
}

async function capturer(dossier) {
  if (!s?.pret) throw new Souci("Le jeu n'est pas encore prêt.");
  await refuserPause();
  let png;
  try {
    png = await s.pilote.capture(s, true);
  } catch {
    throw new Souci("La capture a échoué. Réessaie.");
  }
  fs.mkdirSync(dossier, { recursive: true });
  const f = path.join(dossier, `${s.run.nom.replace(/[\\/:*?"<>|]/g, "")} ${horodatage()}.png`);
  fs.writeFileSync(f, png);
  return f;
}

/** Demande au pilote de l'émulateur ; pendant le menu, la demande attend la reprise. */
const envoyer = (quoi, ...args) => {
  const moi = s;
  const f = () => moi.pilote[quoi](moi, ...args);
  if (moi.menu) return void moi.attente.push(f);
  if (f() === false) throw new Souci("La fenêtre du jeu est introuvable.");
};

function mettreSon(actif) {
  if (!s?.pret || s.muet === !actif || process.env.CARTOUCHE_MUET) return;
  envoyer("son", actif);
  s.muet = !actif;
}

function mettreVolume(volume) {
  if (!s) return;
  s.volume = volume;
  if (s.pret && !process.env.CARTOUCHE_MUET) envoyer("volume");
}

/** Sans « v » : la vitesse suivante, puis retour à la normale. */
function changerVitesse(v) {
  if (!s?.pret) throw new Souci("Le jeu n'est pas encore prêt.");
  const l = s.pilote.vitesses;
  if (!l.includes(v)) v = l[(l.indexOf(s.vitesse) + 1) % l.length];
  s.vitesse = v;
  envoyer("vitesse", v);
  ev.emit("maj");
  return v;
}

const pause = () => {
  if (!s?.pret) throw new Souci("Le jeu n'est pas encore prêt.");
  envoyer("pause");
};

/** Boutons de manette tenus, lus par la page. Rien ne passe pendant le menu. */
const boutons = (masque) => {
  if (s?.pret) s.pilote.boutons(s, s.menu ? 0 : masque);
};

/** De quoi lire l'équipe, le combat et le sac dans la mémoire du jeu, ou null. */
const memoire = async (famille) => (s?.pret ? s.pilote.memoire(s, famille) : null);

/** Retour au menu : état de reprise, puis fermeture normale de l'émulateur. */
async function quitter({ reprise = true } = {}) {
  const moi = s;
  if (!moi || moi.finVoulue) return;
  moi.finVoulue = true;
  ev.emit("maj");
  const r = runs.obtenir(moi.run.id);
  if (moi.pret && reprise && !(r.finie && runs.estEphemere(r))) {
    // En pause, on relance le jeu le temps de créer la reprise.
    if (moi.menu || (await enPause())) await reveiller();
    else if (moi.pilote.ds) moi.image = await moi.pilote.capture(moi).catch(() => null);
    cadre.cacher();
    try {
      await ecrireEtat(runs.REPRISE);
      runs.modifier(moi.run.id, { reprise: true });
    } catch {
      ev.emit(
        "souci",
        "La reprise automatique n'a pas pu être créée. Ta sauvegarde faite dans le jeu est intacte.",
      );
    }
  }
  if (s !== moi) return;
  runs.modifier(moi.run.id, { temps: moi.run.temps });
  // Comme la croix de la fenêtre : l'émulateur termine proprement.
  cadre.cacher();
  await cadre.detacher();
  moi.pilote.fermer(moi);
  for (let i = 0; i < 60 && s === moi; i++) await attendre(250);
  if (s === moi) moi.proc.kill();
}

const courante = () =>
  s && {
    run: s.run.id,
    pret: s.pret,
    pid: s.proc.pid,
    temps: s.run.temps,
    vitesse: s.vitesse,
    vitesses: s.pilote.vitesses,
    menu: s.menu,
    fin: !!s.finVoulue,
    integre: cadre.actif(),
    fiche: !!hote?.fiche(s.run),
    disposition: s.dispo,
    inverse: s.inverse,
    console: s.pilote.ds ? "ds" : "3ds",
    relais: !!(s.pilote.ds || s.relais),
  };

const image = () => s?.image ?? null;

module.exports = {
  accueillir,
  ouvrirMenu,
  reprendre,
  changerDisposition,
  choisirDisposition,
  mettreVolume,
  image,
  ev,
  lancer,
  sauver,
  charger,
  capturer,
  quitter,
  courante,
  inverser,
  boutons,
  memoire,
  brancher,
  mettreSon,
  changerVitesse,
  pause,
};
