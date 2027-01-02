package pe.jc.regla;

import java.util.ArrayList;
import java.util.List;

/**
 * Corrige la distancia de un punto ya fijado comparando imágenes tomadas desde lugares distintos.
 *
 * Al fijar, la dirección del punto es exacta (es donde estaba la mira) y lo dudoso es la distancia. Con la distancia
 * equivocada el punto se ve en su sitio solo desde ahí: al mover el celular parece flotar. Aquí se prueban distancias a lo
 * largo de esa dirección y gana la que hace coincidir lo que rodea al punto en todas las imágenes.
 */
final class Rastro {
    private Rastro() {}

    /** Imagen en grises con la posición de la cámara. der: hacia donde crecen las columnas; aba: hacia donde crecen las filas; ade: hacia adelante. */
    static final class Vista {
        final byte[] y;
        final int w, h;
        final double fx, fy, cx, cy;
        double[] o, der, aba, ade;
        Vista(byte[] y, int w, int h, double fx, double fy, double cx, double cy) { this.y = y; this.w = w; this.h = h; this.fx = fx; this.fy = fy; this.cx = cx; this.cy = cy; }
        /** Copia con otra posición, que comparte la imagen. */
        Vista en(double[] o, double[] der, double[] aba, double[] ade) { Vista v = new Vista(y, w, h, fx, fy, cx, cy); v.o = o; v.der = der; v.aba = aba; v.ade = ade; return v; }
        /** {u, v, distancia sobre el eje}, o null si queda detrás. */
        double[] proyectar(double[] p) {
            double[] d = Geo.resta(p, o);
            double z = Geo.punto(d, ade);
            return z < 0.05 ? null : new double[]{fx * Geo.punto(d, der) / z + cx, fy * Geo.punto(d, aba) / z + cy, z};
        }
        /** Dirección del píxel con avance 1 sobre el eje. */
        double[] rayo(double u, double v) { return Geo.suma(ade, Geo.suma(Geo.por(der, (u - cx) / fx), Geo.por(aba, (v - cy) / fy))); }
        boolean ve(double[] p, double orilla) { double[] q = proyectar(p); return q != null && q[0] > orilla && q[1] > orilla && q[0] < w - orilla && q[1] < h - orilla; }
        float gris(double u, double v) {
            int i = (int) u, j = (int) v, k = j * w + i;
            float a = (float) (u - i), b = (float) (v - j);
            return (1 - b) * ((1 - a) * (y[k] & 255) + a * (y[k + 1] & 255)) + b * ((1 - a) * (y[k + w] & 255) + a * (y[k + w + 1] & 255));
        }
    }

    static final class Ajuste {
        double[] p;
        double sigma;    // metros a lo largo de la dirección de la mira
        double parecido; // 0 a 1
        double base;     // separación útil entre imágenes, como fracción de la distancia
        boolean firme;   // todas las ventanas dicen lo mismo, o sale igual suponiendo la superficie detectada que una de frente
    }

    private static final int M = 11, LADO = 2 * M + 1, V = 6;  // zona de 23 x 23 píxeles, ventanas de 13 x 13
    private static final int[][] VENTANAS = {{0, 0}, {-5, -5}, {5, -5}, {-5, 5}, {5, 5}};
    static final double ORILLA = M + 4, BASE = 0.03;

    /** Separación entre dos cámaras vista desde el punto, como fracción de la distancia. */
    static double base(Vista a, Vista b, double[] p) {
        double[] x = Geo.unidad(Geo.resta(a.o, p)), z = Geo.unidad(Geo.resta(b.o, p));
        return Math.sqrt(Math.max(0, 1 - Math.pow(Geo.punto(x, z), 2)));
    }

