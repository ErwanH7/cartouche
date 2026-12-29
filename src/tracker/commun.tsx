import { useEffect, useState, type ReactNode } from "react";
import { agir, type Attaque, type Etat, type Fiche, type Reglages } from "../pont";
import { t } from "../../electron/lib/langue.cjs";
import { type Espece } from "../Favoris";

export type Regler = <K extends keyof Reglages>(k: K, v: Reglages[K]) => void;

export type Moi = Fiche["moi"];

export type Ennemi = NonNullable<Fiche["ennemi"]>;

export type Page =
  | { genre: "pokemon" }
  | { genre: "attaque"; attaque: Attaque }
  | { genre: "reglages" }
  | { genre: "favoris" }
  | { genre: "lieu" }
  | { genre: "note"; espece: number; nom: string; texte: string };

export const STATS = ["PV", "ATQ", "DÉF", "ASP", "DSP", "VIT"];

export const RIEN = "—";

export function useClavier() {
  useEffect(() => {
    agir("saisir", true);
    return () => {
      agir("saisir", false);
    };
  }, []);
}

/** La liste des Pokémon ne change pas pendant une partie : une seule lecture suffit. */
let toutes: { jeu: string; l: Espece[] } | null = null;

export function useEspeces() {
  const [x, setX] = useState(toutes);
  useEffect(() => {
    if (!toutes)
      agir("especes").then((r) => {
        if (r?.l) setX((toutes = r));
      });
  }, []);
  return x;
}

export const famille = (etat: Etat) => {
  const run = etat.runs.find((x) => x.id === etat.session?.run);
  return { run, famille: etat.jeux.find((j) => j.cle === run?.jeu)?.famille ?? "usum" };
};

export const Retour = ({ fermer }: { fermer: () => void }) => (
  <button className="retour" data-retour onClick={fermer}>
    {t("Retour")}
  </button>
);

export const Ligne = ({ nom, children }: { nom: string; children: ReactNode }) => (
  <p className="detail">
    <span>{nom}</span>
    <b>{children}</b>
  </p>
);
