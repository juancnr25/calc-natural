package pe.jc.rana;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static pe.jc.rana.Mat.cos;
import static pe.jc.rana.Mat.entre;
import static pe.jc.rana.Mat.largo;
import static pe.jc.rana.Mat.sen;

/** El juego: decide qué hace la rana, mueve insectos y partículas y lleva la partida de caza. Coordenadas en metros, suelo en y = 0. */
final class Mundo {
    interface Oyente {
        void evento(String tipo, String json);
        void sonido(int cual, float volumen, float tono);
        void vibrar(int cual);
    }
    /** Dice si hay suelo donde pisar. */
    interface Suelo { boolean hay(float x, float y, float z); }

    static final int V_TOQUE = 0, V_CAPTURA = 1, V_GOLPE = 2, V_FIESTA = 3;
    static final float DURA_CAZA = 45;

    static final class Bicho {
        int tipo;
        final float[] pos = new float[3], base = new float[3], m = new float[16];
        float f1, f2, f3, amp, t, vida, giro, esc = 1, vx, aleteo;
        boolean preso, comida, huye;
    }
    static final class Chispa { int tipo; float x, y, z, vx, vy, vz, g, t, dura, esc, giro, vgiro; }

    final Estado e;
    final Rana rana = new Rana();
    final List<Bicho> bichos = new ArrayList<>();
    final List<Chispa> chispas = new ArrayList<>();
    final float[] nube = new float[3];
    float nubeT = -1;
    boolean ar, colocada = true, cazando;
    boolean miraLista;
    final float[] mira = new float[3];

    // partida de caza
    float queda;
    int puntos, combo, mejorCombo, atrapados;
    private float tCombo, sigBicho, frente;
    private int bordeAntes = -9;
    private final int[] botin = new int[Modelos.BICHOS];

    // cámara del terrario
    float camGiro = .35f, camAlto = .17f, camLejos = 1.05f;
    private final float[] foco = {0, .135f, 0};

    final float[] vista = new float[16], proy = new float[16], vp = new float[16], ojo = {0, .6f, 1};
    private final float[] inv = new float[16], dir = new float[3], v3 = new float[3];

    private final Oyente o;
    private final Random azar;
    private Bicho presa;
    private final ArrayList<Integer> cola = new ArrayList<>();
    private final float[] toquePendiente = new float[2];
    private boolean hayToque;
    private float sigIdea = 3, tMimo, tGrillo, tZeta, tGuardar, tAviso = 20, lluvia, tLuci;
    float hora = 12;
    Suelo suelo = (x, y, z) -> enTerrario(x, z);

    Mundo(Estado e, Oyente o, long semilla) { this.e = e; this.o = o; azar = new Random(semilla); rana.alto = e.tamano; }

    static boolean enTerrario(float x, float z) {
        return largo(x, 0, z) < Modelos.RADIO && largo(x - Modelos.POZO_X, 0, z - Modelos.POZO_Z) > Modelos.POZO_R + .09f;
    }
    boolean noche() { return hora < 5.8f || hora > 18.4f; }

    /* ---------- Cambios de escenario ---------- */

    void aTerrario() {
        limpiar();
        ar = false;
        colocada = true;
        rana.alto = .28f;
        mover(0, 0, 0);
        suelo = (x, y, z) -> enTerrario(x, z);
    }
    void aRealidad(Suelo s) {
        limpiar();
        ar = true;
        colocada = false;
        miraLista = false;
        rana.alto = e.tamano;
        mover(0, 0, 0);
        suelo = s;
    }
    private void mover(float x, float y, float z) { rana.pos[0] = x; rana.pos[1] = y; rana.pos[2] = z; rana.parar(); rana.aire = 0; rana.poner(e.durmiendo ? Rana.DORMIDA : Rana.QUIETA); }
    private void limpiar() {
        if (cazando) terminarCaza(true);
        bichos.clear();
        chispas.clear();
        cola.clear();
        presa = null;
        nubeT = -1;
        hayToque = hayLuego = false;
    }

