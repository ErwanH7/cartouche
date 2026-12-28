// Images des modèles : dessinées à la demande dans un fil à part, puis gardées dans le dossier du joueur.
const fs = require("fs");
const path = require("path");
const { Worker, isMainThread, parentPort } = require("worker_threads");
/** À augmenter si le dessin change : les anciennes images ne servent plus. fvx.cjs range aussi les dessins des jeux DS dans le premier dossier. */
const VERSION = 1;
const VERSION_2D = 2;
const TAILLE = 420;
const GRAND = 1300;

function dessinerVers(rom, famille, quoi, sortie) {
  const { Rom } = require("./romfs.cjs");
  const { charger } = require("./modele.cjs");
  const { dessiner, png } = require("./rendu.cjs");
  const { dessin } = require("./dessin.cjs");
  const r = new Rom(rom);
  try {
    const faire = () => {
      const m = charger(r, famille, quoi);
      if (!m) throw new Error("Modèle absent");
      return dessiner(m, { taille: quoi.genre === "-grand" ? GRAND : TAILLE });
    };
    const im = quoi.genre === "-2d" ? dessin(r, famille, quoi) : faire();
    fs.mkdirSync(path.dirname(sortie), { recursive: true });
    fs.writeFileSync(sortie + ".part", png(im));
    fs.renameSync(sortie + ".part", sortie);
  } finally {
    r.fermer();
  }
}

if (!isMainThread && parentPort)
  parentPort.on("message", ({ n, args }) => {
    try {
      dessinerVers(...args);
      parentPort.postMessage({ n, bien: true });
    } catch (e) {
      parentPort.postMessage({ n, bien: false, erreur: String(e?.message ?? e) });
    }
  });

let fil = null;
let compte = 0;
let repos = null;
const attentes = new Map();
const enCours = new Map();
const rates = new Set();

function arreter() {
  clearTimeout(repos);
  fil?.terminate();
  fil = null;
  for (const f of attentes.values()) f(false);
  attentes.clear();
}

function demander(args) {
  if (!fil) {
    const w = (fil = new Worker(__filename));
    w.on("message", (m) => {
      attentes.get(m.n)?.(m.bien);
      attentes.delete(m.n);
    });
    w.on("error", () => {
      if (fil === w) arreter();
    });
    w.unref();
  }
  // Le fil s'arrête quand il n'a plus servi depuis une minute.
  clearTimeout(repos);
  repos = setTimeout(arreter, 60000);
  repos.unref?.();
  return new Promise((r) => {
    attentes.set(++compte, r);
    fil.postMessage({ n: compte, args });
  });
}

/** « nom » : espece-forme-sexe-brillant, comme l'écrit la fiche, puis « -2d » pour le petit dessin ou « -grand » pour l'accueil. Rend le fichier de l'image, ou null si le jeu ne la donne pas. */
async function image(dossier, jeu, famille, nom) {
  const m = /^(\d{1,4})-(\d{1,2})-([01])-([01])(-2d|-grand)?$/.exec(nom);
  if (!m) return null;
  const version = m[5] === "-2d" ? VERSION_2D : VERSION;
  const f = path.join(dossier, "modeles", `v${version}`, jeu.cle, nom + ".png");
  if (fs.existsSync(f)) return f;
  if (rates.has(f)) return null;
  if (!enCours.has(f))
    enCours.set(
      f,
      demander([
        jeu.chemin,
        famille,
        { espece: +m[1], forme: +m[2], femelle: m[3] === "1", brillant: m[4] === "1", genre: m[5] },
        f,
      ]).finally(() => enCours.delete(f)),
    );
  if (await enCours.get(f)) return f;
  rates.add(f);
  return null;
}

/** Jeux DS : les dessins sont faits d'avance (fvx.cjs). En 3D, le modèle vient d'un jeu 3DS du joueur, s'il en a un ; sinon, le dessin du jeu. « autres » : [jeu 3DS, famille]. */
async function imageDs(dossier, jeu, nom, autres) {
  const m = /^(\d{1,4})-(\d{1,2})-([01])-([01])(-2d|-grand)?$/.exec(nom);
  if (!m) return null;
  const [, e, forme, femelle, brillant, genre] = m;
  const d = path.join(dossier, "modeles", `v${VERSION}`, jeu.cle);
  if (genre === "-grand") {
    for (const [j, famille] of autres) {
      const f = await image(dossier, j, famille, nom);
      if (f) return f;
    }
    const f = path.join(d, nom + ".png");
    return fs.existsSync(f) ? f : null;
  }
  if (!genre)
    for (const [j, famille] of autres) {
      const f = await image(dossier, j, famille, nom);
      if (f) return f;
    }
  return (
    [
      `${e}-${forme}-${femelle}-${brillant}`,
      `${e}-${forme}-0-${brillant}`,
      `${e}-0-${femelle}-${brillant}`,
      `${e}-0-0-${brillant}`,
    ]
      .map((n) => path.join(d, n + ".png"))
      .find((f) => fs.existsSync(f)) ?? null
  );
}

module.exports = { imageDs, image, dessinerVers, arreter };
