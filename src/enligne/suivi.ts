import { useEffect, useRef } from "react";
import { t } from "../../electron/lib/langue.cjs";
import { agir, type Etat, type Message, type Vue } from "../pont";
import { seRetirer, suivreAmis, useReseau } from "./reseau";

/** Relie la page au réseau : les amis se connectent dès le départ, et l'échange s'affiche dès qu'il s'ouvre. */
export function useEnLigne(
  etat: Etat | null,
  vue: Vue,
  changerVue: (vue: Vue) => void,
  dire: (message: Message) => void,
) {
  const { partenaire, recues } = useReseau();
  const occupe = !!etat?.session || !!etat?.tache || !!etat?.enchaine;
  const annoncees = useRef<string[]>([]);

  useEffect(() => {
    agir("reprendreEchange").then((repris) => {
      if (repris === true)
        dire({ genre: "info", texte: t("Un échange avait été coupé. Tu gardes les deux Pokémon.") });
    });
  }, []);
  useEffect(() => {
    if (etat) suivreAmis(etat.enligne);
  }, [etat?.enligne]);
  useEffect(() => {
    if (etat?.session) seRetirer();
  }, [!!etat?.session]);
  useEffect(() => {
    if (partenaire && vue !== "echange" && !occupe) changerVue("echange");
    if (!partenaire && vue === "echange") changerVue("enligne");
  }, [partenaire, vue, occupe]);
  useEffect(() => {
    const nouvelle = recues.find((id) => !annoncees.current.includes(id));
    annoncees.current = recues;
    const ami = etat?.enligne.amis.find(({ id }) => id === nouvelle);
    if (ami && vue !== "enligne" && !occupe)
      dire({ genre: "info", texte: t`${ami.pseudo} te propose un échange.` });
  }, [recues]);
}
