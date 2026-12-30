// Toutes les boîtes d'un coup.
import { t } from "../../electron/lib/langue.cjs";
import { Fenetre } from "./Fenetre";
import { Mini } from "./Minis";
import { compte, nomBoite, type Boite } from "./modele";

export const ToutesLesBoites = ({
  boites,
  rang,
  choisir,
  fermer,
}: {
  boites: Boite[];
  rang: number;
  choisir: (numero: number) => void;
  fermer: () => void;
}) => (
  <Fenetre titre={t("Boîtes")} genre="toutes-b" fermer={fermer}>
    <div className="minis">
      {boites.map((boite, numero) => (
        <button
          key={numero}
          aria-current={numero === rang}
          data-premier={numero === rang ? "" : undefined}
          onClick={() => choisir(numero)}
        >
          <Mini boite={boite} />
          <strong>{nomBoite(boite, numero)}</strong>
          <small>
            {compte(boite.places)}/{boite.places.length}
          </small>
        </button>
      ))}
    </div>
  </Fenetre>
);