    /** La rana cae en el punto elegido, mirando al jugador. */
    void colocar() {
        colocada = true;
        mover(0, 0, 0);
        rana.mirarA((float) Math.atan2(ojo[0], ojo[2]));
        if (!e.durmiendo) rana.caer();
        o.sonido(Sonidos.CAIDA, .8f, 1);
        o.evento("colocada", "{}");
    }
    void levantar() { if (ar) { limpiar(); colocada = false; miraLista = false; } }

    void tamano(float factor) {
        if (!ar) { camLejos = entre(camLejos / factor, .7f, 1.9f); return; }
        e.tamano = rana.alto = entre(rana.alto * factor, .1f, 2.5f);
    }
    void girarCamara(float dx, float dy) { camGiro -= dx * 5; camAlto = entre(camAlto + dy * 3, .05f, 1.1f); }

    void camaraTerrario(float aspecto) {
        float f = ar ? 0 : .08f, sigue = cazando ? 1 : .8f;
        foco[0] += (rana.pos[0] * sigue - foco[0]) * f;
        foco[2] += (rana.pos[2] * sigue - foco[2]) * f;
        float d = camLejos * (cazando ? 1.18f : 1), y = foco[1] + (cazando ? .09f : 0);
        ojo[0] = foco[0] + d * sen(camGiro) * cos(camAlto);
        ojo[1] = y + d * sen(camAlto);
        ojo[2] = foco[2] + d * cos(camGiro) * cos(camAlto);
        Mat.mirar(vista, ojo[0], ojo[1], ojo[2], foco[0], y, foco[2]);
        Mat.perspectiva(proy, aspecto < 1 ? .92f : .7f, aspecto, .05f, 14);
        camara();
    }
    /** Tras poner vista y proy. */
    void camara() {
        Mat.por(vp, proy, vista);
        Mat.inversaRigida(inv, vista);
        ojo[0] = inv[12]; ojo[1] = inv[13]; ojo[2] = inv[14];
    }

    /* ---------- Acciones de los botones ---------- */

    private boolean despertando() {
        if (!e.durmiendo) return false;
        despertar();
        return true;
    }
    private void despertar() {
        e.durmiendo = false;
        e.version++;
        rana.poner(Rana.QUIETA);
        rana.croar();
        o.sonido(Sonidos.CROAR, .8f, 1.1f);
    }

    void dormir() {
        if (!colocada || cazando) return;
        if (e.durmiendo) { despertar(); return; }
        if (e.energia > 96) { rana.poner(Rana.NEGAR); aviso("sin_sueno"); return; }
        rana.parar();
        cola.clear();
        bichos.clear();
        nubeT = -1;
        e.durmiendo = true;
        e.version++;
        rana.poner(Rana.DORMIDA);
        o.sonido(Sonidos.DORMIR, .7f, 1);
    }

    void darComida(int b) {
        if (!colocada || cazando || b < 0 || b >= Modelos.BICHOS || !e.tiene(b)) return;
        despertando();
        if (e.llena()) { rana.poner(Rana.NEGAR); o.sonido(Sonidos.CROAR, .6f, .8f); aviso("llena"); return; }
        if (cola.size() < 4) cola.add(b);
    }

    void banar() {
        if (!colocada || cazando || nubeT >= 0) return;
        despertando();
        if (e.limpieza > 94) { rana.poner(Rana.NEGAR); aviso("limpia"); return; }
        rana.parar();
        nubeT = 0;
        rana.poner(Rana.BANO);
        o.sonido(Sonidos.LLUVIA, .8f, 1);
    }

    static final int[] NIVEL_TRUCO = {1, 2, 3, 4};
    void truco(int n) {
        if (!colocada || cazando || nubeT >= 0 || n < 0 || n > 3) return;
        if (e.nivel < NIVEL_TRUCO[n]) { aviso("nivel_truco"); return; }
        despertando();
        if (rana.estado == Rana.SALTANDO || rana.estado == Rana.LENGUA) return;
        if (e.energia < 8) { aviso("cansada"); return; }
        rana.mirarA((float) Math.atan2(ojo[0] - rana.pos[0], ojo[2] - rana.pos[2]));
        rana.poner(n == 0 ? Rana.SALUDO : n == 1 ? Rana.BAILE : n == 2 ? Rana.CELEBRAR : Rana.VOLTERETA);
        e.energia -= 3;
        e.sumarAnimo(6);
        e.mision(Estado.M_TRUCOS, 1, true);
        e.ganarXp(3);
        if (n == 1) { o.sonido(Sonidos.BAILE, .8f, 1); } else o.sonido(Sonidos.CROAR, .9f, n == 0 ? 1.15f : 1);
    }

