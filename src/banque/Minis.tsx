// Les boîtes en tout petit : une case de couleur par Pokémon.
import { t } from "../../electron/lib/langue.cjs";
import { compte, nomBoite, type Boite } from "./modele";

const VISIBLES = 7;

export const Mini = ({ boite }: { boite: Boite }) => (
  <span className="mini">
    {boite.places.map((pokemon, place) => (
      <i key={place} className={pokemon ? `t-${pokemon.types[0].toLowerCase()} pris` : undefined} />
    ))}
  </span>
);

/** Les boîtes voisines de celle qui est ouverte. */
export function Voisines({
  boites,
  rang,
  choisir,
}: {
  boites: Boite[];
  rang: number;
  choisir: (numero: number) => void;
}) {
  const debut = Math.max(0, Math.min(rang - Math.floor(VISIBLES / 2), boites.length - VISIBLES));
  return (
    <div className="voisines-b" data-hors-parcours>
      {boites.slice(debut, debut + VISIBLES).map((boite, i) => {
        const numero = debut + i;
        return (
          <button
            key={numero}
            aria-current={numero === rang}
            aria-label={nomBoite(boite, numero)}
            title={`${nomBoite(boite, numero)}, ${t`${compte(boite.places)} sur ${boite.places.length}`}`}
            onClick={() => choisir(numero)}
          >
            <Mini boite={boite} />
            <b>{String(numero + 1).padStart(2, "0")}</b>
          </button>
        );
      })}
    </div>
  );
}
