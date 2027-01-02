import { describe, expect, it } from "vitest";
import { req } from "./aide";

const { corriger, reduire } = req("../electron/lib/plafond.cjs");
const { points } = req("../electron/lib/sauvegarde-hack.cjs");

const MOYENNE = 0;
const PID = 0x12345678;
const ici = (limite: number, calme = true) => ({ limite, courbe: MOYENNE, vus: new Map(), calme });
const pokemon = (niveau: number, exp = niveau ** 3, pid = PID) => ({
  pid,
  exp,
  niveau,
  pv: 30,
  stats: [45, 25, 25, 25, 25, 25],
});

describe("Expérience bloquée à la limite", () => {
  it("laisse monter jusqu'à la limite, puis retire ce qui est gagné", () => {
    const regles = ici(15);
    expect(corriger(pokemon(14, 15 ** 3 - 1), regles)).toBe(null);
    expect(corriger(pokemon(15), regles)).toBe(null);
    expect(corriger(pokemon(15, 15 ** 3 + 200), regles)).toEqual({ exp: 15 ** 3 });
  });
  it("ramène à la limite un Pokémon qui l'a dépassée, seulement hors combat", () => {
    const regles = ici(15);
    corriger(pokemon(14), regles);
    expect(corriger(pokemon(17), { ...regles, calme: false })).toBe(null);
    const cible = corriger(pokemon(17), regles);
    expect(cible).toMatchObject({ exp: 15 ** 3, niveau: 15, pv: 30 });
    expect(cible.stats).toEqual(reduire(pokemon(17).stats, 17, 15));
  });
  it("garde le niveau d'un Pokémon capturé au-dessus, sans lui laisser gagner de points", () => {
    const regles = ici(15);
    expect(corriger(pokemon(20, 8100), regles)).toBe(null);
    expect(corriger(pokemon(20, 8300), regles)).toEqual({ exp: 8100 });
    // Un état plus ancien rechargé : on repart de là.
    expect(corriger(pokemon(20, 8050), regles)).toBe(null);
    expect(corriger(pokemon(20, 8100), regles)).toEqual({ exp: 8050 });
  });
  it("ne touche ni aux œufs, ni à une lecture en désaccord, ni à une run sans limite", () => {
    const gagne = pokemon(15, 15 ** 3 + 200);
    expect(corriger({ ...gagne, oeuf: true }, ici(15))).toBe(null);
    expect(corriger({ ...gagne, niveau: 16 }, ici(15))).toBe(null);
    expect(corriger(gagne, ici(100))).toBe(null);
    expect(corriger(gagne, { ...ici(15), courbe: null })).toBe(null);
  });
  it("retrouve les statistiques d'un niveau plus bas, à un point près", () => {
    // Base 45 et 80, potentiel 20.
    const stat = (base: number, n: number) => Math.floor(((2 * base + 20) * n) / 100) + 5;
    const pv = (base: number, n: number) => Math.floor(((2 * base + 20) * n) / 100) + n + 10;
    for (const [de, vers] of [
      [7, 6],
      [17, 15],
      [60, 58],
    ]) {
      const avant = reduire([pv(45, de), stat(45, de), stat(80, de)], de, vers);
      [pv(45, vers), stat(45, vers), stat(80, vers)].forEach((n, i) =>
        expect(Math.abs(avant[i] - n)).toBeLessThanOrEqual(1),
      );
    }
    expect(reduire([1, 30], 20, 18)[0]).toBe(1);
  });
  it("donne un niveau exact dans toutes les courbes", () => {
    const { niveauDe } = req("../electron/lib/sauvegarde-hack.cjs");
    for (let courbe = 0; courbe < 9; courbe++)
      for (let n = 2; n < 100; n++) expect(niveauDe(courbe, points(courbe, n))).toBe(n);
  });
  it("est active dans le préréglage Nuzlocke, et seulement avec des limites", () => {
    const { PREREGLAGES } = req("../electron/lib/options.cjs");
    expect(PREREGLAGES.nuzlocke.plafond).toBe(true);
    expect(PREREGLAGES.hardcore.plafond).toBe(false);
  });
});

