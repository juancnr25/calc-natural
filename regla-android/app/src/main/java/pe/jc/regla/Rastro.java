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
        Ajuste mejor = null;
        for (double[] plano : new double[][]{n, ref.ade}) { // la superficie detectada y, por si esa inclinación no es la buena, una de frente
            Ajuste a = buscar(ref, otras, c, d0, plano, modelo, qa, qb, tramo);
            if (a != null && (mejor == null || a.parecido > mejor.parecido + 0.02)) mejor = a;
        }
        if (mejor != null) {
            mejor.base = base;
            // el rastreo ubica cada imagen con unos 2 mm y 1 milésima de radián de error: con poca separación pesa mucho
            double d = Geo.dist(ref.o, mejor.p);
            mejor.sigma = Math.hypot(mejor.sigma, Math.hypot(0.002, 0.001 * d) / base / Math.sqrt(Math.min(4, otras.size())));
        }
        return mejor;
    }

    /**
     * Junta la posición de partida (con su margen) y la que dan las imágenes. Si se contradicen más de lo que ambos márgenes
     * permiten, la de partida tomó otra superficie y manda lo que se ve.
     */
    static Ajuste juntar(double[] partida, double margen, Ajuste a) {
        double d = Geo.dist(partida, a.p), vp = margen * margen, va = a.sigma * a.sigma;
        if (d * d > 9 * (vp + va)) return a;
        Ajuste r = new Ajuste();
        r.p = Geo.suma(Geo.por(partida, va / (vp + va)), Geo.por(a.p, vp / (vp + va)));
        r.sigma = Math.sqrt(vp * va / (vp + va));
        r.parecido = a.parecido;
        r.base = a.base;
        return r;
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
        double[][] nota = new double[W][H];
        int[][] cuenta = new int[W][H];
        float[] m = new float[LADO * LADO];
        double[] b = new double[3 * LADO * LADO];
        for (Vista v : otras) {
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
                    double r = parecido(modelo, m, VENTANAS[w][0], VENTANAS[w][1]);
                    if (!Double.isNaN(r)) { nota[w][h] += r; cuenta[w][h]++; }
                }
            }
        }
        List<double[]> picos = new ArrayList<>(); // {q, sigma, nota}
        double tope = 0, px = tramo / (qb - qa); // píxeles de desplazamiento por unidad de q
        for (int w = 0; w < W; w++) {
            double[] s = new double[H];
            for (int h = 0; h < H; h++) s[h] = cuenta[w][h] * 2 > nv ? nota[w][h] / cuenta[w][h] : -1;
            int k = 0;
            for (int h = 1; h < H; h++) if (s[h] > s[k]) k = h;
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
            picos.add(new double[]{q, Math.max(0.15 / px, 0.2 * ancho), s[k]});
            tope = Math.max(tope, s[k]);
        }
        // en un borde, unas ventanas siguen al objeto y otras al fondo: vale el de adelante
        double q1 = 0;
        for (double[] x : picos) if (x[2] > tope - 0.17) q1 = Math.max(q1, x[0]);
        double sp = 0, sq = 0, sn = 0;
        for (double[] x : picos) if (x[2] > tope - 0.17 && (q1 - x[0]) * px < 1.5) { double peso = 1 / (x[1] * x[1]); sp += peso; sq += peso * x[0]; sn = Math.max(sn, x[2]); }
        if (sp == 0) return null;
        Ajuste a = new Ajuste();
        double q = sq / sp;
        a.p = Geo.suma(ref.o, Geo.por(d0, 1 / q));
        a.sigma = Math.sqrt(1 / sp) / q / q * Geo.largo(d0);
        a.parecido = sn;
        return a;
    }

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
