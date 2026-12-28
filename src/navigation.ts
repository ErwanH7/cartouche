// Une seule navigation pour le clavier, la manette et la souris : on déplace le focus vers l'élément le plus proche dans la direction voulue.
import { son } from "./sons";
import {
  boutonsMenu,
  marqueManette,
  masque3ds,
  masqueDs,
  nomManette,
  type Marque,
  type Touches,
} from "../electron/lib/touches.cjs";
import { t } from "../electron/lib/langue.cjs";
import type { ManetteXbox } from "./pont";
type Sens = "haut" | "bas" | "gauche" | "droite";

const couche = (): ParentNode =>
  document.querySelector("dialog[open]") ??
  document.querySelector("[data-couche]") ??
  document.querySelector("main") ??
  document;

const cibles = () =>
  [...couche().querySelectorAll<HTMLElement>("button:not(:disabled), input, select")].filter(
    (e) => e.getClientRects().length > 0 && !e.closest("[inert]"),
  );

export function premier() {
  const l = cibles();
  (couche().querySelector<HTMLElement>("[data-premier]:not(:disabled)") ?? l[0])?.focus();
}

export function bouger(s: Sens) {
  const a = document.activeElement as HTMLElement | null;
  const l = cibles();
  if (!a || !l.includes(a)) return premier();
  if (a instanceof HTMLInputElement && a.type === "range" && (s === "gauche" || s === "droite")) {
    s === "droite" ? a.stepUp() : a.stepDown();
    a.dispatchEvent(new Event("input", { bubbles: true }));
    return son("bouge");
  }
  const r = a.getBoundingClientRect();
  const x = r.x + r.width / 2;
  const y = r.y + r.height / 2;
  const h = s === "gauche" || s === "droite";
  let mieux: HTMLElement | null = null;
  let note = Infinity;
  for (const e of l) {
    if (e === a) continue;
    const b = e.getBoundingClientRect();
    const dx = b.x + b.width / 2 - x;
    const dy = b.y + b.height / 2 - y;
    const devant =
      s === "droite"
        ? b.left - r.right
        : s === "gauche"
          ? r.left - b.right
          : s === "bas"
            ? b.top - r.bottom
            : r.top - b.bottom;
    if (devant < -4 || (h ? (s === "droite" ? dx : -dx) : s === "bas" ? dy : -dy) <= 0) continue;
    // Écart hors de l'axe : nul si les deux éléments se recouvrent sur l'autre axe.
    const ecart = h
      ? Math.max(0, b.top - r.bottom, r.top - b.bottom)
      : Math.max(0, b.left - r.right, r.left - b.right);
    if (h && ecart > 30) continue;
    const n = Math.max(0, devant) + ecart * 3 + (h ? Math.abs(dy) * 0.4 : Math.abs(dx) * 0.15);
    if (n < note) {
      note = n;
      mieux = e;
    }
  }
  if (mieux) {
    mieux.focus({ preventScroll: true });
    mieux.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    son("bouge");
  }
}

/** Le premier bouton visible de l'écran affiché qui porte cette marque. */
const marquee = (nom: string) =>
  [...couche().querySelectorAll<HTMLElement>(`[data-${nom}]:not(:disabled)`)].find(
    (e) => e.getClientRects().length > 0 && !e.closest("[inert]"),
  );

/** Page d'à côté : l'onglet suivant du groupe marqué « data-pages », sinon la rubrique suivante. */
function tourner(pas: 1 | -1) {
  const groupe = marquee("pages");
  if (groupe) {
    const l = [...groupe.querySelectorAll<HTMLElement>("button:not(:disabled)")];
    const ici = l.findIndex((b) => b.ariaCurrent === "true" || b.ariaChecked === "true");
    const b = l[(ici + pas + l.length) % l.length];
    if (groupe.contains(document.activeElement)) b.focus();
    return b.click();
  }
  const titres = rubriques();
  const a = document.activeElement;
  const avant = (e: Element, f: Element) =>
    !!(e.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING);
  const ici = a ? titres.filter((h) => avant(h, a)).length - 1 : -1;
  const l = cibles();
  const n = Math.max(-1, Math.min(titres.length - 1, ici + pas));
  const but = n < 0 ? l[0] : l.find((e) => avant(titres[n], e));
  if (!but) return;
  but.focus({ preventScroll: true });
  (n < 0 ? document.querySelector("h1") : titres[n])?.scrollIntoView({ block: "start", behavior: "smooth" });
  son("bouge");
}

const rubriques = () => (marquee("rubriques") ? [...couche().querySelectorAll("h2")] : []);

/** Une ligne de la barre du bas. « boutons » : à la manette ; « touches » : au clavier, d'après leur place. */
export type Aide = { boutons: number[]; touches: string[]; texte: string; faire: () => void };

