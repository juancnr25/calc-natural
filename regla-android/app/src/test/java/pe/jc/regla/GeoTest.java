package pe.jc.regla;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;

public class GeoTest {
    private static JSONObject casos() throws Exception {
        return new JSONObject(new String(Files.readAllBytes(Paths.get(System.getProperty("casos"))), "UTF-8"));
    }
    private static double[] vec(JSONArray a) throws Exception { double[] r = new double[a.length()]; for (int i = 0; i < r.length; i++) r[i] = a.getDouble(i); return r; }
    private static List<double[]> puntos(JSONArray a) throws Exception { List<double[]> l = new ArrayList<>(); for (int i = 0; i < a.length(); i++) l.add(vec(a.getJSONArray(i))); return l; }

    @Test public void figuras() throws Exception {
        JSONArray cs = casos().getJSONArray("figuras");
        for (int i = 0; i < cs.length(); i++) {
            JSONObject c = cs.getJSONObject(i);
            String q = c.getString("nombre");
            double[] n = c.has("normal") ? vec(c.getJSONArray("normal")) : Geo.v(0, 1, 0);
            Geo.Figura r = Geo.resolver(c.getString("figura"), puntos(c.getJSONArray("pts")), n, c.optBoolean("cerrada"));
            double[] lados = new double[r.lados.size()];
            for (int k = 0; k < lados.length; k++) lados[k] = r.lados.get(k);
            assertArrayEquals(q, vec(c.getJSONArray("lados")), lados, 1e-3);
            assertEquals(q, c.getDouble("total"), r.total, 1e-3);
            assertEquals(q, c.getDouble("area"), r.area, 1e-3);
            if (c.has("desnivel")) assertEquals(q, c.getDouble("desnivel"), r.desnivel, 1e-3);
            if (c.has("horizontal")) assertEquals(q, c.getDouble("horizontal"), r.horizontal, 1e-3);
            if (c.has("desvio")) assertEquals(q, c.getDouble("desvio"), r.desvio, 1e-3);
            if (c.has("diagonales")) assertArrayEquals(q, vec(c.getJSONArray("diagonales")), r.diagonales, 1e-3);
            if (c.has("angulos")) assertArrayEquals(q, vec(c.getJSONArray("angulos")), r.angulos, 1e-2);
        }
    }

    @Test public void apuntar() throws Exception {
        JSONArray cs = casos().getJSONArray("apuntar");
        for (int i = 0; i < cs.length(); i++) {
            JSONObject c = cs.getJSONObject(i), ra = c.getJSONObject("rayo");
            String q = c.getString("nombre");
            Geo.Mira m = Geo.apuntar(c.getString("figura"), puntos(c.getJSONArray("pts")), Geo.v(0, 1, 0),
                    new Geo.Rayo(vec(ra.getJSONArray("o")), vec(ra.getJSONArray("d"))), null);
            if (c.isNull("p")) { assertNull(q, m); continue; }
            assertArrayEquals(q, vec(c.getJSONArray("p")), m.p, 5e-3);
            assertEquals(q, c.getString("tipo"), m.tipo);
        }
    }

    @Test public void textos() throws Exception {
        JSONArray a = casos().getJSONArray("textos"), b = casos().getJSONArray("areas");
        JSONArray q = casos().getJSONArray("pulgadas");
        for (int i = 0; i < q.length(); i++) { JSONObject c = q.getJSONObject(i); assertEquals(c.getString("t"), Geo.textoPulgadas(c.getDouble("m"))); }
        for (int i = 0; i < a.length(); i++) { JSONObject c = a.getJSONObject(i); assertEquals(c.getString("t"), Geo.textoLongitud(c.getDouble("m"), c.getString("u"))); }
        for (int i = 0; i < b.length(); i++) { JSONObject c = b.getJSONObject(i); assertEquals(c.getString("t"), Geo.textoArea(c.getDouble("m2"), c.getString("u"))); }
    }

    @Test public void estabilidadIgnoraSaltosYSigueElApunte() {
        Estabilidad e = new Estabilidad();
        for (int i = 0; i < 14; i++) e.agregar(Geo.v(1 + (i % 2) * 0.001, 0, -2), 2);
        assertTrue(e.firmeza(2) > 0.95);
        e.agregar(Geo.v(1.5, 0, -2), 2); // un salto suelto no cuenta
        assertEquals(1.0005, e.punto()[0], 1e-3);
        e.agregar(Geo.v(1.5, 0, -2), 2); // dos seguidos: la persona cambió de objetivo
        e.agregar(Geo.v(1.5, 0, -2), 2);
        assertEquals(1.5, e.punto()[0], 1e-9);
        assertTrue(e.firmeza(2) < 0.5);
    }

    @Test public void triangulosCubrenUnaL() {
        float[][] l = {{0, 0}, {4, 0}, {4, 2}, {2, 2}, {2, 5}, {0, 5}};
        for (int vuelta = 0; vuelta < 2; vuelta++) {
            double area = 0;
            List<int[]> t = Triangulos.cortar(l);
            for (int[] k : t) area += Math.abs((l[k[1]][0] - l[k[0]][0]) * (l[k[2]][1] - l[k[0]][1]) - (l[k[1]][1] - l[k[0]][1]) * (l[k[2]][0] - l[k[0]][0])) / 2;
            assertEquals(4, t.size());
            assertEquals(14, area, 1e-6);
            java.util.Collections.reverse(java.util.Arrays.asList(l)); // el sentido de giro no importa
        }
    }
}