    /**
     * ref: imagen en la que se fijó el punto. p: posición de partida. n: inclinación de la superficie.
     * menos y mas: cuánto puede acercarse o alejarse, como fracción de la distancia. Devuelve null si las imágenes no alcanzan para decidir.
     */
    static Ajuste ajustar(Vista ref, List<Vista> vistas, double[] p, double[] n, double menos, double mas) {
        double[] c = ref.proyectar(p);
        if (c == null || !ref.ve(p, ORILLA)) return null;
        double z0 = c[2], qa = 1 / (z0 * (1 + mas)), qb = 1 / (z0 * (1 - menos)), base = 0;
        double[] d0 = ref.rayo(c[0], c[1]), cerca = Geo.suma(ref.o, Geo.por(d0, 1 / qb)), lejos = Geo.suma(ref.o, Geo.por(d0, 1 / qa));
        List<Vista> otras = new ArrayList<>();
        double tramo = 0;
        for (Vista v : vistas) {
            if (v == ref || !v.ve(p, ORILLA) || !v.ve(cerca, ORILLA) || !v.ve(lejos, ORILLA)) continue;
            double b = base(ref, v, p);
            if (b < 0.012 || Geo.punto(Geo.unidad(Geo.resta(p, ref.o)), Geo.unidad(Geo.resta(p, v.o))) < 0.7) continue;
            otras.add(v);
            base = Math.max(base, b);
            double[] x = v.proyectar(cerca), y = v.proyectar(lejos);
            tramo = Math.max(tramo, Math.hypot(x[0] - y[0], x[1] - y[1]));
        }
        if (base < BASE || tramo < 6) return null;

        float[] modelo = new float[LADO * LADO];
        for (int j = -M; j <= M; j++) for (int i = -M; i <= M; i++) modelo[(j + M) * LADO + i + M] = ref.gris(c[0] + i, c[1] + j);
        Ajuste mejor = null, otro = null;
        for (double[] plano : new double[][]{n, ref.ade}) { // la superficie detectada y, por si esa inclinación no es la buena, una de frente
            Ajuste a = buscar(ref, otras, c, d0, plano, modelo, qa, qb, tramo);
            if (a != null && (mejor == null || a.parecido > mejor.parecido + 0.02)) { otro = mejor; mejor = a; } else otro = a;
        }
        if (mejor != null) {
            mejor.base = base;
            mejor.firme |= otro != null && Geo.dist(otro.p, mejor.p) < 0.03 * Geo.dist(ref.o, mejor.p);
            // el rastreo ubica cada imagen con unos 2 mm y 1 milésima de radián de error: con poca separación pesa mucho
            double d = Geo.dist(ref.o, mejor.p);
            mejor.sigma = Math.hypot(mejor.sigma, Math.hypot(0.002, 0.001 * d) / base / Math.sqrt(Math.min(4, otras.size())));
        }
        return mejor;
    }

    /**
     * Decide qué hacer con los cálculos de un punto a medida que llegan. Si calzan con la posición de partida, las junta por
     * sus márgenes. Si la contradicen, pide pruebas: varios lugares o cálculos seguidos que lo confirmen y, en un borde, que no dependa
     * de la inclinación supuesta. Con pocas vistas las tablas de un piso se confunden entre sí y se echaría a perder un punto bien puesto.
     */
    static final class Juez {
        boolean borde; // el punto se fijó en un borde: unas ventanas ven el objeto y otras el fondo, y hay más formas de confundirse
        private Ajuste previo;
        private int van;

        /** Devuelve la posición corregida, o null si todavía no toca mover el punto. */
        Ajuste oir(double[] partida, double margen, Vista ref, List<Vista> vistas, Ajuste a) {
            double lejos = Geo.dist(ref.o, partida), d = Geo.dist(partida, a.p), s = 1.5 * a.sigma, vp = margen * margen, va = s * s;
            if (previo != null && Geo.dist(previo.p, a.p) < 1e-9) return null; // las mismas imágenes: no es otra prueba
            van = previo != null && Geo.dist(previo.p, a.p) < Math.max(0.02 * lejos, 3 * Math.hypot(previo.sigma, a.sigma)) ? van + 1 : 1;
            previo = a;
            Ajuste r = new Ajuste();
            r.parecido = a.parecido;
            r.base = a.base;
            if (d * d > 9 * (vp + va)) {
                int l = lugares(ref, vistas, a.p), falta = d > 0.2 * lejos ? 3 : 2;
                if (!a.firme && (borde || falta == 3) || a.base < 0.07 || l < 3 || van < falta && l < 3 + falta) return null;
                r.p = a.p;
                r.sigma = s;
            } else {
                r.p = Geo.suma(Geo.por(partida, va / (vp + va)), Geo.por(a.p, vp / (vp + va)));
                r.sigma = Math.sqrt(vp * va / (vp + va));
            }
            return r;
        }
    }

    /** Desde cuántos lugares distintos, sin contar el de ref, se ve el punto. */
    static int lugares(Vista ref, List<Vista> vistas, double[] p) {
        List<Vista> l = new ArrayList<>();
        l.add(ref);
        for (Vista v : vistas) {
            boolean otro = v != ref && v.ve(p, ORILLA);
            for (Vista x : l) otro = otro && base(x, v, p) >= 0.02;
            if (otro) l.add(v);
        }
        return l.size() - 1;
    }

