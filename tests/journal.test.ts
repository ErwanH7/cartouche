import { describe, expect, it } from "vitest";
import { req } from "./aide";

describe("Rapport de bug", () => {
  const { sansNoms } = req("../electron/lib/journal.cjs");
  const pc = { dossier: "C:\\Users\\Camille", pc: "SALON-PC" };
  it("ne garde ni le nom du joueur, ni celui de son PC, ni son adresse", () => {
    expect(sansNoms("C:\\Users\\Camille\\Documents\\jeu.nds", pc)).toBe("~\\Documents\\jeu.nds");
    expect(sansNoms("file:///c:/users/camille/x.js", pc)).toBe("file:///~/x.js");
    expect(sansNoms("Camille sur salon-pc, 82.64.1.9", pc)).toBe("[joueur] sur [pc], [adresse]");
  });
  it("laisse le reste intact", () => {
    expect(sansNoms("127.0.0.1 a refusé, version 1.17.0", pc)).toBe("127.0.0.1 a refusé, version 1.17.0");
  });
});