const PRECEDENT = "KeyQ";
const SUIVANT = "KeyE";
const PLUS = "KeyR";
const DEPART = "KeyF";

/** Ce que les touches font sur l'écran affiché. */
export function aides(): Aide[] {
  if (!cibles().length || document.querySelector(".attente-touche")) return [];
  const { valider: v, retour: r } = boutonsMenu(marque);
  const pages = marquee("pages")?.dataset.pages ?? (rubriques().length > 1 ? t("Rubrique") : "");
  const y = marquee("y");
  const depart = marquee("start");
  const l: (Aide | false)[] = [
    !!pages && {
      boutons: [4, 5],
      touches: [PRECEDENT, SUIVANT],
      texte: pages,
      faire: () => tourner(1),
    },
    !!y && { boutons: [3], touches: [PLUS], texte: y.dataset.y!, faire: () => y.click() },
    !!depart && {
      boutons: [9],
      touches: [DEPART],
      texte: depart.dataset.start!,
      faire: () => depart.click(),
    },
    { boutons: [2], touches: ["F3"], texte: t("Son"), faire: () => sonner() },
    { boutons: [v], touches: ["Enter"], texte: t("Valider"), faire: valider },
    !!couche().querySelector("[data-retour]") && {
      boutons: [r],
      touches: ["Escape"],
      texte: t("Retour"),
      faire: retour,
    },
  ];
  return l.filter((x) => !!x);
}

let sonner = () => {};

let clavier: Map<string, string> | null = null;
(navigator as any).keyboard?.getLayoutMap?.().then((m: Map<string, string>) => {
  clavier = m;
});
/** Le nom écrit sur la touche : KeyQ est un A sur un clavier français. */
export const nomTouche = (code: string) =>
  code === "Enter"
    ? t("Entrée")
    : code === "Escape"
      ? t("Échap")
      : (clavier?.get(code)?.toUpperCase() ?? code.replace("Key", ""));

export function retour() {
  const b = [...couche().querySelectorAll<HTMLElement>("[data-retour]")].pop();
  if (b) b.click();
}

const valider = () => {
  const a = document.activeElement as HTMLElement | null;
  if (a && cibles().includes(a)) a.click();
  else premier();
};

const TOUCHES: Record<string, () => void> = {
  ArrowUp: () => bouger("haut"),
  ArrowDown: () => bouger("bas"),
  ArrowLeft: () => bouger("gauche"),
  ArrowRight: () => bouger("droite"),
  Escape: retour,
};

let attend: ((n: number) => void) | null = null;
let presente = false;
export const manettePresente = () => presente;
let marque: Marque = "xbox";
/** Nom d'un bouton tel qu'il est écrit sur la manette branchée. */
export const nomBouton = (n: number) => t(nomManette(n, marque));

/** Le prochain bouton de manette va à cette fonction, et à rien d'autre. Renvoie de quoi arrêter. */
export function attendreBouton(f: (n: number) => void) {
  attend = f;
  return () => {
    attend = null;
  };
}