    void empezarCaza() {
        if (!colocada || cazando) return;
        despertando();
        if (e.energia < 10) { aviso("cansada"); return; }
        bichos.clear();
        cola.clear();
        presa = null;
        nubeT = -1;
        rana.parar();
        rana.poner(Rana.QUIETA);
        cazando = true;
        queda = DURA_CAZA;
        puntos = combo = mejorCombo = atrapados = 0;
        sigBicho = .2f;
        bordeAntes = -9;
        hayToque = false;
        java.util.Arrays.fill(botin, 0);
        frente = (float) Math.atan2(ojo[0] - rana.pos[0], ojo[2] - rana.pos[2]);
        rana.mirarA(frente);
        o.sonido(Sonidos.INICIO, .9f, 1);
        marcador();
    }
    void abandonarCaza() { if (cazando) terminarCaza(false); }

    private void terminarCaza(boolean callado) {
        cazando = false;
        int antes = e.record, g = e.cerrarCaza(puntos, mejorCombo);
        bichos.clear();
        presa = null;
        hayToque = false;
        if (callado) return;
        rana.poner(Rana.CELEBRAR);
        o.sonido(Sonidos.FIN, .9f, 1);
        StringBuilder s = new StringBuilder("{\"puntos\":").append(puntos).append(",\"combo\":").append(mejorCombo).append(",\"gotas\":").append(g).append(",\"record\":").append(puntos > antes && puntos > 0).append(",\"botin\":[");
        for (int i = 0; i < botin.length; i++) s.append(i > 0 ? "," : "").append(botin[i]);
        o.evento("fin", s.append("]}").toString());
    }

    private void aviso(String c) { o.evento("aviso", "{\"c\":\"" + c + "\"}"); }
    private void marcador() { o.evento("caza", "{\"queda\":" + Math.round(queda * 10) / 10f + ",\"puntos\":" + puntos + ",\"combo\":" + combo + "}"); }

    /* ---------- Toques: x, y de 0 a 1 desde arriba a la izquierda ---------- */

    /** Rayo desde la cámara, en dir. */
    void rayo(float x, float y) {
        float a = (2 * x - 1 + proy[8]) / proy[0], b = (1 - 2 * y + proy[9]) / proy[5];
        Mat.direccion(dir, inv, a, b, -1);
        float n = largo(dir[0], dir[1], dir[2]);
        dir[0] /= n; dir[1] /= n; dir[2] /= n;
    }
    private float anguloA(float[] p) {
        float x = p[0] - ojo[0], y = p[1] - ojo[1], z = p[2] - ojo[2], n = largo(x, y, z);
        return (float) Math.acos(entre((x * dir[0] + y * dir[1] + z * dir[2]) / n, -1, 1));
    }
    private boolean tocaRana() {
        float[] c = rana.centro;
        float x = c[0] - ojo[0], y = rana.pos[1] + rana.aire + rana.alto * .5f - ojo[1], z = c[2] - ojo[2], n = largo(x, y, z);
        float ang = (float) Math.acos(entre((x * dir[0] + y * dir[1] + z * dir[2]) / n, -1, 1));
        return ang < Math.atan2(rana.alto * .5f, n) + .02f;
    }

