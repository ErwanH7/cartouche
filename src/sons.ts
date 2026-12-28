// Sons fabriqués à la volée, propres à chaque thème. Nuit violette reprend les sons de Cap (lame, métal, koto).
export type Son = "bouge" | "valide" | "retour" | "page" | "insere" | "erreur";
const NIVEAUX = { faible: 0.08, moyen: 0.15, fort: 0.3 };
let niveau = NIVEAUX.moyen;
let ctx: AudioContext | null = null;
let sortie: GainNode;
let souffleur: AudioBuffer;
let repos = 0;
let actif = true;
let theme = "nuit";

export const reglerSons = (a: boolean, t: string, v: keyof typeof NIVEAUX) => {
  actif = a;
  theme = t;
  niveau = NIVEAUX[v];
  if (ctx) sortie.gain.value = niveau;
};

function pret() {
  if (!ctx) {
    ctx = new AudioContext();
    const lim = ctx.createDynamicsCompressor();
    sortie = ctx.createGain();
    sortie.gain.value = niveau;
    sortie.connect(lim).connect(ctx.destination);
    souffleur = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = souffleur.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") ctx.resume();
  // Une sortie audio ouverte fait travailler le processeur même en silence.
  clearTimeout(repos);
  repos = window.setTimeout(() => ctx?.suspend(), 5000);
  return ctx;
}

const env = (t: number, force: number, montee: number, duree: number) => {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(force, t + montee);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  g.connect(sortie);
  return g;
};

function onde(t: number, type: OscillatorType, f: number, force: number, duree: number, vers = f) {
  const o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (vers !== f) o.frequency.exponentialRampToValueAtTime(vers, t + duree * 0.6);
  o.connect(env(t, force, 0.004, duree));
  o.start(t);
  o.stop(t + duree + 0.05);
}

function souffle(t: number, duree: number, de: number, a: number, force: number) {
  const s = ctx!.createBufferSource();
  const f = ctx!.createBiquadFilter();
  s.buffer = souffleur;
  f.type = "bandpass";
  f.Q.value = 1.4;
  f.frequency.setValueAtTime(de, t);
  f.frequency.exponentialRampToValueAtTime(a, t + duree);
  s.connect(f).connect(env(t, force, duree * 0.4, duree));
  s.start(t, Math.random() * 0.4, duree + 0.05);
}

const metal = (t: number, f: number) =>
  [2093, 3322, 4790].forEach((x, i) => onde(t, "sine", x, f / (i + 1.4), 0.5 - i * 0.09));

const corde = (t: number, f: number, v: number) => {
  onde(t, "triangle", f, v, 0.8);
  onde(t, "sine", f * 2.01, v * 0.35, 0.4);
  onde(t, "sawtooth", f * 1.003, v * 0.12, 0.1);
};

const bois = (t: number, f: number, v: number, d = 0.22) => {
  onde(t, "sine", f, v, d);
  onde(t, "sine", f * 3.93, v * 0.25, 0.06);
};

const clac = (t: number) => {
  souffle(t, 0.05, 1800, 700, 1);
  onde(t, "square", 190, 0.35, 0.07, 80);
  souffle(t + 0.09, 0.04, 3200, 1500, 0.8);
  onde(t + 0.09, "sine", 120, 0.9, 0.16, 55);
};

/** Une note de console portable : onde carrée, coupée net. */
const bip = (t: number, f: number, v: number, d = 0.07) => onde(t, "square", f, v * 0.45, d);

const SONS: Record<string, Record<Son, (t: number) => void>> = {
  nuit: {
    bouge: (t) => {
      souffle(t, 0.07, 2600, 5200, 0.22);
      onde(t, "triangle", 587, 0.1, 0.09);
    },
    valide: (t) => {
      souffle(t, 0.14, 1200, 6500, 0.35);
      corde(t + 0.04, 440, 0.45);
    },
    retour: (t) => corde(t, 220, 0.4),
    page: (t) => {
      souffle(t, 0.3, 500, 4200, 0.6);
      metal(t + 0.17, 0.08);
    },
    insere: (t) => {
      clac(t);
      metal(t + 0.12, 0.16);
      [293.66, 392, 587.33].forEach((f, i) => corde(t + 0.2 + i * 0.09, f, 0.35));
    },
    erreur: (t) => {
      corde(t, 155.56, 0.5);
      corde(t + 0.12, 146.83, 0.5);
    },
  },
  pixel: {
    bouge: (t) => bip(t, 1046.5, 0.16, 0.045),
    valide: (t) => {
      bip(t, 987.77, 0.24);
      bip(t + 0.06, 1318.5, 0.24, 0.16);
    },
    retour: (t) => {
      bip(t, 659.25, 0.22);
      bip(t + 0.06, 440, 0.22, 0.12);
    },
    page: (t) => [523.25, 659.25, 783.99].forEach((f, i) => bip(t + i * 0.05, f, 0.18, 0.09)),
    insere: (t) => {
      clac(t);
      [523.25, 783.99, 1046.5, 1568].forEach((f, i) => bip(t + 0.18 + i * 0.08, f, 0.24, 0.2));
    },
    erreur: (t) => {
      bip(t, 196, 0.35, 0.12);
      bip(t + 0.13, 155.56, 0.35, 0.2);
    },
  },
  console: {
    bouge: (t) => bois(t, 880, 0.3, 0.1),
    valide: (t) => {
      bois(t, 784, 0.45);
      bois(t + 0.07, 1174.7, 0.45, 0.3);
    },
    retour: (t) => {
      bois(t, 784, 0.35);
      bois(t + 0.07, 523.25, 0.35);
    },
    page: (t) => {
      souffle(t, 0.18, 900, 2600, 0.2);
      bois(t + 0.05, 659.25, 0.3);
    },
    insere: (t) => {
      clac(t);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bois(t + 0.18 + i * 0.075, f, 0.45, 0.5));
    },
    erreur: (t) => {
      bois(t, 233, 0.6);
      bois(t + 0.11, 220, 0.6);
    },
  },
};

export function son(quoi: Son) {
  if (!actif) return;
  try {
    const t = pret().currentTime + 0.005;
    SONS[theme][quoi](t);
  } catch {
    /* pas de sortie audio */
  }
}
