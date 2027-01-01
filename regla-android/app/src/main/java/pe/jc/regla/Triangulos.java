package pe.jc.regla;

import java.util.ArrayList;
import java.util.List;

/** Corta un contorno en triángulos recortando orejas. */
final class Triangulos {
    private Triangulos() {}

    static List<int[]> cortar(float[][] p) {
        List<Integer> v = new ArrayList<>();
        float area = 0;
        for (int i = 0; i < p.length; i++) {
            v.add(i);
            float[] a = p[i], b = p[(i + 1) % p.length];
            area += a[0] * b[1] - b[0] * a[1];
        }
        float giro = area < 0 ? -1 : 1;
        List<int[]> r = new ArrayList<>();
        int tope = p.length * p.length;
        for (int i = 0; v.size() > 3 && tope-- > 0; i++) {
            int n = v.size(), a = v.get(i % n), b = v.get((i + 1) % n), c = v.get((i + 2) % n);
            if (cruz(p[a], p[b], p[c]) * giro <= 0) continue;
            boolean libre = true;
            for (int k : v) if (k != a && k != b && k != c && dentro(p[k], p[a], p[b], p[c], giro)) { libre = false; break; }
            if (!libre) continue;
            r.add(new int[]{a, b, c});
            v.remove((i + 1) % n);
        }
        if (v.size() == 3) r.add(new int[]{v.get(0), v.get(1), v.get(2)});
        return r;
    }

    private static float cruz(float[] a, float[] b, float[] c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
    private static boolean dentro(float[] q, float[] a, float[] b, float[] c, float giro) {
        return cruz(a, b, q) * giro >= 0 && cruz(b, c, q) * giro >= 0 && cruz(c, a, q) * giro >= 0;
    }
}