    /** golpe: punto del suelo tocado según la cámara AR, o null. */
    void tocar(float x, float y, float[] golpe) {
        if (!colocada) return;
        rayo(x, y);
        if (cazando) { toquePendiente[0] = x; toquePendiente[1] = y; hayToque = true; cazarToque(); return; }
        if (tocaRana()) { acariciar(true); return; }
        if (e.durmiendo || nubeT >= 0) return;
        if (!ar) {
            if (dir[1] > -.02f) return;
            float k = -ojo[1] / dir[1];
            v3[0] = ojo[0] + dir[0] * k; v3[1] = 0; v3[2] = ojo[2] + dir[2] * k;
            if (!enTerrario(v3[0], v3[2])) return;
            golpe = v3;
        }
        if (golpe == null) { aviso("sin_suelo"); return; }
        if (rana.estado == Rana.LENGUA) return;
        rana.sentada = false;
        viajar(golpe[0], golpe[1], golpe[2]);
        sigIdea = 7;
        chispa(Modelos.DESTELLO, golpe[0], golpe[1] + .01f, golpe[2], 0, .12f, 0, 0, .5f, .006f);
        o.sonido(Sonidos.TOQUE, .5f, 1.2f);
    }
    /** En el terrario rodea el pozo en vez de saltar sobre el agua. */
    private void viajar(float x, float y, float z) {
        hayLuego = false;
        float ax = rana.pos[0], az = rana.pos[2], dx = x - ax, dz = z - az, d = largo(dx, 0, dz), px = Modelos.POZO_X, pz = Modelos.POZO_Z;
        if (!ar && d > .01f) {
            float u = entre(((px - ax) * dx + (pz - az) * dz) / (d * d), 0, 1), cx = ax + dx * u - px, cz = az + dz * u - pz, c = largo(cx, 0, cz);
            if (c < Modelos.POZO_R + .1f) { // el pozo toca la orilla: siempre se rodea por el lado del centro
                float n = largo(px, 0, pz), r = Modelos.POZO_R + .15f;
                luego[0] = x; luego[1] = y; luego[2] = z;
                hayLuego = true;
                x = px - px / n * r; z = pz - pz / n * r;
            }
        }
        rana.ir(x, y, z);
    }
    private final float[] luego = new float[3];
    private boolean hayLuego;

    /** Arrastrar el dedo sobre la rana cuenta como caricia. */
    boolean frotar(float x, float y) {
        if (!colocada || cazando) return false;
        rayo(x, y);
        if (!tocaRana()) return false;
        acariciar(false);
        return true;
    }

    private void acariciar(boolean toque) {
        if (e.durmiendo) { if (toque) despertar(); return; }
        if (rana.estado != Rana.QUIETA && rana.estado != Rana.MIMO) return;
        if (tMimo > 0 && !toque) return;
        rana.poner(Rana.MIMO);
        if (tMimo <= 0) {
            tMimo = .55f;
            e.sumarAnimo(1.6f);
            e.mision(Estado.M_MIMAR, 1, true);
            if (azar.nextInt(3) == 0) e.ganarXp(1);
            float[] c = rana.centro;
            float k = rana.alto / .28f;
            for (int i = 0; i < 2; i++) chispa(Modelos.CORAZON, c[0] + al(.06f) * k, c[1] + .09f * k, c[2] + al(.06f) * k, al(.05f) * k, .16f * k, al(.05f) * k, 0, 1.1f, .0075f * k);
            o.sonido(toque ? Sonidos.CROAR : Sonidos.MIMO, .55f, 1 + al(.15f));
            o.vibrar(V_TOQUE);
        }
    }

    private void cazarToque() {
        if (!hayToque || rana.estado == Rana.LENGUA || rana.estado == Rana.SALTANDO) return;
        hayToque = false;
        rayo(toquePendiente[0], toquePendiente[1]);
        Bicho mejor = null;
        float menor = .105f;
        for (Bicho b : bichos) {
            if (b.preso || b.huye) continue;
            float a = anguloA(b.pos) - (float) Math.atan2(.02f * b.esc * rana.alto / .28f, .5f);
            if (b.tipo == Modelos.AVISPA) a += .02f; // ante la duda, el insecto bueno
            if (a < menor) { menor = a; mejor = b; }
        }
        if (mejor == null) { o.sonido(Sonidos.TOQUE, .35f, .7f); return; }
        presa = mejor;
        rana.lanzarLengua(mejor.pos);
        o.sonido(Sonidos.LENGUA, .8f, 1 + al(.1f));
    }

    /* ---------- Paso del tiempo ---------- */

