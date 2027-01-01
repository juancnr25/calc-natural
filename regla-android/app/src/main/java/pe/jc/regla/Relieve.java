package pe.jc.regla;

import java.util.ArrayList;
import java.util.List;

/**
 * Decide sobre qué superficie cae un punto cuando la mira está en el borde de un objeto.
 *
 * Un borde separa dos superficies: el objeto de adelante y lo que se ve detrás. Quien mide un mueble apunta a su borde,
 * así que gana el objeto de adelante. Aquí se separan las superficies del mapa de profundidad alrededor de la mira,
 * se elige la de adelante y se busca el plano detectado que mejor la representa.
 *
 * Sobre un plano, el inverso de la profundidad es lineal en la imagen: 1/z = a + b·u + c·v. Con (u, v) medidos desde la
 * mira, 1/a es la profundidad justo en la mira.
 */
final class Relieve {
    private Relieve() {}

    /** Muestras del mapa de profundidad: posición en dp desde la mira y distancia en metros sobre el eje de la cámara. */
    static final class Muestras {
        final double[] u, v, q;
        int n;
        Muestras(int max) { u = new double[max]; v = new double[max]; q = new double[max]; }
        void agregar(double du, double dv, double z) { if (n < u.length && z > 0.08 && z < 20) { u[n] = du; v[n] = dv; q[n++] = 1 / z; } }
    }

    /** Trozo de superficie plana. */
    static final class Hoja {
        double a, b, c;
        double votos;  // fracción de las muestras que la apoyan
        double cerca;  // dp desde la mira hasta su parte visible más próxima
        double z() { return 1 / a; }
        double en(double u, double v) { return a + b * u + c * v; }
    }

    static final class Plano {
        final double[] p, n;
        final double fuera; // metros que faltan para llegar a la parte detectada del plano; 0 si está dentro
        final Object quien;
        Plano(double[] p, double[] n, double fuera, Object quien) { this.p = p; this.n = n; this.fuera = fuera; this.quien = quien; }
    }

    static final class Eleccion {
        Geo.Mira mira;
        Object quien;
        boolean mismo;  // tomó el plano del punto anterior aunque detrás se ve otra superficie
        double detras;  // metros que el punto queda por detrás del plano del punto anterior; 0 si no aplica
    }

    static final int AUTO = 0, FIJO = 1, LIBRE = 2;
    static final double SIGUE = 5; // metros hasta donde el modo automático prolonga el plano del punto anterior

    private static double tolerancia(double q) { return 0.008 * q * q + 0.012 * q; } // 8 mm + 1.2 % de la distancia
    static double holgura(double s) { return 0.02 + 0.02 * s + 0.01 * s * s; } // el error de la profundidad crece con el cuadrado de la distancia

    /* ---------- Separar superficies ---------- */

    /** Hasta cuatro superficies en las muestras, de la que tiene más apoyo a la que tiene menos. focal en dp. */
    static List<Hoja> hojas(Muestras m, double focal) {
        List<Hoja> r = new ArrayList<>();
        boolean[] usada = new boolean[m.n];
        int minimo = Math.max(7, (int) Math.ceil(m.n * 0.045)); // en una esquina el objeto ocupa poco de lo que rodea a la mira
        while (r.size() < 4) {
            Hoja mejor = null;
            int cuenta = 0;
            for (int i = 0; i < m.n; i += 3) {
                if (usada[i]) continue;
                Hoja h = ajustar(m, usada, null, m.u[i], m.v[i], 9);
                if (!sana(h, focal)) continue;
                int k = apoyo(m, usada, h);
                if (k < minimo) continue;
                Hoja g = ajustar(m, usada, h, 0, 0, 1e9);
                if (sana(g, focal)) { int kg = apoyo(m, usada, g); if (kg >= k) { h = g; k = kg; } }
                if (k > cuenta) { cuenta = k; mejor = h; }
            }
            if (mejor == null) break;
            double d1 = 1e9, d2 = 1e9;
            for (int i = 0; i < m.n; i++) {
                if (usada[i] || Math.abs(m.q[i] - mejor.en(m.u[i], m.v[i])) > tolerancia(m.q[i])) continue;
                usada[i] = true;
                double d = Math.hypot(m.u[i], m.v[i]);
                if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
            }
            mejor.votos = cuenta / (double) m.n;
            mejor.cerca = d2; // la segunda más próxima: una muestra suelta no decide
            r.add(mejor);
        }
        return r;
    }

