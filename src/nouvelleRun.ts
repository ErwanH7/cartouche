import type { Options } from "../electron/lib/catalogue.cjs";
import { t } from "../electron/lib/langue.cjs";
import { agir, phraseEffacer, remplacees, type Etat, type Question } from "./pont";

/** Lance une run, après avoir prévenu si une run IronMon doit lui laisser la place. */
export function commencerRun({
  etat,
  cle,
  options,
  prereglage,
  demander,
  toujoursConfirmer = false,
  avant,
}: {
  etat: Etat;
  cle: string;
  options: Options;
  prereglage: string;
  demander: (question: Question) => void;
  toujoursConfirmer?: boolean;
  avant?: () => void;
}) {
  const perdues = remplacees(etat.runs, cle, options);
  const faire = () => {
    avant?.();
    agir("nouvelleRun", { cle, options, prereglage, remplace: perdues.map((run) => run.id) });
  };
  const question = { titre: t("Commencer une nouvelle run ?"), oui: t("Nouvelle run"), faire };
  if (perdues.length && etat.reglages.prevenir)
    demander({
      ...question,
      texte: phraseEffacer(perdues.map((run) => run.nom)),
      nePlus: () => agir("regler", "prevenir", false),
    });
  else if (!perdues.length && toujoursConfirmer)
    demander({ ...question, texte: t`Préréglage : ${prereglage}. Tes autres parties sont gardées.` });
  else faire();
}