    void actualizar(float dt) {
        dt = Math.min(dt, .1f);
        float k = rana.alto / .28f;
        e.pasar(dt, false);
        tMimo -= dt;
        rana.triste = e.triste() && !cazando;
        rana.cansada = e.energia < 12 && !cazando;
        if (colocada) {
            if (cazando) pasoCaza(dt, k); else if (!e.durmiendo) pasoLibre(dt, k);
            pasoBano(dt, k);
            if (presa != null && rana.estado == Rana.LENGUA) rana.seguirPresa(presa.pos);
            rana.actualizar(dt, e.durmiendo ? null : ojo);
            alMoverse(k);
            if (e.durmiendo && (tZeta -= dt) < 0) {
                tZeta = 1.15f;
                chispa(Modelos.ZETA, rana.centro[0], rana.centro[1] + .05f * k, rana.centro[2], .04f * k, .11f * k, 0, 0, 2.2f, .008f * k);
            }
        }
        pasoBichos(dt, k);
        pasoChispas(dt);
        if (!ar && noche() && (tLuci -= dt) < 0) {
            tLuci = .5f;
            float a = azar.nextFloat() * 6.28f, r = .35f + azar.nextFloat() * .55f;
            chispa(Modelos.DESTELLO, r * sen(a), .08f + azar.nextFloat() * .4f, r * cos(a), al(.05f), al(.03f), al(.05f), 0, 3.5f, .005f);
        }
        if (e.subio) {
            e.subio = false;
            o.evento("nivel", "{\"nivel\":" + e.nivel + "}");
            o.sonido(Sonidos.NIVEL, .9f, 1);
            o.vibrar(V_FIESTA);
            estrellas(14, k);
        }
        if (e.misionLista) { e.misionLista = false; o.evento("mision", "{}"); o.sonido(Sonidos.PREMIO, .8f, 1); }
    }

    private void alMoverse(float k) {
        if (rana.despego) o.sonido(Sonidos.SALTO, .55f, entre(1.15f / (float) Math.sqrt(k), .6f, 1.3f) + al(.08f));
        if (rana.aterrizo) {
            o.sonido(Sonidos.CAIDA, .5f, entre(1 / (float) Math.sqrt(k), .5f, 1.4f) + al(.1f));
            for (int i = 0; i < 6; i++) { float a = i * 1.047f; chispa(Modelos.CUBO, rana.pos[0] + .05f * k * sen(a), rana.pos[1] + .008f, rana.pos[2] + .05f * k * cos(a), .22f * k * sen(a), .1f * k, .22f * k * cos(a), .5f * k, .35f, .007f * k); }
            if (k > 2.5f) o.vibrar(V_GOLPE);
        }
        if (rana.lenguaLlego && presa != null) { presa.preso = true; if (presa.tipo == Modelos.AVISPA) picada(k); else captura(presa, k); }
        if (rana.lenguaVolvio && presa != null) {
            bichos.remove(presa);
            if (presa.comida) { e.comer(presa.tipo); rana.mascar(1.1f); o.sonido(Sonidos.MASCAR, .8f, 1 + al(.1f)); estrellas(4, k); o.vibrar(V_CAPTURA); }
            presa = null;
            if (cazando) cazarToque();
        }
        if (presa != null && presa.preso) System.arraycopy(rana.lenguaPunta, 0, presa.pos, 0, 3);
    }

    private void captura(Bicho b, float k) {
        if (b.comida) return;
        combo++;
        tCombo = 3.6f;
        mejorCombo = Math.max(mejorCombo, combo);
        int mult = Math.min(5, 1 + combo / 3), g = Estado.PUNTOS[Estado.RAREZA[b.tipo]] * mult;
        puntos += g;
        atrapados++;
        botin[b.tipo]++;
        boolean nuevo = e.total[b.tipo] == 0;
        e.atrapar(b.tipo);
        o.sonido(Estado.RAREZA[b.tipo] > 1 ? Sonidos.PREMIO : Sonidos.CAPTURA, .85f, Math.min(1.8f, 1 + .06f * combo));
        o.vibrar(V_CAPTURA);
        for (int i = 0; i < 6; i++) chispa(Modelos.DESTELLO, b.pos[0], b.pos[1], b.pos[2], al(.5f) * k, al(.5f) * k, al(.5f) * k, .3f * k, .45f, .006f * k);
        float[] s = enPantalla(b.pos);
        o.evento("punto", "{\"x\":" + r3(s[0]) + ",\"y\":" + r3(s[1]) + ",\"p\":" + g + ",\"m\":" + mult + ",\"b\":" + b.tipo + ",\"nuevo\":" + nuevo + "}");
        marcador();
    }
    private void picada(float k) {
        combo = 0;
        queda = Math.max(0, queda - 4);
        o.sonido(Sonidos.PICADA, .9f, 1);
        o.vibrar(V_GOLPE);
        rana.golpe(-9);
        float[] s = enPantalla(presa.pos);
        o.evento("picada", "{\"x\":" + r3(s[0]) + ",\"y\":" + r3(s[1]) + "}");
        marcador();
    }
    private static float r3(float v) { return Math.round(v * 1000) / 1000f; }

