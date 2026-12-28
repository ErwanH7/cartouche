// L'image d'un jeu : trois styles tout prêts, ou chaque réglage à la main.
import { agir, type Graphismes, type Jeu } from "./pont";
import { t } from "../electron/lib/langue.cjs";
import { Choix } from "./Choix";

const STYLES: Record<string, Graphismes> = {
  origine: { nettete: 1, filtre: "aucun", contours: 0 },
  milieu: { nettete: 2, filtre: "aucun", contours: 2 },
  ameliore: { nettete: 4, filtre: "aucun", contours: 4 },
};

export const memeImage = (a: Graphismes, b: Graphismes) =>
  a.nettete === b.nettete && a.filtre === b.filtre && a.contours === b.contours;

export function ReglagesImage({ jeu }: { jeu: Jeu }) {
  const g = jeu.graphismes;
  const regler = (choix: Partial<Graphismes>) => agir("reglerGraphismes", jeu.cle, choix);
  const style = Object.keys(STYLES).find((k) => memeImage(STYLES[k], g)) ?? "";
  return (
    <>
      <Choix
        nom={t("Style de l'image")}
        valeur={style}
        choix={[
          ["origine", t("D'origine")],
          ["milieu", t("Entre-deux")],
          ["ameliore", t("Amélioré")],
        ]}
        changer={(v) => regler(STYLES[v])}
      />
      <Choix
        nom={t("Résolution")}
        valeur={g.nettete}
        choix={[1, 2, 3, 4, 6, 8].map((n) => [n, `x${n}`] as [number, string])}
        changer={(v) => regler({ nettete: v })}
      />
      <Choix
        nom={t("Lissage")}
        valeur={g.filtre}
        choix={
          jeu.console === "ds"
            ? [
                ["aucun", t("Aucun")],
                ["bicubique", t("Activé")],
              ]
            : [
                ["aucun", t("Aucun")],
                ["anime4k", "Anime4K"],
                ["bicubique", t("Bicubique")],
                ["scaleforce", "ScaleForce"],
                ["xbrz", "xBRZ"],
                ["mmpx", "MMPX"],
              ]
        }
        changer={(v) => regler({ filtre: v })}
      />
      {jeu.console !== "ds" && (
        <Choix
          nom={t("Contours lisses")}
          valeur={g.contours}
          choix={[
            [0, t("Non")],
            [2, "x2"],
            [4, "x4"],
            [8, "x8"],
          ]}
          changer={(v) => regler({ contours: v })}
        />
      )}
    </>
  );
}
