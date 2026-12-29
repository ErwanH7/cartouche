import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { base, req } from "./aide";

const rom = req("../electron/lib/rom.cjs");
const options = req("../electron/lib/options.cjs");

it("montre les nouveautés pas encore lues", () => {
  const { nonLues } = req("../electron/lib/nouveautes.cjs");
  const versions = (l: { version: string }[]) => l.map((n) => n.version);
  expect(versions(nonLues("1.9.0", "1.9.2", "fr"))).toEqual(["1.9.2", "1.9.1"]);
  expect(versions(nonLues(undefined, "1.9.1", "fr"))).toEqual(["1.9.1"]);
  expect(nonLues("1.9.2", "1.9.2", "fr")).toEqual([]);
  for (const n of req("../electron/lib/nouveautes.json")) expect(n.en).toHaveLength(n.fr.length);
});

it("compare les versions", () => {
  const { plusRecent } = req("../electron/lib/maj.cjs");
  expect(plusRecent("1.10.0", "1.9.9")).toBe(true);
  expect(plusRecent("v1.1.0", "1.1.0")).toBe(false);
  expect(plusRecent("1.0.9", "1.1.0")).toBe(false);
});

it("montre les notes de version dans la langue du joueur", () => {
  const { notesPour } = req("../electron/lib/maj.cjs");
  const notes = "## English\r\n- One\r\n- Two\r\n\r\n## Français\r\n- Un\r\n- Deux";
  expect(notesPour(notes, "en").split(/\r?\n/)).toEqual(["One", "Two"]);
  expect(notesPour(notes, "fr").split(/\r?\n/)).toEqual(["Un", "Deux"]);
  expect(notesPour("Ancienne note", "en")).toBe("Ancienne note");
});

describe("Langue", () => {
  const l = req("../electron/lib/langue.cjs");
  const { reglerLangue, OU } = req("../electron/lib/console.cjs");
  it("a une traduction pour chaque texte", () =>
    expect(req("../scripts/textes.cjs").manquants()).toEqual([]));
  it("garde les mêmes trous", () => {
    const trous = (x: string) => (x.match(/\{\d\}/g) ?? []).sort();
    for (const [fr, en] of Object.entries<string>(l.EN)) expect(trous(en)).toEqual(trous(fr));
  });
  it("traduit, puis revient au français", () => {
    l.definir("en");
    expect(l.t`Arène ${2}`).toBe("Gym 2");
    expect(l.compter(0, "mort")).toBe("0 deaths");
    expect(() => rom.analyser("x.cia")).toThrow(/not supported/);
    l.definir("fr");
    expect(l.compter(0, "mort")).toBe("0 mort");
    expect(l.t("Inconnu")).toBe("Inconnu");
  });
  it("règle la langue de la console sans toucher au reste", () => {
    const d = path.join(base, "console");
    const f = path.join(d, ...OU);
    reglerLangue(d, "fr");
    const b = fs.readFileSync(f);
    expect([b.length, b[8]]).toEqual([0x8000, 2]);
    b[500] = 7;
    fs.writeFileSync(f, b);
    reglerLangue(d, "en");
    const c = fs.readFileSync(f);
    expect([c[8], c[500]]).toEqual([1, 7]);
  });
});

it("lit un ancien code qui contient une option retirée", () => {
  const { ecrireCode, lireCode, h16 } = req("../electron/lib/codes.cjs");
  const b = Buffer.from(
    ecrireCode({ nom: "a", options: options.valider({}) }).slice(10),
    "base64url",
  ).subarray(0, -3);
  const ajout = Buffer.alloc(4);
  ajout.writeUInt16LE(h16("bonbons"), 0);
  ajout.writeUInt16LE(1, 2);
  const x = Buffer.concat([b, ajout]);
  expect(
    lireCode(
      "CARTOUCHE-" +
        Buffer.concat([x, createHash("sha256").update(x).digest().subarray(0, 3)]).toString("base64url"),
    ).options,
  ).toEqual(options.valider({}));
});
