package pe.jc.regla;

/**
 * Busca la esquina o el borde más claro cerca de la mira, en un recorte cuadrado de la imagen de la cámara.
 *
 * Usa el operador de Förstner: el punto al que apuntan las tangentes de todos los bordes vecinos. Cuando esas tangentes
 * no coinciden (alfombra, pasto, veta de madera) el ajuste queda disperso y se descarta, así el imán no se pega a la textura.
 */
final class Iman {
    static final int N = 128;
    private static final int R = 9;                 // radio del vecindario que define una esquina
    private static final double CONTRASTE = 4.5;    // salto mínimo de gris por píxel
    private static final double DISPERSION = 2.1;   // en píxeles; una textura sin rumbo da cerca de R / 2

    static final class Hallazgo {
        final double x, y;          // desde el centro del recorte, en píxeles del recorte, y hacia arriba
        final boolean esquina;
        final double dx, dy;        // dirección del borde
        Hallazgo(double x, double y, boolean esquina, double dx, double dy) { this.x = x; this.y = y; this.esquina = esquina; this.dx = dx; this.dy = dy; }
    }

    private final float[] g = new float[N * N], s = new float[N * N], gx = new float[N * N], gy = new float[N * N], menor = new float[N * N];
    private double grano;                            // energía de gradiente habitual del recorte: ruido o textura
    private final int[] barras = new int[2048];
    private final double[][] suma = new double[3][(N + 1) * (N + 1)];

    /** gris: N×N valores de 0 a 255, fila 0 abajo. radio: hasta dónde busca. (px, py): hallazgo anterior respecto al centro, o NaN. */
    Hallazgo buscar(float[] gris, double radio, double px, double py) {
        suavizar(gris);
        double[] sxx = suma[0], sxy = suma[1], syy = suma[2];
        for (int y = 1; y < N - 1; y++) for (int x = 1; x < N - 1; x++) {
            int i = y * N + x;
            gx[i] = (s[i + 1] - s[i - 1]) / 2;
            gy[i] = (s[i + N] - s[i - N]) / 2;
        }
        medirGrano();
        int A = N + 1;
        for (int y = 0; y < N; y++) {
            double a = 0, b = 0, c = 0;
            for (int x = 0; x < N; x++) {
                int i = y * N + x, j = (y + 1) * A + x + 1;
                a += gx[i] * gx[i]; b += gx[i] * gy[i]; c += gy[i] * gy[i];
                sxx[j] = sxx[j - A] + a; sxy[j] = sxy[j - A] + b; syy[j] = syy[j - A] + c;
            }
        }
        double c0 = (N - 1) / 2.0;
        boolean habia = !Double.isNaN(px);
        int desde = Math.max(R + 2, (int) (c0 - radio - 3)), hasta = Math.min(N - R - 3, (int) (c0 + radio + 3));
        int r = 4;
        for (int y = desde - 1; y <= hasta + 1; y++) for (int x = desde - 1; x <= hasta + 1; x++) {
            double xx = caja(sxx, x, y, r), xy = caja(sxy, x, y, r), yy = caja(syy, x, y, r);
            menor[y * N + x] = (float) ((xx + yy) / 2 - Math.sqrt((xx - yy) * (xx - yy) / 4 + xy * xy));
        }
        Hallazgo mejor = null;
        double nota = 0;
        for (int y = desde; y <= hasta; y++) for (int x = desde; x <= hasta; x++) {
            int i = y * N + x;
            float m = menor[i];
            if (m < CONTRASTE * CONTRASTE * 3 + 220 * grano || m < menor[i - 1] || m <= menor[i + 1] || m < menor[i - N] || m <= menor[i + N]) continue;
            double[] q = afinar(x, y);
            if (q == null) continue;
            double ex = q[0] - c0, ey = q[1] - c0, lejos = Math.hypot(ex, ey);
            boolean mismo = habia && Math.hypot(ex - px, ey - py) < 3;
            if (lejos > radio * (mismo ? 1.25 : 1)) continue;
            // cuanto más cerca de la mira y más nítida, mejor; la esquina ya tomada se conserva para que no salte
            double v = Math.min(3, q[2] / 12) * (1 - 0.7 * lejos / (radio * 1.25)) / (0.5 + q[3]) * (mismo ? 1.8 : 1);
            if (v > nota) { nota = v; mejor = new Hallazgo(ex, ey, true, 0, 0); }
        }
        return mejor != null ? mejor : borde(c0, radio * 0.7);
    }

