import { useState } from "react";
import { Retour, useClavier } from "./commun";
import { agir } from "../pont";
import { t } from "../../electron/lib/langue.cjs";

export function PageNote({
  espece,
  nom,
  texte,
  fermer,
}: {
  espece: number;
  nom: string;
  texte: string;
  fermer: () => void;
}) {
  const [saisi, setV] = useState(texte);
  useClavier();
  const garder = () => {
    agir("noter", espece, saisi);
    fermer();
  };
  return (
    <div className="cadre page-t">
      <h3>{t`Note sur ${nom}`}</h3>
      <input
        type="text"
        maxLength={80}
        aria-label={t("Note")}
        value={saisi}
        autoFocus
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(evenement) => {
          if (evenement.key !== "Enter") return;
          evenement.stopPropagation();
          garder();
        }}
      />
      <div className="boutons-t">
        <Retour fermer={fermer} />
        <button className="retour" onClick={garder}>
          {t("Garder")}
        </button>
      </div>
    </div>
  );
}
