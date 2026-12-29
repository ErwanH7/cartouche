// Décodeur des images 2D de la 3DS (FLIM et CLIM), pour afficher dans le menu une image tirée de la ROM
// du joueur.
// Formats et disposition en carrés de 8 x 8 : documentation publique 3dbrew « CLIM format » et « ETC1 ».
import java.awt.image.BufferedImage;

final class Texture {

    private static final int[][] ETC = {
        { 2, 8 },
        { 5, 17 },
        { 9, 29 },
        { 13, 42 },
        { 18, 60 },
        { 24, 80 },
        { 33, 106 },
        { 47, 183 },
    };
    private static final int[] BITS = { 8, 8, 8, 16, 16, 16, 24, 16, 16, 32, 4, 8, 4, 4 };

    static int u16(byte[] octets, int o) {
        return (octets[o] & 255) | ((octets[o + 1] & 255) << 8);
    }

    static int u32(byte[] octets, int o) {
        return u16(octets, o) | (u16(octets, o + 2) << 16);
    }

    /** `pied` : position de « FLIM » ou « CLIM » dans b ; les pixels sont rangés juste avant. */
    static BufferedImage lire(byte[] octets, int pied) {
        int l = u16(octets, pied + 0x1C),
            h = u16(octets, pied + 0x1E),
            taille = u32(octets, pied + 0x24);
        // Génération 6 : pied « CLIM », format au début du mot et jamais de rotation.
        boolean clim = octets[pied] == 'C';
        int f = octets[pied + (clim ? 0x20 : 0x22)] & 255,
            orient = clim ? 0 : octets[pied + 0x23] & 255;
        if (
            f >= BITS.length || l == 0 || h == 0 || l > 1024 || h > 1024 || taille <= 0 || taille > pied
        ) return null;
        int d = pied - taille;
        // La texture est rangée dans une grille dont les côtés sont des puissances de deux.
        boolean tourne = ((orient & 12) != 0 && (orient & 4) != 0) || orient == 8;
        int L = puissance(tourne ? h : l),
            H = puissance(tourne ? l : h);
        if ((L * H * BITS[f]) / 8 > taille) {
            H = (taille * 8) / BITS[f] / L;
        }
        BufferedImage image = new BufferedImage(l, h, BufferedImage.TYPE_INT_ARGB);
        int[] bloc = new int[64];
        int pas = (64 * BITS[f]) / 8;
        for (int ty = 0, n = 0; ty < H / 8; ty++) {
            for (int tx = 0; tx < L / 8; tx++, n++) {
                int o = d + n * pas;
                if (o + pas > pied) return image;
                carre(octets, o, f, bloc);
                for (int y = 0; y < 8; y++) {
                    for (int x = 0; x < 8; x++) {
                        int px = tx * 8 + x,
                            py = ty * 8 + y,
                            X = px,
                            Y = py;
                        if (orient == 4) {
                            X = py;
                            Y = h - 1 - px;
                        } else if (orient == 8) {
                            X = py;
                            Y = px;
                        }
                        if (X >= 0 && Y >= 0 && X < l && Y < h) image.setRGB(X, Y, bloc[y * 8 + x]);
                    }
                }
            }
        }
        return image;
    }

    private static int puissance(int n) {
        int p = 8;
        while (p < n) p <<= 1;
        return p;
    }

