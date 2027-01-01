package pe.jc.regla;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Geometría de las figuras: copia fiel de regla/js/geometria.js. Las dos pasan regla/pruebas/casos.json. */
final class Geo {
    private Geo() {}

    static double[] v(double x, double y, double z) { return new double[]{x, y, z}; }
    static double[] resta(double[] a, double[] b) { return v(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
    static double[] suma(double[] a, double[] b) { return v(a[0] + b[0], a[1] + b[1], a[2] + b[2]); }
    static double[] por(double[] a, double k) { return v(a[0] * k, a[1] * k, a[2] * k); }
    static double punto(double[] a, double[] b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    static double[] cruz(double[] a, double[] b) {
        return v(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
    }
    static double largo(double[] a) { return Math.sqrt(punto(a, a)); }
    static double[] unidad(double[] a) { double l = largo(a); return l == 0 ? a.clone() : por(a, 1 / l); }
    static double dist(double[] a, double[] b) { return largo(resta(a, b)); }
    static double[] centro(List<double[]> ps) {
        double[] c = v(0, 0, 0);
        for (double[] p : ps) c = suma(c, p);
        return por(c, 1.0 / ps.size());
    }

    static final class Rayo {
        final double[] o, d;
        Rayo(double[] o, double[] d) { this.o = o; this.d = unidad(d); }
    }

    /** Punto al que apunta la cámara. */
    static final class Mira {
        final double[] p, n;
        final String tipo;
        final boolean cierra;
        Mira(double[] p, double[] n, String tipo, boolean cierra) { this.p = p; this.n = n; this.tipo = tipo; this.cierra = cierra; }
        Mira(double[] p, double[] n, String tipo) { this(p, n, tipo, false); }
    }

    static final class Figura {
        final List<double[]> verts = new ArrayList<>();
        final List<Double> lados = new ArrayList<>();
        boolean cerrada;
        double total, area, desnivel, horizontal, desvio;
        double[] diagonales = {}, angulos = {};
    }

    static int minimo(String f) { return esLineal(f) ? 2 : 3; }
    static int maximo(String f) {
        switch (f) {
            case "ruta": case "poligono": return 40;
            case "distancia": case "altura": case "nivel": return 2;
            default: return 3;
        }
    }
    static boolean esLineal(String f) {
        return f.equals("distancia") || f.equals("altura") || f.equals("nivel") || f.equals("ruta");
    }
    private static boolean deLado(String f) { return f.equals("rectangulo") || f.equals("cuadrado") || f.equals("rombo"); }

    static double[] enderezar(double[] n) {
        double[] u = unidad(n);
        if (Math.abs(u[1]) > 0.9945) return v(0, Math.signum(u[1]), 0);
        if (Math.abs(u[1]) < 0.1045) return unidad(v(u[0], 0, u[2]));
        return u;
    }

    private static double[] normalDeLado(double[] p0, double[] p1, double[] normal) {
        double[] s = unidad(resta(p1, p0));
        double[] n = resta(normal, por(s, punto(normal, s)));
        if (largo(n) < 0.05) {
            double[] eje = Math.abs(s[1]) < 0.9 ? v(0, 1, 0) : v(1, 0, 0);
            n = resta(eje, por(s, punto(eje, s)));
        }
        return unidad(n);
    }

    private static double areaDe(List<double[]> p) {
        double[] acc = v(0, 0, 0);
        for (int i = 1; i + 1 < p.size(); i++) acc = suma(acc, cruz(resta(p.get(i), p.get(0)), resta(p.get(i + 1), p.get(0))));
        return largo(acc) / 2;
    }

    private static double anguloEn(double[] a, double[] b, double[] c) {
        double k = punto(unidad(resta(a, b)), unidad(resta(c, b)));
        return Math.toDegrees(Math.acos(Math.max(-1, Math.min(1, k))));
    }

    private static double desvioDelPlano(List<double[]> p) {
        if (p.size() < 4) return 0;
        double[] n = v(0, 0, 0), c = centro(p);
        for (int i = 0; i < p.size(); i++) n = suma(n, cruz(p.get(i), p.get((i + 1) % p.size())));
        n = unidad(n);
        double m = 0;
        for (double[] q : p) m = Math.max(m, Math.abs(punto(resta(q, c), n)));
        return m;
    }

    static Figura resolver(String figura, List<double[]> P, double[] normal, boolean cerrada) {
        Figura r = new Figura();
        int k = P.size();
        if (k == 0) return r;
        boolean dos = k >= 2, tres = k >= 3;
        double[] p0 = P.get(0);
        switch (figura) {
            case "distancia": r.verts.addAll(P.subList(0, Math.min(2, k))); break;
            case "altura":
                r.verts.add(p0);
                if (dos) r.verts.add(v(p0[0], P.get(1)[1], p0[2]));
                break;
            case "nivel":
                r.verts.add(p0);
                if (dos) r.verts.add(v(P.get(1)[0], p0[1], P.get(1)[2]));
                break;
            case "ruta": r.verts.addAll(P); break;
            case "triangulo": r.verts.addAll(P.subList(0, Math.min(3, k))); r.cerrada = tres; break;
            case "poligono": r.verts.addAll(P); r.cerrada = cerrada && tres; break;
            default:
                double lado = dos ? dist(p0, P.get(1)) : 0;
                if (!tres || lado < 1e-4) { r.verts.addAll(P.subList(0, Math.min(2, k))); break; }
                double[] p1 = P.get(1), s = resta(p1, p0), n = normalDeLado(p0, p1, normal), perp = unidad(cruz(n, s)), w;
                if (figura.equals("rombo")) {
                    double[] d = resta(P.get(2), p1);
                    d = resta(d, por(n, punto(d, n)));
                    w = largo(d) < 1e-4 ? por(perp, lado) : por(unidad(d), lado);
                } else {
                    double a = punto(resta(P.get(2), p1), perp);
                    w = por(perp, figura.equals("cuadrado") ? (a < 0 ? -lado : lado) : a);
                }
                r.verts.add(p0); r.verts.add(p1); r.verts.add(suma(p1, w)); r.verts.add(suma(p0, w));
                r.cerrada = true;
                r.diagonales = new double[]{dist(r.verts.get(0), r.verts.get(2)), dist(r.verts.get(1), r.verts.get(3))};
        }
        int nv = r.verts.size(), tramos = r.cerrada ? nv : nv - 1;
        for (int i = 0; i < tramos; i++) {
            double l = dist(r.verts.get(i), r.verts.get((i + 1) % nv));
            r.lados.add(l);
            r.total += l;
        }
        if (r.cerrada) {
            r.area = areaDe(r.verts);
            r.angulos = new double[nv];
            for (int i = 0; i < nv; i++) r.angulos[i] = anguloEn(r.verts.get((i + nv - 1) % nv), r.verts.get(i), r.verts.get((i + 1) % nv));
            if (figura.equals("poligono")) r.desvio = desvioDelPlano(r.verts);
        }
        if (dos && nv >= 2) {
            double[] b = figura.equals("ruta") ? P.get(k - 1) : P.get(1);
            r.desnivel = b[1] - p0[1];
            r.horizontal = Math.hypot(b[0] - p0[0], b[2] - p0[2]);
        }
        return r;
    }

    static double[] cortePlano(Rayo r, double[] p, double[] n, double minimo, double lejos) {
        double den = punto(r.d, n);
        if (Math.abs(den) < minimo) return null;
        double s = punto(resta(p, r.o), n) / den;
        return s > 0.05 && s < lejos ? suma(r.o, por(r.d, s)) : null;
    }

    static double[] corteVertical(Rayo r, double[] p, double lejos) {
        double b = r.d[1], den = 1 - b * b;
        if (den < 0.02) return null;
        double[] w = resta(p, r.o);
        double dw = punto(r.d, w), t = (b * dw - w[1]) / den, s = dw + t * b;
        return s > 0.05 && Math.abs(t) < lejos ? v(p[0], p[1] + t, p[2]) : null;
    }

    static Mira apuntar(String figura, List<double[]> pts, double[] normal, Rayo r, Mira toque) {
        int k = pts.size();
        if (k == 1 && figura.equals("altura")) {
            double[] p = corteVertical(r, pts.get(0), 30);
            return p == null ? null : new Mira(p, normal, "plomada");
        }
        if (k == 2 && deLado(figura)) {
            double[] n = normalDeLado(pts.get(0), pts.get(1), normal), p = cortePlano(r, pts.get(0), n, 0.06, 15);
            if (p != null) return new Mira(p, n, "plano");
        }
        if (figura.equals("poligono") && k >= 3) {
            double[] w = resta(pts.get(0), r.o);
            double s = punto(w, r.d);
            if (s > 0 && largo(resta(w, por(r.d, s))) < 0.015 + 0.02 * s) return new Mira(pts.get(0), normal, "cierre", true);
        }
        if (toque != null) return toque;
        if (k >= 1) {
            double[] p = cortePlano(r, pts.get(0), normal, 0.1, 12);
            if (p != null) return new Mira(p, normal, "prolongado");
        }
        return null;
    }

    static double margenPunto(double sigma, double lejos, String tipo) {
        double k;
        switch (tipo) {
            case "plano": case "cierre": k = 0.006; break;
            case "plomada": k = 0.008; break;
            case "prolongado": case "profundidad": k = 0.03; break; // sin confirmar con otra vista; ver Rastro
            default: k = 0.04;
        }
        return Math.sqrt(0.003 * 0.003 + 4 * sigma * sigma + k * k * lejos * lejos);
    }

    static double margenTramo(double e1, double e2, double longitud, double escala) {
        return Math.sqrt(e1 * e1 + e2 * e2 + escala * escala * longitud * longitud);
    }

    static String textoLongitud(double m, String u) {
        double a = Math.abs(m);
        String s = m < 0 ? "-" : "";
        if (u.equals("pie")) {
            double pulg = Math.round(a / 0.0254 * 2) / 2.0;
            int pies = (int) Math.floor(pulg / 12);
            pulg -= pies * 12;
            return s + (pies > 0 ? pies + "' " : "") + String.format(Locale.US, pulg % 1 != 0 ? "%.1f" : "%.0f", pulg) + "\"";
        }
        if (u.equals("pulg")) return textoPulgadas(m);
        if (u.equals("cm") || (u.equals("auto") && Math.round(a * 1000) < 1000)) return s + String.format(Locale.US, "%.1f cm", a * 100);
        return s + String.format(Locale.US, "%.2f m", a);
    }

    private static final String[] OCTAVOS = {"", "1/8", "1/4", "3/8", "1/2", "5/8", "3/4", "7/8"};
    /** Pulgadas con fracciones de 1/8, como las marca una cinta métrica. */
    static String textoPulgadas(double m) {
        long n = Math.round(Math.abs(m) / 0.0254 * 8), e = n / 8;
        String f = OCTAVOS[(int) (n % 8)];
        return (m < 0 && n > 0 ? "-" : "") + (e > 0 || f.isEmpty() ? e : "") + (e > 0 && !f.isEmpty() ? " " : "") + f + "\"";
    }

    static String textoArea(double m2, String u) {
        if (u.equals("pie")) return String.format(Locale.US, "%.1f pie²", m2 / 0.09290304);
        if (u.equals("pulg")) return String.format(Locale.US, "%.0f pulg²", m2 / 0.00064516);
        if (u.equals("cm") || (u.equals("auto") && m2 < 0.1)) return String.format(Locale.US, "%.0f cm²", m2 * 1e4);
        return String.format(Locale.US, "%.2f m²", m2);
    }
}
