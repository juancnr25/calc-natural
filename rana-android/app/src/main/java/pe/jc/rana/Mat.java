package pe.jc.rana;

/** Matrices 4x4 por columnas, sin depender de Android para poder probarlas en la PC. */
final class Mat {
    private Mat() {}

    static float[] identidad(float[] m) {
        java.util.Arrays.fill(m, 0);
        m[0] = m[5] = m[10] = m[15] = 1;
        return m;
    }
    static void copiar(float[] d, int od, float[] o, int oo) { System.arraycopy(o, oo, d, od, 16); }

    /** r = a * b. r no puede ser a ni b. */
    static void por(float[] r, int or, float[] a, int oa, float[] b, int ob) {
        for (int c = 0; c < 4; c++) for (int f = 0; f < 4; f++) {
            float s = 0;
            for (int k = 0; k < 4; k++) s += a[oa + k * 4 + f] * b[ob + c * 4 + k];
            r[or + c * 4 + f] = s;
        }
    }
    static void por(float[] r, float[] a, float[] b) { por(r, 0, a, 0, b, 0); }

    static void mover(float[] m, float x, float y, float z) {
        for (int f = 0; f < 4; f++) m[12 + f] += m[f] * x + m[4 + f] * y + m[8 + f] * z;
    }
    static void escalar(float[] m, float x, float y, float z) {
        for (int f = 0; f < 4; f++) { m[f] *= x; m[4 + f] *= y; m[8 + f] *= z; }
    }
    static void girarX(float[] m, float a) { girar(m, 4, 8, a); }
    static void girarY(float[] m, float a) { girar(m, 8, 0, a); }
    static void girarZ(float[] m, float a) { girar(m, 0, 4, a); }
    private static void girar(float[] m, int p, int q, float a) {
        if (a == 0) return;
        float c = (float) Math.cos(a), s = (float) Math.sin(a);
        for (int f = 0; f < 4; f++) {
            float u = m[p + f], v = m[q + f];
            m[p + f] = u * c + v * s;
            m[q + f] = v * c - u * s;
        }
    }

    static void punto(float[] r, float[] m, int o, float x, float y, float z) {
        for (int f = 0; f < 3; f++) r[f] = m[o + f] * x + m[o + 4 + f] * y + m[o + 8 + f] * z + m[o + 12 + f];
    }
    static void direccion(float[] r, float[] m, float x, float y, float z) {
        for (int f = 0; f < 3; f++) r[f] = m[f] * x + m[4 + f] * y + m[8 + f] * z;
    }

    /** Inversa de una matriz rígida (giro y traslación). */
    static void inversaRigida(float[] r, float[] m) {
        for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) r[i * 4 + j] = m[j * 4 + i];
        for (int j = 0; j < 3; j++) r[12 + j] = -(r[j] * m[12] + r[4 + j] * m[13] + r[8 + j] * m[14]);
        r[3] = r[7] = r[11] = 0;
        r[15] = 1;
    }

    static void perspectiva(float[] m, float fovY, float aspecto, float cerca, float lejos) {
        java.util.Arrays.fill(m, 0);
        float f = (float) (1 / Math.tan(fovY / 2));
        m[0] = f / aspecto;
        m[5] = f;
        m[10] = (lejos + cerca) / (cerca - lejos);
        m[11] = -1;
        m[14] = 2 * lejos * cerca / (cerca - lejos);
    }

    static void mirar(float[] m, float ox, float oy, float oz, float cx, float cy, float cz) {
        float fx = cx - ox, fy = cy - oy, fz = cz - oz, n = largo(fx, fy, fz);
        fx /= n; fy /= n; fz /= n;
        float sx = -fz, sz = fx, k = largo(sx, 0, sz);
        sx /= k; sz /= k;
        float ux = -sz * fy, uy = sz * fx - sx * fz, uz = sx * fy;
        m[0] = sx; m[4] = 0; m[8] = sz;
        m[1] = ux; m[5] = uy; m[9] = uz;
        m[2] = -fx; m[6] = -fy; m[10] = -fz;
        m[3] = m[7] = m[11] = 0; m[15] = 1;
        m[12] = -(sx * ox + sz * oz);
        m[13] = -(ux * ox + uy * oy + uz * oz);
        m[14] = fx * ox + fy * oy + fz * oz;
    }

    static float largo(float x, float y, float z) { return (float) Math.sqrt(x * x + y * y + z * z); }
    static float entre(float v, float a, float b) { return v < a ? a : Math.min(v, b); }
    static float mezcla(float a, float b, float t) { return a + (b - a) * t; }
    static float suave(float t) { t = entre(t, 0, 1); return t * t * (3 - 2 * t); }
    /** Diferencia de ángulos llevada a [-pi, pi]. */
    static float giroCorto(float a) { return (float) Math.atan2(Math.sin(a), Math.cos(a)); }
    static float sen(float a) { return (float) Math.sin(a); }
    static float cos(float a) { return (float) Math.cos(a); }
}
