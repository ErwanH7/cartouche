import { t } from "../../electron/lib/langue.cjs";
import { Nom } from "../Nom";
import { compte, nomBoite, type Boite } from "./modele";

/**
 * L'onglet au-dessus du damier : numéro, nom et nombre de Pokémon, puis une languette par boîte. Sans
 * « nommer », le nom ne se change pas.
 */
export function Titre({
  boites,
  rang,
  choisir,
  nommer,
}: {
  boites: Boite[];
  rang: number;
  choisir: (numero: number) => void;
  nommer?: (nom: string) => void;
}) {
  const boite = boites[rang];
  return (
    <div className="titre-b">
      <div className="onglet">
        <b>{String(rang + 1).padStart(2, "0")}</b>
        {nommer ? (
          <Nom
            de={String(rang)}
            nom={boite.nom}
            vide={t("Boîte")}
            titre={t("Nom de la boîte")}
            petit
            garder={nommer}
          />
        ) : (
          <strong>{nomBoite(boite, rang)}</strong>
        )}
        <span>
          {compte(boite.places)}/{boite.places.length}
        </span>
      </div>
      <Fleche sens="gauche" nom={t("Boîte précédente")} aller={() => choisir((rang || boites.length) - 1)} />
      <div className="languettes-b" data-hors-parcours data-pages={t("Boîte")}>
        {boites.map((autre, i) => (
          <button
            key={i}
            aria-label={nomBoite(autre, i)}
            title={nomBoite(autre, i)}
            aria-current={i === rang}
            className={compte(autre.places) ? "pleine" : undefined}
            onClick={() => choisir(i)}
          />
        ))}
      </div>
      <Fleche sens="droite" nom={t("Boîte suivante")} aller={() => choisir((rang + 1) % boites.length)} />
    </div>
  );
}

const Fleche = ({ sens, nom, aller }: { sens: "gauche" | "droite"; nom: string; aller: () => void }) => (
  <button className="fleche-b" data-hors-parcours aria-label={nom} title={nom} onClick={aller}>
    <svg viewBox="0 0 24 24" className="icone" aria-hidden="true">
      <path d={sens === "gauche" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  </button>
);