    /** Mediana de la energía de gradiente, por histograma en escala logarítmica. */
    private void medirGrano() {
        java.util.Arrays.fill(barras, 0);
        int total = 0;
        for (int y = 1; y < N - 1; y += 2) for (int x = 1; x < N - 1; x += 2) {
            barras[(int) Math.min(2047, 128 * Math.log1p(8 * sq(y * N + x)))]++;
            total++;
        }
        int k = 0;
        for (int q = 0; k < 2047 && (q += barras[k]) < total / 2; ) k++;
        grano = Math.expm1((k + 0.5) / 128) / 8;
    }

    private void suavizar(float[] e) {
        for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
            int i = y * N + x, a = x > 0 ? i - 1 : i, b = x < N - 1 ? i + 1 : i;
            g[i] = (e[a] + 2 * e[i] + e[b]) / 4;
        }
        for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
            int i = y * N + x, a = y > 0 ? i - N : i, b = y < N - 1 ? i + N : i;
            s[i] = (g[a] + 2 * g[i] + g[b]) / 4;
        }
    }

    private static double caja(double[] t, int x, int y, int r) {
        int A = N + 1;
        return t[(y + r + 1) * A + x + r + 1] - t[(y - r) * A + x + r + 1] - t[(y + r + 1) * A + x - r] + t[(y - r) * A + x - r];
    }

    /** Lleva un candidato al cruce de sus bordes. Devuelve {x, y, contraste, dispersión} o null. */
    private double[] afinar(double x, double y) {
        double x0 = x, y0 = y;
        for (int vuelta = 0; vuelta < 6; vuelta++) {
            double a = 0, b = 0, c = 0, u = 0, v = 0;
            int cx = (int) Math.round(x), cy = (int) Math.round(y);
            if (fuera(cx, cy)) return null;
            double corte = corte(cx, cy);
            for (int j = cy - R; j <= cy + R; j++) for (int i = cx - R; i <= cx + R; i++) {
                double d = ((i - x) * (i - x) + (j - y) * (j - y)) / (R * R);
                if (d >= 1) continue;
                double w = 1 - d, p = gx[j * N + i], q = gy[j * N + i];
                if (p * p + q * q < corte) continue;
                a += w * p * p; b += w * p * q; c += w * q * q;
                double k = p * i + q * j;
                u += w * p * k; v += w * q * k;
            }
            double det = a * c - b * b, tr = a + c;
            if (tr < 1e-6 || 4 * det / (tr * tr) < 0.16) return null; // los bordes van casi en la misma dirección: no es esquina
            double nx = (c * u - b * v) / det, ny = (a * v - b * u) / det, paso = Math.hypot(nx - x, ny - y);
            if (Math.hypot(nx - x0, ny - y0) > 5) return null;
            x = nx; y = ny;
            if (paso < 0.03) break;
        }
        return calidad(x, y);
    }

    /** Cuánto se separan las tangentes de los bordes vecinos del punto (x, y). En un borde recto solo cuenta a través de él. */
    private double[] calidad(double x, double y) {
        int cx = (int) Math.round(x), cy = (int) Math.round(y);
        if (fuera(cx, cy)) return null;
        double e = 0, t = 0, fuerte = 0, n = 0, corte = corte(cx, cy);
        for (int j = cy - R; j <= cy + R; j++) for (int i = cx - R; i <= cx + R; i++) {
            if ((i - x) * (i - x) + (j - y) * (j - y) > R * R) continue;
            double p = gx[j * N + i], q = gy[j * N + i], m = p * p + q * q, k = p * (i - x) + q * (j - y);
            if (m < corte) continue;
            e += k * k; t += m;
            fuerte += Math.sqrt(m); n++;
        }
        // un borde que cruza el vecindario aporta al menos un diámetro de píxeles con contraste
        if (n < 2 * R) return null;
        double disp = Math.sqrt(e / t);
        return disp > DISPERSION ? null : new double[]{x, y, fuerte / n, disp};
    }

    /** Punto del borde más cercano a la mira. */
    private Hallazgo borde(double c0, double radio) {
        double mejor = Double.MAX_VALUE;
        int mx = -1, my = -1, k = (int) Math.ceil(radio);
        int c = (int) Math.round(c0);
        for (int y = c - k; y <= c + k; y++) for (int x = c - k; x <= c + k; x++) {
            int i = y * N + x;
            double m = gx[i] * gx[i] + gy[i] * gy[i], d = (x - c0) * (x - c0) + (y - c0) * (y - c0);
            if (m < CONTRASTE * CONTRASTE + 10 * grano || d > radio * radio || d > mejor) continue;
            // cresta: más fuerte que sus vecinos a través del borde
            int sx = Math.abs(gx[i]) >= Math.abs(gy[i]) ? 1 : 0, paso = sx == 1 ? 1 : N;
            if (sq(i - paso) > m || sq(i + paso) > m) continue;
            mejor = d; mx = x; my = y;
        }
        if (mx < 0) return null;
        double x = mx, y = my, nx = 0, ny = 0;
        for (int vuelta = 0; vuelta < 4; vuelta++) {
            double a = 0, b = 0, d = 0;
            int cx = (int) Math.round(x), cy = (int) Math.round(y);
            if (fuera(cx, cy)) return null;
            double corte = corte(cx, cy);
            for (int j = cy - R; j <= cy + R; j++) for (int i = cx - R; i <= cx + R; i++) {
                if ((i - x) * (i - x) + (j - y) * (j - y) > R * R) continue;
                double p = gx[j * N + i], q = gy[j * N + i];
                if (p * p + q * q < corte) continue;
                a += p * p; b += p * q; d += q * q;
            }
            double giro = 0.5 * Math.atan2(2 * b, a - d);
            nx = Math.cos(giro); ny = Math.sin(giro);
            if (4 * (a * d - b * b) / ((a + d) * (a + d)) > 0.12) return null; // bordes en varias direcciones: textura
            double num = 0, den = 0;
            for (int j = cy - R; j <= cy + R; j++) for (int i = cx - R; i <= cx + R; i++) {
                if ((i - x) * (i - x) + (j - y) * (j - y) > R * R) continue;
                if (sq(j * N + i) < corte) continue;
                double w = gx[j * N + i] * nx + gy[j * N + i] * ny;
                w *= w;
                num += w * ((i - c0) * nx + (j - c0) * ny); den += w;
            }
            double o = num / den;
            x = c0 + nx * o; y = c0 + ny * o; // pie de la perpendicular desde la mira
        }
        if (calidad(x, y) == null || Math.hypot(x - c0, y - c0) > radio) return null;
        return new Hallazgo(x - c0, y - c0, false, -ny, nx);
    }
    private static boolean fuera(int cx, int cy) { return cx < R + 1 || cy < R + 1 || cx > N - R - 2 || cy > N - R - 2; }

    /** Los gradientes flojos del vecindario son ruido o textura suave: no opinan. */
    private double corte(int cx, int cy) {
        double m = 0;
        for (int j = cy - R; j <= cy + R; j++) for (int i = cx - R; i <= cx + R; i++) m = Math.max(m, sq(j * N + i));
        return Math.max(CONTRASTE * CONTRASTE * 0.3 + 3 * grano, m * 0.06);
    }
    private double sq(int i) { return gx[i] * gx[i] + gy[i] * gy[i]; }
}
