package pe.jc.rana;

import static org.junit.Assert.*;

import org.junit.Test;

public class JuegoTest {
    private final StringBuilder ev = new StringBuilder();
    private final Mundo.Oyente oyente = new Mundo.Oyente() {
        public void evento(String t, String j) { ev.append(t).append(j).append('\n'); }
        public void sonido(int c, float v, float t) { }
        public void vibrar(int c) { }
    };
    private Mundo mundo(long semilla) { Mundo m = new Mundo(new Estado(), oyente, semilla); m.aTerrario(); return m; }
    private void correr(Mundo m, float seg) { for (float t = 0; t < seg; t += 1 / 60f) { m.camaraTerrario(.45f); m.actualizar(1 / 60f); } }

    @Test public void guardaYLee() {
        Estado e = new Estado();
        e.nombre = "Croa Ñ"; e.saciedad = 33.5f; e.gotas = 500; e.accesorio(2); e.vestirPiel(1); e.atrapar(8); e.ganarXp(300); e.volver(1000, 20000); e.durmiendo = true;
        Estado r = Estado.leer(e.guardar());
        assertEquals(e.guardar(), r.guardar());
        assertEquals(e.json(), r.json());
    }
    @Test public void unGuardadoDanadoNoRompe() {
        Estado r = Estado.leer("v=1\nnum=abc\npuesto=99,9\nneces=NaN,,\nbasura\ndespensa=3");
        assertEquals(1, r.nivel);
        assertEquals(3, r.despensa[0]);
        r.json();
        for (int a : r.puesto) assertTrue(a < Modelos.PRECIOS.length);
    }
    @Test public void unaSemanaLejosNoBajaDeDiez() {
        Estado e = new Estado();
        e.volver(1, 1);
        e.volver(1 + 7L * 86400_000, 8);
        assertEquals(10, e.saciedad, .01);
        assertEquals(10, e.animo, .01);
        assertFalse(e.triste() && e.saciedad < 5);
    }
    @Test public void dormirRecupera() {
        Estado e = new Estado();
        e.energia = 10; e.durmiendo = true;
        e.pasar(900, true);
        assertEquals(100, e.energia, .1);
    }
    @Test public void misionesDistintasYSeCobranUnaVez() {
        for (long d = 1; d < 400; d++) {
            Estado e = new Estado();
            e.nuevoDia(d);
            assertTrue(e.mTipo[0] != e.mTipo[1] && e.mTipo[1] != e.mTipo[2] && e.mTipo[0] != e.mTipo[2]);
            int g = e.gotas;
            assertFalse(e.cobrar(0));
            e.mision(e.mTipo[0], 9999, true);
            assertTrue(e.cobrar(0));
            assertFalse(e.cobrar(0));
            assertTrue(e.gotas >= g + e.premio(0));
        }
    }
    @Test public void noCompraSinGotas() {
        Estado e = new Estado();
        e.gotas = 10;
        assertEquals(1, e.accesorio(5));
        assertEquals(10, e.gotas);
        assertEquals(1, e.vestirPiel(3));
    }
    @Test public void come() {
        Mundo m = mundo(1);
        m.e.saciedad = 40;
        correr(m, .5f);
        m.darComida(0);
        correr(m, 6);
        assertTrue("saciedad " + m.e.saciedad, m.e.saciedad > 48);
        assertTrue(m.bichos.isEmpty());
    }
    @Test public void seBanaYDuerme() {
        Mundo m = mundo(2);
        m.e.limpieza = 10;
        m.banar();
        correr(m, 9);
        assertEquals(100, m.e.limpieza, .5);
        m.dormir();
        correr(m, 2);
        assertEquals(Rana.DORMIDA, m.rana.estado);
        m.dormir();
        assertFalse(m.e.durmiendo);
    }
    @Test public void saltaHastaDondeTocan() {
        Mundo m = mundo(3);
        m.rana.ir(-.4f, 0, .3f);
        for (int i = 0; i < 400 && !(m.rana.estado == Rana.QUIETA && i > 10); i++) { m.camaraTerrario(.45f); m.actualizar(1 / 60f); }
        assertEquals(-.4f, m.rana.pos[0], .02);
        assertEquals(.3f, m.rana.pos[2], .02);
    }
    @Test public void subeAUnaMesa() {
        Mundo m = mundo(4);
        m.rana.ir(.2f, .45f, .1f);
        float max = 0;
        for (int i = 0; i < 150; i++) { m.rana.actualizar(1 / 60f, null); max = Math.max(max, m.rana.pos[1] + m.rana.aire); }
        assertEquals(.45f, m.rana.pos[1], 1e-3);
        assertTrue(max > .5f);
    }
    /** Un jugador perfecto caza, suma y termina sin trabarse, en terrario y en AR. */
    @Test public void cazaCompleta() {
        for (int s = 0; s < 12; s++) {
            Mundo m = mundo(s);
            if (s % 2 == 1) { m.aRealidad((x, y, z) -> true); m.colocada = true; }
            ev.setLength(0);
            m.camaraTerrario(.45f);
            m.empezarCaza();
            assertTrue(m.cazando);
            for (float t = 0; t < 52; t += 1 / 60f) {
                m.camaraTerrario(.45f);
                m.actualizar(1 / 60f);
                if (m.cazando && m.rana.estado == Rana.QUIETA) for (Mundo.Bicho b : m.bichos) if (b.tipo != Modelos.AVISPA && !b.huye && !b.preso && b.t > .3f) {
                    float[] q = m.enPantalla(b.pos);
                    if (q[2] > 0 && q[0] > 0 && q[0] < 1 && q[1] > 0 && q[1] < 1) { m.tocar(q[0], q[1], null); break; }
                }
            }
            assertFalse(m.cazando);
            assertTrue(ev.toString(), ev.toString().contains("fin{"));
            assertTrue("semilla " + s + ": " + m.atrapados, m.atrapados >= (s % 2 == 1 ? 5 : 12));
            assertTrue(m.e.gotas > 40);
        }
    }
    @Test public void unaHoraSolaNoSeSaleDelTerrario() {
        Mundo m = mundo(5);
        for (int i = 0; i < 60 * 60 * 20; i++) {
            m.camaraTerrario(.45f);
            m.actualizar(1 / 20f);
            assertTrue(Mundo.enTerrario(m.rana.pos[0], m.rana.pos[2]));
            for (float h : m.rana.huesos) assertFalse(Float.isNaN(h));
        }
    }
    @Test public void rodeaElPozo() {
        java.util.Random r = new java.util.Random(8);
        for (int s = 0; s < 40; s++) {
            Mundo m = mundo(s);
            for (int n = 0; n < 6; n++) {
                m.tocar(r.nextFloat(), .5f + r.nextFloat() * .4f, null);
                for (int i = 0; i < 240; i++) {
                    m.camaraTerrario(.45f);
                    m.actualizar(1 / 60f);
                    if (m.rana.aire == 0) assertTrue(m.rana.pos[0] + " " + m.rana.pos[2], Math.hypot(m.rana.pos[0] - Modelos.POZO_X, m.rana.pos[2] - Modelos.POZO_Z) > Modelos.POZO_R);
                }
            }
        }
    }
    @Test public void sonidosSinDesborde() { for (int i = 0; i < Sonidos.TOTAL; i++) assertTrue(Sonidos.crear(i).length > 500); }

