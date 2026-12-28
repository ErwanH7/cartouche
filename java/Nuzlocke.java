// Aide au Nuzlocke : niveau de chaque boss après la randomisation.
import com.uprfvx.romio.gamedata.TotemPokemon;
import com.uprfvx.romio.gamedata.Trainer;
import com.uprfvx.romio.gamedata.TrainerPokemon;
import com.uprfvx.romio.romhandlers.RomHandler;

import java.util.List;

final class Nuzlocke {
    /** « 6;303+525;t1+t2 » : pour chaque combat, le plus haut niveau parmi ses dresseurs (numéros) et ses Pokémon dominants (t + position). */
    static String niveaux(RomHandler rh, String boss) {
        List<Trainer> dresseurs = rh.getTrainers(); List<TotemPokemon> totems = boss.contains("t") ? rh.getTotemPokemon() : List.of();
        StringBuilder s = new StringBuilder();
        for (String combat : boss.split(";")) {
            int max = 0;
            for (String x : combat.split("\\+")) {
                if (x.startsWith("t")) max = Math.max(max, totems.get(Integer.parseInt(x.substring(1))).getLevel());
                else for (TrainerPokemon k : dresseurs.get(Integer.parseInt(x) - 1).getPokemon()) max = Math.max(max, k.getLevel());
            }
            s.append(s.length() == 0 ? "" : ",").append(max);
        }
        return s.toString();
    }
}
