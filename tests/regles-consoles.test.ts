// Ce que les règles Nuzlocke et le panneau du Soul Link demandent à chaque console.
import { afterEach, describe, expect, it } from "vitest";
import { req } from "./aide";

const { placer } = req("../electron/lib/plan.cjs");
const rpc = req("../electron/lib/rpc.cjs");
const memoire = req("../electron/lib/memoire.cjs");
const objets = req("../electron/lib/objets.cjs");
const processus = req("../electron/lib/processus.cjs");
const fcram = req("../electron/lib/fcram.cjs");

describe("Panneau du Soul Link", () => {
  it("prend la place de la fiche sur 3DS et DS, sans toucher au jeu", () => {
    for (const console of ["3ds", "ds"]) {
      const choix = { console, disposition: "large", fiche: false };
      const sans = placer(1920, 1080, choix);
      const avec = placer(1920, 1080, { ...choix, lien: true });
      expect(sans.panneau).toBeUndefined();
      expect(avec).toMatchObject({ ...sans, fiche: null });
      expect(avec.panneau).toEqual(placer(1920, 1080, { ...choix, fiche: true }).fiche);
    }
  });
  it("se met à côté du jeu sur GBA", () => {
    const p = placer(1920, 1080, { console: "gba", fiche: false, lien: true });
    expect(p.fiche).toBe(null);
    expect(p.jeu.l / p.jeu.h).toBeCloseTo(1.5, 2);
    expect(p.jeu.x + p.jeu.l).toBeLessThanOrEqual(p.panneau.x);
  });
  it("laisse sa place à la fiche, et ne cache jamais le jeu", () => {
    const large = { console: "3ds", disposition: "large", lien: true };
    expect(placer(1920, 1080, { ...large, fiche: true }).panneau).toBeUndefined();
    for (const disposition of ["incruste", "cote", "hybride", "unique"])
      expect(placer(1920, 1080, { ...large, disposition, fiche: false }).panneau).toBeUndefined();
    expect(placer(1920, 1080, { ...large, entier: true, fiche: false }).panneau).toBeUndefined();
  });
});

describe("Balls sur GBA", () => {
  const { creer, JEUX } = req("../electron/lib/memoire-gba.cjs");
  const partie = 0x2010000;
  for (const [famille, j] of Object.entries<any>(JEUX))
    it(`les trouve dans leur poche (${famille})`, async () => {
      const grande = Buffer.alloc(0x40000);
      const petite = Buffer.alloc(0x8000);
      if (j.pointeur) {
        petite.writeUInt32LE(partie, j.pointeur - 0x3000000);
        petite.writeUInt32LE(partie - j.ecart, j.pointeur + 4 - 0x3000000);
      }
      const lire = async (a: number, n: number) =>
        a < 0x3000000
          ? grande.subarray(a - 0x2000000, a - 0x2000000 + n)
          : petite.subarray(a - 0x3000000, a - 0x3000000 + n);
      const jeu = creer(famille, famille === "frlg" || famille === "rr" ? "BPRE" : "BPEE", lire);
      expect(await jeu.balls()).toBe(false);
      const debut = j.sacFixe ? 0 : (j.partie ?? partie);
      // Un objet dans la poche d'à côté n'est pas une Ball.
      grande.writeUInt16LE(13, debut + j.soins[0] - 0x2000000);
      expect(await jeu.balls()).toBe(false);
      grande.writeUInt16LE(4, debut + j.balls[0] + (j.balls[1] - 1) * 4 - 0x2000000);
      expect(await jeu.balls()).toBe(true);
    });
  it("reconnaît le combat où un autre montre comment capturer", async () => {
    const grande = Buffer.alloc(0x40000);
    const lire = async (a: number, n: number) => grande.subarray(a - 0x2000000, a - 0x2000000 + n);
    const jeu = creer("rs", "AXVE", lire);
    expect(await jeu.demonstration()).toBe(false);
    grande.writeUInt32LE(0x200, JEUX.rs.genre - 0x2000000);
    expect(await jeu.demonstration()).toBe(true);
  });
});

