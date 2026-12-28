// Pose les fenêtres du jeu dans celle de Cartouche : sans bordure, à leur taille, et attachées à elle. Azahar en a une, melonDS une par écran.
// Dans celle d'Azahar, un trou au-dessus du petit écran laisse voir la page, où se trouve la fiche du Pokémon.
// Ici, seulement le calcul des places : les appels à Windows partent d'un autre fil (cadre-fil.cjs).
const path = require("path");
const { Worker } = require("worker_threads");
const koffi = require("koffi");
const { screen } = require("electron");
const { plan, planDs } = require("./plan.cjs");

let fil = null;
let dernierN = 0;
const attentes = new Map();

/** Les demandes sont faites dans l'ordre. La promesse se tient quand celle-ci est finie. */
function demander(quoi, x) {
  if (!fil) {
    fil = new Worker(path.join(__dirname, "cadre-fil.cjs"));
    fil.unref();
    fil.on("message", (n) => {
      attentes.get(n)?.();
      attentes.delete(n);
    });
    fil.on("error", (e) => {
      console.error("Fenêtres :", e.message);
      fil = null;
      for (const f of attentes.values()) f();
      attentes.clear();
    });
  }
  return new Promise((ok) => {
    attentes.set(++dernierN, ok);
    fil.postMessage({ n: dernierN, quoi, ...x });
  });
}

const adresse = (h) => Number(typeof h === "object" ? koffi.address(h) : h);

let c = null; // { fen, voir, visible, parent, jeux: [{ h, z }] }
const actif = () => !!c;

/** Remet les fenêtres du jeu à leur place si quelque chose a changé. Appelé souvent : ne fait rien quand tout est bon. */
function poser(forcer) {
  if (!c || c.fen.isDestroyed() || c.fen.isMinimized()) return;
  const b = c.fen.getContentBounds();
  const ph = screen.dipToScreenRect(c.fen, b);
  const k = ph.width / b.width;
  const { disposition, fiche, ds, inverse } = c.voir();
  const px = (v) => Math.round(v * k);
  const p = ds
    ? planDs(b.width, b.height, disposition, fiche, inverse)
    : plan(b.width, b.height, disposition, fiche);
  const zones = ds ? p.ecrans : [p.jeu];
  const f = p.trou ? p.fiche : null;
  const jeux = c.jeux.map((x, i) => {
    const z = (x.z = zones[i]);
    return {
      h: adresse(x.h),
      cible: z && { x: ph.x + px(z.x), y: ph.y + px(z.y), l: px(z.l), h: px(z.h) },
      decoupe:
        z && c.visible
          ? { l: px(z.l), h: px(z.h), trou: f && [f.x, f.y, f.x + f.l, f.y + f.h].map(px) }
          : null,
    };
  });
  return demander("poser", { parent: c.parent, jeux, forcer: !!forcer });
}

const voiler = (h) => demander("voiler", { h: adresse(h) });

/** « fenetresDuJeu » : la principale d'abord. « voir » rend la disposition et si la fiche est affichée. Tout reste invisible jusqu'à montrer(). */
function attacher(fenetresDuJeu, fen, voir) {
  c = {
    fen,
    voir,
    visible: false,
    jeux: fenetresDuJeu.map((h) => ({ h })),
    parent: Number(fen.getNativeWindowHandle().readBigInt64LE()),
  };
  fenetresDuJeu.forEach(voiler);
  poser(true);
}

/** Place d'une fenêtre du jeu, ou null si la disposition ne la montre pas. */
const zone = (h) => c?.jeux.find((x) => x.h === h)?.z ?? null;

const viser = async () => {
  if (c) await demander("viser", { h: adresse(c.jeux[0].h) });
};

function montrer() {
  if (!c) return;
  c.visible = true;
  poser(true);
  return viser();
}

function cacher() {
  if (!c) return;
  c.visible = false;
  return poser(true);
}

/** À faire avant de fermer l'émulateur : Windows détruit une fenêtre attachée en même temps que son parent. */
async function detacher() {
  if (!c) return;
  const jeux = c.jeux.map((x) => adresse(x.h));
  c = null;
  await demander("detacher", { jeux });
}

const oublier = () => {
  c = null;
};

module.exports = {
  zone,
  actif,
  attacher,
  voiler,
  poser,
  montrer,
  cacher,
  viser,
  detacher,
  oublier,
  visible: () => !!c?.visible,
};
