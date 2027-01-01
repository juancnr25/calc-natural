package pe.jc.regla;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

/** Escenas sintéticas con piso y cajas, vistas por una cámara con mapa de profundidad borroso y ruidoso como el del celular. */
public class RelieveTest {
    static final double FOCAL = 490, ANCHO = 393, ALTO = 515; // dp

    static final class Camara {
        final double[] o, der, arr, ade;
        Camara(double[] o, double[] hacia) {
            this.o = o;
            ade = Geo.unidad(Geo.resta(hacia, o));
            der = Geo.unidad(Geo.cruz(ade, Geo.v(0, 1, 0)));
            arr = Geo.cruz(der, ade);
        }
        Geo.Rayo rayo(double u, double v) { return new Geo.Rayo(o, Geo.suma(ade, Geo.suma(Geo.por(der, u / FOCAL), Geo.por(arr, v / FOCAL)))); }
        double[] proyectar(double[] p) { double[] w = Geo.resta(p, o); double z = Geo.punto(w, ade); return new double[]{Geo.punto(w, der) / z * FOCAL, Geo.punto(w, arr) / z * FOCAL, z}; }
    }
    static double rampa = 0; // metros que baja el piso por cada metro hacia +x
    /** x0, x1, y0, y1, z0, z1 */
    static double choque(Geo.Rayo r, double[][] cajas) {
        double baja = r.d[1] + rampa * r.d[0], s = baja < -1e-6 ? -(r.o[1] + rampa * r.o[0]) / baja : 30;
        s = Math.min(s, 30);
        for (double[] c : cajas) {
            double a = 0, b = 1e9;
            for (int k = 0; k < 3; k++) {
                double t0 = (c[2 * k] - r.o[k]) / r.d[k], t1 = (c[2 * k + 1] - r.o[k]) / r.d[k];
                a = Math.max(a, Math.min(t0, t1));
                b = Math.min(b, Math.max(t0, t1));
            }
            if (a < b && a > 0) s = Math.min(s, a);
        }
        return s;
    }

