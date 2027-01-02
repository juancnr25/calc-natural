package pe.jc.regla;

import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Cuartos sintéticos con texturas, vistos por una cámara como la del visor, con ruido en la imagen y en la posición, como la del celular. */
public class RastroTest {
    static final int W = 640, H = 840;
    static final double F = 800;

    /** x0, x1, y0, y1, z0, z1 de cada caja; el piso está en y = 0. */
    interface Escena { double[][] cajas(); double tono(double[] p, int cara); }

    private static double azar2(long x, long y, long s) { long h = x * 374761393L + y * 668265263L + s * 2147483647L; h = (h ^ (h >>> 13)) * 1274126177L; return ((h ^ (h >>> 16)) & 0xFFFF) / 65535.0; }
    /** Ruido suave de una escala dada, en metros. */
    static double textura(double a, double b, double escala, long s) {
        a /= escala; b /= escala;
        long i = (long) Math.floor(a), j = (long) Math.floor(b);
        double u = a - i, v = b - j;
        u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        return (1 - v) * ((1 - u) * azar2(i, j, s) + u * azar2(i + 1, j, s)) + v * ((1 - u) * azar2(i, j + 1, s) + u * azar2(i + 1, j + 1, s));
    }
    /** Madera: tablas de 9 cm con vetas, parecida a la del piso de la captura. */
    static double madera(double x, double z) {
        long t = (long) Math.floor(x / 0.09);
        double junta = Math.abs(x / 0.09 - t - 0.5) > 0.48 ? -45 : 0;
        return 115 + 30 * azar2(t, 3, 1) + 22 * textura(x, z * 0.15, 0.006, t) + 12 * textura(x, z, 0.05, 9) + junta;
    }

    /** Frigobar casi blanco y liso sobre piso de madera: solo el borde y unas marcas tenues dan de dónde agarrarse. */
    static final Escena FRIGOBAR = new Escena() {
        @Override public double[][] cajas() { return new double[][]{{0, 0.46, 0, 0.72, -0.46, 0}}; }
        @Override public double tono(double[] p, int cara) { return cara < 0 ? madera(p[0], p[2]) : (cara == 1 ? 205 : cara == 2 ? 180 : 165) + 5 * textura(p[0] + p[1], p[2] + p[1], 0.02, 4); }
    };
    static final Escena CAJA = new Escena() {
        @Override public double[][] cajas() { return new double[][]{{0, 0.4, 0, 0.08, -0.3, 0}}; }
        @Override public double tono(double[] p, int cara) { return cara < 0 ? madera(p[0], p[2]) : (cara == 1 ? 190 : 150) + 14 * textura(p[0] + p[1], p[2] + p[1], 0.01, 5); }
    };
    /** Piso con alfombra de borde recto. */
    static final Escena ALFOMBRA = new Escena() {
        @Override public double[][] cajas() { return new double[0][]; }
        @Override public double tono(double[] p, int cara) { return p[0] > 0 && p[2] > -0.6 && p[2] < 0 ? 62 + 30 * textura(p[0], p[2], 0.012, 7) : madera(p[0], p[2]); }
    };

