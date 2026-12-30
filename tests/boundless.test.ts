import { createRequire } from "node:module";
import { expect, it } from "vitest";
const req = createRequire(import.meta.url);
const { traduire, DEFAUTS, reglesIronmon, pourJeu } = req("../electron/lib/options.cjs");
const { decrire } = req("../electron/lib/badges.cjs");
const rom = req("../electron/lib/rom.cjs");
const hacks = req("../electron/lib/hacks.json");

const niveau = (n: string) => reglesIronmon("bb2").find((x: any) => x.niveau === n).options;

it("ne remet pas les attaques récentes à une vieille génération", () => {
  const { fvx } = traduire(niveau("kaizo"), "bb2");
  expect(fvx.filter((x: string) => x.startsWith("Update") || x.includes("FASTEST_TEXT"))).toEqual([]);
  expect(traduire(niveau("kaizo"), "nb2").fvx).toContain("UpdateMovesToGeneration=6");
});

it("garde les Méga des boss, avec la bonne pierre", () => {
  const ids = pourJeu("bb2").flatMap((c: any) => c.options.map((o: any) => o.id));
  expect(ids).toContain("SwapTrainerMegaEvos");
  const avec = (TrainersMod: string, famille: string) =>
    traduire({ ...DEFAUTS, TrainersMod }, famille).fvx.includes("SwapTrainerMegaEvos=true");
  expect(avec("KEEP_THEMED", "bb2")).toBe(true);
  expect(avec("UNCHANGED", "bb2")).toBe(false);
  expect(avec("KEEP_THEMED", "nb2")).toBe(false);
});

it("connaît les champions et chaque Pokémon ajouté", () => {
  expect(decrire("bb2", []).length).toBe(8);
  const vrais = Object.values(hacks.IMWE.national);
  expect(new Set(vrais).size).toBe(376);
  expect(Math.min(...(vrais as number[]))).toBe(650);
});

it("laisse choisir un starter récent, seulement dans ce jeu", () => {
  const choix = { ...DEFAUTS, StartersMod: "CUSTOM", Starter1: 1025, Starter3: 906 };
  expect(traduire(choix, "bb2").cartouche).toContain("starters=1025,0,906");
  expect(() => traduire(choix, "nb2")).toThrow();
});

it("tient les hacks hors de la banque", () => {
  expect(rom.estHack("boundless-black-2")).toBe(true);
  expect(rom.estHack("noir2")).toBe(false);
});