    /** Descarta las láminas casi paralelas a la vista que deja el suavizado entre el objeto y el fondo. */
    private static boolean sana(Hoja h, double focal) {
        return h != null && h.a > 0.05 && focal * Math.hypot(h.b, h.c) / h.a < 5.5;
    }

    private static int apoyo(Muestras m, boolean[] usada, Hoja h) {
        int k = 0;
        for (int i = 0; i < m.n; i++) if ((usada == null || !usada[i]) && Math.abs(m.q[i] - h.en(m.u[i], m.v[i])) < tolerancia(m.q[i])) k++;
        return k;
    }

    /** Mínimos cuadrados con las muestras a menos de radio de (u0, v0) y, si hay un modelo previo, solo las que lo cumplen. */
    private static Hoja ajustar(Muestras m, boolean[] usada, Hoja previa, double u0, double v0, double radio) {
        double n = 0, su = 0, sv = 0, sq = 0, uu = 0, uv = 0, vv = 0, uq = 0, vq = 0;
        for (int i = 0; i < m.n; i++) {
            if (usada != null && usada[i]) continue;
            if (Math.hypot(m.u[i] - u0, m.v[i] - v0) > radio) continue;
            if (previa != null && Math.abs(m.q[i] - previa.en(m.u[i], m.v[i])) > tolerancia(m.q[i])) continue;
            double u = m.u[i], v = m.v[i], q = m.q[i];
            n++; su += u; sv += v; sq += q; uu += u * u; uv += u * v; vv += v * v; uq += u * q; vq += v * q;
        }
        if (n < 6) return null;
        double cu = su / n, cv = sv / n, cq = sq / n, a = uu / n - cu * cu, b = uv / n - cu * cv, d = vv / n - cv * cv, e = uq / n - cu * cq, f = vq / n - cv * cq;
        double det = a * d - b * b;
        if (a + d < 4 || det < 0.02 * (a + d) * (a + d)) return null; // muestras casi en línea: no fijan un plano
        Hoja h = new Hoja();
        h.b = (e * d - f * b) / det;
        h.c = (f * a - e * b) / det;
        h.a = cq - h.b * cu - h.c * cv;
        return h;
    }

    static final int NADA = 0, BORDE = 1, ESQUINA = 2; // lo que tomó el imán
    static final double RADIO = 40, PASO = 4.5;         // dp de la zona que se muestrea alrededor de la mira

    /** La superficie que toca la mira. En un borde, la de adelante: el suavizado borra sus últimos dp, y más en una esquina. */
    static Hoja frente(List<Hoja> hojas, int iman) {
        double minima = 1e9;
        for (Hoja h : hojas) minima = Math.min(minima, h.cerca);
        double alcance = Math.max(iman == ESQUINA ? 20 : iman == BORDE ? 15 : 5, 1.5 * minima + 4); // si la mira cae en la franja borrosa, las dos superficies quedan igual de lejos
        Hoja r = null;
        for (Hoja h : hojas) if (h.cerca <= alcance && (r == null || h.z() < r.z())) r = h;
        return r;
    }

    /** Verdadero si junto a la superficie elegida hay otra claramente más atrás: el borde del objeto quedó confirmado. */
    static boolean hayFondo(List<Hoja> hojas, Hoja frente) {
        for (Hoja h : hojas) if (h != frente && h.z() > frente.z() + 2 * holgura(frente.z())) return true;
        return false;
    }