    static Rastro.Vista foto(Escena e, double[] o, double[] hacia, double giro, double[] centro, Random azar, double errorPos, double errorGiro) {
        double[] ade = Geo.unidad(Geo.resta(hacia, o)), d = Geo.unidad(Geo.cruz(ade, Geo.v(0, 1, 0))), a = Geo.cruz(ade, d);
        // la mano nunca queda derecha
        double c = Math.cos(giro), s = Math.sin(giro);
        double[] der = Geo.suma(Geo.por(d, c), Geo.por(a, s)), aba = Geo.suma(Geo.por(d, -s), Geo.por(a, c));
        byte[] y = new byte[W * H];
        Rastro.Vista v = new Rastro.Vista(y, W, H, F, F, W / 2.0, H / 2.0).en(o, der, aba, ade);
        double[] q = v.proyectar(centro);
        double[][] cajas = e.cajas();
        double luz = 0.92 + 0.16 * azar.nextDouble();
        for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
            if (q == null || Math.abs(i - q[0]) > 200 || Math.abs(j - q[1]) > 200) continue; // lo demás no se mira
            double t = 0;
            for (int k = 0; k < 4; k++) t += color(e, cajas, o, v.rayo(i + (k % 2) * 0.5 - 0.25, j + (k / 2) * 0.5 - 0.25));
            y[j * W + i] = (byte) Math.max(0, Math.min(255, Math.round(t / 4 * luz + 2.5 * azar.nextGaussian())));
        }
        // la posición que informa el rastreo se aparta un poco de la verdadera
        double[] e1 = Geo.v(errorPos * azar.nextGaussian(), errorPos * azar.nextGaussian(), errorPos * azar.nextGaussian()), g = Geo.v(errorGiro * azar.nextGaussian(), errorGiro * azar.nextGaussian(), errorGiro * azar.nextGaussian());
        return v.en(Geo.suma(o, e1), gira(der, g), gira(aba, g), gira(ade, g));
    }
    private static double[] gira(double[] v, double[] g) { return Geo.unidad(Geo.suma(v, Geo.cruz(g, v))); }
    private static double color(Escena e, double[][] cajas, double[] o, double[] r) {
        double s = r[1] < -1e-6 ? -o[1] / r[1] : 1e9;
        int cara = -1;
        for (double[] c : cajas) {
            double a = 0, b = 1e9;
            int k0 = 0;
            for (int k = 0; k < 3; k++) {
                double t0 = (c[2 * k] - o[k]) / r[k], t1 = (c[2 * k + 1] - o[k]) / r[k];
                if (Math.min(t0, t1) > a) { a = Math.min(t0, t1); k0 = k; }
                b = Math.min(b, Math.max(t0, t1));
            }
            if (a < b && a > 0 && a < s) { s = a; cara = k0; }
        }
        return s > 1e8 ? 200 : e.tono(Geo.suma(o, Geo.por(r, s)), cara);
    }

    static int malas = 0;
    /** Fija el punto con la distancia equivocada y camina hacia un lado. Devuelve {error antes, error después o NaN si no decidió}. */
    static double[] ensayo(Escena e, double[] punto, double[] n, double falla, double lejos, double camino, Random azar) {
        double ang = (azar.nextDouble() - 0.5) * 0.9, inc = Math.toRadians(35 + 20 * azar.nextDouble()), giro = 0.15 * azar.nextGaussian();
        double[] o = Geo.v(punto[0] + lejos * Math.cos(inc) * Math.sin(ang), punto[1] + lejos * Math.sin(inc), punto[2] + lejos * Math.cos(inc) * Math.cos(ang));
        Rastro.Vista ref = foto(e, o, punto, giro, punto, azar, 0, 0);
        double[] malo = Geo.suma(o, Geo.por(Geo.resta(punto, o), 1 + falla));
        List<Rastro.Vista> vs = new ArrayList<>();
        for (int i = 1; i <= 6; i++) {
            double x = camino * i / 6;
            double[] oi = Geo.suma(o, Geo.v(x, 0.1 * camino * azar.nextGaussian(), 0.1 * camino * azar.nextGaussian())), mira = Geo.suma(punto, Geo.v(x * 0.8, 0, 0));
            boolean mala = malas > 0 && i % 6 == malas; // una de cada seis con la posición mal registrada
            vs.add(foto(e, oi, mira, giro + 0.05 * azar.nextGaussian(), punto, azar, mala ? 0.02 : 0.002, mala ? 0.01 : 0.001));
        }
        Rastro.Ajuste a = Rastro.ajustar(ref, vs, malo, n, 0.3, 0.35);
        return new double[]{Geo.dist(malo, punto), a == null ? Double.NaN : Geo.dist(a.p, punto), a == null ? 0 : a.sigma};
    }

    private static void tanda(String nombre, Escena e, double[][] puntos, double[] n, double lejos, double camino, double tolera, double minimo) {
        Random azar = new Random(nombre.hashCode());
        int N = 60, si = 0, mal = 0;
        double antes = 0, despues = 0;
        for (int i = 0; i < N; i++) {
            double[] r = ensayo(e, puntos[i % puntos.length], n, (azar.nextBoolean() ? 1 : -1) * (0.04 + 0.1 * azar.nextDouble()), lejos, camino, azar);
            antes += r[0] / N;
            if (Double.isNaN(r[1])) continue;
            si++;
            despues += r[1];
            if (r[1] > tolera) mal++;
        }
        System.out.printf("%s a %.1f m, %.0f cm de camino: antes %.1f cm; corrige %d de %d, queda en %.1f mm; peores de %.0f mm: %d%n", nombre, lejos, camino * 100, antes * 100, si, N, despues / Math.max(1, si) * 1000, tolera * 1000, mal);
        assertTrue(nombre + " corrige " + si, si >= minimo * N);
        assertTrue(nombre + " mal " + mal, mal <= Math.max(1, N / 30));
    }
    static final double[] ARRIBA = {0, 1, 0};

    @Test public void bordeDelFrigobar() { tanda("borde del frigobar", FRIGOBAR, new double[][]{{0, 0.72, -0.1}, {0, 0.72, -0.2}, {0.46, 0.72, -0.15}}, ARRIBA, 0.9, 0.3, 0.02, 0.6); }
    @Test public void esquinaDelFrigobar() { tanda("esquina del frigobar", FRIGOBAR, new double[][]{{0, 0.72, 0}, {0.46, 0.72, 0}}, ARRIBA, 0.9, 0.3, 0.02, 0.6); }
    @Test public void pisoDeMadera() { tanda("piso", ALFOMBRA, new double[][]{{-0.3, 0, 0.1}, {-0.21, 0, -0.33}, {-0.5, 0, -0.2}}, ARRIBA, 1.6, 0.4, 0.025, 0.4); }
    @Test public void esquinaDeAlfombra() { tanda("alfombra", ALFOMBRA, new double[][]{{0, 0, 0}, {0, 0, -0.6}}, ARRIBA, 1.6, 0.4, 0.025, 0.6); }
    @Test public void apartaLaImagenMalUbicada() {
        malas = 3;
        try { tanda("alfombra con una imagen mala", ALFOMBRA, new double[][]{{0, 0, 0}, {0, 0, -0.6}}, ARRIBA, 1.6, 0.4, 0.03, 0.6); } finally { malas = 0; }
    }
    /** Sigue un punto como lo hace la app: un cálculo por cada imagen que llega. Devuelve a cuánto queda de su lugar. */
    private static double seguir(Escena e, double[] punto, double falla, double lejos, double[] camino, double margen, double menos, Random azar) {
        double ang = (azar.nextDouble() - 0.5) * 0.9, inc = Math.toRadians(35 + 20 * azar.nextDouble()), lado = azar.nextBoolean() ? 1 : -1;
        double[] o = Geo.v(punto[0] + lejos * Math.cos(inc) * Math.sin(ang), punto[1] + lejos * Math.sin(inc), punto[2] + lejos * Math.cos(inc) * Math.cos(ang));
        Rastro.Vista ref = foto(e, o, punto, 0, punto, azar, 0, 0);
        double[] ini = Geo.suma(o, Geo.por(Geo.resta(punto, o), 1 + falla)), va = ini;
        Rastro.Juez juez = new Rastro.Juez();
        juez.borde = punto[1] > 0;
        List<Rastro.Vista> vs = new ArrayList<>();
        for (double c : camino) {
            double x = c * lado;
            vs.add(foto(e, Geo.suma(o, Geo.v(x, 0.03 * azar.nextGaussian(), 0.03 * azar.nextGaussian())), Geo.suma(punto, Geo.v(x * 0.8, 0, 0)), 0, punto, azar, 0.002, 0.001));
            Rastro.Ajuste a = Rastro.ajustar(ref, vs, ini, ARRIBA, menos, 0.35), r = a == null ? null : juez.oir(ini, margen, ref, vs, a);
            if (r != null) va = r.p;
        }
        return Geo.dist(va, punto);
    }
    private static final double[] PASEO = {0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4}, SALTO = {0.3, 0.32};
    private static final double[][] EN_EL_PISO = {{-0.6, 0, 0.3}, {0.9, 0, 0.2}, {-0.4, 0, 0.5}}, EN_EL_BORDE = {{0, 0.72, 0}, {0.46, 0.72, 0}, {0, 0.72, -0.1}, {0.46, 0.72, -0.15}};

    /** Un punto bien puesto se queda en su sitio, aunque las tablas del piso se parezcan y la cámara salte de un lugar a otro. */
    @Test public void noEchaAPerderUnPuntoBueno() {
        for (double[] camino : new double[][]{PASEO, SALTO}) {
            Random azar = new Random(31);
            int N = 60, mal = 0;
            double peor = 0;
            for (int i = 0; i < 2 * N; i++) {
                double falla = 0.005 * azar.nextGaussian();
                double d = i < N ? seguir(FRIGOBAR, EN_EL_PISO[i % 3], falla, 1.5, camino, 0.019, 0.3, azar) : seguir(FRIGOBAR, EN_EL_BORDE[i % 4], falla, 0.9, camino, 0.013, 0.6, azar);
                peor = Math.max(peor, d);
                if (d > 0.03) mal++;
            }
            System.out.printf("puntos buenos, %s: se corren más de 3 cm %d de %d, peor %.0f mm%n", camino == PASEO ? "caminando" : "de un salto", mal, 2 * N, peor * 1000);
            assertTrue("mal " + mal + ", peor " + peor, mal <= 1 && peor < 0.06);
        }
    }
    /** El punto del borde que quedó 8 % más lejos vuelve a su sitio a medida que la persona camina. */
    @Test public void corrigeCaminando() {
        Random azar = new Random(32);
        int N = 60, bien = 0;
        for (int i = 0; i < N; i++) if (seguir(FRIGOBAR, EN_EL_BORDE[i % 4], 0.08, 0.9, PASEO, 0.049, 0.6, azar) < 0.03) bien++;
        System.out.printf("borde 7 cm más atrás, caminando: quedan a menos de 3 cm %d de %d%n", bien, N);
        assertTrue("bien " + bien, bien >= 0.8 * N);
    }

    /** La mira estaba en el borde de la tapa y el punto cayó en el piso de atrás: vuelve a la tapa. */
    @Test public void rescataElPuntoQueCayoAlPiso() {
        Random azar = new Random(5);
        double[][] puntos = {{0, 0.72, 0}, {0.46, 0.72, 0}, {0, 0.72, -0.1}, {0.46, 0.72, -0.15}};
        int N = 40, si = 0, mal = 0;
        for (int i = 0; i < N; i++) {
            double[] p = puntos[i % 4];
            double ang = (azar.nextDouble() - 0.5) * 0.9, inc = Math.toRadians(35 + 20 * azar.nextDouble());
            double[] o = Geo.v(p[0] + 0.9 * Math.cos(inc) * Math.sin(ang), p[1] + 0.9 * Math.sin(inc), p[2] + 0.9 * Math.cos(inc) * Math.cos(ang));
            Rastro.Vista ref = foto(FRIGOBAR, o, p, 0, p, azar, 0, 0);
            double[] enElPiso = Geo.cortePlano(new Geo.Rayo(o, Geo.resta(p, o)), Geo.v(0, 0, 0), ARRIBA, 0.01, 30);
            List<Rastro.Vista> vs = new ArrayList<>();
            for (int k = 1; k <= 7; k++) {
                double x = 0.3 * k / 7 * (i % 2 == 0 ? 1 : -1);
                vs.add(foto(FRIGOBAR, Geo.suma(o, Geo.v(x, 0.03 * azar.nextGaussian(), 0.03 * azar.nextGaussian())), Geo.suma(p, Geo.v(x * 0.8, 0, 0)), 0, p, azar, 0.002, 0.001));
            }
            Rastro.Ajuste a = Rastro.ajustar(ref, vs, enElPiso, ARRIBA, 0.6, 0.35);
            if (a == null) continue;
            si++;
            if (Geo.dist(a.p, p) > 0.03) mal++;
        }
        System.out.printf("punto en el piso de atrás: rescata %d de %d, mal %d%n", si, N, mal);
        assertTrue("rescata " + si + ", mal " + mal, si >= 0.8 * N && mal <= 1);
    }
    /** Una caja de 8 cm: el piso de atrás queda a una distancia parecida y no debe ganarle al borde. */
    @Test public void bordeDeCajaBaja() { tanda("caja baja", CAJA, new double[][]{{0, 0.08, -0.1}, {0.4, 0.08, -0.2}, {0, 0.08, 0}}, ARRIBA, 1.2, 0.35, 0.025, 0.6); }
    @Test public void deLejos() { tanda("alfombra", ALFOMBRA, new double[][]{{0, 0, 0}, {0, 0, -0.6}}, ARRIBA, 3.5, 0.6, 0.06, 0.5); }

    /** Sin moverse no hay con qué comparar: no toca el punto. */
    @Test public void quietoNoDecide() {
        Random azar = new Random(2);
        for (int i = 0; i < 20; i++) assertTrue(Double.isNaN(ensayo(ALFOMBRA, Geo.v(0, 0, 0), ARRIBA, 0.1, 1.5, 0.02, azar)[1]));
    }
    /** Una pared lisa no da de dónde agarrarse: mejor no mover el punto que moverlo mal. */
    @Test public void superficieLisaNoDecide() {
        Escena lisa = new Escena() {
            @Override public double[][] cajas() { return new double[0][]; }
            @Override public double tono(double[] p, int cara) { return 190 + 4 * textura(p[0], p[2], 0.3, 1); }
        };
        Random azar = new Random(3);
        int toca = 0;
        for (int i = 0; i < 40; i++) if (!Double.isNaN(ensayo(lisa, Geo.v(0, 0, 0), ARRIBA, 0.1, 1.2, 0.3, azar)[1])) toca++;
        assertTrue("toca " + toca, toca <= 1);
    }
}
