// Le nom de chaque carte du jeu, lu dans la ROM du joueur. Les tables sont celles que FVX utilise pour nommer les rencontres.
import com.uprfvx.romio.ctr.GARCArchive;
import com.uprfvx.romio.romhandlers.AbstractDSRomHandler;
import com.uprfvx.romio.romhandlers.RomHandler;

import java.io.PrintStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.List;

final class Lieux {
    /** Où trouver, pour la carte n, le numéro de son nom : debut + n * pas, sur « masque ». */
    private record Table(byte[] octets, int cartes, int debut, int pas, int masque) {
        int nom(int n) {
            int p = debut + n * pas;
            return (octets[p] & 0xFF | (octets[p + 1] & 0xFF) << 8) & masque;
        }
    }

    private static Object valeur(RomHandler h, String cle) throws Exception { return Monde.fiche(h, "getIntValue", cle); }
    private static String fichier(RomHandler h, String cle) throws Exception { return (String) Monde.fiche(h, "getFile", cle); }

    private static Table table(RomHandler h) throws Exception {
        switch (h.generationOfPokemon()) {
            case 4: {
                Field f = AbstractDSRomHandler.class.getDeclaredField("arm9");
                Method m = AbstractDSRomHandler.class.getDeclaredMethod("readFile", String.class);
                f.setAccessible(true);
                m.setAccessible(true);
                int cartes = ((byte[]) m.invoke(h, fichier(h, "MapTableFile"))).length / 16;
                int masque = (Integer) valeur(h, "MapTableNameIndexSize") == 2 ? 0xFFFF : 0xFF;
                return new Table((byte[]) f.get(h), cartes, (Integer) valeur(h, "MapTableARM9Offset") + 18, 24, masque);
            }
            case 5: {
                byte[] t = ((AbstractDSRomHandler) h).readNARC(fichier(h, "MapTableFile")).files.getFirst();
                return new Table(t, t.length / 48, 26, 48, 0xFF);
            }
            case 6: {
                int cartes = (Integer) valeur(h, "MapTableFileOffset");
                GARCArchive g = Monde.garc(h, fichier(h, "WildPokemon"), false);
                return new Table(g.getFile(cartes), cartes, 0x1C, 56, 0x1FF);
            }
            default: {
                byte[] t = Monde.garc(h, fichier(h, "ZoneData"), false).getFile(0);
                return new Table(t, t.length / 0x54, 0x1C, 0x54, 0xFFFF);
            }
        }
    }

    @SuppressWarnings("unchecked")
    private static List<String> nomsDs(RomHandler h, int place) throws Exception {
        boolean quatre = h.generationOfPokemon() == 4;
        Method m = quatre ? h.getClass().getDeclaredMethod("getStrings", int.class) : h.getClass().getDeclaredMethod("getStrings", boolean.class, int.class);
        m.setAccessible(true);
        return (List<String>) (quatre ? m.invoke(h, place) : m.invoke(h, false, place));
    }

    /** Français puis anglais pour chaque carte, dans l'ordre du jeu. Une cartouche DS n'a qu'une langue : elle sert deux fois. */
    static void ecrire(RomHandler h, String famille, String sortie) throws Exception {
        Table t = table(h);
        int place = (Integer) valeur(h, "MapNamesTextOffset");
        List<List<String>> noms = h.generationOfPokemon() < 6 ? List.of(nomsDs(h, place)) : Fiche.textes3ds(h, famille, place);
        try (PrintStream o = new PrintStream(sortie, "UTF-8")) {
            o.print("[");
            for (int i = 0; i < t.cartes; i++) {
                int n = t.nom(i);
                String fr = n < noms.getFirst().size() ? noms.getFirst().get(n) : "", en = n < noms.getLast().size() ? noms.getLast().get(n) : "";
                o.print((i == 0 ? "" : ",\n") + "[" + Fiche.txt(fr) + "," + Fiche.txt(en) + "]");
            }
            o.print("]\n");
        }
    }
}
