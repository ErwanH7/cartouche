const {
  app,
  BrowserWindow,
  clipboard,
  ipcMain,
  dialog,
  shell,
  globalShortcut,
  screen,
  protocol,
  net,
} = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const chemins = require("./lib/chemins.cjs");
const rom = require("./lib/rom.cjs");
const outils = require("./lib/outils.cjs");
const fvx = require("./lib/fvx.cjs");
const options = require("./lib/options.cjs");
const runs = require("./lib/runs.cjs");
const session = require("./lib/session.cjs");
const premierPlan = require("./lib/premier-plan.cjs");
const prereglages = require("./lib/prereglages.cjs");
const visuels = require("./lib/visuels.cjs");
const modeles = require("./lib/modeles.cjs");
const obs = require("./lib/obs.cjs");
const touches = require("./lib/touches.cjs");
const codes = require("./lib/codes.cjs");
const carte = require("./lib/carte.cjs");
const majs = require("./lib/maj.cjs");
const nouveautes = require("./lib/nouveautes.cjs");
const { BOSS, limites } = require("./lib/boss.cjs");
const cadre = require("./lib/cadre.cjs");
const suivi = require("./lib/suivi.cjs");
const relance = require("./lib/relance.cjs");
const objets = require("./lib/objets.cjs");
const { generation, reglesDe: reglesJeu } = require("./lib/familles.cjs");
const REGLES = require("./lib/regles.json");
const favoris = require("./lib/favoris.cjs");
const dossiers = require("./lib/dossier.cjs");
const { Souci, lire, ecrire } = require("./lib/util.cjs");
const langue = require("./lib/langue.cjs");
const { t } = langue;

let fen;
let tache = null;
let enchaine = false;
const fReglages = path.join(chemins.base, "reglages.json");
const DEFAUTS = {
  son: true,
  volume: "moyen",
  theme: "nuit",
  disposition: "large",
  commandes: "auto",
  obs: false,
  rendu: "auto",
  nettete: 4,
  filtre: "aucun",
  contours: 0,
  langue: "auto",
  fiche: true,
  images: "3d",
  favoris: [],
};
const PERMIS = {
  son: [true, false],
  fiche: [true, false],
  images: ["3d", "2d"],
  volume: ["faible", "moyen", "fort"],
  theme: ["nuit", "console"],
  disposition: ["large", "cote", "hybride", "unique"],
  commandes: ["auto", "clavier", "manette"],
  obs: [true, false],
  rendu: ["auto", "vulkan", "opengl"],
  nettete: [1, 2, 4, 6, 8],
  filtre: ["aucun", "anime4k", "xbrz", "bicubique"],
  contours: [0, 2, 4, 8],
  langue: ["auto", "fr", "en"],
};
const FONDS = ["auto", "image", "partie", "perso", "dessin"];
const reglages = () => ({
  ...DEFAUTS,
  ...lire(fReglages, {}),
  ...(process.env.CARTOUCHE_MUET ? { son: false } : {}),
});
/** « auto » : le français si Windows est en français, l'anglais partout ailleurs. */
const langueVoulue = () => {
  const l = reglages().langue;
  return l !== "auto" ? l : /^fr\b/i.test(app.getPreferredSystemLanguages()[0] ?? "") ? "fr" : "en";
};
const maj = majs.creer({
  version: app.getVersion(),
  installee: app.isPackaged,
  change: () => pousser(),
  quitter: () => app.quit(),
});
let manette = false;
let laCarte = null; // une manette est-elle branchée ? (dit par la page)
const choixJeu = async () => {
  const r = reglages();
  const vue = (laCarte ??= await carte.detecter());
  return {
    touches: r.touches,
    nettete: r.nettete,
    filtre: r.filtre,
    contours: r.contours,
    langue: langueVoulue(),
    carte: { numero: vue.numero, rendu: r.rendu === "auto" ? vue.rendu : r.rendu },
    son: r.son,
    volume: r.volume,
    disposition: r.disposition,
    commandes: r.commandes === "auto" ? (manette ? "manette" : "clavier") : r.commandes,
    fond: [0, 0, 0],
  };
};
function regler(k, v) {
  if (!PERMIS[k]?.includes(v)) throw new Souci("Ce réglage n'existe pas.");
  ecrire(fReglages, { ...DEFAUTS, ...lire(fReglages, {}), [k]: v });
  if (k === "son") session.mettreSon(v);
  if (k === "volume") session.mettreVolume(v);
  if (k === "disposition") session.choisirDisposition(v);
  if (k === "fiche") cadre.poser(true);
  if (k === "obs") lancerObs();
  if (k === "langue") langue.definir(langueVoulue());
  pousser();
}
const jeux = () => lire(chemins.jeux, []);
const nouveautesNonLues = () => nouveautes.nonLues(reglages().versionLue, app.getVersion(), langueVoulue());
const marquerNouveautesLues = () =>
  ecrire(fReglages, { ...DEFAUTS, ...lire(fReglages, {}), versionLue: app.getVersion() });
