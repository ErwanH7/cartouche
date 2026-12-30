import { describe, expect, it } from "vitest";
import { req } from "./aide";

describe("Jeux DS", () => {
  const { planDs } = req("../electron/lib/plan.cjs");
  const t = req("../electron/lib/touches.cjs");
  const m = req("../electron/lib/memoire-ds.cjs");
  const { ORDRES, chiffre } = req("../electron/lib/memoire.cjs");
  const { consoleDe } = req("../electron/lib/familles.cjs");
  it("range chaque famille dans sa console", () => {
    expect(["dp", "pt", "hgss", "nb", "nb2"].map(consoleDe)).toEqual(Array(5).fill("ds"));
    expect(["xy", "usum"].map(consoleDe)).toEqual(["3ds", "3ds"]);
  });
  it("place les deux écrans et la fiche sans qu'ils se touchent", () => {
    for (const [l, h] of [
      [1920, 1080],
      [2560, 1440],
      [900, 600],
      [2560, 1080],
    ])
      for (const d of ["large", "cote", "hybride", "unique"])
        for (const f of [true, false]) {
          const p = planDs(l, h, d, f);
          const z = [...p.ecrans, p.fiche].filter(Boolean);
          expect(z.length).toBe((d === "unique" ? 1 : 2) + (f ? 1 : 0));
          for (const a of z) {
            expect(a.x >= 0 && a.y >= 0 && a.x + a.l <= l + 1 && a.y + a.h <= h + 1).toBe(true);
            for (const b of z)
              if (a !== b)
                expect(a.x + a.l <= b.x || b.x + b.l <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(
                  true,
                );
          }
        }
    expect(planDs(1920, 1080, "large", true).ecrans[0].l).toBe(1440);
    expect(planDs(1920, 1080, "large", true, true).ecrans[1].l).toBe(1440);
  });
  it("traduit la manette en touches de la DS", () => {
    const b = Array(16).fill(false);
    const n = (k: string) => 1 << t.DS.findIndex((x: any) => x.nom === k);
    b[1] = true;
    b[12] = true;
    expect(t.masqueDs(b, [0.9, 0, 0, 0], t.DEPART)).toBe(n("A") | n("Up") | n("Right"));
  });
  /** Un Pokémon chiffré comme dans la mémoire du jeu. */
  const creer = (pid: number, espece: number, taille: number, zone = 0) => {
    const c = Buffer.alloc(taille);
    const r = Buffer.alloc(taille);
    c.writeUInt16LE(espece, 8);
    c.writeUInt16LE(33, 0x28);
    c[0x30] = 35;
    c[0x41] = 3;
    c.writeUInt16LE(zone, 0x80);
    c[0x8c] = 5;
    c.writeUInt16LE(18, 0x8e);
    c.writeUInt16LE(20, 0x90);
    let s = 0;
    for (let i = 8; i < 136; i += 2) s = (s + c.readUInt16LE(i)) & 0xffff;
    r.writeUInt32LE(pid, 0);
    r.writeUInt16LE(s, 6);
    const o = ORDRES[((pid >>> 13) & 31) % 24];
    for (let i = 0; i < 4; i++) c.copy(r, 8 + Number(o[i]) * 32, 8 + i * 32, 40 + i * 32);
    c.copy(r, 136, 136);
    chiffre(r, 8, 136, s);
    chiffre(r, 136, taille, pid);
    return r;
  };
  it("lit l'équipe, même quand la langue de la cartouche décale tout", () => {
    for (const [famille, taille] of [
      ["pt", 236],
      ["nb", 220],
    ] as const) {
      const ram = Buffer.alloc(0x400000);
      const lire = (a: number, n: number) => ram.subarray(a & 0x3fffff, (a & 0x3fffff) + n);
      const p = creer(0x12345678, 387, taille);
      if (famille === "pt") {
        ram.writeUInt32LE(0x02100000, 0xb90);
        ram.writeUInt32LE(0x02200000, 0x100020);
        ram[0x2000b0] = 1;
        p.copy(ram, 0x2000b4);
      } else {
        ram[0x234a00] = 6;
        ram[0x234a04] = 1;
        p.copy(ram, 0x234a08);
      }
      const j = m.creer(famille, lire);
      const e = j.equipe();
      expect(e.length).toBe(1);
      expect(e[0]).toMatchObject({ espece: 387, niveau: 5, pv: 18, attaques: [{ id: 33, pp: 35 }] });
      expect(e[0].stats[0]).toBe(20);
      expect(j.combat(e, null)).toBe(null);
    }
  });
  it("lit Boundless Black 2 : l'équipe, la zone de capture, le lieu et le combat", () => {
    const ram = Buffer.alloc(0x400000);
    const lire = (a: number, n: number) => ram.subarray(a & 0x3fffff, (a & 0x3fffff) + n);
    const base = 0x239d94;
    const moi = creer(0x12345678, 498, 220, 117);
    // 713 est le numéro du hack pour Passerouge, 661 dans le Pokédex.
    const eux = creer(0x0badcafe, 713, 220);
    ram.writeUInt32LE(0x02239cc4, 0x24); // la cartouche française décale tout de 0xd0
    ram[base + 0x19720] = 6;
    ram[base + 0x19724] = 1;
    moi.copy(ram, base + 0x19728);
    ram.writeUInt16LE(437, base + 0x19e24);
    [moi, eux].forEach((bloc, i) => {
      const combattant = 0x2a0000 + i * 0x400;
      const pk = combattant + 0x200;
      bloc.copy(ram, pk);
      ram.writeUInt32LE(0x02000000 + combattant, base + 0x62dd8 + i * 0x1c);
      ram.writeUInt32LE(0x02000000 + pk, combattant);
      ram.writeUInt16LE(20, combattant + 0x0e);
      ram.writeUInt16LE(7, combattant + 0x10);
      ram[combattant + 0x18] = 5;
      ram.fill(6, combattant + 0xfc, combattant + 0x103);
      ram.writeUInt16LE(33, combattant + 0x104);
      ram[combattant + 0x106] = 30;
      ram[combattant + 0x107] = 35;
    });
    const j = m.creer("bb2", lire);
    const e = j.equipe();
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ espece: 498, zone: 117 });
    expect([j.lieu(), j.sauvage()]).toEqual([437, true]);
    const c = j.combat(e, null);
    expect([...c.moi, ...c.eux].map((x: any) => [x.espece, x.pv])).toEqual([
      [498, 7],
      [661, 7],
    ]);
    ram.writeUInt16LE(162, base + 0x62d5e);
    expect(j.sauvage()).toBe(false);
    // Nuzlocke : deux octets écrits, et le Pokémon reste lisible, à 0 PV.
    const avant = Buffer.from(ram);
    const ecrire = (a: number, b: Buffer) => b.copy(ram, a & 0x3fffff) > 0;
    const k = m.creer("bb2", lire, ecrire);
    expect(k.assommer(1)).toBe(false);
    expect(k.assommer(e[0].pid)).toBe(true);
    expect(k.equipe()).toEqual([{ ...e[0], pv: 0 }]);
    expect([...ram].filter((x, i) => x !== avant[i]).length).toBeLessThanOrEqual(2);
  });
  it("écrit des réglages sans micro ni raccourcis de melonDS", () => {
    const { reglages, toml } = req("../electron/lib/melon.cjs");
    const x = toml(reglages({ langue: "fr", nettete: 4 }, "C:\\run"));
    expect(x).toContain('SaveFilePath = "C:/run/saves"');
    expect(x).toContain("TargetFPS = 60.0");
    expect(x).toContain("ScaleFactor = 4");
    expect(x).toMatch(/Language = 2/);
    expect(x).toContain("ScreenSizing = 5");
  });
});
