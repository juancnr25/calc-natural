package pe.jc.regla;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Random;

public class ImanTest {
    private static final int N = Iman.N;
    private final Iman iman = new Iman();
    private final Random azar = new Random(3);

    /** Cuña clara sobre fondo oscuro con vértice en (vx, vy) desde el centro, bordes suavizados y ruido de cámara. */
    private float[] cuna(double vx, double vy, double giro, double abertura, double contraste, double ruido) {
        float[] o = new float[N * N];
        int s = 6;
        for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
            int n = 0;
            for (int j = 0; j < s; j++) for (int i = 0; i < s; i++) {
                double px = x + (i + 0.5) / s * 2 - 1 - (N - 1) / 2.0 - vx, py = y + (j + 0.5) / s * 2 - 1 - (N - 1) / 2.0 - vy;
                double a = Math.atan2(py, px) - giro;
                if ((a % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) < abertura) n++;
            }
            o[y * N + x] = (float) (90 + contraste * n / (s * s) + azar.nextGaussian() * ruido);
        }
        return o;
    }

    @Test public void encuentraEsquinasConPrecisionDeMedioPixel() {
        int halladas = 0;
        for (int k = 0; k < 200; k++) {
            double a = azar.nextDouble() * 6.28, d = azar.nextDouble() * 30, x = d * Math.cos(a), y = d * Math.sin(a);
            Iman.Hallazgo h = iman.buscar(cuna(x, y, azar.nextDouble() * 6.28, Math.toRadians(60 + azar.nextDouble() * 60), 60, 3), 44, Double.NaN, Double.NaN);
            if (h == null || !h.esquina) continue;
            halladas++;
            assertEquals(x, h.x, 1.2);
            assertEquals(y, h.y, 1.2);
        }
        assertTrue("solo " + halladas, halladas >= 185);
    }

    @Test public void enUnBordeRectoTomaElPieDeLaPerpendicular() {
        // borde horizontal a 12 px por encima de la mira
        Iman.Hallazgo h = iman.buscar(cuna(-400, 12, 0, Math.PI, 70, 3), 44, Double.NaN, Double.NaN);
        assertNotNull(h);
        assertTrue(!h.esquina);
        assertEquals(0, h.x, 0.5);
        assertEquals(12, h.y, 0.5);
        assertEquals(1, Math.abs(h.dx), 0.02);
    }

    @Test public void noSePegaAUnaParedLisaNiASuRuido() {
        for (int k = 0; k < 40; k++) assertNull(iman.buscar(cuna(0, 0, 0, 0, 0, 5), 44, Double.NaN, Double.NaN));
    }

    @Test public void casiNoSePegaALaTextura() {
        int pegadas = 0;
        for (int k = 0; k < 200; k++) {
            float[] o = new float[N * N];
            for (int m = 0; m < 900; m++) { // manchas al azar, como una alfombra
                double x = azar.nextDouble() * N, y = azar.nextDouble() * N, v = azar.nextGaussian() * 25;
                for (int j = (int) Math.max(0, y - 6); j < Math.min(N, y + 7); j++) for (int i = (int) Math.max(0, x - 6); i < Math.min(N, x + 7); i++)
                    o[j * N + i] += (float) (v * Math.exp(-((i - x) * (i - x) + (j - y) * (j - y)) / 9));
            }
            for (int i = 0; i < o.length; i++) o[i] += 128;
            if (iman.buscar(o, 44, Double.NaN, Double.NaN) != null) pegadas++;
        }
        assertTrue(pegadas + " de 200", pegadas < 20);
    }

    @Test public void conservaLaEsquinaYaTomadaEntreDosParecidas() {
        // un rectángulo claro con dos esquinas a cada lado de la mira: gana la anterior aunque la otra quede algo más cerca
        float[] o = new float[N * N];
        for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) o[y * N + x] = x >= 45 && x < 80 && y >= 64 ? 170 : 90;
        Iman.Hallazgo libre = iman.buscar(o, 44, Double.NaN, Double.NaN);
        assertTrue(libre.esquina);
        Iman.Hallazgo previo = iman.buscar(o, 44, -19, 0);
        assertEquals(-19, previo.x, 1.5);
    }
}
