// Lance Azahar sur une run et le pilote. Une seule partie à la fois.
const fs = require("fs"), path = require("path"), { spawn, execFile } = require("child_process"), { EventEmitter } = require("events");
const chemins = require("./chemins.cjs"), { outils } = require("./outils.cjs"), rpc = require("./rpc.cjs"), runs = require("./runs.cjs"), qt = require("./qtconfig.cjs"), fenetre = require("./premier-plan.cjs"), consoles = require("./console.cjs"), cadre = require("./cadre.cjs"), bonbons = require("./bonbons.cjs"), { famille } = require("./rom.cjs");
const { Souci, attendre, horodatage } = require("./util.cjs");

const ev = new EventEmitter();
let s = null; // { run, proc, pret, occupe, finVoulue, menu, image, dispo, attente }
let hote = null; // { fen, fiche() } : la fenêtre qui accueille le jeu. Absente dans les essais du moteur.
const accueillir = (h) => { hote = h; };
const modele = () => path.join(chemins.commun, "qt-config.ini");
const confRun = (id) => path.join(runs.dossierUser(id), "config", "qt-config.ini");

/** Relie le dossier « user » d'Azahar à la run : l'émulateur ne voit alors qu'elle. */
function brancher(run) {
  const lien = path.join(outils.azahar.dossier(), "user"), cible = runs.dossierUser(run.id);
  fs.mkdirSync(path.join(cible, "states"), { recursive: true });
  let st = null;
  try { st = fs.lstatSync(lien); } catch {}
  if (st?.isSymbolicLink()) fs.unlinkSync(lien);
  else if (st) fs.renameSync(lien, `${lien}-ancien-${horodatage()}`);
  fs.symlinkSync(cible, lien, "junction");
  if (fs.realpathSync(lien).toLowerCase() !== fs.realpathSync(cible).toLowerCase()) throw new Souci("Impossible d'isoler la run. Le jeu n'a pas été lancé, pour protéger tes sauvegardes.");
  // Les shaders compilés ne dépendent pas de la run : les partager évite des saccades à chaque nouvelle run.
  const shaders = path.join(cible, "shaders"), communs = path.join(chemins.commun, "shaders");
  fs.mkdirSync(communs, { recursive: true });
  if (!fs.existsSync(shaders)) fs.symlinkSync(communs, shaders, "junction");
}

function azaharOuvert() {
  return new Promise((ok) => execFile("tasklist", ["/FI", "IMAGENAME eq azahar.exe", "/NH", "/FO", "CSV"], { windowsHide: true }, (e, out) => ok(/azahar\.exe/i.test(String(out)))));
}

async function lancer(run, rom, { etat = null, son = true, volume = "moyen", ...choix } = {}) {
  if (s) throw new Souci("Une partie est déjà en cours.");
  if (await azaharOuvert()) throw new Souci("Azahar est déjà ouvert. Ferme-le, puis relance la partie.");
  if (runs.empreinteMod(run.id, run.titre) !== run.mod) throw new Souci("Les fichiers randomisés de cette run ont été modifiés ou sont incomplets. Le jeu n'a pas été lancé, pour protéger tes sauvegardes.");
  if (etat !== null) runs.verifierEtat(run, etat);
  brancher(run);
  consoles.reglerLangue(runs.dossierUser(run.id), choix.langue);
  qt.preparer(confRun(run.id), modele(), { son, volume, ...choix });
  bonbons.preparer(runs.dossierUser(run.id), run.titre, famille(run.jeu), !!run.options?.bonbons);
  // La reprise automatique n'est valable qu'après un retour au menu : sinon elle pourrait être plus vieille que la sauvegarde du jeu.
  run = runs.modifier(run.id, { jouee: Date.now(), reprise: false });
  const proc = spawn(path.join(outils.azahar.dossier(), "azahar.exe"), [...(process.env.CARTOUCHE_FENETRE && !hote ? [] : ["-f"]), rom], { cwd: outils.azahar.dossier(), stdio: "ignore" });
  s = { run, proc, pret: false, occupe: false, vitesse: 1, volumeNul: !son, volume, muet: !son, menu: false, attente: [], dispo: choix.disposition ?? "large" };
  const moi = s;
  proc.once("error", () => finir(moi, "Azahar n'a pas pu démarrer. Ton antivirus l'a peut-être bloqué."));
  proc.once("exit", () => finir(moi, moi.pret || moi.finVoulue ? null : "Azahar s'est fermé avant le début du jeu. Réessaie ; si cela continue, vérifie la ROM."));
  ev.emit("maj");
  integrer(moi); suivre(moi, etat);
}
/** Dès que la fenêtre d'Azahar existe, elle entre dans celle de Cartouche, invisible jusqu'au début du jeu. */
async function integrer(moi) {
  while (hote && s === moi && !cadre.attacher(moi.proc.pid, hote.fen, () => ({ disposition: moi.dispo, fiche: hote.fiche() }))) await attendre(40);
}

