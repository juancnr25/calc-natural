package pe.jc.rana;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Piezas de cubos y su malla: solo caras visibles, con sombra de contacto horneada en cada vértice. */
final class Voxel {
    private Voxel() {}

    static final int BYTES = 28;
    /** Materiales: van en los bits altos del color. */
    static final int BRILLO = 1 << 24, LUZ = 2 << 24, LISO = 4 << 24;

    static final class Malla {
        final ByteBuffer vertices;
        final ByteBuffer indices;
        final int caras;
        Malla(ByteBuffer v, ByteBuffer i, int c) { vertices = v; indices = i; caras = c; }
    }

    static final class Pieza {
        final int hueso;
        final float ox, oy, oz, esc;
        private final Map<Integer, Integer> cubos = new HashMap<>();

        /** La posición de un cubo (x,y,z) en el hueso es (x,y,z)*esc + (ox,oy,oz). */
        Pieza(int hueso, float ox, float oy, float oz, float esc) { this.hueso = hueso; this.ox = ox; this.oy = oy; this.oz = oz; this.esc = esc; }

        private static int clave(int x, int y, int z) { return (x + 512) | (y + 512) << 10 | (z + 512) << 20; }
        Pieza pon(int x, int y, int z, int color) { cubos.put(clave(x, y, z), color); return this; }
        Pieza quita(int x, int y, int z) { cubos.remove(clave(x, y, z)); return this; }
        boolean hay(int x, int y, int z) { return cubos.containsKey(clave(x, y, z)); }
        /** Caja de x0 hasta x1 sin incluir x1. */
        Pieza caja(int x0, int x1, int y0, int y1, int z0, int z1, int color) {
            for (int x = x0; x < x1; x++) for (int y = y0; y < y1; y++) for (int z = z0; z < z1; z++) pon(x, y, z, color);
            return this;
        }
        /** Repite en -x lo que hay en +x. El cubo x queda en -1-x. */
        Pieza espejo() {
            Map<Integer, Integer> c = new HashMap<>(cubos);
            for (Map.Entry<Integer, Integer> e : c.entrySet()) {
                int k = e.getKey(), x = (k & 1023) - 512;
                if (x >= 0) cubos.put(clave(-1 - x, (k >> 10 & 1023) - 512, (k >> 20 & 1023) - 512), e.getValue());
            }
            return this;
        }
        /** Copia reflejada en x hacia otro hueso. */
        Pieza reflejada(int otro) {
            Pieza p = new Pieza(otro, -ox, oy, oz, esc);
            for (Map.Entry<Integer, Integer> e : cubos.entrySet()) {
                int k = e.getKey();
                p.cubos.put(clave(-1 - ((k & 1023) - 512), (k >> 10 & 1023) - 512, (k >> 20 & 1023) - 512), e.getValue());
            }
            return p;
        }
        int color(int x, int y, int z) { Integer c = cubos.get(clave(x, y, z)); return c == null ? 0 : c; }
        int cuantos() { return cubos.size(); }
    }

    private static final int[][] N = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
    /** Ejes u y v de cada cara, elegidos para que u x v = normal. */
    private static final int[][] U = {{0, 1, 0}, {0, 0, 1}, {0, 0, 1}, {1, 0, 0}, {1, 0, 0}, {0, 1, 0}};
    private static final int[][] V = {{0, 0, 1}, {0, 1, 0}, {1, 0, 0}, {0, 0, 1}, {0, 1, 0}, {1, 0, 0}};

    static Malla malla(List<Pieza> piezas, float variacion) {
        int total = 0;
        for (Pieza p : piezas) total += p.cubos.size();
        ByteBuffer vb = ByteBuffer.allocateDirect(Math.max(1, total) * 6 * 4 * BYTES).order(ByteOrder.nativeOrder());
        int n = 0;
        for (Pieza p : piezas) for (Map.Entry<Integer, Integer> e : p.cubos.entrySet()) {
            int k = e.getKey(), x = (k & 1023) - 512, y = (k >> 10 & 1023) - 512, z = (k >> 20 & 1023) - 512, color = e.getValue();
            int mat = color >>> 24;
            float j = mat == 0 ? 1 + variacion * (azar(x, y, z) * 2 - 1) : 1;
            int r = tope((color >> 16 & 255) * j), g = tope((color >> 8 & 255) * j), b = tope((color & 255) * j);
            for (int f = 0; f < 6; f++) {
                int[] q = N[f], u = U[f], v = V[f];
                if (p.hay(x + q[0], y + q[1], z + q[2])) continue;
                int ax = x + q[0], ay = y + q[1], az = z + q[2];
                int[] ao = new int[4];
                for (int i = 0; i < 4; i++) {
                    int su = (i == 1 || i == 2) ? 1 : -1, sv = i >= 2 ? 1 : -1;
                    boolean a = p.hay(ax + u[0] * su, ay + u[1] * su, az + u[2] * su), c = p.hay(ax + v[0] * sv, ay + v[1] * sv, az + v[2] * sv);
                    boolean d = p.hay(ax + u[0] * su + v[0] * sv, ay + u[1] * su + v[1] * sv, az + u[2] * su + v[2] * sv);
                    ao[i] = a && c ? 0 : 3 - (a ? 1 : 0) - (c ? 1 : 0) - (d ? 1 : 0);
                }
                int giro = ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0; // diagonal que reparte mejor la sombra
                for (int i = 0; i < 4; i++) {
                    int w = (i + giro) & 3, su = (w == 1 || w == 2) ? 1 : 0, sv = w >= 2 ? 1 : 0;
                    float px = x + Math.max(0, q[0]) + u[0] * su + v[0] * sv, py = y + Math.max(0, q[1]) + u[1] * su + v[1] * sv, pz = z + Math.max(0, q[2]) + u[2] * su + v[2] * sv;
                    vb.putFloat(px * p.esc + p.ox).putFloat(py * p.esc + p.oy).putFloat(pz * p.esc + p.oz);
                    vb.put((byte) (q[0] * 127)).put((byte) (q[1] * 127)).put((byte) (q[2] * 127)).put((byte) 0);
                    vb.put((byte) r).put((byte) g).put((byte) b).put((byte) 255);
                    vb.put((byte) (su * 255)).put((byte) (sv * 255)).put((byte) (ao[w] * 85)).put((byte) mat);
                    vb.put((byte) p.hueso).put((byte) 0).put((byte) 0).put((byte) 0);
                }
                n++;
            }
        }
        ByteBuffer ib = ByteBuffer.allocateDirect(Math.max(1, n) * 24).order(ByteOrder.nativeOrder());
        for (int i = 0; i < n; i++) { int o = i * 4; ib.putInt(o).putInt(o + 1).putInt(o + 2).putInt(o).putInt(o + 2).putInt(o + 3); }
        vb.flip();
        ib.flip();
        return new Malla(vb, ib, n);
    }

    static float azar(int x, int y, int z) {
        int h = x * 374761393 + y * 668265263 + z * 1274126177;
        h = (h ^ h >>> 13) * 1103515245;
        return ((h ^ h >>> 16) & 0xFFFF) / 65535f;
    }
    private static int tope(float v) { return v < 0 ? 0 : v > 255 ? 255 : (int) v; }
}