    private static void carre(byte[] octets, int o, int f, int[] s) {
        if (f == 10 || f == 11) {
            for (int q = 0; q < 4; q++) {
                long alpha = -1;
                if (f == 11) {
                    alpha = u64(octets, o);
                    o += 8;
                }
                etc(u64(octets, o), alpha, s, (q & 1) * 4, (q >> 1) * 4);
                o += 8;
            }
            return;
        }
        for (int i = 0; i < 64; i++) {
            int x = (i & 1) | ((i >> 1) & 2) | ((i >> 2) & 4),
                y = ((i >> 1) & 1) | ((i >> 2) & 2) | ((i >> 3) & 4),
                c;
            switch (f) {
                case 0:
                    c = gris(octets[o + i] & 255, 255);
                    break;
                case 1:
                    c = gris(255, octets[o + i] & 255);
                    break;
                case 2:
                    c = gris(((octets[o + i] >> 4) & 15) * 17, (octets[o + i] & 15) * 17);
                    break;
                case 3:
                    c = gris(octets[o + i * 2 + 1] & 255, octets[o + i * 2] & 255);
                    break;
                case 5: {
                    int v = u16(octets, o + i * 2);
                    c = argb(
                        255,
                        (((v >> 11) & 31) * 255) / 31,
                        (((v >> 5) & 63) * 255) / 63,
                        ((v & 31) * 255) / 31
                    );
                    break;
                }
                case 6:
                    c = argb(
                        255,
                        octets[o + i * 3 + 2] & 255,
                        octets[o + i * 3 + 1] & 255,
                        octets[o + i * 3] & 255
                    );
                    break;
                case 7: {
                    int v = u16(octets, o + i * 2);
                    c = argb(
                        (v & 1) * 255,
                        (((v >> 11) & 31) * 255) / 31,
                        (((v >> 6) & 31) * 255) / 31,
                        (((v >> 1) & 31) * 255) / 31
                    );
                    break;
                }
                case 8: {
                    int v = u16(octets, o + i * 2);
                    c = argb(
                        (v & 15) * 17,
                        ((v >> 12) & 15) * 17,
                        ((v >> 8) & 15) * 17,
                        ((v >> 4) & 15) * 17
                    );
                    break;
                }
                case 9:
                    c = argb(
                        octets[o + i * 4] & 255,
                        octets[o + i * 4 + 3] & 255,
                        octets[o + i * 4 + 2] & 255,
                        octets[o + i * 4 + 1] & 255
                    );
                    break;
                case 12:
                    c = gris(((octets[o + i / 2] >> ((i & 1) * 4)) & 15) * 17, 255);
                    break;
                case 13:
                    c = gris(255, ((octets[o + i / 2] >> ((i & 1) * 4)) & 15) * 17);
                    break;
                default:
                    c = 0;
            }
            s[y * 8 + x] = c;
        }
    }

    private static long u64(byte[] octets, int o) {
        return (u32(octets, o) & 0xFFFFFFFFL) | ((long) u32(octets, o + 4) << 32);
    }

    private static int argb(int a, int r, int g, int b) {
        return (a << 24) | (r << 16) | (g << 8) | b;
    }

    private static int gris(int g, int a) {
        return argb(a, g, g, g);
    }

    private static int borne(int v) {
        return Math.max(0, Math.min(255, v));
    }

    private static void etc(long v, long alpha, int[] s, int ox, int oy) {
        boolean diff = ((v >> 33) & 1) == 1,
            retourne = ((v >> 32) & 1) == 1;
        int[] a = new int[3],
            c = new int[3];
        for (int k = 0; k < 3; k++) {
            int o = (int) (v >> (56 - k * 8)) & 255;
            if (diff) {
                int p = o >> 3,
                    e = ((o & 7) << 29) >> 29,
                    q = (p + e) & 31;
                a[k] = (p << 3) | (p >> 2);
                c[k] = (q << 3) | (q >> 2);
            } else {
                a[k] = (o >> 4) * 17;
                c[k] = (o & 15) * 17;
            }
        }
        int t1 = (int) (v >> 37) & 7,
            t2 = (int) (v >> 34) & 7;
        for (int x = 0; x < 4; x++) {
            for (int y = 0; y < 4; y++) {
                int i = x * 4 + y;
                boolean second = retourne ? y >= 2 : x >= 2;
                int m = ETC[second ? t2 : t1][(int) (v >> i) & 1];
                if (((v >> (i + 16)) & 1) == 1) m = -m;
                int[] p = second ? c : a;
                s[(oy + y) * 8 + ox + x] = argb(
                    (int) ((alpha >> (i * 4)) & 15) * 17,
                    borne(p[0] + m),
                    borne(p[1] + m),
                    borne(p[2] + m)
                );
            }
        }
    }
}
