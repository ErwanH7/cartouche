// L'image d'un jeu : tuile de l'accueil et étiquette de la cartouche.
import { useEffect, useState } from "react";
import { type Jeu } from "./pont";
import { vignette } from "./scene";

export const fondDe = (j?: Affiche) => (j?.fond ? { jeu: j.cle, ...j.fond } : null);

export const court = (j: Affiche) => (j.famille === "xy" ? j.nom : j.nom.replace("Pokémon ", ""));

type Affiche = Pick<Jeu, "cle" | "nom"> & Partial<Jeu>;

export const adresseLogo = (j: { cle: string; logo?: string | null }) =>
  `etat://visuel/${j.cle}/logo?${j.logo}`;

/** Image d'une tuile ou d'une cartouche : illustration du jeu, ou dessin avec le logo du jeu posé dessus. */
export function Vignette({ jeu, theme, decor = jeu.cle }: { jeu: Affiche; theme: string; decor?: string }) {
  const [src, setSrc] = useState("");
  const f = fondDe(jeu);
  const illustre = !!f && f.genre !== "partie";
  useEffect(() => {
    let ici = true;
    vignette(decor, theme, f).then((s) => {
      if (ici) setSrc(s);
    });
    return () => {
      ici = false;
    };
  }, [decor, theme, f?.genre, f?.version]);
  // Un logo ne se pose jamais sur une image : soit l'image et le nom écrit, soit le logo seul.
  if (!illustre && jeu.logo) return <img alt="" className="logo" src={adresseLogo(jeu)} />;
  return (
    <>
      {src && <img alt="" src={src} />}
      <b>{court(jeu)}</b>
    </>
  );
}
