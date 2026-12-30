// Les six statistiques en hexagone, comme sur la fiche des jeux.
import { t } from "../../electron/lib/langue.cjs";
import { STATS } from "../tracker/commun";
import type { Pokemon } from "./modele";

/** Dans le sens des aiguilles d'une montre : PV en haut, puis attaque, défense, vitesse, spéciales. */
const TOUR = [0, 1, 2, 5, 4, 3];
const RAYON = 74;
/** Une base de 160 touche le bord : au-delà, on s'arrête là. */
const BASE_AU_BORD = 160;

const point = (rang: number, distance: number) => {
  const angle = (Math.PI / 3) * rang - Math.PI / 2;
  return [Math.cos(angle) * distance, Math.sin(angle) * distance];
};
const trace = (distances: number[]) =>
  distances
    .map((distance, rang) =>
      point(rang, distance)
        .map((n) => n.toFixed(1))
        .join(","),
    )
    .join(" ");

export function Radar({ pokemon }: { pokemon: Pokemon }) {
  const { base, stats, effetNature } = pokemon;
  const sens = (i: number) =>
    effetNature?.haut === i ? "monte" : effetNature?.bas === i ? "baisse" : undefined;
  return (
    <svg className="radar" viewBox="-128 -112 256 224" aria-hidden="true">
      {[1, 0.66, 0.33].map((part) => (
        <polygon key={part} className="toile" points={trace(TOUR.map(() => RAYON * part))} />
      ))}
      <polygon
        className="forme"
        points={trace(TOUR.map((i) => (RAYON * Math.min(base[i], BASE_AU_BORD)) / BASE_AU_BORD))}
      />
      {TOUR.map((i, rang) => {
        const [x, y] = point(rang, RAYON + 26);
        return (
          <text key={i} x={x} y={y} className={sens(i)}>
            <tspan x={x}>{t(STATS[i])}</tspan>
            <tspan x={x} dy="17" className="valeur">
              {stats[i]}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}