    /** Reajusta con muestras de una zona más amplia, creciendo desde la mira: promedia el ruido y afina la inclinación. */
    static Hoja afinar(Hoja h, Muestras amplia, double focal) {
        Hoja r = h;
        for (double radio = 44; radio <= 66; radio += 11) {
            Hoja g = ajustar(amplia, null, r, 0, 0, radio);
            if (!sana(g, focal) || Math.abs(g.z() - h.z()) > holgura(h.z())) break;
            r = g;
        }
        if (r != h) { r.votos = h.votos; r.cerca = h.cerca; }
        return r;
    }

    /** Lo que ve la cámara: dónde cae un punto del espacio y a qué distancia está lo que se ve ahí. */
    interface Ojo {
        /** {x, y, distancia sobre el eje} del punto, o null si queda detrás de la cámara. */
        double[] proyectar(double[] p);
        /** Distancia sobre el eje de lo que se ve en (x, y); 0 si no hay dato o sale de la imagen. */
        double profundidad(double x, double y);
    }

    /**
     * Verdadero si lo que se ve acompaña a la recta de a hasta b: una rampa o un terreno en pendiente. Del borde de una mesa
     * al piso, la recta pasa por el aire y lo que se ve se aparta de ella. Solo cuenta la parte que entra en la imagen.
     */
    static boolean acompana(Ojo ojo, double[] a, double[] b) {
        int vistos = 0, juntos = 0;
        for (int i = 1; i < 32; i++) {
            double[] q = ojo.proyectar(Geo.suma(a, Geo.por(Geo.resta(b, a), i / 32.0)));
            double z = q == null ? 0 : ojo.profundidad(q[0], q[1]);
            if (z < 0.08) continue;
            vistos++;
            if (Math.abs(z - q[2]) < holgura(q[2])) juntos++;
        }
        return vistos >= 8 && juntos >= 0.85 * vistos;
    }

    /* ---------- Elegir ---------- */

    static double corte(Geo.Rayo r, double[] p, double[] n) {
        double[] q = Geo.cortePlano(r, p, n, 0.08, 15);
        return q == null ? Double.NaN : Geo.dist(r.o, q);
    }
    private static double[] en(Geo.Rayo r, double s) { return Geo.suma(r.o, Geo.por(r.d, s)); }