describe("Écriture de l'expérience dans la mémoire", () => {
  const cible = { exp: 3375, niveau: 15, pv: 31, stats: [41, 21, 22, 24, 25, 23] };
  const memoireDe = (taille: number, base: number) => {
    const octets = Buffer.alloc(taille);
    const ou = (a: number) => a - base;
    const lire = async (a: number, n: number) => Buffer.from(octets.subarray(ou(a), ou(a) + n));
    const remplacer = async (a: number, ancien: Buffer, nouveau: Buffer) => {
      if (!octets.subarray(ou(a), ou(a) + ancien.length).equals(ancien)) return false;
      nouveau.copy(octets, ou(a));
      return true;
    };
    return { octets, lire, remplacer };
  };
  /** Écrit, relit, et vérifie que rien d'autre n'a bougé. */
  async function verifier(jeu: any, donnees: any = null) {
    const [avant] = await jeu.equipe(donnees);
    expect(await jeu.regler({ ...avant, pid: 1 }, cible)).toBe(false);
    expect(await jeu.regler({ ...avant, exp: avant.exp + 1 }, cible)).toBe(false);
    expect(await jeu.equipe(donnees)).toEqual([avant]);
    expect(await jeu.regler(avant, { exp: 4000 })).toBe(true);
    expect(await jeu.equipe(donnees)).toEqual([{ ...avant, exp: 4000 }]);
    expect(await jeu.regler({ ...avant, exp: 4000 }, cible)).toBe(true);
    expect(await jeu.equipe(donnees)).toEqual([{ ...avant, ...cible }]);
  }

  it("sur GBA", async () => {
    const gba = req("../electron/lib/memoire-gba.cjs");
    for (let pid = PID; pid < PID + 24; pid++) {
      const clair = Buffer.alloc(100);
      clair.writeUInt32LE(pid, 0);
      clair.writeUInt32LE(0xc0ffee, 4);
      clair.writeUInt16LE(277, 0x20);
      clair.writeUInt32LE(4200, 0x24);
      clair.writeUInt16LE(33, 0x2c);
      clair[0x54] = 16;
      clair.writeUInt16LE(33, 0x56);
      clair.writeUInt16LE(44, 0x58);
      const { octets, lire, remplacer } = memoireDe(0x40000, 0x2000000);
      octets[gba.JEUX.e.nombre - 0x2000000] = 1;
      gba.rechiffrer(clair).copy(octets, gba.JEUX.e.equipe - 0x2000000);
      await verifier(gba.creer("e", "BPEF", lire, null, remplacer));
    }
  });
  it("sur DS", async () => {
    const ds = req("../electron/lib/memoire-ds.cjs");
    for (let n = 0; n < 24; n++) {
      const clair = Buffer.alloc(220);
      clair.writeUInt32LE((n << 13) | 0x123, 0);
      clair.writeUInt16LE(387, 8);
      clair.writeUInt32LE(4200, 0x10);
      clair.writeUInt16LE(33, 0x28);
      clair[0x8c] = 16;
      clair.writeUInt16LE(33, 0x8e);
      clair.writeUInt16LE(44, 0x90);
      const ram = Buffer.alloc(0x400000);
      ram[0x2349ac] = 6;
      ram[0x2349b0] = 1;
      ds.rechiffrer(clair).copy(ram, 0x2349b4);
      const lire = (a: number, t: number) => Buffer.from(ram.subarray(a & 0x3fffff, (a & 0x3fffff) + t));
      await verifier(ds.creer("nb", lire, (a: number, o: Buffer) => o.copy(ram, a & 0x3fffff)));
    }
  });
  it("sur 3DS", async () => {
    const rpc = req("../electron/lib/rpc.cjs");
    const trois = req("../electron/lib/memoire.cjs");
    const { octets, lire } = memoireDe(484 * 6, trois.JEUX.xy.equipe);
    const clair = Buffer.alloc(260);
    clair.writeUInt32LE(0xabcd2345, 0);
    clair.writeUInt16LE(650, 8);
    clair.writeUInt32LE(4200, 0x10);
    clair.writeUInt32LE(PID, 0x18);
    clair[0xec] = 16;
    clair.writeUInt16LE(33, 0xf0);
    clair.writeUInt16LE(44, 0xf2);
    const brut = trois.rechiffrer(clair);
    brut.copy(octets, 0, 0, 232);
    brut.copy(octets, 232 + 112, 232);
    const vraies = [rpc.lireMemoire, rpc.ecrireMemoire];
    rpc.lireMemoire = lire;
    rpc.ecrireMemoire = async (a: number, o: Buffer) => o.copy(octets, a - trois.JEUX.xy.equipe);
    try {
      await verifier({ equipe: () => trois.equipe("xy"), regler: trois.regler });
    } finally {
      [rpc.lireMemoire, rpc.ecrireMemoire] = vraies;
    }
  });
  it("sur Game Boy", async () => {
    const { creer } = req("../electron/lib/memoire-gb.cjs");
    const { octets, lire, remplacer } = memoireDe(0x10000, 0);
    const debut = 0xda22;
    octets.set([1, 155, 0xff], debut);
    const place = debut + 8;
    octets[place] = 155;
    octets[place + 2] = 33;
    octets.writeUIntBE(4200, place + 8, 3);
    octets[place + 31] = 16;
    octets.writeUInt16BE(33, place + 34);
    octets.writeUInt16BE(44, place + 36);
    await verifier(creer("oa", "", lire, null, remplacer));
  });
});
