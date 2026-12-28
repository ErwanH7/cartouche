// Créer, lancer et relancer une run.
const fs = require("fs");
const path = require("path");
const carte = require("../lib/carte.cjs");
const fvx = require("../lib/fvx.cjs");
const rom = require("../lib/rom.cjs");
const runs = require("../lib/runs.cjs");
const session = require("../lib/session.cjs");
const options = require("../lib/options.cjs");
const outils = require("../lib/outils.cjs");
const relance = require("../lib/relance.cjs");
const chemins = require("../lib/chemins.cjs");
const { Souci } = require("../lib/util.cjs");
const { t } = require("../lib/langue.cjs");
const { reglages, langueVoulue } = require("./reglages.cjs");
const { jeu } = require("./jeux.cjs");
const { travail } = require("./messages.cjs");
const { optionsDe } = require("./defi.cjs");
const commun = require("./commun.cjs");
const { graphismesDe } = require("./graphismes.cjs");

const choixJeu = async (cle) => {
  const r = reglages();
  const vue = (commun.carte ??= await carte.detecter());
  return {
    touches: r.touches,
    ...graphismesDe(cle),
    langue: langueVoulue(),
    carte: { numero: vue.numero, rendu: r.rendu === "auto" ? vue.rendu : r.rendu },
    son: r.son,
    volume: r.volume,
    disposition: r.disposition,
    commandes: r.commandes === "auto" ? (commun.manette ? "manette" : "clavier") : r.commandes,
    fond: [0, 0, 0],
  };
};

async function randomiser(j, id, options, seed) {
  return fvx.randomiser({
    rom: j.chemin,
    titre: j.titre,
    famille: rom.famille(j.cle),
    options,
    seed,
    dossierRun: runs.dossier(id),
    dossierMod: runs.dossierMod(id, j.titre),
  });
}

/** « remplace » : les runs IronMon que celle-ci efface, avec l'accord du joueur. Seule une run IronMon en remplace une autre. */
async function nouvelleRun({ cle, options: choix, prereglage, normale, remplace = [] }) {
  if (session.courante()) throw new Souci("Ferme d'abord la partie en cours.");
  const j = jeu(cle);
  const famille = rom.famille(cle);
  rom.controler(j);
  const opts = normale ? null : options.valider(choix);
  const effacees = runs
    .lister()
    .filter((r) => r.jeu === cle && runs.estIronmon(opts) && runs.estEphemere(r) && remplace.includes(r.id));
  const nomPrereglage = normale ? "Sans randomisation" : String(prereglage || "Personnalisé").slice(0, 30);
  if (opts) options.traduire(opts, famille); // refuse tout de suite une association impossible
  const run = await travail("Préparation de la nouvelle run", async (avance) => {
    await outils.installer(avance, rom.consoleDe(cle));
    const derniere = runs.lister().find((r) => r.jeu === cle);
    if (
      derniere?.jouee &&
      !derniere.finie &&
      !derniere.allegee &&
      !effacees.some((r) => r.id === derniere.id)
    ) {
      avance({ texte: "Copie de sécurité de la run précédente", part: null });
      runs.copier(derniere);
    }
    const n = runs.numeroSuivant(cle);
    const id = runs.nouvelId(cle, n);
    const d = runs.dossier(id);
    let version = {};
    try {
      if (!normale) {
        avance({ texte: "Création d'une nouvelle version aléatoire", part: null, brasse: true });
        version = await relance.prendre(cle, opts, d);
        if (!version) {
          fs.mkdirSync(d, { recursive: true });
          version = await relance.creer({
            rom: j.chemin,
            titre: j.titre,
            famille,
            options: opts,
            dossier: d,
          });
        }
      }
      fs.mkdirSync(d, { recursive: true });
      const r = runs.enregistrer({
        id,
        jeu: cle,
        titre: j.titre,
        nom: normale ? t`Partie normale ${n}` : `Run ${n}`,
        numero: n,
        nomPrereglage,
        options: opts,
        strict: !!opts?.strict,
        morts: 0,
        dresseurs: 0,
        seed: version.seed ?? null,
        niveaux: version.niveaux,
        boss: 0,
        outils: {
          ...(rom.consoleDe(cle) === "ds"
            ? { melonds: outils.outils.melonds.version }
            : { azahar: outils.outils.azahar.version }),
          fvx: outils.outils.fvx.version,
        },
        mod: runs.empreinteMod(id, j.titre),
        creee: Date.now(),
        jouee: null,
        temps: 0,
        reprise: false,
      });
      if (!normale) relance.poserDepart(r);
      return r;
    } catch (e) {
      // Une run ratée ne doit pas apparaître, mais ses journaux servent à comprendre.
      const rate = path.join(chemins.base, "echecs", id);
      fs.mkdirSync(path.dirname(rate), { recursive: true });
      try {
        fs.rmSync(path.join(d, "user"), { recursive: true, force: true });
        fs.renameSync(d, rate);
      } catch {}
      throw e;
    }
  });
  for (const r of effacees) runs.modifier(r.id, { abandonnee: true });
  allegerAnciennes(cle);
  await session.lancer(run, j.chemin, await choixJeu(cle));
}