const jeu = (cle) => {
  const j = jeux().find((x) => x.cle === cle);
  if (!j) throw new Souci("Ce jeu n'est pas dans ta liste.");
  return j;
};
const lancerObs = () =>
  obs.regler(
    reglages().obs,
    () => {
      const c = session.courante();
      const x = c && runs.obtenir(c.run);
      return {
        theme: reglages().theme,
        run: x && {
          titre: x.options && x.numero ? t`Tentative ${x.numero}` : x.nom,
          temps: c.temps,
          morts: langue.compter(x.morts ?? 0, "mort"),
          limite: limiteDe(x) ? t`Niveau max ${limiteDe(x).niveau}` : "",
        },
      };
    },
    (x) => dire(x, "erreur"),
  );
/** Prochain boss et niveau à ne pas dépasser, pour les runs qui jouent avec des limites. */
function limiteDe(run) {
  if (!run.options?.limites || !run.niveaux?.length) return null;
  const rang = run.boss ?? 0;
  const liste = BOSS[rom.famille(run.jeu)];
  const b = liste[rang];
  return {
    rang,
    total: liste.length,
    niveau: b ? limites(run.niveaux)[rang] : 100,
    nom: b ? t(b.nom) : null,
    lieu: b ? t(...b.lieu) : "",
  };
}
/** Règles d'IronMon d'une run : chaque niveau reprend celles des précédents. */
function reglesDe(run) {
  const n = ["standard", "ultimate", "kaizo", "survie"].indexOf(run.options?.ironmon);
  if (n < 0) return null;
  const f = rom.famille(run.jeu);
  const l = ["standard", "ultimate", "kaizo", "survie"].slice(0, n + 1).map((k) => ({
    nom: options.IRONMON[k],
    regles: [...REGLES[k], ...(REGLES.jeux[reglesJeu(f)][k] ?? [])].map((x) => t(x)),
  }));
  return l.reverse();
}
/** Le starter à prendre selon les règles d'IronMon, pour la partie en cours. Gardé en mémoire : la fiche de la run est un gros fichier. */
let dernierTirage = { cle: "" };
function tirageDe(c) {
  if (!c) return null;
  const run = runs.obtenir(c.run);
  const miens = reglages().favoris;
  const cle = JSON.stringify([run.id, run.options?.ironmon, miens, langueVoulue()]);
  if (dernierTirage.cle === cle) return dernierTirage.v;
  let v = null;
  if (reglesDe(run)) {
    const famille = rom.famille(run.jeu);
    const d = lire(path.join(runs.dossier(run.id), "fiche.json"), null);
    const x =
      d &&
      favoris.tirage({
        id: run.id,
        famille,
        niveau: run.options.ironmon,
        starters: d.starters,
        especes: d.especes,
        favoris: miens,
      });
    const nom = (n) => d.especes[n]?.n[langueVoulue() === "en" ? 1 : 0] ?? "";
    if (x)
      v = {
        favoris: x.favoris.map((f) => ({
          nom: nom(f.num),
          place: f.place,
          origine: nom(x.origine[f.place]),
        })),
        hasard: { place: x.hasard, origine: nom(x.origine[x.hasard]) },
      };
  }
  dernierTirage = { cle, v };
  return v;
}
/** Tous les Pokémon, pour choisir ses favoris : de préférence d'un jeu de la génération 7, qui les connaît tous. */
async function especes() {
  const l = jeux().filter((j) => fs.existsSync(j.chemin));
  const j = l.find((x) => ["sm", "usum"].includes(rom.famille(x.cle))) ?? l[0];
  if (!j) throw new Souci("Ajoute d'abord un jeu.");
  const f = path.join(chemins.commun, `fiche-${rom.famille(j.cle)}.json`);
  await fvx.ficheOrigine(j.chemin, rom.famille(j.cle), f);
  return { jeu: j.cle, l: lire(f, { especes: {} }).especes };
}
const dossierCaptures = () => path.join(app.getPath("pictures"), "Cartouche");

/** Les runs créées avant les options détaillées n'ont que leur préréglage : on reprend celui d'aujourd'hui. */
const optionsDe = (r) =>
  r.options
    ? Object.hasOwn(r.options, "starters")
      ? (options.PREREGLAGES[r.prereglage] ?? options.PREREGLAGES.hardcore)
      : options.completer(r.options)
    : null;