    /** En el terrario se caza lo que se ve: los insectos no se salen por los costados ni por arriba. */
    @org.junit.Test public void cazaVisibleEnElTerrario() {
        int fuera = 0, total = 0;
        for (int i = 0; i < 6; i++) {
            Mundo w = new Mundo(new Estado(), new Mundo.Oyente() {
                public void evento(String t, String j) { }
                public void sonido(int c, float v, float t) { }
                public void vibrar(int c) { }
            }, 11 + i);
            w.aTerrario();
            w.camGiro = i * 1.05f;
            w.camaraTerrario(.45f);
            w.empezarCaza();
            for (int q = 0; q < 60 * 40; q++) {
                w.camaraTerrario(.45f);
                w.actualizar(1 / 60f);
                for (Mundo.Bicho b : w.bichos) if (!b.huye && b.t > 1) { float[] p = w.enPantalla(b.pos); total++; if (p[0] < 0 || p[0] > 1 || p[1] < .1f || p[1] > 1) fuera++; }
            }
        }
        org.junit.Assert.assertTrue(total > 10000);
        org.junit.Assert.assertTrue("fuera de la vista: " + fuera + " de " + total, fuera < total * .03f);
    }

    /** mediump son 16 bits en las Adreno: con piezas de milímetros la luz se vuelve inválida y las caras salen negras. */
    @org.junit.Test public void luzEnPrecisionAlta() throws Exception {
        for (String n : new String[]{"Escena", "Fondo"}) {
            java.io.File f = new java.io.File("src/main/java/pe/jc/rana/" + n + ".java");
            if (!f.exists()) f = new java.io.File("app/" + f.getPath());
            org.junit.Assert.assertFalse(n, new String(java.nio.file.Files.readAllBytes(f.toPath()), java.nio.charset.StandardCharsets.UTF_8).contains("precision mediump"));
        }
    }
}