/** « enJeu » : le menu ne réagit plus, seules les combinaisons Select + bouton sont lues. */
export function brancherNavigation(o: {
  enJeu: () => boolean;
  /** Les touches réglées et la console, quand c'est à la page de transmettre la manette au jeu. */
  relais: () => { touches: Touches; ds: boolean } | null;
  tenir: (masque: number) => void;
  raccourci: (n: string) => void;
  surManette: (nom: string | null) => void;
  /** La manette vient de servir pour la première fois, ou elle est partie. */
  servie: (oui: boolean) => void;
  surEntree: (genre: "clavier" | "manette" | "souris") => void;
  basculerSon: () => void;
}) {
  sonner = o.basculerSon;
  addEventListener("keydown", (e) => {
    o.surEntree("clavier");
    if (e.key === "F3") {
      e.preventDefault();
      return o.basculerSon();
    }
    if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type !== "text") return;
    const saisie = e.target instanceof HTMLInputElement && e.target.type === "text";
    if (
      e.target instanceof HTMLSelectElement ||
      (saisie && (e.key === "ArrowLeft" || e.key === "ArrowRight"))
    )
      return;
    if (TOUCHES[e.key]) {
      e.preventDefault();
      TOUCHES[e.key]();
      return;
    }
    if (saisie || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === PRECEDENT) tourner(-1);
    if (e.code === SUIVANT) tourner(1);
    if (e.code === PLUS) marquee("y")?.click();
    if (e.code === DEPART) marquee("start")?.click();
  });
  addEventListener("pointermove", () => o.surEntree("souris"));
  // Boutons de la disposition « standard » du navigateur : 0 bas, 1 droite, 2 gauche, 3 haut, 8 Select, 9 Start.
  const COMBOS: Record<number, string> = {
    5: "sauver",
    4: "charger",
    3: "vitesse",
    2: "capture",
    1: "son",
    0: "pause",
    9: "pauseMenu",
    13: "mort",
    12: "boss",
    15: "relancer",
  };
  let avant: boolean[] = [];
  let repete = 0;
  let sensVu = "";
  let present: string | null = null;
  let tenus = 0;
  let combine = false;
  let relache = 0;
  /** Pour la DS, et une 3DS lancée au clavier, c'est la page qui transmet la manette. Select sert aux raccourcis : il ne part vers le jeu que relâché seul. */
  const tenir = (b: boolean[], axes: readonly number[]) => {
    const c = o.enJeu() ? o.relais() : null;
    const masque = c?.ds ? masqueDs : masque3ds;
    const t = performance.now();
    let m = 0;
    if (c) {
      if (b[8]) {
        if (!avant[8]) combine = false;
        if (b.some((x, i) => x && i !== 8)) combine = true;
      } else {
        if (avant[8] && !combine) relache = t + 110;
        m =
          masque(b, axes, c.touches) |
          (t < relache
            ? masque(
                b.map((_, i) => i === 8),
                [],
                c.touches,
              )
            : 0);
      }
    }
    if (m !== tenus) {
      tenus = m;
      o.tenir(m);
    }
  };
  let xbox: ManetteXbox | null = null;
  let utilisee = false;
  /** Les manettes Xbox viennent de Windows, les autres du navigateur. S'il y en a plusieurs, celle qui sert l'emporte. */
  const choisir = () => {
    const l = navigator
      .getGamepads()
      .filter((x) => x?.connected && x.mapping === "standard" && !(xbox && /xinput/i.test(x.id)))
      .map((x) => ({ id: x!.id, boutons: x!.buttons.map((y) => y.pressed), axes: x!.axes }));
    const toutes = xbox ? [{ id: "Xbox", ...xbox }, ...l] : l;
    return (
      toutes.find((x) => x.boutons.includes(true)) ??
      toutes.find((x) => x.id === present) ??
      toutes[0] ??
      null
    );
  };
  const lire = () => {
    const g = choisir();
    if ((g?.id ?? null) !== present) {
      present = g?.id ?? null;
      presente = !!g;
      if (g) marque = marqueManette(g.id);
      else if (utilisee) o.servie((utilisee = false));
      o.surManette(present);
    }
    if (!g) {
      if (tenus) {
        tenus = 0;
        o.tenir(0);
      }
      avant = [];
      return;
    }
    const b = g.boutons;
    if (!utilisee && (b.includes(true) || g.axes.some((v) => Math.abs(v) > 0.5))) o.servie((utilisee = true));
    const neuf = (i: number) => b[i] && !avant[i];
    const t = performance.now();
    if (b.some((x, i) => x && !avant[i])) o.surEntree("manette");
    tenir(b, g.axes);
    if (attend) {
      const n = b.findIndex((_, i) => neuf(i));
      avant = b;
      if (n >= 0) attend(n);
      return;
    }
    if (o.enJeu()) {
      if (b[8]) for (const [i, n] of Object.entries(COMBOS)) if (neuf(Number(i))) o.raccourci(n);
    } else if (document.hasFocus()) {
      const [x, y] = g.axes;
      const s =
        b[12] || y < -0.55
          ? "haut"
          : b[13] || y > 0.55
            ? "bas"
            : b[14] || x < -0.55
              ? "gauche"
              : b[15] || x > 0.55
                ? "droite"
                : "";
      if (s && (s !== sensVu || t > repete)) {
        repete = t + (s !== sensVu ? 380 : 110);
        o.surEntree("manette");
        bouger(s as Sens);
      }
      sensVu = s;
      const menu = boutonsMenu(marque);
      if (neuf(menu.valider)) valider();
      if (neuf(menu.retour)) retour();
      if (neuf(2)) o.basculerSon();
      if (neuf(3)) marquee("y")?.click();
      if (neuf(4)) tourner(-1);
      if (neuf(5)) tourner(1);
      if (neuf(9)) marquee("start")?.click();
    }
    avant = b;
  };
  // Sans manette, un regard par seconde suffit. Avec, on lit vite seulement quand quelqu'un peut s'en servir.
  const boucle = () => {
    lire();
    setTimeout(boucle, !presente ? 1000 : o.enJeu() ? (o.relais() ? 8 : 33) : document.hasFocus() ? 16 : 500);
  };
  addEventListener("gamepadconnected", lire);
  window.cartouche.surManette((m) => {
    const arrive = !xbox;
    xbox = m;
    if (arrive || !m) lire();
  });
  boucle();
}