describe("3DS", () => {
  const vraies = { rpc: { ...rpc }, processus: { ...processus } };
  afterEach(() => {
    Object.assign(rpc, vraies.rpc);
    Object.assign(processus, vraies.processus);
  });
  /** Une mémoire où seules ces places contiennent quelque chose. */
  const poser = (places: [number, Buffer][]) => {
    rpc.lireMemoire = async (a: number, n: number) => {
      const lu = Buffer.alloc(n);
      for (const [debut, octets] of places)
        for (let i = Math.max(a, debut); i < Math.min(a + n, debut + octets.length); i++)
          lu[i - a] = octets[i - debut];
      return lu;
    };
  };
  const mot = (x: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(x);
    return b;
  };
  const chiffre = (espece: number, pid: number, cle = 0xabcd2345) => {
    const clair = Buffer.alloc(260);
    clair.writeUInt32LE(cle, 0);
    clair.writeUInt16LE(espece, 8);
    clair.writeUInt32LE(pid, 0x18);
    clair[0xec] = 5;
    clair.writeUInt16LE(20, 0xf0);
    clair.writeUInt16LE(20, 0xf2);
    return memoire.rechiffrer(clair);
  };

  it("compte les Balls, et attend que le sac soit prêt", async () => {
    const poche = 0x330124a8 - 0xb74;
    const garde: [number, Buffer] = [0x3301275c, mot(0x330124a8)];
    poser([garde]);
    expect(await objets.balls("usum")).toBe(false);
    poser([garde, [poche, mot(17 | (3 << 10))]]);
    expect(await objets.balls("usum")).toBe(false);
    poser([garde, [poche + 80, mot(4 | (3 << 10))]]);
    expect(await objets.balls("usum")).toBe(true);
    poser([[poche, mot(4 | (3 << 10))]]);
    expect(await objets.balls("usum")).toBe(false);
    poser([[0x8c67ebc - 0x968, mot(4 | (3 << 16))]]);
    expect(await objets.balls("xy")).toBe(true);
  });

  it("donne au Pokémon sauvage son identifiant, même quand un autre prend sa place", async () => {
    const { pas, listes, rang, boosts, attaques } = memoire.JEUX.usum.combat;
    const combattant = (espece: number) => {
      const b = Buffer.alloc(pas);
      b.writeUInt16LE(espece, 0);
      b.writeUInt16LE(20, 2);
      b.writeUInt16LE(20, 4);
      b[12] = 5;
      b.fill(6, boosts, boosts + 7);
      b.writeUInt16LE(33, attaques);
      b.fill(35, attaques + 2, attaques + 4);
      return b;
    };
    expect(rang).toBe(12);
    const lui = listes[0] + rang * pas;
    const places = (pid: number, cle: number): [number, Buffer][] => [
      [listes[0], combattant(1)],
      [lui, combattant(7)],
      [lui - 12, mot(0x30030504)],
      [0x30030508, mot(0x30050544)],
      [0x30050544, chiffre(7, pid, cle)],
    ];
    const moi = { pid: 1, espece: 1, pv: 20, niveau: 5, stats: [20, 1, 1, 1, 1, 1], attaques: [] };
    poser(places(77, 0x1111));
    const combat = await memoire.combat("usum", [moi]);
    expect(combat.eux.map((x: any) => x.pid)).toEqual([77]);
    poser(places(88, 0x2222));
    expect((await memoire.combat("usum", [moi])).eux[0].pid).toBe(88);
    // Une autre espèce à cette adresse : mieux vaut ne rien dire.
    poser([...places(88, 0x2222).slice(0, 4), [0x30050544, chiffre(9, 99, 0x3333)]]);
    expect((await memoire.combat("usum", [moi])).eux[0].pid).toBeUndefined();
  });

  it("écrit dans l'émulateur là où Azahar refuse, et seulement au bon endroit", async () => {
    const equipe = 0x30001000;
    const signe = Buffer.from(Array.from({ length: 484 }, (_, i) => (i * 37 + 11) & 255));
    poser([[equipe, signe]]);
    const taille = 0x8000000 + 0x1000;
    const ecrits: [number, string][] = [];
    const fausse = (contenu: (a: number) => Buffer | null) =>
      Object.assign(processus, {
        ouvrir: () => 1,
        fermer: () => {},
        zones: () => [{ base: 0x70000000, taille }],
        lire: (_: number, a: number, n: number) => (n > 1e6 ? Buffer.alloc(n) : contenu(a)),
        ecrire: (_: number, a: number, o: Buffer) => !!ecrits.push([a, o.toString("hex")]),
      });
    fcram.viser(3, equipe);
    // Rien qui ressemble à l'équipe : on n'écrit pas.
    fausse(() => Buffer.alloc(484));
    expect(await fcram.ecrire(equipe + 4, Buffer.from("aabb", "hex"))).toBe(false);
    expect(ecrits).toEqual([]);
    // L'en-tête devant cette mémoire : 16 octets sous Linux, 64 sous Windows.
    for (const [pid, entete] of [
      [1, 16],
      [2, 64],
    ]) {
      ecrits.length = 0;
      fcram.viser(pid, equipe);
      fausse((a) => (a === 0x70000000 + entete + 0x1000 ? signe : Buffer.alloc(484)));
      expect(await fcram.ecrire(equipe + 4, Buffer.from("aabb", "hex"))).toBe(true);
      expect(ecrits).toEqual([[0x70000000 + entete + 0x1004, "aabb"]]);
    }
    // Ailleurs, Azahar accepte : on passe par lui.
    let recu = 0;
    rpc.ecrireMemoire = async (a: number) => (recu = a);
    expect(await fcram.ecrire(0x8cf727c, Buffer.alloc(2))).toBe(true);
    expect(recu).toBe(0x8cf727c);
  });
});