    private static Ajuste buscar(Vista ref, List<Vista> otras, double[] c, double[] d0, double[] n, float[] modelo, double qa, double qb, double tramo) {
        int H = Math.max(24, Math.min(260, (int) Math.ceil(tramo * 1.5))), W = VENTANAS.length, nv = otras.size();
        double paso = (qb - qa) / (H - 1), nd = Geo.punto(n, d0);
        // punto de la superficie para cada píxel: o + D / q
        double[][] D = new double[LADO * LADO][];
        for (int j = -M; j <= M; j++) for (int i = -M; i <= M; i++) {
            double[] d = ref.rayo(c[0] + i, c[1] + j);
            double g = nd / Geo.punto(n, d);
            D[(j + M) * LADO + i + M] = Geo.por(d, g > 0.6 && g < 1.7 ? g : 1);
        }
        float[][][] nota = new float[nv][W][H]; // parecido de cada imagen; NaN si no dice nada
        double[] giroPx = new double[nv];        // píxeles que se corre el punto en esa imagen por unidad de q
        int iv = 0;
        float[] m = new float[LADO * LADO];
        double[] b = new double[3 * LADO * LADO];
        for (Vista v : otras) {
            for (float[] x : nota[iv]) java.util.Arrays.fill(x, Float.NaN);
            double[] t = Geo.resta(ref.o, v.o);
            double tx = Geo.punto(t, v.der), ty = Geo.punto(t, v.aba), tz = Geo.punto(t, v.ade);
            for (int k = 0; k < D.length; k++) { b[3 * k] = Geo.punto(D[k], v.der); b[3 * k + 1] = Geo.punto(D[k], v.aba); b[3 * k + 2] = Geo.punto(D[k], v.ade); }
            for (int h = 0; h < H; h++) {
                double q = qa + h * paso;
                boolean entra = true;
                for (int k = 0; k < D.length && entra; k++) {
                    double z = tz * q + b[3 * k + 2], x = v.fx * (tx * q + b[3 * k]) / z + v.cx, y = v.fy * (ty * q + b[3 * k + 1]) / z + v.cy;
                    if (!(z > 0 && x >= 0 && y >= 0 && x < v.w - 1 && y < v.h - 1)) entra = false; else m[k] = v.gris(x, y);
                }
                if (!entra) continue;
                for (int w = 0; w < W; w++) {
                    nota[iv][w][h] = (float) parecido(modelo, m, VENTANAS[w][0], VENTANAS[w][1]);
                }
            }
            double[] x = v.proyectar(Geo.suma(ref.o, Geo.por(d0, 1 / qb))), y = v.proyectar(Geo.suma(ref.o, Geo.por(d0, 1 / qa)));
            giroPx[iv++] = Math.hypot(x[0] - y[0], x[1] - y[1]) / (qb - qa);
        }
        List<double[]> picos = new ArrayList<>(); // {q, sigma, nota}
        double tope = 0, px = tramo / (qb - qa); // píxeles de desplazamiento por unidad de q
        for (int w = 0; w < W; w++) {
            boolean[] fuera = new boolean[nv];
            double[] s = promedio(nota, w, fuera);
            int k = mayor(s);
            // una imagen cuya posición quedó mal registrada empuja hacia otro lado: se aparta y se vuelve a promediar
            int quedan = 0;
            for (int v = 0; v < nv; v++) {
                float[] x = nota[v][w];
                int radio = (int) Math.ceil(12 / (giroPx[v] * paso)), kv = -1;
                for (int h = Math.max(0, k - radio); h <= Math.min(H - 1, k + radio); h++) if (!Float.isNaN(x[h]) && (kv < 0 || x[h] > x[kv])) kv = h;
                fuera[v] = kv < 0 || x[kv] < 0.5 || Math.abs(kv - k) * paso * giroPx[v] > 5;
                if (!fuera[v]) quedan++;
            }
            if (quedan * 2 <= nv) continue; // no hay acuerdo
            if (quedan < nv) { s = promedio(nota, w, fuera); k = mayor(s); }
            if (s[k] < 0.72 || k < 2 || k > H - 3) continue; // no se parece a nada, o el mejor quedó en el extremo de lo que se probó
            int i = k, j = k;
            while (i > 0 && s[i] > s[k] - 0.1) i--;
            while (j < H - 1 && s[j] > s[k] - 0.1) j++;
            double ancho = (j - i) * paso / 2;
            if (ancho * px > 5 || s[i] > s[k] - 0.1 || s[j] > s[k] - 0.1) continue; // un borde que corre en el sentido del movimiento no fija la distancia
            boolean doble = false;
            for (int h = 0; h < H; h++) if ((h < i - 2 || h > j + 2) && s[h] > s[k] - 0.06) doble = true; // dibujo repetido
            if (doble) continue;
            double e = s[k - 1] - 2 * s[k] + s[k + 1], q = qa + (k + (e < -1e-9 ? 0.5 * (s[k - 1] - s[k + 1]) / e : 0)) * paso;
            // lo que dice cada imagen por su cuenta: su promedio reparte mejor el error de posición, y su dispersión da el margen
            double pesos = 0, suma = 0, media = 0, n1 = 0;
            for (int v = 0; v < nv; v++) {
                if (fuera[v]) continue;
                float[] x = nota[v][w];
                int kv = k, radio = (int) Math.ceil(6 / (giroPx[v] * paso));
                for (int h = Math.max(0, k - radio); h <= Math.min(H - 1, k + radio); h++) if (x[h] > x[kv]) kv = h;
                double f = kv > 0 && kv < H - 1 ? x[kv - 1] - 2 * x[kv] + x[kv + 1] : 0;
                double qv = qa + (kv + (f < -1e-9 ? Math.max(-1, Math.min(1, 0.5 * (x[kv - 1] - x[kv + 1]) / f)) : 0)) * paso, g = giroPx[v] * giroPx[v];
                suma += g * qv * qv; media += g * qv; pesos += g; n1++;
            }
            media /= pesos;
            double dispersa = n1 > 1 ? Math.sqrt(Math.max(0, suma / pesos - media * media) / (n1 - 1)) : 1 / px;
            if (n1 > 2) q = media;
            picos.add(new double[]{q, Math.max(dispersa, Math.max(0.15 / px, 0.2 * ancho)), s[k]});
            tope = Math.max(tope, s[k]);
        }
        // en un borde, unas ventanas siguen al objeto y otras al fondo: vale el de adelante
        double q1 = 0;
        for (double[] x : picos) if (x[2] > tope - 0.17) q1 = Math.max(q1, x[0]);
        double sp = 0, sq = 0, sn = 0;
        int juntas = 0;
        for (double[] x : picos) if (x[2] > tope - 0.17 && (q1 - x[0]) * px < 1.5) { double peso = 1 / (x[1] * x[1]); sp += peso; sq += peso * x[0]; sn = Math.max(sn, x[2]); juntas++; }
        if (sp == 0) return null;
        Ajuste a = new Ajuste();
        double q = sq / sp;
        a.p = Geo.suma(ref.o, Geo.por(d0, 1 / q));
        a.sigma = Math.sqrt(1 / sp) / q / q * Geo.largo(d0);
        a.parecido = sn;
        a.firme = juntas > 1 && juntas == picos.size();
        return a;
    }