    private final float[] pan = new float[3];
    /** x, y de 0 a 1. El tercero es la distancia hacia adelante, negativa si queda atrás de la cámara. */
    float[] enPantalla(float[] p) {
        float w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
        float x = vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12], y = vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13];
        float d = Math.max(1e-3f, Math.abs(w));
        pan[0] = .5f + .5f * x / d; pan[1] = .5f - .5f * y / d; pan[2] = w;
        return pan;
    }

    private void pasoLibre(float dt, float k) {
        // comida servida: llega volando y se queda delante de la boca
        if (presa == null && !cola.isEmpty() && rana.estado == Rana.QUIETA && nubeT < 0) {
            Bicho b = nuevo(cola.remove(0));
            b.comida = true;
            b.vida = 99;
            float a = (float) Math.atan2(ojo[0] - rana.pos[0], ojo[2] - rana.pos[2]);
            rana.sentada = false;
            rana.mirarA(a);
            b.base[0] = rana.pos[0] + 1.25f * rana.alto * sen(a); b.base[1] = rana.pos[1] + rana.alto * .95f; b.base[2] = rana.pos[2] + 1.25f * rana.alto * cos(a);
            b.amp = .03f * k;
            b.vx = 1.1f * k; // entra desde un costado
            bichos.add(b);
            presa = b;
        }
        if (presa != null && presa.comida && !presa.preso && rana.estado == Rana.QUIETA && presa.t > 1.05f) { rana.lanzarLengua(presa.pos); o.sonido(Sonidos.LENGUA, .8f, 1); }

        if (rana.estado != Rana.QUIETA || presa != null || nubeT >= 0) return;
        if (hayLuego) { hayLuego = false; rana.ir(luego[0], luego[1], luego[2]); return; }
        sigIdea -= dt;
        if (sigIdea < 0) {
            sigIdea = 2.6f + azar.nextFloat() * 5;
            int n = azar.nextInt(100);
            if (rana.triste || rana.cansada) { if (n < 25) { rana.croar(); o.sonido(Sonidos.CROAR, .4f, .75f); } }
            else if (n < 42) pasear(k);
            else if (n < 62) { rana.croar(); o.sonido(Sonidos.CROAR, .6f, 1 + al(.12f)); chispa(Modelos.NOTA, rana.centro[0], rana.centro[1] + .1f * k, rana.centro[2], al(.06f) * k, .13f * k, 0, 0, 1.2f, .007f * k); }
            else if (n < 82) rana.sentada = !rana.sentada;
            else if (n < 90) rana.poner(Rana.SALUDO);
            else rana.mirarA((float) Math.atan2(ojo[0] - rana.pos[0], ojo[2] - rana.pos[2]));
        }
        tAviso -= dt;
        if (tAviso < 0) {
            tAviso = 45;
            String c = e.saciedad < 25 ? "hambre" : e.energia < 15 ? "sueno" : e.limpieza < 25 ? "sucia" : e.animo < 25 ? "aburrida" : null;
            if (c != null) aviso(c);
        }
    }
    private void pasear(float k) {
        for (int i = 0; i < 8; i++) {
            float a = azar.nextFloat() * 6.28f, r = (.18f + azar.nextFloat() * .4f) * Math.min(2, k);
            float x = rana.pos[0] + r * sen(a), z = rana.pos[2] + r * cos(a);
            boolean libre = true;
            for (int j = 1; j <= 6 && libre; j++) libre = suelo.hay(Mat.mezcla(rana.pos[0], x, j / 6f), rana.pos[1], Mat.mezcla(rana.pos[2], z, j / 6f));
            if (!libre) continue;
            rana.sentada = false;
            rana.ir(x, rana.pos[1], z);
            return;
        }
    }

    private void pasoBano(float dt, float k) {
        if (nubeT < 0) return;
        nubeT += dt;
        float sube = nubeT < .5f ? Mat.suave(nubeT * 2) : nubeT > 5.5f ? Mat.suave((6 - nubeT) * 2) : 1;
        nube[0] = rana.pos[0]; nube[2] = rana.pos[2];
        nube[1] = rana.pos[1] + rana.alto * (2.5f - .8f * sube);
        if (nubeT > .6f && nubeT < 5.4f) {
            lluvia += dt * 46;
            while (lluvia > 1) { lluvia--; chispa(Modelos.GOTA, nube[0] + al(.15f) * k, nube[1] - .01f, nube[2] + al(.1f) * k, 0, -.7f * k, 0, 2.4f * k, .34f, .0055f * k); }
            e.limpieza = Math.min(100, e.limpieza + dt * 21);
        }
        if (nubeT > 6) {
            nubeT = -1;
            e.limpieza = 100;
            e.sumarAnimo(5);
            e.mision(Estado.M_BANAR, 1, true);
            e.ganarXp(8);
            rana.poner(Rana.CELEBRAR);
            estrellas(8, k);
            o.sonido(Sonidos.PREMIO, .7f, 1);
        }
    }

    private Bicho nuevo(int tipo) {
        Bicho b = new Bicho();
        b.tipo = tipo;
        b.f1 = azar.nextFloat() * 6.28f; b.f2 = azar.nextFloat() * 6.28f; b.f3 = azar.nextFloat() * 6.28f;
        b.esc = tipo == 8 ? 1.15f : tipo == 1 ? 1.05f : 1;
        return b;
    }

    private void pasoCaza(float dt, float k) {
        queda -= dt;
        if (combo > 0 && (tCombo -= dt) < 0) { combo = 0; marcador(); }
        if (queda <= 0) { if (rana.estado != Rana.LENGUA) terminarCaza(false); return; }
        int seg = (int) Math.ceil(queda);
        if (seg != (int) Math.ceil(queda + dt)) { marcador(); if (seg <= 5) o.sonido(Sonidos.TIC, .7f, 1); }
        sigBicho -= dt;
        int vivos = 0;
        for (Bicho b : bichos) if (!b.huye) vivos++;
        float apuro = 1 - queda / DURA_CAZA; // al final salen más y más rápidos
        if (vivos < 4 + (int) (apuro * 3) && sigBicho < 0) {
            sigBicho = .55f - .25f * apuro;
            Bicho b = nuevo(sortear());
            float lado = ar ? .85f : .18f, lat = al(lado) * k, prof = (ar ? al(.45f) : .05f + al(.2f)) * k;
            float s = sen(frente), c = cos(frente);
            b.base[0] = rana.pos[0] + lat * c + prof * s;
            b.base[1] = rana.pos[1] + (.2f + azar.nextFloat() * (ar ? .75f : .36f)) * k;
            b.base[2] = rana.pos[2] - lat * s + prof * c;
            b.amp = (.06f + .05f * azar.nextFloat() + .04f * apuro) * k * (Estado.RAREZA.length > b.tipo ? 1 + .25f * Estado.RAREZA[b.tipo] : 1);
            b.vida = b.tipo < Modelos.BICHOS && Estado.RAREZA[b.tipo] == 3 ? 4 : 5 + azar.nextFloat() * 4;
            bichos.add(b);
        }
        int borde = 0;
        for (Bicho b : bichos) {
            if (b.tipo == Modelos.AVISPA || b.huye || b.preso) continue;
            float[] s = enPantalla(b.pos);
            if (s[2] > 0 && s[0] > 0 && s[0] < 1) continue;
            borde |= s[2] > 0 ? (s[0] < .5f ? 1 : 2) : (s[0] < .5f ? 2 : 1);
        }
        if (borde != bordeAntes) { bordeAntes = borde; o.evento("borde", "{\"b\":" + borde + "}"); }
    }

    private int sortear() {
        if (azar.nextInt(100) < 13) return Modelos.AVISPA;
        int n = azar.nextInt(1000), r = n < 12 + 2 * Math.min(10, e.nivel) ? 3 : n < 130 ? 2 : n < 380 ? 1 : 0;
        if (r == 2 && noche() && azar.nextBoolean()) return 9;
        int t;
        do t = azar.nextInt(Modelos.BICHOS); while (Estado.RAREZA[t] != r);
        return t;
    }

    private void pasoBichos(float dt, float k) {
        for (int i = bichos.size() - 1; i >= 0; i--) {
            Bicho b = bichos.get(i);
            b.t += dt;
            b.aleteo += dt * (b.tipo == 8 || b.tipo == 3 ? 11 : 60);
            float e1 = k * .0062f * b.esc * Mat.suave(b.t * 4);
            if (!b.preso) {
                float w = b.comida ? 1.4f : 1.7f + .5f * (b.tipo % 3), ax = b.pos[0], az = b.pos[2], entra = b.vx * (float) Math.exp(-b.t * 4.5f);
                float s = sen(frente + 1.57f), c = cos(frente + 1.57f);
                if (!b.comida && b.t > b.vida) { b.huye = true; b.base[1] += dt * .9f * k; }
                float px = b.base[0] + b.amp * (sen(b.t * w + b.f1) + .5f * sen(b.t * w * 2.3f + b.f2)), pz = b.base[2] + b.amp * (cos(b.t * w * .9f + b.f2) + .4f * sen(b.t * w * 1.9f + b.f1));
                if (!ar && !b.comida) { // en el terrario vuelan dentro de lo que se ve
                    float l = (px - rana.pos[0]) * s + (pz - rana.pos[2]) * c, m = l / (float) Math.sqrt(1 + l * l / .0441f) - l;
                    px += m * s; pz += m * c;
                }
                b.pos[0] = px + entra * s;
                b.pos[1] = b.base[1] + b.amp * .8f * sen(b.t * w * 1.37f + b.f3) + entra * .4f;
                b.pos[2] = pz + entra * c;
                float dx = b.pos[0] - ax, dz = b.pos[2] - az;
                if (b.t > dt * 1.5f && largo(dx, 0, dz) > 1e-5f) b.giro += Mat.giroCorto((float) Math.atan2(dx, dz) - b.giro) * Math.min(1, dt * 9);
                if (b.huye && b.t > b.vida + 1.4f) { bichos.remove(i); continue; }
            }
            Mat.identidad(b.m);
            Mat.mover(b.m, b.pos[0], b.pos[1], b.pos[2]);
            Mat.girarY(b.m, b.giro);
            Mat.girarX(b.m, -.15f);
            Mat.escalar(b.m, e1, e1, e1);
        }
    }

    /* ---------- Partículas ---------- */

    private float al(float a) { return (azar.nextFloat() * 2 - 1) * a; }
    void chispa(int tipo, float x, float y, float z, float vx, float vy, float vz, float g, float dura, float esc) {
        if (chispas.size() > 90) return;
        Chispa c = new Chispa();
        c.tipo = tipo; c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz; c.g = g; c.dura = dura; c.esc = esc;
        c.giro = tipo == Modelos.CUBO || tipo == Modelos.DESTELLO ? al(3) : al(.3f);
        chispas.add(c);
    }
    private void estrellas(int n, float k) {
        for (int i = 0; i < n; i++) { float a = i * 6.283f / n; chispa(Modelos.ESTRELLA, rana.centro[0], rana.centro[1], rana.centro[2], .35f * k * sen(a), (.35f + al(.15f)) * k, .35f * k * cos(a), .8f * k, .9f, .0055f * k); }
    }
    private void pasoChispas(float dt) {
        for (int i = chispas.size() - 1; i >= 0; i--) {
            Chispa c = chispas.get(i);
            c.t += dt;
            if (c.t > c.dura) { chispas.remove(i); continue; }
            c.vy -= c.g * dt;
            c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
            if (c.tipo == Modelos.ZETA || c.tipo == Modelos.CORAZON) c.x += .02f * sen(c.t * 5 + c.giro * 9) * dt;
        }
    }
}