function etat() {
  // Un jeu sans sa ROM n'a pas de place dans le menu. Il revient avec ses runs dès que la ROM est là.
  const liste = runs.lister();
  const g = reglages();
  const d = leDossier();
  const la = (x) => fs.existsSync(x.chemin);
  return {
    reglages: { ...g, touches: touches.completer(g.touches) },
    langue: langueVoulue(),
    version: app.getVersion(),
    maj: maj.etat(),
    nouveautes: nouveautesNonLues(),
    carte: laCarte,
    prets: consolesUtiles().every((c) => outils.prets(c)),
    tache: tache && { ...tache, texte: t(tache.texte) },
    session: session.courante(),
    tirage: tirageDe(session.courante()),
    enchaine,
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
    jeux: jeux()
      .filter(la)
      .sort((a, b) => rom.ordre(a.cle) - rom.ordre(b.cle))
      .map((j) => {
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
          illustration: !!visuels.deRom(j.cle, "fond"),
          fond: f && { genre: f.genre, version: f.version },
        };
      }),
    // La seed et le journal restent hors de l'interface tant que l'utilisateur ne les demande pas.
    runs: liste.map(({ seed, mod, niveaux, tombes, ...r }) => ({
      ...r,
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
/** Les consoles qui ont au moins un jeu : elles seules ont besoin de leur émulateur. */
function consolesUtiles() {
  const l = [...new Set(jeux().map((j) => rom.consoleDe(j.cle)))];
  return l.length ? l : ["3ds"];
}
const pousser = () => {
  if (fen && !fen.isDestroyed()) fen.webContents.send("etat", etat());
};
const dire = (texte, genre = "info") => {
  if (fen && !fen.isDestroyed()) fen.webContents.send("message", { texte: t(texte), genre });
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
  const { x, y, width } = screen.getDisplayMatching(fen.getBounds()).bounds;
  pastille.setBounds({ x: x + Math.round((width - 460) / 2), y: y + 14, width: 460, height: 90 });
  pastille
    .loadFile(path.join(__dirname, "pastille.html"), { query: { texte: t(texte), theme: reglages().theme } })
    .then(() => {
      if (pastille && !pastille.isDestroyed()) pastille.showInactive();
    })
    .catch(() => {});
  clearTimeout(cachePastille);
  cachePastille = setTimeout(() => {
    if (pastille && !pastille.isDestroyed()) pastille.hide();
  }, 2300);
}

async function travail(texte, f) {
  if (tache) throw new Souci("Une opération est déjà en cours. Attends qu'elle se termine.");
  tache = { texte, part: null };
  pousser();
  try {
    return await f((x) => {
      tache = x;
      pousser();
    });
  } finally {
    tache = null;
    pousser();
  }
}

/** Le dossier de jeux choisi, les jeux des autres consoles qui s'y trouvent, et ceux que le joueur a retirés de sa liste. */
const fDossier = path.join(chemins.base, "dossier.json");
const leDossier = () => ({ chemin: null, autres: [], retires: [], ...lire(fDossier, {}) });
/** « seul » : au démarrage, sans rien afficher tant qu'il n'y a pas de nouveau jeu. */
async function lireDossier(chemin, seul = false) {
  const vu = seul
    ? await dossiers.parcourir(chemin)
    : await travail(t("Recherche de tes jeux dans le dossier"), () => dossiers.parcourir(chemin));
  const d = leDossier();
  const retires = seul ? d.retires : [];
  const soucis = [...vu.soucis];
  for (const r of vu.roms) {
    const j = jeux().find((x) => x.cle === r.cle);
    if ((j && fs.existsSync(j.chemin)) || retires.includes(r.cle)) continue;
    // Le même fichier, seulement déplacé : inutile de tout relire.
    if (j?.empreinte === r.empreinte && j.taille === r.taille) {
      ecrire(
        chemins.jeux,
        jeux().map((x) => (x.cle === r.cle ? { ...x, chemin: r.chemin, modifie: r.modifie } : x)),
      );
      pousser();
      continue;
    }
    try {
      await ajouterRom(r.chemin);
    } catch (e) {
      soucis.push({
        fichier: path.relative(chemin, r.chemin),
        texte: e instanceof Souci ? e.message : t("Impossible de lire ce fichier."),
      });
    }
  }
  ecrire(fDossier, { chemin, autres: vu.autres, retires });
  vu.autres.forEach(visuels.faireLogos);
  pousser();
  const la = new Set(jeux().map((j) => j.cle));
  const noms = {};
  for (const r of vu.roms) if (la.has(r.cle)) (noms[rom.consoleDe(r.cle)] ??= []).push(t(r.nom));
  for (const x of vu.autres) (noms[x.console] ??= []).push(t(x.nom));
  return {
    bilan: {
      trouves: dossiers.CONSOLES.filter(([c]) => noms[c]?.length).map(([c]) => ({
        console: c,
        noms: noms[c],
      })),
      soucis,
      doubles: vu.doubles,
      ignores: vu.ignores,
      archives: vu.archives,
    },
  };
}
const avecHeros = (j) => (rom.consoleDe(j.cle) === "ds" ? { ...j, heros: visuels.HEROS[j.cle] } : j);
async function ajouterRom(fichier) {
  if (fs.statSync(fichier, { throwIfNoEntry: false })?.isDirectory()) return lireDossier(fichier);
  const r = rom.analyser(fichier);
  return travail(t`Vérification de ${t(r.nom)}`, async (avance) => {
    await outils.installer(avance, rom.consoleDe(r.cle));
    avance({ texte: t`Lecture complète de ${t(r.nom)}`, part: null });
    const v = await fvx.verifier(r.chemin);
    avance({ texte: t`Lecture des images de ${t(r.nom)}`, part: null });
    await fvx.visuels(avecHeros(r), visuels.dossier);
    visuels.faireLogos({ ...r, console: rom.consoleDe(r.cle) });
    ecrire(chemins.jeux, [...jeux().filter((j) => j.cle !== r.cle), { ...r, ...v, ajoute: Date.now() }]);
    return { nom: t(r.nom), intacte: v.intacte };
  });
}

/** Au démarrage : images des jeux ajoutés par une ancienne version, puis nouveaux jeux du dossier. */
async function rattraperVisuels() {
  if (
    [...jeux().map((j) => ({ ...j, console: rom.consoleDe(j.cle) })), ...leDossier().autres]
      .map(visuels.faireLogos)
      .some(Boolean)
  )
    pousser();
  for (const j of jeux())
    if (!visuels.faits(j.cle) && outils.outils.fvx.pret() && fs.existsSync(j.chemin))
      await travail(t`Lecture des images de ${t(j.nom)}`, () => fvx.visuels(avecHeros(j), visuels.dossier));
  const { chemin } = leDossier();
  if (chemin && fs.existsSync(chemin) && !tache && !session.courante()) await lireDossier(chemin, true);
}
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
async function nouvelleRun({ cle, options: choix, prereglage, normale }) {
  if (session.courante()) throw new Souci("Ferme d'abord la partie en cours.");
  const j = jeu(cle);
  const famille = rom.famille(cle);
  rom.controler(j);
  const opts = normale ? null : options.valider(choix);
  const nomPrereglage = normale ? "Sans randomisation" : String(prereglage || "Personnalisé").slice(0, 30);
  if (opts) options.traduire(opts, famille); // refuse tout de suite une association impossible
  const run = await travail("Préparation de la nouvelle run", async (avance) => {
    await outils.installer(avance, rom.consoleDe(cle));
    const derniere = runs.lister().find((r) => r.jeu === cle);
    if (derniere?.jouee && !derniere.finie && !derniere.allegee) {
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
        fs.renameSync(d, rate);
      } catch {}
      throw e;
    }
  });
  allegerAnciennes(cle);
  await session.lancer(run, j.chemin, await choixJeu());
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
/** Nouvelle tentative avec les mêmes réglages, sans repasser par l'accueil. La run quittée reste dans Sauvegardes. */
async function relancer() {
  const c = session.courante();
  if (!c?.pret || c.fin) throw new Souci("Le jeu n'est pas encore prêt.");
  const run = runs.obtenir(c.run);
  if (!run.options) throw new Souci("La relance rapide sert aux runs randomisées.");
  enchaine = true;
  try {
    await session.quitter({ reprise: !run.finie });
    if (!run.finie) runs.modifier(run.id, { abandonnee: true });
    await nouvelleRun({ cle: run.jeu, options: optionsDe(run), prereglage: run.nomPrereglage });
  } finally {
    enchaine = false;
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
    return "Appuie encore une fois pour lancer une nouvelle tentative";
  }
  demandeRelance = 0;
  await relancer();
}

/* ---- Fiche du Pokémon à côté du jeu ---- */
let lecture = null; // { pid, donnees, sur, m, dernier }
async function donneesDe(run) {
  const f = path.join(runs.dossier(run.id), "fiche.json");
  const famille = rom.famille(run.jeu);
  if (run.options && fs.existsSync(f)) return { donnees: lire(f, null), sur: true };
  const o = path.join(chemins.commun, `fiche-${famille}.json`);
  await fvx.ficheOrigine(jeu(run.jeu).chemin, famille, o);
  // Une run créée avant la 1.3.0 n'a pas sa fiche : on garde les noms, et on tait ce qui a pu changer.
  return { donnees: lire(o, null), sur: !run.options };
}
const envoyerFiche = (v) => {
  if (fen && !fen.isDestroyed()) fen.webContents.send("fiche", v);
};
function montrerFiche(l) {
  const vue = suivi.decrire(l.vu, l.donnees, l.sur, l.m, l);
  const cle = JSON.stringify(vue);
  if (cle !== l.dernier) {
    l.dernier = cle;
    envoyerFiche(vue && { jeu: l.jeu, ...vue });
  }
}
/** Note du joueur sur une statistique de l'adversaire : rien, +, − puis =. Gardée pour toute la run. */
function marquer(espece, stat) {
  const f = lecture?.rencontres?.[espece];
  if (!f || ![0, 1, 2, 3, 4, 5].includes(stat)) return;
  f.marques[stat] = (f.marques[stat] + 1) % 4;
  ecrire(lecture.carnet, lecture.rencontres);
  montrerFiche(lecture);
}
async function lireFiche() {
  const c = session.courante();
  if (!c?.pret || c.menu || c.fin) return;
  if (lecture?.pid !== c.pid) {
    const run = runs.obtenir(c.run);
    lecture = { pid: c.pid, m: suivi.nouvelle(), jeu: run.jeu, famille: rom.famille(run.jeu), dernier: "" };
    envoyerFiche(null);
    const m = await session.memoire(lecture.famille);
    if (!m) {
      lecture = null;
      return;
    }
    lecture.lecteur = m;
    const l = lecture;
    const d = await donneesDe(run);
    let o = null;
    try {
      o =
        generation(l.famille) < 6
          ? objets.deDs(d.donnees.objets)
          : objets.donnees(
              jeu(run.jeu).chemin,
              l.famille,
              path.join(chemins.commun, `objets-${l.famille}.json`),
            );
    } catch (e) {
      console.error("Objets :", e.message);
    }
    Object.assign(l, d, {
      objets: o,
      ironmon: run.options?.ironmon,
      carnet: path.join(runs.dossier(run.id), "rencontres.json"),
      rencontres: lire(path.join(runs.dossier(run.id), "rencontres.json"), {}),
    });
  }
  const l = lecture;
  if (!l?.donnees) return;
  const equipe = await l.lecteur.equipe();
  let combat = null;
  let sac = null;
  try {
    combat = await l.lecteur.combat(equipe, l.donnees);
  } catch {}
  try {
    if (equipe.length) sac = await l.lecteur.sac(!!combat);
  } catch {}
  if (session.courante()?.pid !== l.pid) return;
  const vu = { equipe, combat, sac };
  l.vu = vu;
  if (suivi.rencontrer(l.rencontres, combat, l.m)) ecrire(l.carnet, l.rencontres);
  montrerFiche(l);
  const run = runs.obtenir(c.run);
  noterMeneur(run, vu, l);
  if (l.sur && suivi.soigne(vu, l.donnees, l.m) && l.ironmon === "survie") direEnJeu(soins(run.id, 1));
  const tombes = suivi.tombes(vu, l.m, run.tombes ?? []);
  if (tombes.length) {
    const total = (run.morts ?? 0) + tombes.length;
    const finie = suivi.fini(vu) && !!reglesDe(run);
    runs.modifier(run.id, {
      morts: total,
      tombes: [...(run.tombes ?? []), ...tombes.map((p) => p.pid)],
      ...(finie ? { finie: true } : {}),
    });
    pousser();
    direEnJeu(
      finie
        ? "Run terminée"
        : t`${suivi.nomDe(tombes[0], l.donnees)} est K.O. ${langue.compter(total, "mort")}`,
    );
    if (finie)
      setTimeout(() => {
        if (session.courante()?.pid === l.pid) session.ouvrirMenu().catch(() => {});
      }, 3500);
  }
}
/** Pour les statistiques : le Pokémon de tête et son niveau, notés seulement quand ils changent. */
function noterMeneur(run, { equipe }, l) {
  const p = equipe.find((x) => x.pv > 0 && !x.oeuf);
  if (!p || !run.options) return;
  const n = (l.donnees.especes[`${p.espece}-${p.forme ?? 0}`] ?? l.donnees.especes[p.espece])?.n;
  if (!n || (run.meneur?.niveau === p.niveau && run.meneur.n[0] === n[0])) return;
  runs.modifier(run.id, { meneur: { n, niveau: p.niveau } });
}
/** Survival : 10 soins au Centre Pokémon, un de plus après le 8e badge, et sept pour Kanto après la Ligue de Johto. */
const soinsDe = (r) =>
  r.options?.ironmon === "survie"
    ? {
        faits: r.soins ?? 0,
        max: 10 + (r.soinPlus ? 1 : 0) + (r.soinLigue ? 7 : 0),
        plus: !!r.soinPlus,
        ligue: rom.famille(r.jeu) === "hgss" ? !!r.soinLigue : null,
      }
    : null;
function soins(id, de) {
  const r = runs.modifier(id, { soins: Math.max(0, (runs.obtenir(id).soins ?? 0) + (de > 0 ? 1 : -1)) });
  const s = soinsDe(r) ?? { faits: r.soins, max: 10 };
  pousser();
  return s.faits > s.max
    ? t`Soin ${s.faits} : la limite de ${s.max} est dépassée`
    : t`Soin ${s.faits} sur ${s.max}`;
}
function soinPlus(id, quoi) {
  const k = quoi === "ligue" ? "soinLigue" : "soinPlus";
  runs.modifier(id, { [k]: !runs.obtenir(id)[k] });
  pousser();
}
/** Une lecture par seconde, jamais deux à la fois. */
async function tourFiche(pid) {
  while (session.courante()?.pid === pid) {
    try {
      await lireFiche();
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (!session.courante()) lecture = null;
}

/** Mode strict : on ne revient jamais en arrière. Seule la reprise faite en quittant reste possible, une fois. */
function refuserStrict(run) {
  if (run.strict)
    throw new Souci(
      "Run en mode strict : pas de retour en arrière. Tu peux lever le mode strict dans Sauvegardes.",
    );
}
const charger = (n) => {
  const c = session.courante();
  if (c) refuserStrict(runs.obtenir(c.run));
  return session.charger(n);
};
function morts(id, de) {
  const r = runs.obtenir(id);
  const v = Math.max(0, (r.morts ?? 0) + (de > 0 ? 1 : -1));
  runs.modifier(id, { morts: v });
  pousser();
  return langue.compter(v, "mort");
}
function boss(id, de) {
  const r = runs.obtenir(id);
  const l = limiteDe(r);
  if (!l) throw new Souci("Cette run n'a pas de limites de niveau.");
  runs.modifier(id, { boss: Math.min(l.total, Math.max(0, l.rang + (de > 0 ? 1 : -1))) });
  pousser();
  return phraseLimite(limiteDe(runs.obtenir(id)));
}
const phraseLimite = (l) =>
  l.nom ? t`Niveau max ${l.niveau} avant ${l.nom}` : t("Dernier boss battu. Bravo !");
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
    ...(await choixJeu()),
    etat: n ?? (run.reprise ? runs.REPRISE : null),
  });
}

const actions = {
  etat: () => etat(),
  installer: () =>
    travail("Installation des outils", async (a) => {
      for (const c of consolesUtiles()) await outils.installer(a, c);
    }),
  choisirRom: async () => {
    const r = await dialog.showOpenDialog(fen, {
      title: t("Choisis la ROM extraite de ta cartouche"),
      properties: ["openFile"],
      filters: [{ name: t("Jeu 3DS ou DS"), extensions: ["3ds", "cci", "cxi", "nds"] }],
    });
    return r.canceled ? null : ajouterRom(r.filePaths[0]);
  },
  ajouterRom,
  nouvelleRun,
  jouer,
  boutons: (masque) => session.boutons(premierPlan.pid() === session.courante()?.pid ? masque & 0xfff : 0),
  choisirDossier: async () => {
    const r = await dialog.showOpenDialog(fen, {
      title: t("Choisis le dossier où tu ranges tes jeux"),
      defaultPath: leDossier().chemin ?? undefined,
      properties: ["openDirectory"],
    });
    return r.canceled ? null : lireDossier(r.filePaths[0]);
  },
  relireDossier: () => {
    const { chemin } = leDossier();
    if (!chemin) throw new Souci("Choisis d'abord un dossier.");
    return lireDossier(chemin);
  },
  retirerJeu: (cle) => {
    const d = leDossier();
    if (d.chemin) ecrire(fDossier, { ...d, retires: [...new Set([...d.retires, cle])] });
    ecrire(
      chemins.jeux,
      jeux().filter((j) => j.cle !== cle),
    );
    pousser();
  },
  renommer: (id, nom) => {
    nom = String(nom).trim().slice(0, 40);
    if (!nom) throw new Souci("Donne un nom à la run.");
    runs.modifier(id, { nom });
    pousser();
  },
  sauver: async (n) => {
    if (!Number.isInteger(n) || n < 0 || n > 9) throw new Souci("Emplacement invalide.");
    await session.sauver(n);
  },
  charger,
  morts,
  boss,
  batimentsOrigine,
  relancer,
  marquer,
  soins,
  soinPlus,
  ouvrirRegles: (i) => shell.openExternal([REGLES.source, REGLES.jeux.source][i ? 1 : 0]),
  reprendre: () => session.reprendre(),
  garderDepart: () => {
    const c = session.courante();
    if (!c) throw new Souci("Le jeu n'est pas encore prêt.");
    const r = runs.obtenir(c.run);
    relance.garderDepart(r, rom.famille(r.jeu));
    pousser();
  },
  oublierDepart: (cle) => {
    jeu(cle);
    relance.oublierDepart(cle);
    pousser();
  },
  renommerEtat: (id, n, nom) => {
    runs.renommerEtat(runs.obtenir(id), n, nom);
    pousser();
  },
  leverStrict: (id) => {
    runs.modifier(id, { strict: false, strictLeve: true });
    pousser();
  },
  garderPrereglage: (p) => {
    const id = prereglages.garder(p);
    pousser();
    return id;
  },
  supprimerPrereglage: (id) => {
    prereglages.supprimer(id);
    pousser();
  },
  codePrereglage: ({ nom, options: o }) =>
    codes.ecrireCode({ nom: String(nom || "Préréglage").slice(0, 30), options: options.valider(o) }),
  copier: async (x) => {
    await clipboard.writeText(String(x).slice(0, 5000));
  },
  coller: async () => String(await clipboard.readText()).slice(0, 5000),
  lireCode: (texte) => {
    const c = codes.lireCode(texte);
    const fourni = Object.keys(options.PREREGLAGES).find((k) =>
      options.TOUTES.every((d) => options.PREREGLAGES[k][d.id] === c.options[d.id]),
    );
    const id = fourni ?? prereglages.ajouter(c);
    pousser();
    return { ...c, id };
  },
  reglerTouches: (x) => {
    ecrire(fReglages, { ...DEFAUTS, ...lire(fReglages, {}), touches: touches.completer(x) });
    pousser();
  },
  verifierMaj: () => maj.verifier(),
  nouveautes: () => nouveautes.toutes(langueVoulue()),
  nouveautesLues: () => {
    marquerNouveautesLues();
    pousser();
  },
  installerMaj: () => {
    if (session.courante() || tache) throw new Souci("Termine d'abord ce qui est en cours.");
    return maj.installer();
  },
  choisirFond: async (cle, choix) => {
    jeu(cle);
    if (!FONDS.includes(choix)) throw new Souci("Ce réglage n'existe pas.");
    if (choix === "perso") {
      const captures = dossierCaptures();
      const r = await dialog.showOpenDialog(fen, {
        title: t("Choisis une image"),
        defaultPath: fs.existsSync(captures) ? captures : app.getPath("pictures"),
        properties: ["openFile"],
        filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg", "webp"] }],
      });
      if (r.canceled) return null;
      visuels.choisirPerso(cle, r.filePaths[0]);
    }
    const g = lire(fReglages, {});
    ecrire(fReglages, { ...DEFAUTS, ...g, fonds: { ...g.fonds, [cle]: choix } });
    pousser();
  },
  viderSupprimees: () => {
    runs.viderSupprimees();
    pousser();
  },
  rattraperVisuels,
  quitter: () => session.quitter(),
  vitesse: (v) => session.changerVitesse([1, 2, 3].includes(v) ? v : undefined),
  especes: async () => {
    const { jeu: cle, l } = await especes();
    const k = langueVoulue() === "en" ? 1 : 0;
    return {
      jeu: cle,
      l: Object.entries(l)
        .filter(([n]) => !n.includes("-"))
        .map(([n, e]) => ({
          id: Number(n),
          nom: e.n[k],
          total: e.s.reduce((a, b) => a + b, 0),
          legendaire: !!e.l,
        })),
    };
  },
  reglerFavoris: async (x) => {
    ecrire(fReglages, {
      ...DEFAUTS,
      ...lire(fReglages, {}),
      favoris: favoris.valider(x, (await especes()).l),
    });
    pousser();
  },
  regler,
  fermer: () => fen.close(),
  pleinEcran: () => fen.setFullScreen(!fen.isFullScreen()),
  manette: (v) => {
    manette = !!v;
  },
  raccourci: (nom) => {
    if (Object.hasOwn(EN_JEU, nom) && premierPlan.pid() === session.courante()?.pid) executer(nom);
  },
  supprimerRun: (id) => {
    if (session.courante()?.run === id) throw new Souci("Ferme d'abord la partie en cours.");
    runs.supprimer(id);
    pousser();
  },
  restaurerRun: (d) => {
    runs.restaurer(d);
    pousser();
  },
  supprimerEtat: (id, n) => {
    runs.supprimerEtat(runs.obtenir(id), n);
    pousser();
  },
  seed: (id) => runs.obtenir(id).seed,
  ouvrirJournal: async (id) => {
    const f = path.join(runs.dossier(id), "journal-spoilers.log");
    if (!fs.existsSync(f)) throw new Souci("Cette run n'a pas de journal.");
    await shell.openPath(f);
  },
  ouvrirCaptures: async () => {
    fs.mkdirSync(dossierCaptures(), { recursive: true });
    await shell.openPath(dossierCaptures());
  },
  ouvrirDepot: (i) => shell.openExternal(Object.values(outils.outils)[i].depot),
};
ipcMain.handle("action", async (_e, nom, ...args) => {
  if (!Object.hasOwn(actions, nom)) return { erreur: t("Action inconnue.") };
  try {
    return { valeur: await actions[nom](...args) };
  } catch (e) {
    if (e instanceof Souci) return { erreur: e.message };
    console.error(e);
    return {
      erreur:
        e.code === "ENOSPC"
          ? t("Le disque est plein. Libère de la place, puis réessaie.")
          : t`Erreur inattendue : ${e.message}`,
    };
  }
});

/* Raccourcis en jeu : actifs seulement quand la fenêtre du jeu est au premier plan. F12 est exclu : Windows le réserve. */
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
    fen.setFullScreen(!fen.isFullScreen());
  },
};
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
const arreterVeille = () => {
  clearInterval(veille);
  veille = null;
};
let annonce = 0;
session.ev.on("maj", () => {
  const c = session.courante();
  if (c) veille ??= setInterval(surveiller, 250);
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
  const l = limiteDe(runs.obtenir(c.run));
  if (l?.nom)
    setTimeout(() => {
      if (session.courante()?.pid === c.pid) direEnJeu(phraseLimite(l));
    }, 3000);
});
session.ev.on("souci", (x) => {
  dire(x, "erreur");
});
session.ev.on("fin", (erreur) => {
  surveiller();
  pousser();
  // Une fenêtre cachée garde environ 60 Mo : elle est recréée à la prochaine partie.
  clearTimeout(cachePastille);
  pastille?.destroy();
  pastille = null;
  arreterVeille();
  envoyerFiche(null);
  if (erreur) dire(erreur, "erreur");
  if (fen && !fen.isDestroyed()) {
    fen.show();
    fen.focus();
  }
});

/** Image d'un Pokémon. Pour un jeu DS, le modèle 3D vient d'un jeu 3DS du joueur, le plus récent d'abord. */
function imageDe(j, nom) {
  if (rom.consoleDe(j.cle) === "3ds") return modeles.image(visuels.dossier, j, rom.famille(j.cle), nom);
  const autres = jeux()
    .filter((x) => rom.consoleDe(x.cle) === "3ds" && fs.existsSync(x.chemin))
    .sort((a, b) => rom.ordre(b.cle) - rom.ordre(a.cle))
    .map((x) => [x, rom.famille(x.cle)]);
  return modeles.imageDs(visuels.dossier, j, nom, autres);
}
// Le profil du navigateur suit le dossier de données, pour que les essais n'y touchent pas.
app.setPath("userData", path.join(chemins.base, "profil"));
// La page doit continuer à lire la manette quand le jeu la recouvre.
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

if (!app.requestSingleInstanceLock()) app.quit();
else {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "etat",
      privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
    },
  ]);
  app.on("second-instance", () => {
    fen?.show();
    fen?.focus();
  });
  app.whenReady().then(() => {
    // Windows retient une icône par identifiant : la version de développement a le sien, sinon le logo d'Electron reste dans la barre des tâches.
    const ID = app.isPackaged ? "Ismalav.Cartouche.Console" : "Ismalav.Cartouche.Dev";
    app.setAppUserModelId(ID);
    // etat://image/<run>/<emplacement> : vignettes des sauvegardes. etat://visuel/<jeu>/<logo|fond> : images du jeu. etat://modele/<jeu>/<nom> : un Pokémon.
    protocol.handle("etat", async (req) => {
      const u = new URL(req.url);
      const [a, b] = u.pathname.slice(1).split("/");
      let f = null;
      try {
        if (u.host === "ecran") {
          const i = session.image();
          return i
            ? new Response(i, { headers: { "content-type": "image/png", "cache-control": "no-store" } })
            : new Response(null, { status: 404 });
        }
        if (u.host === "image") f = runs.imageEtat(a, Number(b));
        else if (u.host === "modele") {
          const j = jeux().find((x) => x.cle === a);
          if (j) f = await imageDe(j, b);
        } else {
          const j = [...jeux(), ...leDossier().autres].find((x) => x.cle === a);
          const x = !j
            ? null
            : b === "logo"
              ? { fichier: visuels.logoDe(a) }
              : visuels.fond(a, reglages().fonds?.[a] ?? "auto");
          f = x?.heros ? await imageDe(j, x.heros) : x?.fichier;
        }
      } catch {}
      if (!f || !fs.existsSync(f)) return new Response(null, { status: 404 });
      // La page dessine ces images dans une texture : sans cet en-tête, le navigateur l'interdit.
      const r = await net.fetch(pathToFileURL(f).href);
      return new Response(r.body, {
        headers: {
          "access-control-allow-origin": "*",
          "content-type": r.headers.get("content-type") ?? "image/png",
        },
      });
    });
    langue.definir(langueVoulue());
    lancerObs();
    // Première installation : rien n'est nouveau pour ce joueur.
    if (!fs.existsSync(chemins.jeux)) marquerNouveautesLues();
    fen = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 900,
      minHeight: 600,
      backgroundColor: "#101418",
      autoHideMenuBar: true,
      title: "Cartouche",
      icon: path.join(__dirname, "icone.ico"),
      fullscreen: !process.env.CARTOUCHE_FENETRE,
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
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
    else fen.setAppDetails({ appId: ID, appIconPath: path.join(__dirname, "icone.ico"), appIconIndex: 0 });
    fen.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    fen.webContents.on("will-navigate", (e) => e.preventDefault());
    fen.loadFile(path.join(__dirname, "..", "dist", "index.html"));
    fen.on("close", (e) => {
      if (session.courante()) {
        e.preventDefault();
        dire(
          "Une partie est en cours. Appuie sur Échap, puis Retour à l'accueil, avant de fermer Cartouche.",
          "erreur",
        );
      } else if (tache) {
        e.preventDefault();
        dire("Une opération est en cours. Attends qu'elle se termine.", "erreur");
      }
    });
    session.accueillir({ fen, fiche: (run) => reglages().fiche && !!reglesDe(run) }); // sans IronMon, le jeu prend toute la place
    // Un clic sur la fiche ne doit pas priver le jeu du clavier.
    fen.on("focus", () => {
      const c = session.courante();
      if (c?.pret && !c.menu && !c.fin) setTimeout(() => cadre.viser(), 30);
    });
    for (const x of ["move", "resize", "restore", "enter-full-screen", "leave-full-screen"])
      fen.on(x, () => cadre.poser());
    fen.on("closed", () => pastille?.destroy());
    fen.webContents.on("before-input-event", (e, i) => {
      if (i.type === "keyDown" && i.key === "F11") {
        e.preventDefault();
        actions.pleinEcran();
      }
    });
    majs.nettoyer();
    setTimeout(() => maj.verifier(), 4000);
    setInterval(() => maj.verifier(), 4 * 36e5);
    carte.detecter().then((c) => {
      laCarte = c;
      // Première fois : l'image la plus belle sur une vraie carte graphique, la plus légère ailleurs.
      const g = lire(fReglages, {});
      if (c.dediee && g.contours === undefined)
        ecrire(fReglages, { ...DEFAUTS, ...g, contours: 4, filtre: "anime4k" });
      pousser();
    });
  });
  app.on("before-quit", () => pastille?.destroy());
  app.on("window-all-closed", () => app.quit());
}