    /**
     * visto: superficie que muestra el mapa de profundidad en la mira, o null. suelto: toque de respaldo de ARCore, o null.
     * previo: plano del punto anterior, o null. borde: el imán está sobre un borde o una esquina. confirmado: la profundidad ya separó objeto y fondo.
     * seguido: entre el punto anterior y la mira la superficie baja sin cortes, ver acompana.
     */
    static Eleccion elegir(Geo.Rayo r, Geo.Mira visto, Geo.Mira suelto, List<Plano> planos, Plano previo, boolean borde, boolean confirmado, boolean seguido, int modo) {
        Eleccion e = new Eleccion();
        double sp = previo == null ? Double.NaN : corte(r, previo.p, previo.n), sv = Double.NaN;
        if (visto != null) {
            sv = Geo.dist(r.o, visto.p);
            double tol = holgura(sv) * (borde ? 1.6 : 1), mejor = 1e9; // en un borde la profundidad sale algo mezclada con el fondo
            if (Math.abs(sp - sv) < tol && parecidas(previo.n, visto.n)) { // a igual distancia, gana el plano del punto anterior
                mejor = Math.abs(sp - sv) - 0.01;
                e.mira = new Geo.Mira(en(r, sp), previo.n, previo.quien == null ? "prolongado" : "plano");
                e.quien = previo.quien;
            }
            for (Plano q : planos) {
                double s = corte(r, q.p, q.n), nota = Math.abs(s - sv) + 0.2 * q.fuera;
                double margen = q.fuera > 0.005 ? tol : tol * (1 + Math.min(1, s / 4)); // de lejos, un plano ya detectado es más fiel que la profundidad
                if (!(Math.abs(s - sv) < margen) || q.fuera > 0.35 || !parecidas(q.n, visto.n) || nota >= mejor) continue;
                mejor = nota;
                e.mira = new Geo.Mira(en(r, s), q.n, "plano");
                e.quien = q.quien;
            }
            if (e.mira == null) e.mira = visto;
        } else {
            double s0 = suelto == null ? Double.NaN : Geo.dist(r.o, suelto.p);
            Plano mejor = null;
            for (Plano q : planos) { // el primero que toca por dentro; un punto suelto claramente más cerca le gana
                double s = corte(r, q.p, q.n);
                if (q.fuera > 0.005 || Double.isNaN(s) || s0 < s - holgura(s)) continue;
                if (mejor == null || s < sv) { mejor = q; sv = s; }
            }
            if (borde) { // el plano detectado casi nunca llega a su propio borde: el de adelante se prolonga un poco
                double menos = 1e9;
                Plano q1 = null;
                for (Plano q : planos) {
                    double s = corte(r, q.p, q.n);
                    if (Double.isNaN(s) || q.fuera <= 0.005 || q.fuera > 0.05 + 0.1 * s || (mejor != null && s > sv - holgura(s)) || q.fuera >= menos) continue;
                    menos = q.fuera;
                    q1 = q;
                }
                if (q1 != null) { mejor = q1; sv = corte(r, q1.p, q1.n); confirmado = true; }
            }
            if (mejor != null) { e.mira = new Geo.Mira(en(r, sv), mejor.n, "plano"); e.quien = mejor.quien; } else if (suelto != null) { e.mira = suelto; }
        }

        double s = e.mira == null ? Double.NaN : Geo.dist(r.o, e.mira.p);
        double tramo = Double.isNaN(sp) ? Double.NaN : Geo.dist(en(r, sp), previo.p);
        boolean llega = tramo < 8;
        boolean delante = llega && (e.mira == null || sp < s - holgura(sp));
        // Lo que se ve detrás del plano del punto anterior casi siempre es el fondo que asoma tras el borde del objeto:
        // el piso detrás de la tapa del frigobar o el cuarto detrás del vano de una puerta. Se sigue el plano del objeto y
        // la persona puede pedir el fondo con "Tomar el fondo". Lo que queda delante del plano (otro muro, una caja) sí se toma, y también
        // lo que baja sin cortes desde el punto anterior: una rampa.
        if (llega && (modo == FIJO || (modo == AUTO && delante && !seguido && tramo < SIGUE))) {
            e.mismo = delante;
            e.mira = new Geo.Mira(en(r, sp), previo.n, previo.quien == null ? "prolongado" : "plano");
            e.quien = previo.quien;
        } else if (delante && !seguido && e.mira != null) e.detras = Math.abs(Geo.punto(Geo.resta(e.mira.p, previo.p), previo.n));
        return e;
    }

    private static boolean parecidas(double[] a, double[] b) { return Math.abs(Geo.punto(Geo.unidad(a), Geo.unidad(b))) > 0.77; } // 40°: la inclinación que da la profundidad es ruidosa

    /** La profundidad sola da una inclinación con varios grados de error; casi todo lo que se mide es horizontal o vertical. */
    static double[] enderezar(double[] n) {
        double[] u = Geo.unidad(n);
        if (Math.abs(u[1]) > 0.9) return Geo.v(0, Math.signum(u[1]), 0);
        if (Math.abs(u[1]) < 0.35) return Geo.unidad(Geo.v(u[0], 0, u[2]));
        return u;
    }

    /** Metros entre (x, z) y un polígono en el plano, 0 si está dentro. Vértices en pares x, z. */
    static double fuera(float[] pol, double x, double z) {
        boolean dentro = false;
        double d = 1e9;
        int n = pol.length / 2;
        for (int i = 0, j = n - 1; i < n; j = i++) {
            double ax = pol[2 * j], az = pol[2 * j + 1], bx = pol[2 * i], bz = pol[2 * i + 1], vx = bx - ax, vz = bz - az;
            if ((az > z) != (bz > z) && x < vx * (z - az) / vz + ax) dentro = !dentro;
            double t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / Math.max(1e-9, vx * vx + vz * vz)));
            d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
        }
        return dentro ? 0 : d;
    }
}
