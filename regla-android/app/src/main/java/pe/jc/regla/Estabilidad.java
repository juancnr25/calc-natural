package pe.jc.regla;

import java.util.ArrayDeque;
import java.util.Arrays;

/**
 * Promedia la mira mientras la mano está quieta. Si el apunte salta a otro lugar descarta lo anterior,
 * así la mediana no arrastra puntos viejos.
 */
final class Estabilidad {
    private final ArrayDeque<double[]> muestras = new ArrayDeque<>();
    private int capacidad = 14, fuera;
    private double sigma = 1;
    private double[] media;

    void capacidad(int n) { capacidad = Math.max(5, Math.min(40, n)); }
    void limpiar() { muestras.clear(); fuera = 0; sigma = 1; media = null; }

    void agregar(double[] p, double lejos) {
        if (media != null && Geo.dist(p, media) > Math.max(0.012, 0.012 * lejos)) {
            if (++fuera < 2) return; // un salto suelto es ruido del rastreo
            limpiar();
        }
        fuera = 0;
        muestras.addLast(p);
        while (muestras.size() > capacidad) muestras.removeFirst();
        media = mediana();
        double s = 0;
        for (double[] q : muestras) { double d = Geo.dist(q, media); s += d * d; }
        sigma = Math.sqrt(s / muestras.size());
    }

    private double[] mediana() {
        int n = muestras.size();
        double[] r = new double[3], eje = new double[n];
        for (int k = 0; k < 3; k++) {
            int i = 0;
            for (double[] q : muestras) eje[i++] = q[k];
            Arrays.sort(eje);
            r[k] = n % 2 == 1 ? eje[n / 2] : (eje[n / 2 - 1] + eje[n / 2]) / 2;
        }
        return r;
    }

    /** Mediana de las muestras, o null si aún no hay ninguna. */
    double[] punto() { return media; }
    double sigma() { return muestras.size() < 3 ? 1 : sigma; }

    /** 0 a 1: cuánto falta para una lectura firme. */
    double firmeza(double lejos) {
        double llenado = muestras.size() / (double) capacidad;
        double tolerado = 0.002 + 0.0015 * lejos;
        double calma = sigma() <= tolerado ? 1 : tolerado / sigma();
        return Math.max(0, Math.min(1, llenado * calma));
    }
    boolean lista() { return muestras.size() >= 3; }
}