/** Sans gravité si un fichier est encore pris : ce sera fait à la run suivante. */
function allegerAnciennes(cle) {
  for (const r of runs.aAlleger(cle)) {
    try {
      runs.alleger(r);
    } catch (e) {
      console.error("Allègement :", e.message);
    }
  }
}

/** Nouvelle tentative avec les mêmes réglages, sans repasser par l'accueil. Une run IronMon est effacée dès que la suivante est créée. */
async function relancer() {
  const c = session.courante();
  if (!c?.pret || c.fin) throw new Souci("Le jeu n'est pas encore prêt.");
  const run = runs.obtenir(c.run);
  if (!run.options) throw new Souci("La relance rapide sert aux runs randomisées.");
  commun.enchaine = true;
  try {
    await session.quitter({ reprise: !run.finie });
    await nouvelleRun({
      cle: run.jeu,
      options: optionsDe(run),
      prereglage: run.nomPrereglage,
      remplace: [run.id],
    });
  } finally {
    commun.enchaine = false;
  }
}

let demandeRelance = 0;

/** En jeu, la touche demande un second appui : sauf si la run est finie, une erreur coûterait trop cher. */
async function relancerEnJeu() {
  const r = runs.obtenir(session.courante().run);
  const maintenant = Date.now();
  if (!r.options) throw new Souci("La relance rapide sert aux runs randomisées.");
  if (!r.finie && maintenant - demandeRelance > 4000) {
    demandeRelance = maintenant;
    return runs.estEphemere(r)
      ? t`Appuie encore une fois : ${r.nom} sera effacée`
      : t("Appuie encore une fois pour lancer une nouvelle tentative");
  }
  demandeRelance = 0;
  await relancer();
}

/** Mode strict : on ne revient jamais en arrière. Seule la reprise faite en quittant reste possible, une fois. */
function refuserStrict(run) {
  if (run.strict)
    throw new Souci(
      "Run en mode strict : pas de retour en arrière. Tu peux lever le mode strict dans Sauvegardes.",
    );
}

/** Revenir avant la défaite relance la run : sans ça, elle s'effacerait en quittant. */
const reprendreRun = (id) => {
  if (runs.obtenir(id).finie) runs.modifier(id, { finie: false });
};

const charger = async (n) => {
  const c = session.courante();
  if (c) refuserStrict(runs.obtenir(c.run));
  const r = await session.charger(n);
  if (c) reprendreRun(c.run);
  return r;
};

/** Issue de secours : même run, même seed, mais chaque porte retrouve son bâtiment. */
async function batimentsOrigine(id) {
  if (session.courante()) throw new Souci("Ferme d'abord la partie en cours.");
  const run = runs.obtenir(id);
  const j = jeu(run.jeu);
  const opts = { ...optionsDe(run), portes: "origine" };
  if (!run.options || run.options.portes === "origine")
    throw new Souci("Les bâtiments de cette run ne sont pas mélangés.");
  rom.controler(j);
  await travail("Remise en place des bâtiments", async (avance) => {
    await outils.installer(avance, rom.consoleDe(run.jeu));
    await relance.attendre();
    const mod = runs.dossierMod(id, j.titre);
    const ancien = mod + "-avant";
    fs.rmSync(ancien, { recursive: true, force: true });
    fs.renameSync(mod, ancien);
    try {
      await randomiser(j, id, opts, run.seed);
    } catch (e) {
      fs.rmSync(mod, { recursive: true, force: true });
      fs.renameSync(ancien, mod);
      throw e;
    }
    fs.rmSync(ancien, { recursive: true, force: true });
    runs.modifier(id, { options: opts, mod: runs.empreinteMod(id, j.titre), reprise: false });
  });
}

async function jouer(id, n) {
  let run = runs.obtenir(id);
  const j = jeu(run.jeu);
  if (run.allegee) throw new Souci("Cette run est terminée. Il n'en reste que les statistiques.");
  if (run.abandonnee) run = runs.modifier(id, { abandonnee: false });
  if (n !== undefined && !(n === runs.REPRISE && run.reprise)) refuserStrict(run);
  rom.controler(j);
  const c = rom.consoleDe(run.jeu);
  if (!outils.prets(c)) await travail("Installation des outils", (a) => outils.installer(a, c));
  await session.lancer(run, j.chemin, {
    ...(await choixJeu(run.jeu)),
    etat: n ?? (run.reprise ? runs.REPRISE : null),
  });
  if (n !== undefined && n !== runs.REPRISE) reprendreRun(id);
}

/** L'émulateur ne lit ses réglages d'image qu'au démarrage : on ferme et on rouvre le jeu au même endroit. */
async function appliquerGraphismes() {
  const c = session.courante();
  if (!c?.pret || c.fin) throw new Souci("Le jeu n'est pas encore prêt.");
  commun.enchaine = true;
  try {
    await session.quitter();
    await jouer(c.run);
  } finally {
    commun.enchaine = false;
  }
}

module.exports = {
  appliquerGraphismes,
  nouvelleRun,
  relancer,
  relancerEnJeu,
  charger,
  batimentsOrigine,
  jouer,
};