    private static double[] promedio(float[][][] nota, int w, boolean[] fuera) {
        int H = nota[0][w].length, n = 0;
        for (boolean f : fuera) if (!f) n++;
        double[] s = new double[H];
        for (int h = 0; h < H; h++) {
            double t = 0;
            int c = 0;
            for (int v = 0; v < nota.length; v++) if (!fuera[v] && !Float.isNaN(nota[v][w][h])) { t += nota[v][w][h]; c++; }
            s[h] = c * 2 > n ? t / c : -1;
        }
        return s;
    }
    private static int mayor(double[] s) { int k = 0; for (int h = 1; h < s.length; h++) if (s[h] > s[k]) k = h; return k; }

    /** Correlación entre las dos zonas en una ventana; NaN si la ventana es lisa y no dice nada. */
    private static double parecido(float[] a, float[] b, int du, int dv) {
        double sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
        int n = (2 * V + 1) * (2 * V + 1);
        for (int j = M + dv - V; j <= M + dv + V; j++) for (int i = M + du - V, k = j * LADO + i; i <= M + du + V; i++, k++) {
            double x = a[k], y = b[k];
            sa += x; sb += y; aa += x * x; bb += y * y; ab += x * y;
        }
        double va = aa - sa * sa / n, vb = bb - sb * sb / n;
        if (va < n * 9) return Double.NaN;
        return vb < n * 1.5 ? 0 : (ab - sa * sb / n) / Math.sqrt(va * vb);
    }
}
