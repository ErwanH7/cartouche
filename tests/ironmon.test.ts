import { describe, expect, it } from "vitest";
import { req } from "./aide";

const options = req("../electron/lib/options.cjs");

describe("Nuzlocke", () => {
  const { BOSS, demande, limites } = req("../electron/lib/boss.cjs");
  it("a des boss pour chaque jeu", () => {
    for (const f of ["xy", "oras", "sm", "usum"]) {
      expect(demande(f).split(";").length).toBe(BOSS[f].length);
    }
  });
  it("ne baisse jamais la limite", () =>
    expect(limites([12, 21, 20, 120, 60])).toEqual([12, 21, 21, 100, 100]));
});

describe("IronMon", () => {
  const { reglesIronmon, conflits, TOUTES } = req("../electron/lib/catalogue.cjs");
  it("a quatre niveaux valables pour chaque jeu", () => {
    for (const f of ["xy", "oras", "sm", "usum"]) {
      const l = reglesIronmon(f);
      expect(l.length).toBe(4);
      for (const p of l) {
        expect(conflits(p.options, f)).toEqual([]);
        expect(Object.keys(p.options).length).toBe(TOUTES.length);
        expect(
          options
            .traduire(options.valider(p.options), f)
            .fvx.some((x: string) => x.startsWith("UpdateMovesToGeneration=")),
        ).toBe(true);
      }
    }
  });
  it("n'ajoute rien aux autres runs", () =>
    expect(
      options
        .traduire(options.valider({}), "xy")
        .fvx.some((x: string) => x.startsWith("UpdateMovesToGeneration")),
    ).toBe(false));
});

describe("Favoris d'IronMon", () => {
  const { valider, tirage } = req("../electron/lib/favoris.cjs");
  const e = (total: number, l = 0) => ({ s: [total, 0, 0, 0, 0, 0], l });
  const especes: any = { 1: e(300), 2: e(500), 3: e(580, 1), 4: e(680, 1), 5: e(700), 6: e(590) };
  const x = (o: any) =>
    tirage({
      id: "run",
      famille: "usum",
      niveau: "standard",
      starters: ["1", "2", "6"],
      especes,
      favoris: [],
      ...o,
    });
  it("n'accepte qu'un légendaire et sept favoris au plus", () => {
    expect(valider([1, 1, 3, 4, 999, "2", 2], especes)).toEqual([1, 3, 2]);
    expect(
      valider(
        Array.from({ length: 12 }, (_, i) => i + 1),
        Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, e(300)])),
      ).length,
    ).toBe(7);
  });
  it("propose un favori, et rien d'autre", () => {
    const r = x({ favoris: [2] });
    expect(r.favoris).toEqual([{ place: 1, num: 2 }]);
    expect(JSON.stringify(x({}))).not.toContain("num");
  });
  it("tire toujours la même place pour une run", () => expect(x({}).hasard).toBe(x({}).hasard));
  it("évite les starters interdits", () => {
    for (let i = 0; i < 30; i++) {
      expect(x({ id: "r" + i, starters: ["4", "2", "3"] }).hasard).toBe(1);
      expect(x({ id: "r" + i, niveau: "kaizo", starters: ["5", "2", "4"] }).hasard).toBe(1);
    }
  });
  it("suit les limites de Kaizo et de Survival", () => {
    expect(x({ niveau: "kaizo", starters: ["4", "2", "3"], favoris: [4] }).favoris).toEqual([]);
    expect(
      new Set(
        Array.from(
          { length: 40 },
          (_, i) => x({ id: "g" + i, famille: "oras", niveau: "kaizo", starters: ["4", "2", "3"] }).hasard,
        ),
      ),
    ).toEqual(new Set([1, 2]));
    expect(x({ niveau: "kaizo", starters: ["4", "2", "3"], favoris: [3] }).favoris.length).toBe(1);
    expect(x({ niveau: "survie", starters: ["1", "6", "3"], favoris: [3, 6] }).favoris).toEqual([]);
  });
  it("ne compte que six favoris en génération 6", () => {
    const f = [11, 12, 13, 14, 15, 16, 2];
    expect(x({ famille: "xy", favoris: f }).favoris).toEqual([]);
    expect(x({ favoris: f }).favoris.length).toBe(1);
  });
  it("se tait sans IronMon ou pour une ancienne run", () => {
    expect(x({ niveau: "non" })).toBe(null);
    expect(x({ starters: undefined })).toBe(null);
  });
});

describe("Règles suivies pendant la partie", () => {
  const { alerte } = req("../electron/lib/interdits.cjs");
  const { soigne } = req("../electron/lib/suivi.cjs");
  const a = (o: any) =>
    alerte({ famille: "usum", niveau: "kaizo", talent: 1, nomTalent: "X", total: 400, evolue: false, ...o });
  it("prévient d'un talent interdit selon le jeu et le niveau", () => {
    expect(a({ talent: 37 })).toMatch(/physique/);
    expect(a({ talent: 37, evolue: true })).toBe(null);
    expect(a({ talent: 37, total: 399 })).toBe(null);
    expect(a({ talent: 98 })).toBe(null);
    expect(a({ talent: 98, niveau: "survie" })).toMatch(/interdit/);
    expect(a({ talent: 37, niveau: "standard" })).toBe(null);
    expect(a({ famille: "xy", talent: 37, total: 450 })).toBe(null);
    expect(a({ famille: "xy", talent: 37, total: 451 })).toMatch(/interdit/);
    expect(a({ famille: "oras", talent: 168, total: 525 })).toBe(null);
    expect(a({ total: 655 })).toBe(null);
    expect(a({ total: 656 })).toMatch(/655/);
    expect(a({ famille: "xy", total: 601 })).toMatch(/600/);
  });
  it("compte un soin au Centre, pas une Potion", () => {
    const d = { attaques: { 1: ["", "", "", "", 0, 0, 20] } };
    const p = (pv: number, pp: number, pid = 1) => ({
      equipe: [{ pid, pv, stats: [30], attaques: [{ id: 1, pp, plus: 0 }] }],
      combat: null,
    });
    const m: any = {};
    expect(soigne(p(30, 20), d, m)).toBe(false);
    expect(soigne(p(10, 15), d, m)).toBe(false);
    expect(soigne(p(30, 15), d, m)).toBe(false);
    expect(soigne(p(30, 20), d, m)).toBe(true);
    expect(soigne(p(30, 20), d, m)).toBe(false);
    soigne(p(10, 15), d, m);
    expect(soigne({ ...p(30, 20), combat: {} }, d, m)).toBe(false);
    expect(soigne(p(30, 20, 2), d, m)).toBe(false);
  });
});