    static final class Mapa {
        static final double CELDA = 4.2;
        static int borron = 1;
        final int w = (int) (ANCHO / CELDA), h = (int) (ALTO / CELDA);
        final double[] z = new double[w * h];
        Mapa(Camara c, double[][] cajas, Random azar, double sesgo) {
            double[] t = new double[w * h];
            double f1 = azar.nextDouble() * 6, f2 = azar.nextDouble() * 6;
            for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
                Geo.Rayo r = c.rayo((i + 0.5) * CELDA - ANCHO / 2, (j + 0.5) * CELDA - ALTO / 2);
                double v = choque(r, cajas) * Geo.punto(r.d, c.ade);
                t[j * w + i] = v * (1 + sesgo + 0.006 * Math.sin(i * 0.13 + f1) * Math.cos(j * 0.11 + f2) + 0.004 * azar.nextGaussian());
            }
            for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { // suavizado: mezcla objeto y fondo en el borde
                double s = 0; int n = 0;
                for (int b = -borron; b <= borron; b++) for (int a = -borron; a <= borron; a++) { int x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < w && y < h) { s += t[y * w + x]; n++; } }
                z[j * w + i] = s / n;
            }
        }
        double en(double u, double v) {
            int i = (int) Math.floor((u + ANCHO / 2) / CELDA), j = (int) Math.floor((v + ALTO / 2) / CELDA);
            return i < 0 || j < 0 || i >= w || j >= h ? 0 : z[j * w + i];
        }
        Relieve.Muestras disco(double u, double v, double radio, double paso) {
            Relieve.Muestras m = new Relieve.Muestras(400);
            for (double b = -radio; b <= radio; b += paso) for (double a = -radio; a <= radio; a += paso) if (Math.hypot(a, b) <= radio) m.agregar(a, b, en(u + a, v + b));
            return m;
        }
    }

    static Geo.Mira visto(Camara c, Mapa m, double u, double v, int iman, boolean[] fondo) {
        List<Relieve.Hoja> hs = Relieve.hojas(m.disco(u, v, Relieve.RADIO, Relieve.PASO), FOCAL);
        Relieve.Hoja h = Relieve.frente(hs, iman);
        if (h == null) return null;
        fondo[0] = Relieve.hayFondo(hs, h);
        h = Relieve.afinar(h, m.disco(u, v, 66, 8), FOCAL);
        double[][] p = new double[3][];
        for (int i = 0; i < 3; i++) {
            double a = i == 1 ? 20 : 0, b = i == 2 ? 20 : 0;
            Geo.Rayo r = c.rayo(u + a, v + b);
            p[i] = Geo.suma(r.o, Geo.por(r.d, 1 / h.en(a, b) / Geo.punto(r.d, c.ade)));
        }
        double[] n = Geo.unidad(Geo.cruz(Geo.resta(p[1], p[0]), Geo.resta(p[2], p[0])));
        if (Geo.punto(n, c.ade) > 0) n = Geo.por(n, -1);
        return new Geo.Mira(p[0], Relieve.enderezar(n), "profundidad");
    }

    static Relieve.Plano piso() { return new Relieve.Plano(Geo.v(0, 0, 0), Geo.v(0, 1, 0), 0, "piso"); }
    static Relieve.Eleccion apuntar(Camara c, Mapa m, double[] blanco, double eu, double ev, List<Relieve.Plano> planos, Relieve.Plano previo, int iman, int modo) {
        double[] q = c.proyectar(blanco);
        boolean[] fondo = {false};
        Geo.Mira v = m == null ? null : visto(c, m, q[0] + eu, q[1] + ev, iman, fondo);
        boolean seguido = v != null && previo != null && Relieve.acompana(new Relieve.Ojo() {
            @Override public double[] proyectar(double[] p) { double[] w = c.proyectar(p); return w[2] < 0.03 ? null : w; }
            @Override public double profundidad(double x, double y) { return m.en(x, y); }
        }, previo.p, v.p);
        return Relieve.elegir(c.rayo(q[0] + eu, q[1] + ev), v, null, planos, previo, iman != 0, fondo[0], seguido, modo);
    }
    static Relieve.Plano previo(Relieve.Eleccion e) { return new Relieve.Plano(e.mira.p, Relieve.enderezar(Geo.enderezar(e.mira.n)), 0, e.quien); } // como Motor.superficie

    /** El caso de la captura: frigobar de 46 cm que ARCore no detecta como plano, con el piso detectado debajo. */
    @Test public void anchoDelFrigobar() {
        double[][] caja = {{0, 0.46, 0, 0.72, -0.46, 0}};
        Random azar = new Random(7);
        int malos = 0, n = 200;
        double suma = 0, peor = 0;
        for (int i = 0; i < n; i++) {
            double x = -0.1 + 0.6 * azar.nextDouble(), y = 1.2 + 0.4 * azar.nextDouble(), z = 0.25 + 0.5 * azar.nextDouble(), sesgo = 0.03 * (azar.nextDouble() - 0.5), fila = -0.05 - 0.3 * azar.nextDouble();
            double[] a = {0, 0.72, fila}, b = {0.46, 0.72, fila};
            Camara c1 = new Camara(Geo.v(x - 0.1, y, z), a), c2 = new Camara(Geo.v(x + 0.1, y, z), b);
            Relieve.Eleccion p = apuntar(c1, new Mapa(c1, caja, azar, sesgo), a, azar.nextGaussian(), azar.nextGaussian(), Arrays.asList(piso()), null, Relieve.BORDE, Relieve.AUTO);
            Relieve.Eleccion q = apuntar(c2, new Mapa(c2, caja, azar, sesgo), b, azar.nextGaussian(), azar.nextGaussian(), Arrays.asList(piso()), previo(p), Relieve.BORDE, Relieve.AUTO);
            double e = Math.abs(Geo.dist(p.mira.p, q.mira.p) - 0.46);
            suma += e; peor = Math.max(peor, e);
            if (e > 0.03 || Math.abs(p.mira.p[1] - 0.72) > 0.04) malos++;
        }
        System.out.printf("frigobar: error medio %.1f mm, peor %.1f mm, fuera de 3 cm %d de %d%n", suma / n * 1000, peor * 1000, malos, n);
        assertTrue("malos: " + malos, malos <= n / 50);
    }

    @Test public void anchoDeLaMesaDesdeVariosLados() {
        double[][] mesa = {{-0.35, 0.35, 0.71, 0.75, -1.2, 0}};
        Random azar = new Random(3);
        int malos = 0, n = 200;
        double suma = 0, peor = 0;
        for (int i = 0; i < n; i++) {
            double x = -0.5 + azar.nextDouble(), y = 1.35 + 0.3 * azar.nextDouble(), z = 0.1 + 0.4 * azar.nextDouble(), sesgo = 0.03 * (azar.nextDouble() - 0.5);
            double[] a = {-0.35, 0.75, -0.15}, b = {0.35, 0.75, -0.15};
            Camara c1 = new Camara(Geo.v(x, y, z), a), c2 = new Camara(Geo.v(x, y, z), b);
            Relieve.Eleccion p = apuntar(c1, new Mapa(c1, mesa, azar, sesgo), a, azar.nextGaussian(), azar.nextGaussian(), Arrays.asList(piso()), null, Relieve.BORDE, Relieve.AUTO);
            Relieve.Eleccion q = apuntar(c2, new Mapa(c2, mesa, azar, sesgo), b, azar.nextGaussian(), azar.nextGaussian(), Arrays.asList(piso()), previo(p), Relieve.BORDE, Relieve.AUTO);
            double e = Math.abs(Geo.dist(p.mira.p, q.mira.p) - 0.7);
            suma += e; peor = Math.max(peor, e);
            if (e > 0.04) malos++;
        }
        System.out.printf("mesa: error medio %.1f mm, peor %.1f mm, fuera de 4 cm %d de %d%n", suma / n * 1000, peor * 1000, malos, n);
        assertTrue("malos: " + malos, malos <= n / 50);
    }

    /** Las esquinas son lo más difícil: el objeto ocupa un cuarto de lo que rodea a la mira. */
    @Test public void esquinasDelFrigobar() {
        double[][] caja = {{0, 0.46, 0, 0.72, -0.46, 0}};
        Random azar = new Random(11);
        int enPiso = 0, n = 200;
        for (int i = 0; i < n; i++) {
            double[] a = {azar.nextBoolean() ? 0 : 0.46, 0.72, azar.nextBoolean() ? 0 : -0.46};
            Camara c = new Camara(Geo.v(-0.2 + 0.8 * azar.nextDouble(), 1.2 + 0.4 * azar.nextDouble(), 0.3 + 0.4 * azar.nextDouble()), a);
            Relieve.Eleccion p = apuntar(c, new Mapa(c, caja, azar, 0), a, azar.nextGaussian(), azar.nextGaussian(), Arrays.asList(piso()), null, Relieve.ESQUINA, Relieve.AUTO);
            if (Geo.dist(p.mira.p, a) > 0.05) enPiso++;
        }
        System.out.printf("esquinas: fuera de 5 cm %d de %d%n", enPiso, n);
        assertTrue("lejos: " + enPiso, enPiso <= n / 20);
    }

    /** Lejos del borde no se inventa nada: el piso junto a la mesa es piso. */
    @Test public void elPisoJuntoALaMesaSigueSiendoPiso() {
        double[][] mesa = {{-0.35, 0.35, 0.71, 0.75, -1.2, 0}};
        Random azar = new Random(5);
        for (int i = 0; i < 100; i++) {
            Camara c = new Camara(Geo.v(0.3, 1.5, 0.3), Geo.v(0.9, 0, -0.3));
            double[] blanco = {0.85 + 0.2 * azar.nextDouble(), 0, -0.3 * azar.nextDouble()};
            Relieve.Eleccion p = apuntar(c, new Mapa(c, mesa, azar, 0.01), blanco, 0, 0, Arrays.asList(piso()), null, Relieve.NADA, Relieve.AUTO);
            assertEquals("piso", p.quien);
            assertEquals(0, p.mira.p[1], 1e-9);
        }
    }

    /** A 3 y 6 m la profundidad se desvía bastante; el plano detectado del piso manda. */
    @Test public void lejosMandaElPlanoDetectado() {
        Random azar = new Random(13);
        for (double lejos : new double[]{1.5, 3, 6}) for (double sesgo : new double[]{-0.09, 0.09}) {
            double[] blanco = {0, 0, -lejos};
            Camara c = new Camara(Geo.v(0, 1.45, 0), blanco);
            double x = lejos < 2 ? sesgo / 3 : sesgo;
            Relieve.Eleccion p = apuntar(c, new Mapa(c, new double[0][], azar, x), blanco, 0, 0, Arrays.asList(piso()), null, Relieve.NADA, Relieve.AUTO);
            assertEquals("a " + lejos + " m", 0, p.mira.p[1], 1e-9);
        }
    }

    /** ARCore da al muro un contorno que tapa el vano de la puerta; el marco debe salir en el muro y no en el cuarto del fondo. */
    @Test public void vanoDePuerta() {
        double[][] muro = {{-3, 0, 0, 2.5, -1.1, -1}, {0.9, 3, 0, 2.5, -1.1, -1}, {-3, 3, 0, 2.5, -5, -4.9}};
        Random azar = new Random(9);
        double peor = 0;
        for (int i = 0; i < 100; i++) {
            double[] a = {0, 1, -1}, b = {0.9, 1, -1}, o = {0.45 + 0.3 * azar.nextGaussian(), 1.4, 0.8 + 0.5 * azar.nextDouble()};
            Camara c1 = new Camara(o, a), c2 = new Camara(o, b);
            List<Relieve.Plano> planos = Arrays.asList(piso(), new Relieve.Plano(Geo.v(0, 1, -1), Geo.v(0, 0, 1), 0, "muro"));
            Relieve.Eleccion p = apuntar(c1, new Mapa(c1, muro, azar, 0.01), a, azar.nextGaussian(), 0, planos, null, Relieve.BORDE, Relieve.AUTO);
            Relieve.Eleccion q = apuntar(c2, new Mapa(c2, muro, azar, 0.01), b, azar.nextGaussian(), 0, planos, previo(p), Relieve.BORDE, Relieve.AUTO);
            peor = Math.max(peor, Math.abs(Geo.dist(p.mira.p, q.mira.p) - 0.9));
        }
        System.out.printf("puerta: peor %.1f mm%n", peor * 1000);
        assertTrue("peor: " + peor, peor < 0.03);
    }

    /** Sin mapa de profundidad: el plano de la mesa se detectó, pero termina 6 cm antes del borde. */
    @Test public void sinProfundidadProlongaElPlanoDeAdelante() {
        double[] b = {0.35, 0.75, -0.3};
        Camara c = new Camara(Geo.v(0, 1.4, 0.3), b);
        Relieve.Plano mesa = new Relieve.Plano(Geo.v(0, 0.75, -0.3), Geo.v(0, 1, 0), 0.06, "mesa");
        assertEquals("mesa", apuntar(c, null, b, 0, 0, Arrays.asList(piso(), mesa), null, Relieve.BORDE, Relieve.AUTO).quien);
        assertEquals("piso", apuntar(c, null, b, 0, 0, Arrays.asList(piso(), mesa), null, Relieve.NADA, Relieve.AUTO).quien);
    }

    /** Si la mira ve una superficie detrás del plano del punto anterior, se sigue el plano del punto anterior y la persona puede soltarlo. */
    @Test public void sigueElPlanoDelPuntoAnterior() {
        double[] b = {0.35, 0.75, -0.3};
        Camara c = new Camara(Geo.v(0, 1.4, 0.3), b);
        Relieve.Plano antes = new Relieve.Plano(Geo.v(-0.35, 0.75, -0.3), Geo.v(0, 1, 0), 0, null);
        Relieve.Eleccion auto = apuntar(c, null, b, 0, 0, Arrays.asList(piso()), antes, Relieve.BORDE, Relieve.AUTO);
        assertTrue(auto.mismo);
        assertEquals(0.7, Geo.dist(auto.mira.p, antes.p), 1e-6);
        Relieve.Eleccion libre = apuntar(c, null, b, 0, 0, Arrays.asList(piso()), antes, Relieve.BORDE, Relieve.LIBRE);
        assertFalse(libre.mismo);
        assertEquals("piso", libre.quien);
        assertEquals(0.75, libre.detras, 1e-6);
        Relieve.Eleccion sinBorde = apuntar(c, null, b, 0, 0, Arrays.asList(piso()), antes, Relieve.NADA, Relieve.AUTO); // el imán no siempre encuentra el borde
        assertTrue(sinBorde.mismo);
        assertEquals(0.7, Geo.dist(sinBorde.mira.p, antes.p), 1e-6);
        assertTrue(apuntar(c, null, b, 0, 0, Arrays.asList(piso()), antes, Relieve.NADA, Relieve.FIJO).mismo);
    }

    /**
     * Lo que reportó JC en la 3.2: la mira queda unos milímetros pasada del borde del frigobar, el imán no encuentra el borde
     * y la profundidad ve el piso. La línea debe quedarse sobre la tapa, horizontal, y no bajar en diagonal al piso.
     */
    @Test public void miraPasadaDelBordeNoBajaAlPiso() {
        double[][] caja = {{0, 0.46, 0, 0.72, -0.46, 0}};
        Random azar = new Random(21);
        int diagonales = 0, n = 200;
        double peor = 0;
        for (int i = 0; i < n; i++) {
            double x = -0.1 + 0.6 * azar.nextDouble(), y = 1.2 + 0.4 * azar.nextDouble(), z = 0.25 + 0.5 * azar.nextDouble(), fila = -0.05 - 0.3 * azar.nextDouble();
            double[] a = {0, 0.72, fila}, b = {0.46, 0.72, fila};
            Camara c1 = new Camara(Geo.v(x - 0.1, y, z), a), c2 = new Camara(Geo.v(x + 0.1, y, z), b);
            Relieve.Eleccion p = apuntar(c1, new Mapa(c1, caja, azar, 0.01), a, azar.nextGaussian(), azar.nextGaussian(), Arrays.asList(piso()), null, Relieve.BORDE, Relieve.AUTO);
            double[] pasado = {0.46 + 0.005 + 0.03 * azar.nextDouble(), 0.72, fila}; // 0.5 a 3.5 cm más allá del borde, ya sobre el piso
            Relieve.Eleccion q = apuntar(c2, new Mapa(c2, caja, azar, 0.01), pasado, 0, 0, Arrays.asList(piso()), previo(p), Relieve.NADA, Relieve.AUTO);
            double caida = Math.abs(q.mira.p[1] - p.mira.p[1]);
            peor = Math.max(peor, caida);
            if (caida > 0.02) diagonales++; // casi siempre porque el primer punto tomó la cara lateral del borde, no la tapa
        }
        System.out.printf("mira pasada del borde: diagonales %d de %d, peor desnivel %.1f mm%n", diagonales, n, peor * 1000);
        assertTrue("diagonales: " + diagonales, diagonales <= n / 100);
    }

    /** En una rampa el segundo punto está más abajo y no hay borde: se mide sobre la rampa, no en el aire. */
    @Test public void unaRampaSeMideSobreLaRampa() {
        Random azar = new Random(17);
        int malos = 0, n = 0;
        try {
            for (double p : new double[]{0.08, 0.12, 0.2, 0.3}) for (double largo : new double[]{1, 2, 3, 4}) for (int i = 0; i < 10; i++) {
                rampa = p;
                double x = largo / Math.hypot(1, p);
                double[] a = {0, 0, 0}, b = {x, -p * x, 0};
                Camara c1 = new Camara(Geo.v(0.1, 1.4, 1 + 0.5 * azar.nextDouble()), a), c2 = new Camara(Geo.v(0.35 * x, 1.4 - 0.35 * p * x, 1.2 + 0.6 * azar.nextDouble()), b);
                Relieve.Eleccion e1 = apuntar(c1, new Mapa(c1, new double[0][], azar, 0), a, 0, 0, new ArrayList<>(), null, Relieve.NADA, Relieve.AUTO);
                Relieve.Eleccion e2 = apuntar(c2, new Mapa(c2, new double[0][], azar, 0), b, 0, 0, new ArrayList<>(), previo(e1), Relieve.NADA, Relieve.AUTO);
                n++;
                if (Math.abs(Geo.dist(e1.mira.p, e2.mira.p) - largo) > 0.02 + 0.03 * largo) malos++;
            }
        } finally { rampa = 0; }
        System.out.printf("rampa: fuera de 2 cm + 3 %% en %d de %d%n", malos, n);
        assertTrue("malos: " + malos, malos <= n / 20);
    }

    /** Una caja delante del plano del punto anterior sí se toma: no se atraviesa lo que tapa la vista. */
    @Test public void loQueEstaDelanteSeToma() {
        double[][] caja = {{0.3, 0.7, 0, 0.5, -1.2, -0.8}};
        Random azar = new Random(4);
        double[] a = {0, 0, -2}, b = {0.5, 0.5, -0.9};
        Camara c = new Camara(Geo.v(0.2, 1.4, 0.4), b);
        Relieve.Plano antes = new Relieve.Plano(a, Geo.v(0, 1, 0), 0, "piso");
        Relieve.Eleccion e = apuntar(c, new Mapa(c, caja, azar, 0), b, 0, 0, Arrays.asList(piso()), antes, Relieve.NADA, Relieve.AUTO);
        assertFalse(e.mismo);
        assertEquals(0.5, e.mira.p[1], 0.03);
    }

    @Test public void deMuroAMuroNoAvisa() {
        Camara c = new Camara(Geo.v(0, 1.5, 0), Geo.v(3, 1.5, 0));
        Relieve.Plano otro = new Relieve.Plano(Geo.v(3, 1.5, 0), Geo.v(-1, 0, 0), 0, "muro"), antes = new Relieve.Plano(Geo.v(-2, 1.5, 0), Geo.v(1, 0, 0), 0, "opuesto");
        Relieve.Eleccion e = apuntar(c, null, Geo.v(3, 1.5, 0), 0, 0, new ArrayList<>(Arrays.asList(otro)), antes, Relieve.BORDE, Relieve.AUTO);
        assertEquals("muro", e.quien);
        assertEquals(0, e.detras, 0);
        assertFalse(e.mismo);
    }

    @Test public void distanciaAlPoligono() {
        float[] cuadrado = {0, 0, 1, 0, 1, 1, 0, 1};
        assertEquals(0, Relieve.fuera(cuadrado, 0.5, 0.5), 0);
        assertEquals(0.2, Relieve.fuera(cuadrado, 1.2, 0.5), 1e-6);
        assertEquals(Math.sqrt(2), Relieve.fuera(cuadrado, 2, 2), 1e-6);
    }
}
