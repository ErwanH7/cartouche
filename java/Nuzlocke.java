// Aide au Nuzlocke : niveau de chaque boss après la randomisation.
import com.uprfvx.romio.gamedata.TotemPokemon;
import com.uprfvx.romio.gamedata.Trainer;
import com.uprfvx.romio.gamedata.TrainerPokemon;
import com.uprfvx.romio.romhandlers.RomHandler;
import java.util.List;

final class Nuzlocke {

    /**
     * « 335;804 » : pour chaque combat, l'équipe de chacun de ses dresseurs, en numéros du Pokédex et
     * niveaux.
     */
    static String equipes(RomHandler handler, String finales) {
        List<Trainer> dresseurs = handler.getTrainers();
        StringBuilder sortie = new StringBuilder("[");
        for (String combat : finales.split(";")) {
            sortie.append(sortie.length() == 1 ? "[" : ",[");
            String v = "";
            for (String x : combat.split("\\+")) {
                sortie.append(v).append("[");
                v = ",";
                int n = Integer.parseInt(x) - 1;
                String w = "";
                if (n < dresseurs.size()) {
                    for (TrainerPokemon k : dresseurs.get(n).getPokemon()) {
                        sortie
                            .append(w)
                            .append("[")
                            .append(k.getSpecies().getBaseNumber())
                            .append(",")
                            .append(k.getLevel())
                            .append("]");
                        w = ",";
                    }
                }
                sortie.append("]");
            }
            sortie.append("]");
        }
        return sortie.append("]").toString();
    }

    /**
     * « 6;303+525;t1+t2 » : pour chaque combat, le plus haut niveau parmi ses dresseurs (numéros) et ses
     * Pokémon dominants (t + position).
     */
    static String niveaux(RomHandler handler, String boss) {
        List<Trainer> dresseurs = handler.getTrainers();
        List<TotemPokemon> totems = boss.contains("t") ? handler.getTotemPokemon() : List.of();
        StringBuilder sortie = new StringBuilder();
        for (String combat : boss.split(";")) {
            int max = 0;
            for (String x : combat.split("\\+")) {
                if (x.startsWith("t")) {
                    max = Math.max(max, totems.get(Integer.parseInt(x.substring(1))).getLevel());
                } else {
                    for (TrainerPokemon k : dresseurs.get(Integer.parseInt(x) - 1).getPokemon()) {
                        max = Math.max(max, k.getLevel());
                    }
                }
            }
            sortie.append(sortie.length() == 0 ? "" : ",").append(max);
        }
        return sortie.toString();
    }
}
