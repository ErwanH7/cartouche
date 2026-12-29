import { useEffect, useRef, useState } from "react";
import { agir } from "./pont";
import { t } from "../electron/lib/langue.cjs";

export type Partage = { titre: string; aide: string; code: string };

export function MontrerCode({ titre, aide, code, fermer }: Partage & { fermer: () => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  const [copie, setCopie] = useState(false);
  const copier = async () => {
    if (await agir("copier", code)) setCopie(true);
  };
  useEffect(() => {
    boite.current?.showModal();
    boite.current?.querySelector<HTMLElement>("[data-retour]")?.focus();
    copier();
  }, []);
  return (
    <dialog ref={boite} onClose={fermer}>
      <h2>{titre}</h2>
      <p>{aide}</p>
      <p className="code">{code}</p>
      <div className="barre">
        <button className="fort" onClick={copier}>
          {copie ? t("Copier encore") : t("Copier")}
        </button>
        <button data-retour onClick={() => boite.current?.close()}>
          {t("Fermer")}
        </button>
        <span role="status">{copie && t("Copié. Colle-le dans un message.")}</span>
      </div>
    </dialog>
  );
}

export function EntrerCode({
  fermer,
  prereglage,
}: {
  fermer: () => void;
  prereglage: (p: { id: string; nom: string; options: any }) => void;
}) {
  const boite = useRef<HTMLDialogElement>(null);
  const [code, setV] = useState("");
  const [souci, setSouci] = useState("");
  // Si un code vient d'être copié, il est déjà là.
  useEffect(() => {
    boite.current?.showModal();
    agir("coller").then((x) => {
      if (typeof x === "string" && /CARTOUCHE-/i.test(x)) setV(x.trim());
    });
  }, []);
  const lire = async () => {
    const reponse = await window.cartouche.action("lireCode", code);
    if (reponse.erreur) return setSouci(reponse.erreur);
    boite.current?.close();
    prereglage(reponse.valeur);
  };
  return (
    <dialog ref={boite} onClose={fermer}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) lire();
        }}
      >
        <h2>{t("Entrer un code")}</h2>
        <p>{t("Mêmes réglages, autre hasard.")}</p>
        <input
          type="text"
          className="champ"
          aria-label={t("Code")}
          placeholder="CARTOUCHE-…"
          value={code}
          spellCheck={false}
          autoFocus
          onChange={(e) => {
            setV(e.target.value);
            setSouci("");
          }}
        />
        {souci && (
          <p role="alert" className="souci">
            {souci}
          </p>
        )}
        <div className="barre">
          <button className="fort" disabled={!code.trim()}>
            {t("Utiliser ce code")}
          </button>
          <button
            type="button"
            onClick={async () => {
              const x = await agir("coller");
              if (typeof x === "string") {
                setV(x.trim());
                setSouci("");
              }
            }}
          >
            {t("Coller")}
          </button>
          <button type="button" data-retour onClick={() => boite.current?.close()}>
            {t("Annuler")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
