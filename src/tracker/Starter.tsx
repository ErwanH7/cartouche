import { type Tirage } from "../pont";
import { t } from "../../electron/lib/langue.cjs";

const PLACES = ["à gauche", "au milieu", "à droite"];

/** Avant le premier Pokémon : la Ball à prendre d'après les règles, sans dire ce qu'elle contient. */
export function Starter({ x }: { x: Tirage }) {
  const place = x.favoris[0]?.place ?? x.hasard.place;
  return (
    <div className="cadre starter">
      <span className="boules grandes" aria-hidden="true">
        {PLACES.map((p, i) => (
          <i key={p} className={i === place ? "choisie" : "ko"} />
        ))}
      </span>
      {x.favoris.map((f) => (
        <p key={f.place}>{t`Favori : ${f.nom}, ${t(PLACES[f.place])}`}</p>
      ))}
      <p>
        {x.favoris.length
          ? t`Sinon : ${t(PLACES[x.hasard.place])}`
          : t`Starter : ${t(PLACES[x.hasard.place])}`}
      </p>
    </div>
  );
}