function finir(moi, erreur) {
  if (s !== moi) return;
  s = null; cadre.oublier();
  try { fs.copyFileSync(confRun(moi.run.id), modele()); } catch {}
  ev.emit("fin", erreur);
}

async function suivre(moi, etat) {
  let dernier = 0;
  while (s === moi) {
    const m = await rpc.mesures();
    if (s !== moi) return;
    const t = Date.now();
    if (m && m.fpsSysteme > 0) {
      if (!moi.pret) {
        moi.pret = true; if (cadre.actif()) cadre.montrer();
        ev.emit("maj");
        if (etat !== null) { await attendre(1500); if (s === moi) await lireEtat(etat).catch((e) => ev.emit("souci", e.message)); }
      } else if (dernier) {
        // Temps réel passé en jeu. Un trou de plus de 5 s (veille du PC) n'est pas compté.
        const d = t - dernier;
        if (d < 5000) moi.run.temps += d;
        if (t - (moi.note || 0) > 5000) { moi.note = t; runs.modifier(moi.run.id, { temps: moi.run.temps }); }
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
  try { return await action(moi); } finally { moi.occupe = false; }
}

/** Azahar n'exécute pas ces demandes pendant une pause : 0 image par seconde. */
const enPause = async () => { const m = await rpc.mesures(); return !!m && m.fpsSysteme === 0; };
const refuserPause = async () => { if (await enPause()) throw new Souci("Le jeu est en pause. Reprends-le avec F4, puis recommence."); };

/** Fait tourner le jeu sans le montrer, le temps d'une action demandée dans le menu. */
async function horsMenu(action, { rester }) {
  const moi = s; if (!moi?.menu) return action();
  await reveiller();
  try { return await action(); } finally { if (s === moi && rester) { basculerPause(); await attendre(80); hote?.fen.focus(); } }
}
const basculerPause = () => fenetre.touche(s.proc.pid, fenetre.F4);
/** Azahar n'écoute ses touches qu'au premier plan : on le vise, on envoie ce qui attendait, puis on lève la pause. */
async function reveiller() {
  const moi = s; cadre.viser(); await attendre(120);
  for (const [vk, fois] of moi.attente.splice(0)) fenetre.touche(moi.proc.pid, vk, fois);
  for (let essai = 0; essai < 3 && s === moi; essai++) {
    basculerPause(); await enPause();
    for (let i = 0; i < 8; i++) { await attendre(100); if (!(await enPause())) return; }
    cadre.viser(); await attendre(120);
  }
}
/** Le menu par-dessus le jeu : image figée, pause, puis la fenêtre du jeu s'efface. */
async function ouvrirMenu() {
  const moi = s; if (!moi?.pret || moi.menu || moi.occupe || !cadre.actif()) return false;
  moi.menu = true;
  if (!(await enPause())) { moi.image = await rpc.capture(1).catch(() => null); if (s !== moi) return false; basculerPause(); await attendre(80); }
  cadre.cacher(); hote.fen.focus(); ev.emit("maj"); return true;
}
async function reprendre() {
  const moi = s; if (!moi?.menu) return;
  cadre.montrer(); await reveiller(); if (s !== moi) return; moi.menu = false; ev.emit("maj");
}
/** Passe d'une disposition des écrans à la suivante. */
function changerDisposition() {
  const l = Object.keys(qt.DISPOSITIONS), v = l[(l.indexOf(s.dispo) + 1) % l.length];
  envoyer(fenetre.F23); s.dispo = v; cadre.poser(true); ev.emit("maj"); return v;
}

/** Attend que le fichier d'état soit entièrement écrit : taille stable et en-tête « CST ». */
async function attendreFichier(f, avant) {
  let taille = -1;
  for (let i = 0; i < 100; i++) {
    await attendre(200);
    try {
      const st = fs.statSync(f);
      if (st.mtimeMs !== avant && st.size > 256 && st.size === taille) return true;
      taille = st.size;
    } catch {}
  }
  return false;
}
const sauver = (n) => horsMenu(() => ecrireEtat(n), { rester: true });
async function charger(n) {
  if (s) runs.verifierEtat(s.run, n);
  await horsMenu(() => lireEtat(n), { rester: false });
  if (s?.menu) { cadre.montrer(); s.menu = false; ev.emit("maj"); }
}
async function ecrireEtat(n) {
  return seul(async (moi) => {
    await refuserPause();
    const f = runs.fichierEtat(moi.run, n), prec = f + ".prec";
    let png = null;
    // Juste après une autre sauvegarde, Azahar peut refuser la première demande.
    for (let i = 0; i < 3 && !png; i++) { try { png = await rpc.capture(1); } catch { await attendre(400); } }
    const existait = fs.existsSync(f);
    if (existait) { fs.rmSync(prec, { force: true }); fs.renameSync(f, prec); }
    let bon = false;
    try { bon = (await rpc.sauverEtat(n)) && (await attendreFichier(f, 0)); } catch {}
    if (!bon) {
      if (existait) { fs.rmSync(f, { force: true }); fs.renameSync(prec, f); }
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
    try { bon = await rpc.chargerEtat(n); } catch {}
    if (!bon) throw new Souci("Azahar a refusé de charger cette sauvegarde.");
  });
}
async function capturer(dossier) {
  if (!s?.pret) throw new Souci("Le jeu n'est pas encore prêt.");
  await refuserPause();
  let png;
  try { png = await rpc.capture(0); } catch { throw new Souci("La capture a échoué. Réessaie."); }
  fs.mkdirSync(dossier, { recursive: true });
  const f = path.join(dossier, `${s.run.nom.replace(/[\\/:*?"<>|]/g, "")} ${horodatage()}.png`);
  fs.writeFileSync(f, png);
  return f;
}

const envoyer = (vk, fois) => { if (s.menu) return void s.attente.push([vk, fois]); if (!fenetre.touche(s.proc.pid, vk, fois)) throw new Souci("La fenêtre du jeu est introuvable."); };
/** Coupe ou remet le son. Lancé muet, Azahar est à volume zéro : il faut alors remonter le volume. */
function mettreSon(actif) {
  if (!s?.pret || s.muet === !actif) return;
  if (actif && s.volumeNul) { envoyer(fenetre.F18, qt.VOLUMES[s.volume][1]); s.volumeNul = false; } else envoyer(fenetre.F17);
  s.muet = !actif;
}
/** x1 = vitesse normale, x2 = Turbo (200 %), x3 = Turbo relevé de 20 crans de 5 %. */
function changerVitesse(v = (s?.vitesse % 3) + 1) {
  if (!s?.pret) throw new Souci("Le jeu n'est pas encore prêt.");
  if (s.vitesse === 3) envoyer(fenetre.F22, 20);
  if (v === 1) envoyer(fenetre.F20); else envoyer(fenetre.F19);
  if (v === 3) envoyer(fenetre.F21, 20);
  s.vitesse = v; ev.emit("maj");
  return v;
}
const pause = () => { if (!s?.pret) throw new Souci("Le jeu n'est pas encore prêt."); envoyer(fenetre.F4); };

/** Retour au menu : état de reprise, puis fermeture normale de la fenêtre d'Azahar. */
async function quitter({ reprise = true } = {}) {
  const moi = s;
  if (!moi || moi.finVoulue) return;
  moi.finVoulue = true; ev.emit("maj");
  if (moi.pret && reprise) {
    // En pause, on relance le jeu le temps de créer la reprise.
    if (await enPause()) await reveiller();
    cadre.cacher();
    try { await ecrireEtat(runs.REPRISE); runs.modifier(moi.run.id, { reprise: true }); }
    catch { ev.emit("souci", "La reprise automatique n'a pas pu être créée. Ta sauvegarde faite dans le jeu est intacte."); }
  }
  if (s !== moi) return;
  runs.modifier(moi.run.id, { temps: moi.run.temps });
  // Comme la croix de la fenêtre : Azahar termine proprement.
  cadre.cacher(); cadre.detacher(); fenetre.fermer(moi.proc.pid);
  for (let i = 0; i < 60 && s === moi; i++) await attendre(250);
  if (s === moi) moi.proc.kill();
}
const courante = () => s && { run: s.run.id, pret: s.pret, pid: s.proc.pid, temps: s.run.temps, vitesse: s.vitesse, menu: s.menu, fin: !!s.finVoulue, integre: cadre.actif(), disposition: s.dispo };
const image = () => s?.image ?? null;
module.exports = { accueillir, ouvrirMenu, reprendre, changerDisposition, image, ev, lancer, sauver, charger, capturer, quitter, courante, brancher, mettreSon, changerVitesse, pause };
