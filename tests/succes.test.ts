import { describe, expect, it } from "vitest";
import { req } from "./aide";

describe("Succès", () => {
  const succes = req("../electron/lib/succes.cjs");
  const { BOSS, FINALES } = req("../electron/lib/boss.cjs");
  const { ARENES } = req("../electron/lib/badges.cjs");
  const donnees = {
    especes: { 1: { n: ["Un", "One"], l: 0 }, 2: { n: ["Deux", "Two"], l: 0 }, 150: { n: ["M", "M"], l: 1 } },
    finales: [
      [
        [
          [1, 50],
          [2, 52],
        ],
      ],
    ],
  };
  const p = (pid: number, espece: number, niveau: number, pv = 20) => ({
    pid,
    espece,
    niveau,
    pv,
    pvMax: 100,
    eclat: 5000,
  });
  const run = (options: any = null, plus = {}) => ({
    id: "r",
    jeu: "emeraude",
    temps: 0,
    morts: 0,
    options,
    ...plus,
  });
  /** Un combat gagné : l'adversaire debout, puis à terre. */
  const battre = (f: any, r: any, moi: any[], eux: any[], sauvage = false, m: any = {}) => {
    for (const pv of [10, 0, 0])
      succes.observer(
        f,
        {
          run: r,
          equipe: moi,
          combat: { moi, eux: eux.map((x) => ({ ...x, pv })) },
          sauvage,
          donnees,
          seuil: 8,
        },
        m,
      );
  };
  const faits = (f: any, famille = "e") =>
    succes
      .etatDe(succes.duJeu(famille), f)
      .filter((s: any) => s.fait >= s.but)
      .map((s: any) => s.id);

  it("a des numéros uniques et une preuve par boss dans chaque jeu", () => {
    for (const famille of Object.keys(BOSS)) {
      const l = succes.duJeu(famille);
      expect(new Set(l.map((s: any) => s.id)).size).toBe(l.length);
      expect(faits(succes.vide(), famille)).toEqual([]);
      const plein = {
        ...succes.vide(),
        badges: ARENES[famille].split(" ").map(() => true),
        finales: FINALES[famille].map(() => true),
      };
      expect(faits(plein, famille)).toEqual(BOSS[famille].map((_: any, i: number) => `boss-${i}`));
    }
  });
  it("compte une victoire une seule fois, et seulement contre un dresseur", () => {
    const f = succes.vide();
    battre(f, run(), [p(1, 1, 60)], [p(9, 2, 5)]);
    expect(f.victoires).toBe(1);
    battre(f, run(), [p(1, 1, 60)], [p(9, 2, 5)], true);
    expect(f.victoires).toBe(1);
    battre(f, run(), [p(1, 1, 60, 0)], [p(9, 2, 5)]);
    expect(f.victoires).toBe(1);
  });
  it("reconnaît le Maître à son équipe, avec ce que la run avait de particulier", () => {
    const f = succes.vide();
    battre(f, run({ ironmon: "kaizo", limites: true }), [p(1, 1, 60)], [p(8, 2, 52), p(9, 1, 50)]);
    expect(f.finales[0]).toBe(true);
    expect(f.marques).toEqual(
      expect.arrayContaining([
        "ligue-hasard",
        "ligue-limites",
        "ligue-sans-mort",
        "ironmon-standard",
        "ironmon-kaizo",
      ]),
    );
    expect(f.marques).not.toContain("ironmon-survie");
    const g = succes.vide();
    battre(g, run(), [p(1, 1, 60)], [p(8, 2, 52), p(9, 1, 51)]);
    expect(g.finales[0]).toBeUndefined();
  });
  it("voit les exploits, l'évolution, le shiny et le légendaire", () => {
    const f = succes.vide();
    battre(
      f,
      run(),
      [p(1, 1, 20, 9)],
      [1, 2, 3, 4, 5].map((i) => p(i + 10, 2, 30)),
    );
    expect(f.marques.sort()).toEqual(["goliath", "seul", "souffle"]);
    const m = {};
    const lire = (equipe: any[]) =>
      succes.observer(f, { run: run(), equipe, combat: null, donnees, seuil: 8 }, m);
    lire([p(1, 1, 20)]);
    expect(lire([p(1, 1, 20)])).toBe(false);
    lire([p(1, 2, 20), { ...p(2, 150, 20), eclat: 3 }]);
    expect(f.marques).toEqual(expect.arrayContaining(["evolution", "shiny", "legendaire"]));
  });
  it("reprend les runs déjà jouées et garde leur temps après suppression", () => {
    const f = succes.vide();
    const r = run({}, { temps: 11 * 3600e3, dresseurs: 12, finie: true, meneur: { niveau: 51 } });
    succes.rattraper(f, r);
    expect(faits(f)).toEqual(["niveau-50", "victoires-10", "temps-10", "runs-1"]);
    expect(succes.compterRun(f, r)).toBe(false);
    expect(succes.compterRun(f, { ...r, temps: 12 * 3600e3 })).toBe(true);
  });
  it("retrouve les derniers boss dans le journal d'une ancienne run", () => {
    const j =
      "( Trainer Pokemon {TRPK} )\n#335 (A (b) => C)@31AFB8 - ONE Lv50, Two-Black@Baie X Lv52\n\n( Autre )";
    expect(succes.finalesDuJournal(j, donnees, [[335], [804]])).toEqual([
      [
        [
          [1, 50],
          [2, 52],
        ],
      ],
      [[]],
    ]);
    expect(succes.finalesDuJournal("rien", donnees, [[335]])).toBeNull();
  });
});
