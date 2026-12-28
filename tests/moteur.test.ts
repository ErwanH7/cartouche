import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const base = fs.mkdtempSync(path.join(os.tmpdir(), "cartouche-"));
process.env.CARTOUCHE_DATA_DIR = base;
const req = createRequire(import.meta.url);
const rom = req("../electron/lib/rom.cjs");
const runs = req("../electron/lib/runs.cjs");
const qt = req("../electron/lib/qtconfig.cjs");
const options = req("../electron/lib/options.cjs");
afterAll(() => fs.rmSync(base, { recursive: true, force: true }));

/** Fausse ROM : seulement des en-têtes, aucun contenu de jeu. */
function fausse(nom: string, { titre = 0x00040000001b5000n, dechiffree = true, tronquee = false } = {}) {
  const b = Buffer.alloc(0x4000 + 0x2000);
  b.write("NCSD", 0x100);
  b.writeUInt32LE(0x20, 0x120);
  b.write("NCCH", 0x4100);
  b.writeUInt32LE(tronquee ? 0x9999 : 0x10, 0x4104);
  b.writeBigUInt64LE(titre, 0x4118);
  b[0x418f] = dechiffree ? 4 : 0;
  const f = path.join(base, nom);
  fs.writeFileSync(f, b);
  return f;
}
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
describe("Isolation des runs", () => {
  const titre = "00040000001B5000";
  const creer = (id: string, contenu: string) => {
    const m = path.join(runs.dossierMod(id, titre), "romfs");
    fs.mkdirSync(m, { recursive: true });
    fs.writeFileSync(path.join(m, "a"), contenu);
    return runs.enregistrer({
      id,
      jeu: "ultra-soleil",
      titre,
      nom: id,
      mod: runs.empreinteMod(id, titre),
      temps: 0,
      creee: 1,
    });
  };
  const poser = (r: any, n: number) => {
    const f = runs.fichierEtat(r, n);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, "CST");
    runs.noterEtat(r, n, null);
  };
  let a: any;
  let b: any;
  beforeAll(() => {
    a = creer("run-a", "un");
    b = creer("run-b", "deux");
    poser(a, 1);
  });
  it("donne une empreinte différente à chaque mod", () => expect(a.mod).not.toBe(b.mod));
  it("accepte la sauvegarde de la même run", () => expect(runs.verifierEtat(a, 1).run).toBe("run-a"));
  it("refuse une sauvegarde copiée d'une autre run", () => {
    fs.cpSync(path.join(base, "runs/run-a/emplacements"), path.join(base, "runs/run-b/emplacements"), {
      recursive: true,
    });
    fs.cpSync(path.join(base, "runs/run-a/user/states"), path.join(base, "runs/run-b/user/states"), {
      recursive: true,
    });
    expect(() => runs.verifierEtat(b, 1)).toThrow(/autre version/);
  });
  it("renomme une sauvegarde sans la rendre illisible", () => {
    runs.renommerEtat(a, 1, "  Avant l'arène  ");
    expect(runs.emplacements(a)[0].nom).toBe("Avant l'arène");
    expect(runs.verifierEtat(a, 1)).toBeTruthy();
    runs.renommerEtat(a, 1, " ");
    expect(runs.emplacements(a)[0].nom).toBeUndefined();
    expect(() => runs.renommerEtat(a, 5, "x")).toThrow(/vide/);
  });
  it("supprime sans effacer, puis restaure", () => {
    runs.supprimer("run-a");
    expect(runs.lister().length).toBe(1);
    runs.restaurer(runs.supprimees()[0].dossier);
    expect(runs.verifierEtat(runs.obtenir("run-a"), 1)).toBeTruthy();
  });
  it("refuse un identifiant qui sort du dossier", () => expect(() => runs.dossier("../x")).toThrow());
});
describe("Réglages d'Azahar", () => {
  it("remplace sans perdre le reste", () => {
    const t = qt.appliquer("[UI]\nfullscreen\\default=true\nfullscreen=false\nautre=1\n", [
      ["UI", "fullscreen", "true"],
      ["Debugging", "enable_rpc_server", "true"],
    ]);
    expect(t).toContain("fullscreen\\default=false\nfullscreen=true\nautre=1");
    expect(t).toContain("[Debugging]\nenable_rpc_server\\default=false\nenable_rpc_server=true");
  });
  it("coupe la touche de chargement d'Azahar", () =>
    expect(qt.imposes()).toContainEqual(["UI", "Shortcuts\\Main%20Window\\Quick%20Load\\KeySeq", ""]));
});
it("préréglages valides", () => {
  for (const p of Object.values(options.PREREGLAGES)) expect(options.valider(p)).toEqual(p);
  expect(() => options.valider({ StartersMod: "x" })).toThrow();
});
describe("Options", () => {
  it("garde un préréglage écrit par une autre version", () => {
    const o = options.valider({ RandomizeWildPokemon: true, AncienneOption: 3 });
    expect(o.RandomizeWildPokemon).toBe(true);
    expect(o).not.toHaveProperty("AncienneOption");
    expect(o.portes).toBe("origine");
  });
  it("n'envoie que ce qui existe dans le jeu", () => {
    const o = options.valider({ TotemPokemonMod: "RANDOM", MoveTutorMovesMod: "RANDOM" });
    const dit = (f: string, x: string) => options.traduire(o, f).fvx.some((a: string) => a.startsWith(x));
    expect(dit("usum", "TotemPokemonMod")).toBe(true);
    expect(dit("xy", "TotemPokemonMod")).toBe(false);
    expect(dit("xy", "MoveTutorMovesMod")).toBe(false);
    expect(dit("oras", "MoveTutorMovesMod")).toBe(true);
  });
  it("refuse une association qui bloque le moteur", () =>
    expect(() =>
      options.traduire(options.valider({ BSTMod: "SHUFFLE", EvolutionsMod: "RANDOM" }), "xy"),
    ).toThrow());
  it("prépare chaque préréglage pour chaque jeu", () => {
    for (const p of Object.values(options.PREREGLAGES))
      for (const f of ["xy", "oras", "sm", "usum"])
        expect(options.traduire(p, f).fvx.length).toBeGreaterThan(20);
  });
});
describe("Mes préréglages", () => {
  const mes = req("../electron/lib/prereglages.cjs");
  it("enregistre, renomme, ajoute et supprime", () => {
    const o = { StartersMod: "RANDOM_BASIC" };
    const id = mes.garder({ nom: "Vidéo", options: o });
    expect(() => mes.garder({ nom: "vidéo", options: {} })).toThrow(/déjà/);
    mes.garder({ id, nom: "Vidéo 1" });
    expect(mes.lister()[0]).toMatchObject({ nom: "Vidéo 1", options: o });
    expect(mes.ajouter({ nom: "Vidéo 1", options: options.valider(o) })).toBe(id);
    mes.ajouter({ nom: "Vidéo 1", options: options.valider({}) });
    expect(mes.lister().map((p: any) => p.nom)).toEqual(["Vidéo 1", "Vidéo 1 2"]);
    mes.supprimer(id);
    expect(mes.lister().length).toBe(1);
  });
});
describe("Codes à partager", () => {
  const { ecrireCode, lireCode, h16 } = req("../electron/lib/codes.cjs");
  it("n'a aucune empreinte en double", () => {
    const seuls = (l: string[]) => expect(new Set(l.map(h16)).size).toBe(l.length);
    seuls(options.TOUTES.map((d: any) => d.id));
    for (const d of options.TOUTES) if (d.choix) seuls(d.choix.map(([v]: string[]) => v));
  });
  it("rend chaque réglage à l'identique, même le plus rare", () => {
    for (const d of options.TOUTES)
      for (const v of d.choix
        ? d.choix.map(([x]: string[]) => x)
        : d.type === "oui"
          ? [true, false]
          : [d.min, d.max]) {
        const o = options.valider({ [d.id]: v });
        expect(lireCode(ecrireCode({ nom: "Été ★", options: o }))).toEqual({ nom: "Été ★", options: o });
      }
    for (const p of Object.values(options.PREREGLAGES))
      expect(lireCode(ecrireCode({ nom: "x", options: p })).options).toEqual(p);
  });
  it("supporte un copier-coller sale et ne contient jamais de seed", () => {
    const c = ecrireCode({ nom: "Chaos", options: options.PREREGLAGES.chaos, jeu: "y", seed: 123 } as any);
    expect(lireCode(`  ${c.slice(0, 40)}\n ${c.slice(40)} `)).toEqual({
      nom: "Chaos",
      options: options.PREREGLAGES.chaos,
    });
  });
  it("refuse un code abîmé", () => {
    const c = ecrireCode({ nom: "x", options: options.PREREGLAGES.leger });
    expect(() => lireCode(c.slice(0, -4))).toThrow(/abîmé/);
    expect(() => lireCode("bonjour")).toThrow(/CARTOUCHE-/);
    expect(() => lireCode(c.slice(0, 20) + (c[20] === "A" ? "B" : "A") + c.slice(21))).toThrow(/abîmé/);
  });
});
describe("Touches", () => {
  const t = req("../electron/lib/touches.cjs");
  const dit = (mode: string, choix: any, k: string) =>
    qt.commandes(mode, choix).find((x: string[]) => x[1] === `profiles\\1\\${k}`)[2];
  it("part des bonnes touches", () => {
    expect(dit("clavier", undefined, "button_a")).toBe('"code:68,engine:keyboard"');
    expect(dit("manette", undefined, "button_l")).toContain("button:9,");
  });
  it("échange au lieu de laisser une action sans touche", () => {
    const c = t.changer(t.DEPART.clavier, "button_a", 83);
    expect([c.button_a, c.button_b]).toEqual([83, 68]);
  });
  it("lit une manette Xbox comme le navigateur", () => {
    const b = Buffer.alloc(16);
    b.writeUInt16LE(0x2000 | 0x0001, 4);
    b[7] = 200;
    b.writeInt16LE(32767, 8);
    b.writeInt16LE(-32768, 10);
    const m = req("../electron/lib/xinput.cjs").traduire(b);
    expect(m.boutons.flatMap((x: boolean, i: number) => (x ? [i] : []))).toEqual([1, 7, 12]);
    expect(m.axes.slice(0, 2)).toEqual([1, 1]);
  });
  it("transmet la manette à une 3DS lancée au clavier", () => {
    const b = Array(16).fill(false);
    const tenues = (axes: number[], c = t.DEPART) => {
      const m = t.masque3ds(b, axes, c);
      return t.TOUTES_3DS.filter((_: string, i: number) => (m >> i) & 1);
    };
    expect(tenues([0, 0, 0, 0])).toEqual([]);
    b[1] = b[12] = true;
    expect(tenues([0.9, 0, 0, -0.9])).toEqual(["pad_droite", "button_a", "button_up", "c_haut"]);
    const croix = t.deplacerAvec(t.DEPART, "croix");
    expect(tenues([0, 0.9, 0, 0], croix)).toEqual(["pad_haut", "button_a", "button_down"]);
  });
  it("fait marcher avec la croix", () => {
    const c = t.deplacerAvec(t.DEPART, "croix");
    expect(dit("manette", c, "circle_pad")).toContain("up:api$0controller$1button$011");
    expect(dit("manette", c, "button_up")).toContain("axis:1,direction:-,threshold:-0.5");
  });
  it("lit les touches d'un clavier français", () => {
    const k = (key: string, code = "") => t.codeClavier({ key, code });
    expect([
      k("é"),
      k("&"),
      k("z"),
      k("Enter", "NumpadEnter"),
      k("F5"),
      k("Dead"),
      k("Tab"),
      k("Escape"),
    ]).toEqual([0xc9, 38, 90, 16777221, null, null, null, null]);
  });
  it("ignore des touches illisibles ou en double", () => {
    expect(t.completer({ clavier: { button_a: 83 }, manette: 3, deplacer: "x" })).toEqual(t.DEPART);
  });
});
describe("Carte graphique", () => {
  const { choisir } = req("../electron/lib/carte.cjs");
  const v = (1 << 22) | (3 << 12);
  it("préfère la vraie carte à la puce du processeur", () =>
    expect(
      choisir([
        { version: v, genre: 1, nom: "Intel UHD" },
        { version: v, genre: 2, nom: "NVIDIA GeForce RTX 3060" },
      ]),
    ).toEqual({ rendu: "vulkan", numero: 1, nom: "NVIDIA GeForce RTX 3060", dediee: true }));
  it("passe en OpenGL sans Vulkan récent", () => {
    expect(choisir([]).rendu).toBe("opengl");
    expect(choisir([{ version: 1 << 22, genre: 2, nom: "x" }]).rendu).toBe("opengl");
  });
});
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
describe("Fiche", () => {
  const s = req("../electron/lib/suivi.cjs");
  const { trier } = req("../electron/lib/memoire.cjs");
  const { plan } = req("../electron/lib/plan.cjs");
  const p = (x: any) => ({
    pid: 1,
    espece: 1,
    forme: 0,
    pv: 20,
    niveau: 5,
    stats: [20, 1, 1, 1, 1, 1],
    nature: 0,
    talent: 0,
    attaques: [],
    oeuf: false,
    ...x,
  });
  it("connaît les types", () => {
    expect(s.efficacite("FIRE", ["GRASS", "STEEL"])).toBe(4);
    expect(s.efficacite("GROUND", ["FLYING", "ROCK"])).toBe(0);
    expect(s.efficacite("FAIRY", ["FIRE"])).toBe(0.5);
  });
  it("compte chaque mort une seule fois", () => {
    const m = s.nouvelle();
    expect(s.tombes({ equipe: [p({ pv: 0 })] }, m, [])).toEqual([]);
    s.tombes({ equipe: [p({})] }, m, []);
    expect(s.tombes({ equipe: [p({ pv: 0 })] }, m, []).length).toBe(1);
    expect(s.tombes({ equipe: [p({ pv: 0 })] }, m, [1])).toEqual([]);
  });
  it("sait quand la run est finie", () => {
    expect(s.fini({ equipe: [p({ pv: 0 }), p({ pv: 3 })] })).toBe(false);
    expect(s.fini({ equipe: [p({ pv: 0 }), p({ oeuf: true })] })).toBe(true);
    expect(s.fini({ equipe: [] })).toBe(false);
  });
  it("lit un combat, et s'arrête à la copie de la liste", () => {
    const c = { pas: 580, boosts: 0xf8, attaques: 0x10a };
    const b = Buffer.alloc(580 * 5);
    const poser = (i: number, e: number) => {
      const o = i * 580;
      b.writeUInt16LE(e, o);
      b.writeUInt16LE(20, o + 2);
      b.writeUInt16LE(9, o + 4);
      b[o + 12] = 5;
      b.fill(6, o + 0xf8, o + 0xff);
      b.writeUInt16LE(10, o + 0x10a);
      b[o + 0x10c] = 34;
      b[o + 0x10d] = 35;
    };
    [1, 7, 1, 7].forEach((e, i) => poser(i, e));
    const r = trier(b, c, [p({})]);
    expect(r.eux.map((x: any) => x.espece)).toEqual([7]);
    expect(r.moi[0].pv).toBe(9);
    expect(trier(b, c, [p({ espece: 4 })])).toBe(null);
    b[12] = 200;
    expect(trier(b, c, [p({})])).toBe(null);
  });
  it("lit le lieu, et sait si le combat est sauvage", async () => {
    const rpc = req("../electron/lib/rpc.cjs");
    const memoire = req("../electron/lib/memoire.cjs");
    const vraie = rpc.lireMemoire;
    let ram: Record<number, Buffer> = {};
    rpc.lireMemoire = async (a: number, n: number) =>
      Buffer.concat([ram[a] ?? Buffer.alloc(0), Buffer.alloc(n)], n);
    const { xy, usum } = memoire.JEUX;
    const carte = (numero: number, position: number) => {
      const b = Buffer.alloc(14);
      b.writeUInt16LE(numero);
      b.writeFloatLE(position, 2);
      b.writeFloatLE(position, 10);
      return b;
    };
    const liste = (pas: number, places: number[]) => {
      const b = Buffer.alloc(pas * 24);
      places.forEach((place, i) => {
        b.writeUInt16LE([1, 7][i], place * pas);
        b.writeUInt16LE(20, place * pas + 2);
        b.writeUInt16LE(9, place * pas + 4);
        b[place * pas + 12] = 5;
        b.fill(6, place * pas + 0xf8, place * pas + 0xff);
        b.writeUInt16LE(10, place * pas + 0x10a);
        b[place * pas + 0x10c] = 34;
        b[place * pas + 0x10d] = 35;
      });
      return b;
    };
    try {
      ram = { [xy.lieu]: carte(8, 0), [usum.lieu]: carte(16, 500) };
      expect(await memoire.lieu("xy")).toBe(8);
      expect(await memoire.lieu("usum")).toBe(16);
      ram = { [usum.lieu]: carte(16, 0) };
      expect(await memoire.lieu("usum")).toBe(null); // en combat, cette mémoire sert à autre chose
      const [herbes, dresseurs] = xy.combat.listes;
      ram = { [herbes]: liste(580, [0, 1]) };
      expect((await memoire.combat("xy", [p({})])).sauvage).toBe(true);
      ram = { [dresseurs]: liste(580, [0, 1]) };
      expect((await memoire.combat("xy", [p({})])).sauvage).toBe(false);
    } finally {
      rpc.lireMemoire = vraie;
    }
  });
  it("compte un combat de dresseur une seule fois", () => {
    const m = s.nouvelle();
    const c = { moi: [], eux: [] };
    const lire = (combat: any, sauvage: boolean) => s.contreDresseur(combat, sauvage, m);
    expect([lire(c, true), lire(c, true), lire(null, false)]).toEqual([false, false, false]);
    expect([lire(c, false), lire(c, false), lire(c, false)]).toEqual([false, true, false]);
    lire(null, false);
    expect([lire(c, false), lire(c, false)]).toEqual([false, true]);
  });
  it("nomme l'image du Pokémon", () => {
    const d = { especes: {}, attaques: {}, talents: {} };
    const vue = s.decrire(
      { equipe: [p({ espece: 25, forme: 1, femelle: true })], combat: null },
      d,
      false,
      s.nouvelle(),
    );
    expect(vue.moi.image).toBe("25-1-1-0");
    expect(vue.ennemi).toBe(null);
  });
  it("détaille chaque Pokémon pour la fiche", () => {
    const vol = {
      n: ["Vol", "Fly"],
      t: ["FIRE", "FLYING"],
      s: [1, 1, 1, 1, 1, 1],
      l: 0,
      a: [
        [1, 1],
        [8, 2],
        [8, 1],
      ],
      e: [16],
    };
    const d = {
      especes: { 6: vol, 25: vol },
      attaques: { 1: ["Charge", "Tackle", "NORMAL", "PHYSICAL", 40, 100, 35] },
      talents: {},
    };
    const combat = { moi: [p({ espece: 6 })], eux: [p({ espece: 25, pv: 0 }), p({ espece: 25, pv: 5 })] };
    const vue = s.decrire({ equipe: [p({ espece: 6 })], combat }, d, true, s.nouvelle(), {
      famille: "usum",
      rencontres: { 25: { fois: 2, avant: 4, attaques: [1], marques: [0, 0, 0, 0, 0, 0] } },
    });
    expect(vue.moi.niveaux).toEqual([8]);
    expect(vue.moi.defenses[0]).toEqual(["ROCK", 4]);
    expect(vue.moi.defenses.at(-1)).toEqual(["GROUND", 0]);
    expect(vue.moi.defenses.some((x: any) => x[1] === 1)).toBe(false);
    expect(vue.ennemi.equipe).toEqual([false, true]);
    expect(vue.ennemi.vues).toEqual(["Charge"]);
  });
  it("lit les badges et les cristaux des épreuves", () => {
    const b = req("../electron/lib/badges.cjs");
    const { BOSS } = req("../electron/lib/boss.cjs");
    expect(b.bits(Buffer.from([5])).slice(0, 4)).toEqual([true, false, true, false]);
    const sac = Buffer.alloc(35 * 4);
    [807, 813].forEach((id, i) => sac.writeUInt32LE(id | (1 << 10), i * 4));
    const pris = b.depuisSac("usum", sac);
    expect(pris.filter(Boolean).length).toBe(2);
    expect(b.bossBattus("usum", pris)).toBe(2);
    expect(b.bossBattus("usum", Array(12).fill(true))).toBe(13);
    expect(b.bossBattus("hgss", Array(16).fill(true))).toBe(8);
    for (const [famille, types] of Object.entries<string>(b.ARENES)) {
      const l = b.decrire(famille, []);
      expect(l.length).toBe(types.split(" ").length);
      expect(l.slice(0, 8).every((x: any) => x.nom && !x.pris)).toBe(true);
      expect(b.bossBattus(famille, Array(l.length).fill(true))).toBeLessThanOrEqual(BOSS[famille].length);
    }
  });
  it("retient la dernière attaque reçue", () => {
    const m = s.nouvelle();
    const d = { attaques: { 1: ["", "", "FIRE", "PHYSICAL"], 2: ["", "", "NORMAL", "STATUS"] } };
    const tour = (pv: number, a: number, b: number) =>
      s.noterCoup(
        {
          moi: [{ pv, boosts: [], attaques: [] }],
          eux: [
            {
              pv: 9,
              boosts: [],
              attaques: [
                { id: 1, pp: a },
                { id: 2, pp: b },
              ],
            },
          ],
        },
        d,
        m,
      );
    tour(20, 5, 5);
    tour(20, 4, 5);
    tour(12, 4, 5);
    expect(m.coup).toEqual({ id: "1", degats: 8 });
    tour(12, 4, 4);
    tour(9, 4, 4);
    expect(m.coup.degats).toBe(8);
    s.noterCoup(null, d, m);
    expect(m.coup).toBe(null);
  });
  it("note les Pokémon sauvages vus à chaque endroit", () => {
    const m = s.nouvelle();
    const lieux: any = {};
    const face = (espece: number, niveau: number) => ({ moi: [p({})], eux: [p({ espece, niveau })] });
    const voir = (nom: string | null, combat: any, sauvage: boolean) =>
      s.noterLieu(lieux, nom, combat, sauvage, m);
    expect(voir("Route 201", face(16, 3), true)).toBe(false); // une seule lecture ne suffit pas
    expect(voir("Route 201", face(16, 3), true)).toBe(true);
    expect(voir("Route 201", face(16, 3), true)).toBe(false);
    voir("Route 201", null, false);
    voir("Route 201", face(25, 9), false);
    voir("Route 201", face(25, 9), false);
    voir(null, face(25, 9), true);
    voir(null, face(25, 9), true);
    expect(lieux).toEqual({ "Route 201": { 16: [3] } });
  });
  it("se souvient des adversaires et de leurs attaques", () => {
    const m = s.nouvelle();
    const r: any = {};
    const at = (id: number, pp: number) => ({ id, pp, ppMax: 15 });
    const face = (espece: number, niveau: number, attaques: any[]) => ({
      moi: [p({ pid: 1 })],
      eux: [p({ pid: 9, espece, niveau, attaques })],
    });
    const fin = () => {
      for (let i = 0; i < 3; i++) s.rencontrer(r, null, m);
    };
    s.rencontrer(r, face(145, 21, [at(9, 15), at(8, 15)]), m);
    expect(r[145]).toMatchObject({ fois: 1, niveau: 21, avant: null, attaques: [] });
    expect(s.rencontrer(r, face(145, 21, [at(9, 14), at(8, 15)]), m)).toBe(true);
    expect(s.rencontrer(r, face(145, 21, [at(9, 14), at(8, 15)]), m)).toBe(false);
    expect(r[145].attaques).toEqual([9]);
    expect(r[145].fois).toBe(1);
    s.rencontrer(r, null, m);
    s.rencontrer(r, face(145, 21, []), m);
    expect(r[145].fois).toBe(1);
    fin();
    s.rencontrer(r, face(145, 48, [at(7, 14)]), m);
    expect(r[145]).toMatchObject({ fois: 2, niveau: 48, avant: 21, attaques: [7, 9], debut: [9] });
    s.rencontrer(r, face(145, 48, [at(7, 14)]), s.nouvelle());
    expect(r[145].fois).toBe(2); // reprise en plein combat
  });
  it("attend de voir l'adversaire agir après un K.O.", () => {
    const m = s.nouvelle();
    const rencontres: any = {};
    const eux = (...pv: number[]) => ({
      moi: [p({ pid: 1 })],
      eux: pv.map((v, i) => p({ pid: 10 + i, espece: 100 + i, niveau: 20, pv: v, attaques: [] })),
    });
    s.rencontrer(rencontres, eux(50, 60, 70), m);
    s.rencontrer(rencontres, eux(0, 60, 70), m);
    expect(Object.keys(rencontres)).toEqual(["100"]); // le deuxième n'est peut-être pas celui qui entre
    s.rencontrer(rencontres, eux(0, 60, 40), m);
    expect(Object.keys(rencontres)).toEqual(["100", "102"]);
    s.rencontrer(rencontres, eux(0, 60, 0), m);
    expect(Object.keys(rencontres)).toEqual(["100", "101", "102"]); // il n'en reste qu'un
  });
  it("compte les soins du sac", () => {
    const { compter } = req("../electron/lib/objets.cjs");
    expect(
      compter(
        [
          { id: 17, n: 3 },
          { id: 23, n: 1 },
          { id: 1, n: 9 },
        ],
        { 17: [20, 0], 23: [255, 1] },
        100,
      ),
    ).toEqual({ pv: 160, objets: 4, etats: 1 });
  });
  it("refuse un nom d'image inventé", async () => {
    const mo = req("../electron/lib/modeles.cjs");
    const j = { cle: "y", chemin: "absent.3ds" };
    expect(await mo.image(base, j, "xy", "../../a")).toBe(null);
    expect(await mo.image(base, j, "xy", "25-0-0-0")).toBe(null);
    mo.arreter();
  });
  it("compte les espèces d'après la table du jeu", () => {
    const { nombre, ARCHIVES } = req("../electron/lib/modele.cjs");
    expect(nombre({ length: 4 * 808 + 2 * 1100 }, 1 + 9 * 1100, ARCHIVES.usum)).toBe(807);
  });
  it("place la fiche au-dessus du petit écran", () => {
    const r = plan(1920, 1080, "large", true);
    expect(r.trou).toBe(true);
    expect(r.fiche.x).toBeGreaterThan(1400);
    expect(r.fiche.h).toBeLessThan(600);
    expect(plan(1920, 1080, "cote", true).jeu.l).toBe(1440);
    expect(plan(1920, 1080, "large", false).fiche).toBe(null);
  });
});
describe("Préréglages et codes", () => {
  const pr = req("../electron/lib/prereglages.cjs");
  const codes = req("../electron/lib/codes.cjs");
  const op = req("../electron/lib/options.cjs");
  const fvx = req("../electron/lib/fvx.cjs");
  it("modifie un préréglage fourni, puis rend l'original", () => {
    const avant = pr.lister().length;
    expect(pr.garder({ id: "leger", options: op.PREREGLAGES.chaos })).toBe("leger");
    const mien = pr.lister().find((x: any) => x.id === "leger");
    expect(mien.nom).toBe("Léger");
    expect(mien.options).toEqual(op.completer(op.PREREGLAGES.chaos));
    pr.garder({ id: "leger", nom: "Doux" });
    expect(
      pr
        .lister()
        .filter((x: any) => x.id === "leger")
        .map((x: any) => x.nom),
    ).toEqual(["Doux"]);
    pr.supprimer("leger");
    expect(pr.lister().length).toBe(avant);
    expect(() => pr.garder({ id: "toString", nom: "x" })).toThrow();
  });
  it("le même code donne les mêmes réglages, jamais le même hasard", () => {
    const c = codes.ecrireCode({ nom: "Vidéo", options: op.PREREGLAGES.chaos });
    const lu = codes.lireCode(c);
    expect(codes.ecrireCode({ nom: "Vidéo", options: op.PREREGLAGES.chaos })).toBe(c);
    expect(Object.keys(lu).sort()).toEqual(["nom", "options"]);
    expect(new Set(Array.from({ length: 50 }, () => String(fvx.nouvelleSeed()))).size).toBe(50);
  });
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
describe("Dossier de jeux", () => {
  const { parcourir, deFichier } = req("../electron/lib/dossier.cjs");
  const poser = (f: string, pos: number, texte: string) => {
    const b = Buffer.alloc(0x200);
    const p = path.join(base, "jeux", f);
    b.write(texte, pos, "latin1");
    if (f.endsWith(".nds")) {
      b.write("POKEMON", 0, "latin1");
      b.writeUInt32LE(0x200, 0x80);
      b.writeUInt32LE(0x4000, 0x84);
    }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, b);
  };
  it("fouille les sous-dossiers et range par console", async () => {
    poser("a/b/c/jeu.nds", 0x0c, "CPUF");
    poser("GBA/x.GBA", 0xac, "BPEF");
    poser("GBA/hack.gba", 0xac, "BPEF");
    poser("r.gb", 0x134, "POKEMON RED");
    poser("autre.nds", 0x0c, "AMCP");
    poser("s/Pokemon_Violet [01008F6008C5E000][v0].nsp", 0, "");
    poser("s/Pokemon Violet [01008F6008C5E800][v1].nsp", 0, "");
    poser("t.zip", 0, "");
    poser("Pokemon X.3ds", 0, "");
    poser("notes.txt", 0, "");
    const r = await parcourir(path.join(base, "jeux"));
    expect(r.autres.map((x: any) => [x.console, x.nom])).toEqual([
      ["switch", "Pokémon Violet"],
      ["gba", "Pokémon Émeraude"],
      ["gba", "x"],
      ["gb", "Pokémon Rouge"],
    ]);
    expect([r.ignores, r.archives, r.roms.length]).toEqual([2, 1, 1]);
    expect(r.roms[0]).toMatchObject({ cle: "platine", famille: "pt", titre: "CPUF" });
    expect(r.soucis.map((x: any) => x.fichier)).toEqual(["Pokemon X.3ds"]);
  });
  it("nettoie les noms de fichiers", () =>
    expect(deFichier("C:/x/Pokemon_Noir (France) [b].nds")).toBe("Pokémon Noir"));
  it("refuse un dossier absent", async () => {
    await expect(parcourir(path.join(base, "rien"))).rejects.toThrow(/introuvable/);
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
describe("Réglages automatiques", () => {
  const f = (o: any, j: string) => options.traduire(options.valider(o), j).fvx;
  it("garde les Méga attrapées et change l'introduction de X et Y", () => {
    const o = { RandomizeWildPokemon: true };
    expect(f(o, "xy")).toContain("RandomizeIntroMon=true");
    expect(f(o, "xy")).toContain("tweak:RETAIN_ALT_FORMES=true");
    expect(f(o, "usum")).not.toContain("RandomizeIntroMon=true");
    const rien = f({}, "xy");
    expect(rien).not.toContain("tweak:RETAIN_ALT_FORMES=true");
    expect(rien).not.toContain("RandomizeIntroMon=true");
  });
});
it("remet à l'endroit les dessins couchés de la génération 7", () => {
  const { decoder } = req("../electron/lib/dessin.cjs");
  const d = Buffer.alloc(4096 + 0x28);
  d.write("FLIM", 4096);
  d[d.length - 6] = 7;
  d.writeUInt16LE(0xf801, 0); // rouge, premier point rangé : en bas à gauche
  d.writeUInt16LE(0x003f, 2); // bleu, le suivant : juste au-dessus
  const { l, h, px } = decoder(d);
  expect([l, h]).toEqual([1, 2]);
  expect([...px]).toEqual([0, 0, 255, 255, 255, 0, 0, 255]);
});
it("règle le taux de shiny", () => {
  const args = (o: any) => options.traduire(options.valider(o), "usum").cartouche;
  expect(args({ chromatiques: "32" }).join(" ")).toContain("32");
  expect(args({})).toEqual(args({ chromatiques: "origine" }));
});
it("garde l'image d'origine, et un réglage par jeu", () => {
  const { graphismesDe, reglerGraphismes } = req("../electron/appli/graphismes.cjs");
  const origine = { nettete: 1, filtre: "aucun", contours: 0 };
  expect(graphismesDe("y")).toEqual(origine);
  reglerGraphismes("y", { nettete: 4 });
  reglerGraphismes("y", { contours: 2 });
  expect(graphismesDe("y")).toEqual({ nettete: 4, filtre: "aucun", contours: 2 });
  expect(graphismesDe("soleil")).toEqual(origine);
  expect(() => reglerGraphismes("y", { nettete: 5 })).toThrow();
});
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
  const creer = (pid: number, espece: number, taille: number) => {
    const c = Buffer.alloc(taille);
    const r = Buffer.alloc(taille);
    c.writeUInt16LE(espece, 8);
    c.writeUInt16LE(33, 0x28);
    c[0x30] = 35;
    c[0x41] = 3;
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
describe("place sur le disque", () => {
  const poser = (id: string, champs: object) => {
    fs.mkdirSync(path.join(runs.dossierUser(id), "sdmc"), { recursive: true });
    fs.writeFileSync(path.join(runs.dossierUser(id), "sdmc", "main"), "partie");
    return runs.enregistrer({
      id,
      jeu: "usum-a",
      titre: "0004",
      options: { ironmon: "kaizo" },
      temps: 1000,
      nom: "Run 1",
      numero: 1,
      creee: 1,
      jouee: 1,
      ...champs,
    });
  };
  it("ne vide que les runs IronMon perdues ou abandonnées", () => {
    const liste = [
      poser("finie-1", { finie: true }),
      poser("abandon-1", { abandonnee: true, jouee: 10 }),
      poser("abandon-2", { abandonnee: true, jouee: 20 }),
      poser("en-cours", {}),
      poser("gardee", { finie: true, gardee: true }),
      poser("renommee", { finie: true, nom: "Pour ma vidéo" }),
      poser("nuzlocke", { finie: true, options: { ironmon: "non" } }),
      poser("normale", { finie: true, options: null }),
      poser("autre-jeu", { finie: true, jeu: "y" }),
    ];
    expect(runs.aAlleger("usum-a", liste).map((r: any) => r.id)).toEqual([
      "finie-1",
      "abandon-1",
      "abandon-2",
    ]);
  });
  it("garde les statistiques et le dossier commun des effets", () => {
    const run = poser("finie-2", { finie: true });
    const communs = path.join(base, "effets-communs");
    fs.mkdirSync(communs);
    fs.writeFileSync(path.join(communs, "effet"), "x");
    fs.symlinkSync(communs, path.join(runs.dossierUser(run.id), "shaders"), "junction");
    runs.alleger(run);
    expect(fs.existsSync(runs.dossierUser(run.id))).toBe(false);
    expect(fs.existsSync(path.join(communs, "effet"))).toBe(true);
    expect(runs.obtenir(run.id)).toMatchObject({ allegee: true, temps: 1000, finie: true });
    for (const r of runs.lister()) fs.rmSync(runs.dossier(r.id), { recursive: true, force: true });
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

describe("shaders d'Azahar", () => {
  const { reparerShaders } = req("../electron/lib/azahar.cjs");
  it("n'efface que ceux du jeu dont le chargement a été coupé", () => {
    const d = path.join(base, "shaders");
    const p = path.join(d, "vulkan", "pipeline");
    const t = path.join(d, "vulkan", "transferable");
    for (const x of [p, t]) fs.mkdirSync(x, { recursive: true });
    const [soleil, rubis] = ["00040000001B5000", "000400000011C400"];
    for (const j of [soleil, rubis]) {
      fs.writeFileSync(path.join(p, `${j}-1.bin`), "x");
      fs.writeFileSync(path.join(t, `${j}_fs.vkch`), "x");
    }
    expect(reparerShaders(d, soleil)).toBe(false);
    fs.writeFileSync(path.join(p, `${soleil}-loading.flag`), "");
    expect(reparerShaders(d, soleil)).toBe(true);
    expect([...fs.readdirSync(p), ...fs.readdirSync(t)]).toEqual([`${rubis}-1.bin`, `${rubis}_fs.vkch`]);
  });
});

describe("ordre des jeux", () => {
  const { trier, ranger } = req("../electron/lib/ordre.cjs");
  const jeux = ["y", "rubis-omega", "ultra-soleil", "platine"].map((cle) => ({ cle }));
  const noms = (l: any[]) => l.map((x) => x.cle);
  const temps = [
    { jeu: "platine", temps: 10 },
    { jeu: "ultra-soleil", temps: 30 },
    { jeu: "platine", temps: 25 },
  ];
  it("met le plus joué en premier, toutes parties comprises", () => {
    expect(noms(trier(jeux, [], temps))).toEqual(["platine", "ultra-soleil", "y", "rubis-omega"]);
  });
  it("suit l'ordre du joueur, puis le temps de jeu pour les nouveaux jeux", () => {
    expect(noms(trier(jeux, ["rubis-omega", "y"], temps))).toEqual([
      "rubis-omega",
      "y",
      "platine",
      "ultra-soleil",
    ]);
  });
  it("range une console sans toucher aux autres", () => {
    expect(ranger(["platine", "noir", "y", "soleil"], ["soleil", "y"])).toEqual([
      "soleil",
      "y",
      "platine",
      "noir",
    ]);
  });
});
describe("manettes", () => {
  it("reconnaît la marque et ses boutons", () => {
    const { marqueManette, nomManette, boutonsMenu } = req("../electron/lib/touches.cjs");
    expect(marqueManette("Xbox 360 Controller (XInput STANDARD GAMEPAD)")).toBe("xbox");
    expect(marqueManette("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")).toBe(
      "playstation",
    );
    expect(marqueManette("Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)")).toBe("nintendo");
    expect(nomManette(boutonsMenu("nintendo").valider, "nintendo")).toBe("A");
    expect(nomManette(boutonsMenu("xbox").valider, "xbox")).toBe("A");
    expect(nomManette(boutonsMenu("playstation").valider, "playstation")).toBe("×");
  });
});

describe("Raccourcis en jeu", () => {
  const r = req("../electron/lib/combinaisons.cjs");
  const jeu = req("../electron/lib/touches.cjs").DEPART.clavier;
  const appui = (key: string, x = {}) =>
    r.lireAppui({ key, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, ...x });
  it("part de touches toutes différentes", () => expect(r.completer(undefined, jeu)).toEqual(r.DEPART));
  it("lit un appui", () => {
    expect(appui("F6")).toBe("F6");
    expect(appui("v")).toBe("V");
    expect(appui("V", { shiftKey: true, ctrlKey: true })).toBe("Ctrl+Shift+V");
    expect(appui("F12")).toBeNull();
    expect(appui("F8", { shiftKey: true })).toBeNull();
    expect(appui("F4", { altKey: true })).toBeNull();
    expect(appui("é")).toBeNull();
  });
  it("garde les choix du joueur, sauf une touche du jeu ou un double", () => {
    const avec = (id: string, k: string) => ({
      ...r.DEPART,
      clavier: { ...r.DEPART.clavier, [id]: k },
    });
    expect(r.completer(avec("vitesse", "V"), jeu).clavier.vitesse).toBe("V");
    expect(r.completer(avec("vitesse", "D"), jeu).clavier.vitesse).toBe("F6");
    expect(r.completer(avec("vitesse", "F5"), jeu).clavier).toEqual(r.DEPART.clavier);
  });
  it("ne donne jamais Select comme second bouton", () =>
    expect(r.completer({ manette: { menu: 8 } }, jeu).manette.menu).toBeNull());
});
