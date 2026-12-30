import { useContext, useEffect, useRef, useState } from "react";
import { Modele, StyleDesImages } from "../Pokemon";
import { lireBloc } from "./bloc";
import { preparer } from "./dessin";

/** On ne charge rien pour un Pokémon que le curseur ne fait que survoler. */
const ATTENTE = 180;
const ENTRE_DEUX_IMAGES = 16;
const MARGE = 0.12;
const RADIANS_PAR_PIXEL = 0.011;

async function charger(adresse: string, arret: AbortSignal) {
  await new Promise((suite) => setTimeout(suite, ATTENTE));
  if (arret.aborted) return null;
  const reponse = await fetch(adresse, { signal: arret });
  return reponse.ok ? lireBloc(await reponse.arrayBuffer()) : null;
}

/** Le Pokémon qui bouge comme dans le jeu, à tourner à la souris. Sans modèle 3D, son image fixe reste. */
export function Vivant({ jeu, nom, texte }: { jeu: string; nom: string; texte: string }) {
  const style = useContext(StyleDesImages);
  const toile = useRef<HTMLCanvasElement>(null);
  const tour = useRef(0);
  const [pret, setPret] = useState(false);
  const anime = style !== "2d" && !matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!anime) return;
    const arret = new AbortController();
    let modele: Awaited<ReturnType<typeof preparer>> | null = null;
    let minuteur = 0;
    charger(`etat://anime/${jeu}/${nom}`, arret.signal)
      .then(async (bloc) => {
        const surface = toile.current;
        if (!bloc || !surface || arret.signal.aborted) return;
        const prepare = await preparer(surface, bloc);
        if (arret.signal.aborted) return prepare.fermer();
        modele = prepare;
        const debut = performance.now();
        const image = () => {
          minuteur = window.setTimeout(image, ENTRE_DEUX_IMAGES);
          if (document.hidden) return;
          const largeur = Math.round(surface.clientWidth * devicePixelRatio);
          const hauteur = Math.round(surface.clientHeight * devicePixelRatio);
          if (surface.width !== largeur) surface.width = largeur;
          if (surface.height !== hauteur) surface.height = hauteur;
          prepare.dessiner((performance.now() - debut) / 1000, tour.current, MARGE);
        };
        image();
        setPret(true);
      })
      .catch((erreur) => {
        if (!arret.signal.aborted) console.warn("Modèle animé :", erreur);
      });
    return () => {
      arret.abort();
      clearTimeout(minuteur);
      modele?.fermer();
    };
  }, [jeu, nom, anime]);

  return (
    <div className={pret ? "vivant pret" : "vivant"}>
      <Modele jeu={jeu} nom={nom} texte={texte} />
      {anime && (
        <canvas
          ref={toile}
          aria-hidden
          onPointerDown={(evenement) => evenement.currentTarget.setPointerCapture(evenement.pointerId)}
          onPointerMove={(evenement) => {
            if (evenement.buttons) tour.current += evenement.movementX * RADIANS_PAR_PIXEL;
          }}
        />
      )}
    </div>
  );
}
