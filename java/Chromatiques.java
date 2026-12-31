// Le taux de Pokémon chromatiques (shiny), que FVX ne sait pas changer.
// Le jeu mélange le numéro du Pokémon et celui de son dresseur en un nombre de 0 à 65535 : le Pokémon
// est chromatique
// sous une limite, 8 sur GBA et DS, 16 sur 3DS. Une seule fonction le décide sur DS et 3DS ; sur GBA, le
// calcul est recopié en plusieurs endroits.
import com.uprfvx.romio.romhandlers.RomHandler;
import java.lang.reflect.Field;
import java.util.Arrays;
import java.util.HexFormat;

final class Chromatiques {

    private static final String DS = "0a041940034000041b0c000c090c5840120c48405040";
    private static final String TROIS_DS =
        "7030ffe6200823e07120ffe6210820e0020020e0100050e30100a0330000a0231eff2fe1";

    /**
     * À appeler avant FVX : il garde le code du jeu en mémoire et l'enregistre avec ses propres
     * changements.
     */
    static String changer(RomHandler handler, String taux) throws Exception {
        if (taux.equals("origine")) return "";
        int limite = 65536 / Integer.parseInt(taux),
            bits = Integer.numberOfTrailingZeros(limite);
        // Jamais « toujours » : les jeux DS retirent certains Pokémon tant qu'ils sont chromatiques,
        // sans fin possible.
        if (Integer.bitCount(limite) != 1 || limite > 32768) {
            throw new IllegalArgumentException("chromatiques : " + taux);
        }
        if (handler.generationOfPokemon() == 3) {
            gba(code(handler, "rom"), bits);
            return resume(taux);
        }
        boolean ds = handler.generationOfPokemon() < 6;
        byte[] code = code(handler, ds ? "arm9" : "code");
        int place = chercher(code, HexFormat.of().parseHex(ds ? DS : TROIS_DS));
        // La suite est « cmp r0, #limite » puis « bcs ». Un hack a pu changer la limite.
        if (ds && (code[place + 23] != 0x28 || lire(code, place + 24) != 0xD201)) {
            throw new IllegalStateException("CHROMATIQUES_INTROUVABLE");
        }
        if (ds) thumb(code, place, bits);
        else arm(code, place + 20, bits);
        return resume(taux);
    }

    private static String resume(String taux) {
        return "\n--Pokémon chromatiques--\n1 sur " + taux + "\n";
    }

    private static int lire(byte[] code, int place) {
        return (code[place] & 0xFF) | ((code[place + 1] & 0xFF) << 8);
    }

    private static void ecrire(byte[] code, int place, int... suite) {
        for (int i = 0; i < suite.length; i++) {
            code[place + 2 * i] = (byte) suite[i];
            code[place + 2 * i + 1] = (byte) (suite[i] >> 8);
        }
    }

    private static boolean ands(int x) {
        return x >> 6 == 0x100;
    }

    private static boolean eors(int x) {
        return x >> 6 == 0x101;
    }

    /**
     * Le calcul finit toujours par « ands, eors, cmp #7 ». Les masques ne servent qu'à garder 16 bits :
     * sans eux, il reste la place de décaler le résultat.
     */
    private static void gba(byte[] code, int bits) {
        int vus = 0,
            faits = 0;
        for (int p = 20; p + 4 <= code.length; p += 2) {
            // cmp A, #7, puis « si plus grand » ou « si pas plus grand ».
            if (code[p] != 7 || (code[p + 1] & 0xF8) != 0x28 || (code[p + 3] & 0xFE) != 0xD8) continue;
            int xor = 0;
            for (int i = 1; i <= 10; i++) {
                if (eors(lire(code, p - 2 * i))) xor++;
            }
            if (xor < 3) continue;
            vus++;
            int a = code[p + 1] & 7;
            int dernier = lire(code, p - 2),
                masque = lire(code, p - 4),
                avant = lire(code, p - 6),
                haut = lire(code, p - 8);
            if (
                !eors(dernier) || !ands(masque) || !eors(avant) || haut >> 11 != 1 || ((haut >> 6) & 31) != 16
            ) continue;
            int decale = 0x0400 | (a << 3) | a,
                coupe = 0x0800 | ((16 + bits) << 6) | (a << 3) | a,
                zero = 0x2800 | (a << 8);
            int x = lire(code, p - 10),
                y = lire(code, p - 12);
            if (ands(x) && (x & 7) == (haut & 7)) {
                ecrire(code, p - 10, haut, avant, dernier, decale, coupe, zero);
            } else if (eors(x) && ands(y)) ecrire(code, p - 12, x, haut, avant, dernier, decale, coupe, zero);
            else continue;
            faits++;
        }
        if (vus < 3 || faits != vus) throw new IllegalStateException("CHROMATIQUES_INTROUVABLE");
    }

    /**
     * Une comparaison Thumb s'arrête à 255. On garde donc les bits au-dessus de la limite, et on demande
     * s'ils sont tous nuls.
     */
    private static void thumb(byte[] code, int place, int bits) {
        int rien = 0x46C0;
        int[] suite = {
            0x4048, // eors r0, r1
            0x0401, // lsls r1, r0, #16
            0x4048, // eors r0, r1
            0x0800 | ((16 + bits) << 6), // lsrs r0, r0, #16 + bits
            rien,
            rien,
            rien,
            rien,
            rien,
            rien,
            rien,
            0x2800, // cmp r0, #0
            0xD101, // bne : pas chromatique
        };
        for (int i = 0; i < suite.length; i++) {
            code[place + 2 * i] = (byte) suite[i];
            code[place + 2 * i + 1] = (byte) (suite[i] >> 8);
        }
    }

    /** cmp r0, #limite. En ARM, une valeur s'écrit sur 8 bits avec une rotation paire vers la droite. */
    private static void arm(byte[] code, int place, int bits) {
        code[place] = (byte) (1 << (bits & 1));
        code[place + 1] = (byte) ((32 - (bits & ~1)) / 2);
    }

    private static int chercher(byte[] code, byte[] motif) {
        int trouve = -1;
        for (int i = 0; i + motif.length <= code.length; i += 2) {
            if (
                code[i] != motif[0] || !Arrays.equals(code, i, i + motif.length, motif, 0, motif.length)
            ) continue;
            if (trouve >= 0) throw new IllegalStateException("CHROMATIQUES_INTROUVABLE");
            trouve = i;
        }
        if (trouve < 0) throw new IllegalStateException("CHROMATIQUES_INTROUVABLE");
        return trouve;
    }

    private static byte[] code(RomHandler handler, String champ) throws Exception {
        for (Class<?> c = handler.getClass(); c != null; c = c.getSuperclass()) {
            for (Field attribut : c.getDeclaredFields()) {
                if (attribut.getName().equals(champ)) {
                    attribut.setAccessible(true);
                    return (byte[]) attribut.get(handler);
                }
            }
        }
        throw new NoSuchFieldException(champ);
    }
}
