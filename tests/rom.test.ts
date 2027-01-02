import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { base, fausse, req } from "./aide";

const rom = req("../electron/lib/rom.cjs");

describe("ROM", () => {
  it("reconnaît les huit jeux", () => {
    for (const [t, j] of Object.entries<any>(rom.JEUX))
      expect(rom.analyser(fausse("j.3ds", { titre: BigInt("0x" + t) })).cle).toBe(j.cle);
    expect(rom.analyser(fausse("us.3ds")).cle).toBe("ultra-soleil");
    expect(rom.analyser(fausse("ul.cci", { titre: 0x00040000001b5100n })).cle).toBe("ultra-lune");
  });
  it("refuse avec un message clair", () => {
    expect(() => rom.analyser(fausse("c.3ds", { dechiffree: false }))).toThrow(/chiffrée/);
    expect(() => rom.analyser(fausse("t.3ds", { tronquee: true }))).toThrow(/incomplète/);
    expect(() => rom.analyser(fausse("x.3ds", { titre: 1n }))).toThrow(/pas pris en charge/);
    expect(() => rom.analyser(fausse("y.cia"))).toThrow(/cia/);
  });
  it("repère une ROM remplacée", () => {
    const f = fausse("z.3ds");
    const j = rom.analyser(f);
    rom.controler(j);
    fausse("z.3ds", { titre: 0x00040000001b5100n });
    expect(() => rom.controler(j)).toThrow(/changé/);
  });
});

describe("Dossier de jeux", () => {
  const { parcourir, releve, deFichier } = req("../electron/lib/dossier.cjs");
  const poser = (f: string, pos: number, texte: string) => {
    const b = Buffer.alloc(0x200);
    const p = path.join(base, "jeux", f);
    b.write(texte, pos, "latin1");
    if (f.endsWith(".nds")) {
      b.write("POKEMON", 0, "latin1");
      b.writeUInt32LE(0x200, 0x80);
      b.writeUInt32LE(0x4000, 0x84);
    }
    if (f.toLowerCase().endsWith(".gba")) b[0xb2] = 0x96;
    if (/\.gbc?$/.test(f)) b.writeUInt16BE(0xceed, 0x104);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, b);
  };
  it("fouille les sous-dossiers et range par console", async () => {
    poser("a/b/c/jeu.nds", 0x0c, "CPUF");
    poser("GBA/x.GBA", 0xac, "BPEF");
    poser("GBA/hack.gba", 0xac, "BPEF");
    poser("r.gb", 0x134, "POKEMON RED");
    poser("o.gbc", 0x134, "POKEMON_GLDAAUF");
    poser("v.gb", 0x134, "POKEMON GREEN");
    poser("tetris.gb", 0x134, "TETRIS");
    poser("autre.nds", 0x0c, "AMCP");
    poser("s/Pokemon_Violet [01008F6008C5E000][v0].nsp", 0, "");
    poser("s/Pokemon Violet [01008F6008C5E800][v1].nsp", 0, "");
    poser("t.zip", 0, "");
    poser("Pokemon X.3ds", 0, "");
    poser("notes.txt", 0, "");
    const r = await parcourir(path.join(base, "jeux"));
    expect(r.autres.map((x: any) => [x.console, x.nom])).toEqual([
      ["switch", "Pokémon Violet"],
      ["gba", "hack"],
      ["gba", "x"],
      ["gbc", "o"],
      ["gb", "Pokémon Vert"],
      ["gb", "r"],
    ]);
    expect([r.ignores, r.archives, r.roms.length]).toEqual([3, 1, 1]);
    expect(r.roms[0]).toMatchObject({ cle: "platine", famille: "pt", titre: "CPUF" });
    expect(r.soucis.map((x: any) => x.fichier)).toEqual(["Pokemon X.3ds"]);
  });
  it("nettoie les noms de fichiers", () =>
    expect(deFichier("C:/x/Pokemon_Noir (France) [b].nds")).toBe("Pokémon Noir"));
  it("voit qu'un jeu a été ajouté", async () => {
    const d = path.join(base, "jeux");
    const avant = await releve(d);
    poser("lisez.txt", 0, "");
    expect(await releve(d)).toBe(avant);
    poser("GBA/y.gba", 0xac, "BPRF");
    expect(await releve(d)).not.toBe(avant);
  });
  it("refuse un dossier absent", async () => {
    await expect(parcourir(path.join(base, "rien"))).rejects.toThrow(/introuvable/);
  });
});

describe("ROM au nom accentué", () => {
  const { nomSimple } = req("../electron/lib/melon.cjs");
  it("donne à melonDS un nom sans accent, sans toucher à la ROM", () => {
    const d = path.join(base, "noms");
    fs.mkdirSync(d, { recursive: true });
    const [simple, accent] = ["Noir (France).nds", "Pokémon Noir.nds"].map((n) => path.join(d, n));
    fs.writeFileSync(accent, "rom");
    expect(nomSimple(simple, d)).toBe(simple);
    const f = nomSimple(accent, d);
    expect(path.basename(f)).toBe("jeu.nds");
    expect(nomSimple(accent, d)).toBe(f);
    fs.rmSync(f);
    expect(fs.readFileSync(accent, "utf8")).toBe("rom");
  });
});
