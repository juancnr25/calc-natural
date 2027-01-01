package pe.jc.rana;

import static pe.jc.rana.Mat.cos;
import static pe.jc.rana.Mat.entre;
import static pe.jc.rana.Mat.mezcla;
import static pe.jc.rana.Mat.sen;
import static pe.jc.rana.Mat.suave;

/** Esqueleto, poses y movimiento de la rana. Las decisiones las toma Mundo. */
final class Rana {
    static final int QUIETA = 0, SALTANDO = 1, LENGUA = 2, DORMIDA = 3, BANO = 4, MIMO = 5, SALUDO = 6, BAILE = 7, VOLTERETA = 8, CELEBRAR = 9, NEGAR = 10, CAER = 11;

    // índices de la pose
    private static final int T_RX = 0, T_RZ = 1, T_RY = 2, C_RX = 3, C_RY = 4, C_RZ = 5, BOCA = 6, PAR_I = 7, PAR_D = 8,
            BI = 9, BD = 13, MI = 17, MD = 21, PISO = 25, MUN = 26, TOTAL = 27; // brazo: adelante, afuera, codo adelante, codo afuera · pierna: adelante, afuera, rodilla, punta

    final float[] pos = new float[3];
    final float[] huesos = new float[Modelos.HUESOS * 16];
    final float[] boca = new float[3], lenguaPunta = new float[3], centro = new float[3];
    float giro, alto = .28f, aire, lengua;
    int estado = QUIETA;
    float te;
    boolean triste, sentada, cansada, aterrizo, despego, lenguaLlego, lenguaVolvio, termino;

    private final float[] meta = new float[TOTAL], pose = new float[TOTAL];
    private final float[] m = new float[16], raiz = new float[16], tmp = new float[16], p3 = new float[3];
    private float t, aplasta = 1, vAplasta, vuelta, parpadeo = 2, masca, croar, sube;
    private float miraY, miraX;
    // salto en curso
    private final float[] desde = new float[3], hasta = new float[3], destino = new float[3];
    private boolean hayDestino;
    private float tSalto, durSalto, arco, giroMeta;
    private final float[] presa = new float[3];
    private boolean lenguaAlta, avisada;

    Rana() { metaDePie(); System.arraycopy(meta, 0, pose, 0, TOTAL); }

    float escala() { return alto / Modelos.ALTO; }
    boolean ocupada() { return estado != QUIETA; }

    void poner(int e) { estado = e; te = 0; termino = false; }

    void ir(float x, float y, float z) {
        destino[0] = x; destino[1] = y; destino[2] = z;
        hayDestino = true;
        if (estado != SALTANDO) saltar();
    }
    void parar() { hayDestino = false; }

    private void saltar() {
        float dx = destino[0] - pos[0], dy = destino[1] - pos[1], dz = destino[2] - pos[2], d = Mat.largo(dx, 0, dz), k = alto / .28f;
        float paso = Math.min(d, .30f * k);
        if (Math.abs(dy) > .04f) { if (d < .9f * k) paso = d; else dy = 0; } // los cambios de altura se hacen de un solo brinco
        if (d > .01f) giroMeta = (float) Math.atan2(dx, dz);
        System.arraycopy(pos, 0, desde, 0, 3);
        float f = d < 1e-4f ? 0 : paso / d;
        hasta[0] = pos[0] + dx * f; hasta[1] = pos[1] + dy; hasta[2] = pos[2] + dz * f;
        if (paso >= d - .01f) { hayDestino = false; hasta[1] = destino[1]; }
        arco = .11f * k + .28f * paso + Math.abs(dy) * .45f;
        durSalto = .30f + .22f * Math.min(2, (paso + Math.abs(dy)) / (.5f * k));
        tSalto = -.12f;
        poner(SALTANDO);
    }

    /** Cae desde arriba hasta donde está puesta. */
    void caer() { poner(CAER); aire = alto * 5; }

    void lanzarLengua(float[] a) {
        System.arraycopy(a, 0, presa, 0, 3);
        giroMeta = (float) Math.atan2(a[0] - pos[0], a[2] - pos[2]);
        lenguaAlta = a[1] - pos[1] > alto * 1.55f;
        avisada = false;
        poner(LENGUA);
    }
    void seguirPresa(float[] a) { if (estado == LENGUA && !avisada) System.arraycopy(a, 0, presa, 0, 3); }

    void mascar(float s) { masca = s; }
    void croar() { croar = .7f; }
    void golpe(float v) { vAplasta += v; }

    void actualizar(float dt, float[] ojo) {
        t += dt;
        te += dt;
        aterrizo = despego = lenguaLlego = lenguaVolvio = false;
        float vel = 13;
        switch (estado) {
            case SALTANDO: vel = 26; moverSalto(dt); break;
            case LENGUA: vel = 30; moverLengua(); break;
            case CAER:
                aire -= dt * (alto * 9);
                metaAire(.6f);
                if (aire <= 0) { aire = 0; aterrizo = true; golpe(-7); poner(CELEBRAR); }
                break;
            case DORMIDA: vel = 5; metaAgachada(1); meta[C_RX] += .42f; meta[BOCA] = 0; meta[PAR_I] = meta[PAR_D] = 1; meta[T_RX] += .03f * sen(t * 1.6f); break;
            case BANO: {
                metaDePie();
                float b = t * 7;
                meta[T_RZ] = .14f * sen(b); meta[C_RZ] = -.2f * sen(b); meta[BOCA] = 1; meta[PAR_I] = meta[PAR_D] = .85f; meta[C_RX] = -.3f;
                brazo(BI, .2f, 1.95f + .25f * sen(b * 2), .2f, .35f); brazo(BD, .2f, 1.95f - .25f * sen(b * 2), .2f, .35f);
                break;
            }
            case MIMO: {
                metaDePie();
                meta[PAR_I] = meta[PAR_D] = .92f; meta[BOCA] = .55f; meta[C_RZ] = .22f * sen(t * 5); meta[C_RX] = -.12f; meta[T_RZ] = .07f * sen(t * 5 + 1);
                brazo(BI, .8f, .35f, 1.2f, -.2f); brazo(BD, .8f, .35f, 1.2f, -.2f);
                if (te > .9f) fin();
                break;
            }
            case SALUDO:
                metaDePie();
                meta[BOCA] = 1; meta[C_RZ] = -.15f;
                brazo(BD, .1f, 1.95f, .1f, .35f + .45f * sen(t * 13));
                if (te > 1.8f) fin();
                break;
            case BAILE: {
                metaDePie();
                float b = te * 7.8f, s = sen(b), c = Math.abs(cos(b));
                meta[T_RZ] = .2f * s; meta[C_RZ] = -.28f * s; meta[T_RY] = .35f * sen(b * .5f); meta[BOCA] = .6f + .4f * c;
                brazo(BI, .5f, s > 0 ? 2.05f : .7f, .9f, 0); brazo(BD, .5f, s > 0 ? .7f : 2.05f, .9f, 0);
                pierna(MI, s > 0 ? 1.1f : .1f, .25f, s > 0 ? 1.3f : .2f, 0); pierna(MD, s > 0 ? .1f : 1.1f, .25f, s > 0 ? .2f : 1.3f, 0);
                aire = alto * .07f * c;
                if (te > 4.1f) { aire = 0; fin(); }
                break;
            }
            case VOLTERETA: {
                vel = 24;
                float u = (te - .18f) / .72f;
                if (u < 0) { metaAgachada(.6f); aplastaA(.8f, dt); }
                else if (u < 1) {
                    if (aire == 0) despego = true;
                    metaAire(.2f);
                    pierna(MI, 1.7f, .2f, 2f, 0); pierna(MD, 1.7f, .2f, 2f, 0); meta[T_RX] = .5f;
                    aire = Math.max(1e-4f, alto * 1.9f * 4 * u * (1 - u));
                    vuelta = (float) (2 * Math.PI) * suave(u);
                } else { aire = 0; vuelta = 0; aterrizo = true; golpe(-6); poner(CELEBRAR); }
                break;
            }
            case CELEBRAR: { // la pose de la lámina: puño arriba, ojos cerrados y una pierna al aire
                metaDePie();
                float b = Math.abs(sen(te * 6.5f));
                meta[T_RZ] = -.16f; meta[C_RZ] = -.2f; meta[C_RX] = -.15f; meta[BOCA] = 1; meta[PAR_I] = meta[PAR_D] = .8f; meta[T_RY] = -.3f;
                brazo(BD, .25f, 1.9f + .15f * b, .2f, .75f); brazo(BI, .5f, .95f, 1.3f, 0);
                pierna(MD, .9f, .35f, 1.5f, .3f);
                aire = alto * .13f * b;
                if (te > 1.45f) { aire = 0; fin(); }
                break;
            }
            case NEGAR:
                metaDePie();
                meta[BOCA] = .05f; meta[C_RY] = .55f * sen(te * 11); brazo(BI, 1.1f, .2f, 1.6f, -.6f); brazo(BD, 1.1f, .2f, 1.6f, -.6f);
                if (te > 1.1f) fin();
                break;
            default: quieta();
        }
        if (estado != LENGUA) lengua = Math.max(0, lengua - dt * 9);

        // mirada hacia el jugador
        boolean atiende = estado == QUIETA || estado == MIMO || estado == SALUDO || estado == CELEBRAR;
        float my = 0, mx = 0;
        if (atiende && ojo != null) {
            float dx = ojo[0] - pos[0], dz = ojo[2] - pos[2], dy = ojo[1] - (pos[1] + alto * .75f);
            my = Mat.giroCorto((float) Math.atan2(dx, dz) - giro);
            mx = (float) Math.atan2(dy, Mat.largo(dx, 0, dz));
            if (Math.abs(my) > 1.9f) { my = 0; mx = 0; }
            my = entre(my, -.95f, .95f); mx = entre(mx, -.35f, .55f);
            if (triste) { my *= .4f; mx = 0; }
        }
        float km = 1 - (float) Math.exp(-7 * dt);
        miraY += (my - miraY) * km; miraX += (mx - miraX) * km;

        if (masca > 0) { masca -= dt; meta[BOCA] = .5f + .5f * sen(t * 26); meta[PAR_I] = meta[PAR_D] = .5f; }
        if (croar > 0) { croar -= dt; meta[BOCA] = Math.max(meta[BOCA], .6f + .4f * sen(t * 40)); meta[C_RX] -= .25f; }
        parpadeo -= dt;
        if (parpadeo < 0) { if (parpadeo < -.13f) parpadeo = 1.6f + 3.4f * (float) Math.random(); else meta[PAR_I] = meta[PAR_D] = 1; }

        float k = 1 - (float) Math.exp(-vel * dt), kp = 1 - (float) Math.exp(-34 * dt);
        for (int i = 0; i < TOTAL; i++) pose[i] += (meta[i] - pose[i]) * (i == PAR_I || i == PAR_D || i == BOCA ? kp : k);
        giro += Mat.giroCorto(giroMeta - giro) * (1 - (float) Math.exp(-(estado == LENGUA ? 24 : 11) * dt));

        float paso = Math.min(dt, .02f);
        for (float r = dt; r > 0; r -= paso) { vAplasta += (-(aplasta - 1) * 420 - vAplasta * 17) * paso; aplasta += vAplasta * paso; }
        aplasta = entre(aplasta, .55f, 1.35f);
        armar();
    }

    void mirarA(float ang) { giroMeta = ang; }
    private void fin() { poner(QUIETA); termino = true; }
    private void aplastaA(float v, float dt) { aplasta += (v - aplasta) * Math.min(1, dt * 20); }

    private void moverSalto(float dt) {
        tSalto += dt;
        if (tSalto < 0) { metaAgachada(.55f); aplastaA(.82f, dt); return; }
        float u = Math.min(1, tSalto / durSalto);
        if (aire == 0 && u > 0 && u < 1) { despego = true; golpe(5); }
        metaAire(u);
        for (int i = 0; i < 3; i += 2) pos[i] = mezcla(desde[i], hasta[i], u);
        pos[1] = mezcla(desde[1], hasta[1], u);
        aire = Math.max(1e-4f, arco * 4 * u * (1 - u));
        if (u >= 1) {
            aire = 0;
            aterrizo = true;
            golpe(-5.5f);
            if (hayDestino) saltar(); else fin();
        }
    }

    private void moverLengua() {
        metaAgachada(.35f);
        meta[BOCA] = 1.15f; meta[T_RX] = .15f;
        float dx = presa[0] - pos[0], dz = presa[2] - pos[2], dy = presa[1] - pos[1] - aire - alto * .65f;
        meta[C_RX] = -entre((float) Math.atan2(dy, Mat.largo(dx, 0, dz)), -.6f, .9f);
        if (lenguaAlta) {
            float u = entre(te / .42f, 0, 1);
            if (aire == 0 && u < .2f) { despego = true; golpe(5); }
            aire = Math.max(1e-4f, alto * .9f * 4 * u * (1 - u));
            metaAire(u);
            meta[BOCA] = 1.15f;
            if (u >= 1) aire = 0;
        }
        float ida = te - .07f;
        lengua = ida < 0 ? 0 : ida < .08f ? ida / .08f : Math.max(0, 1 - (ida - .1f) / .12f);
        if (ida >= .08f && !avisada) { avisada = true; lenguaLlego = true; }
        if (te > (lenguaAlta ? .44f : .32f)) { aire = 0; lengua = 0; lenguaVolvio = true; if (lenguaAlta) { aterrizo = true; golpe(-4); } fin(); }
    }

    private void quieta() {
        if (sentada || cansada) metaAgachada(1); else metaDePie();
        float r = sen(t * 2.4f);
        meta[T_RX] += .025f * r; meta[C_RX] -= .02f * r;
        meta[BI + 1] += .05f * r; meta[BD + 1] += .05f * r;
        if (triste) { meta[BOCA] = .04f; meta[C_RX] = .42f; meta[T_RX] += .12f; meta[PAR_I] = meta[PAR_D] = .45f; brazo(BI, .15f, .25f, .1f, 0); brazo(BD, .15f, .25f, .1f, 0); }
        else if (cansada) { meta[BOCA] = .1f; meta[PAR_I] = meta[PAR_D] = .6f + .2f * sen(t * .8f); }
    }

    private void brazo(int i, float adelante, float afuera, float codoAd, float codoAf) { meta[i] = adelante; meta[i + 1] = afuera; meta[i + 2] = codoAd; meta[i + 3] = codoAf; }
    private void pierna(int i, float adelante, float afuera, float rodilla, float punta) { meta[i] = adelante; meta[i + 1] = afuera; meta[i + 2] = rodilla; meta[i + 3] = punta; }

    private void metaDePie() {
        java.util.Arrays.fill(meta, 0);
        meta[BOCA] = .95f;
        brazo(BI, .12f, .82f, .25f, -.5f); brazo(BD, .12f, .82f, .25f, -.5f);
        pierna(MI, .3f, .3f, .45f, 0); pierna(MD, .3f, .3f, .45f, 0);
    }
    /** La posición de salto de la lámina: cuatro patas en el suelo. */
    private void metaAgachada(float f) {
        metaDePie();
        mez(T_RX, 1.0f, f); mez(C_RX, -.95f, f); mez(BOCA, .5f, f);
        mez(BI, 1.32f, f); mez(BI + 1, .55f, f); mez(BI + 2, -.05f, f); mez(BI + 3, -.1f, f);
        mez(BD, 1.32f, f); mez(BD + 1, .55f, f); mez(BD + 2, -.05f, f); mez(BD + 3, -.1f, f);
        mez(MI, 1.35f, f); mez(MI + 1, .75f, f); mez(MI + 2, 2.1f, f);
        mez(MD, 1.35f, f); mez(MD + 1, .75f, f); mez(MD + 2, 2.1f, f);
        meta[PISO] = f;
        mez(MUN, 1.25f, f);
    }
    private void metaAire(float u) {
        metaDePie();
        float e = 1 - suave(Math.max(0, u - .55f) / .45f); // estira y al final recoge las patas para caer
        meta[T_RX] = .45f * e; meta[C_RX] = -.4f * e; meta[BOCA] = 1;
        brazo(BI, .5f, 1.55f, .2f, .1f); brazo(BD, .5f, 1.55f, .2f, .1f);
        pierna(MI, mezcla(1.1f, -.75f, e), .45f, mezcla(1.5f, .45f, e), mezcla(0, .75f, e));
        pierna(MD, mezcla(1.1f, -.35f, e), .45f, mezcla(1.5f, .25f, e), mezcla(0, .6f, e));
    }
    private void mez(int i, float v, float f) { meta[i] = mezcla(meta[i], v, f); }

    /* ---------- Matrices ---------- */

    private void armar() {
        float[] h = huesos, q = pose;
        // torso, cabeza y mandíbula, en cubos y con la cadera en su sitio
        Mat.identidad(m);
        Mat.mover(m, 0, 9, -1);
        Mat.girarY(m, q[T_RY]); Mat.girarX(m, q[T_RX]); Mat.girarZ(m, q[T_RZ]);
        Mat.copiar(h, Modelos.TORSO * 16, m, 0);
        Mat.mover(m, 0, 8, 0);
        Mat.girarY(m, q[C_RY] + miraY); Mat.girarX(m, q[C_RX] - miraX); Mat.girarZ(m, q[C_RZ]);
        Mat.copiar(h, Modelos.CABEZA * 16, m, 0);
        float b = entre(q[BOCA], 0, 1.3f);
        Mat.mover(m, 0, 2 + 2.9f * (1 - Math.min(1, b)), 0);
        Mat.girarX(m, Math.max(0, b - .55f) * .2f);
        float cierre = 1 - .03f * (1 - Math.min(1, b));
        Mat.escalar(m, cierre, 1, cierre);
        Mat.copiar(h, Modelos.MANDIBULA * 16, m, 0);
        for (int l = 0; l < 2; l++) {
            float s = l == 0 ? 1 : -1, cae = entre(q[PAR_I + l], 0, 1);
            System.arraycopy(h, Modelos.CABEZA * 16, m, 0, 16);
            Mat.mover(m, 7.01f * s, 12.05f, 6.05f);
            if (cae < .04f) Mat.escalar(m, 0, 0, 0); else Mat.escalar(m, 1, cae, 1);
            Mat.copiar(h, (Modelos.PARP_I + l) * 16, m, 0);

            int i = l == 0 ? BI : BD, hb = l == 0 ? Modelos.BRAZO_I : Modelos.BRAZO_D;
            System.arraycopy(h, Modelos.TORSO * 16, m, 0, 16);
            Mat.mover(m, 5.6f * s, 7, .5f);
            Mat.girarX(m, -q[i]); Mat.girarZ(m, q[i + 1] * s);
            Mat.copiar(h, hb * 16, m, 0);
            Mat.mover(m, 0, -4.6f, 0);
            Mat.girarZ(m, q[i + 3] * s); Mat.girarX(m, -q[i + 2]);
            Mat.copiar(h, (hb + 1) * 16, m, 0);
            Mat.mover(m, 0, -4, 0);
            Mat.girarX(m, -q[MUN]);
            Mat.copiar(h, (Modelos.MANO_I + l) * 16, m, 0);

            i = l == 0 ? MI : MD;
            int hm = l == 0 ? Modelos.MUSLO_I : Modelos.MUSLO_D;
            Mat.identidad(m);
            Mat.mover(m, 3.1f * s, 9, -1);
            Mat.girarY(m, q[i + 1] * s * .9f); Mat.girarZ(m, .12f * s); Mat.girarX(m, -q[i]);
            Mat.copiar(h, hm * 16, m, 0);
            Mat.mover(m, 0, -4, 0);
            Mat.girarX(m, q[i + 2]);
            Mat.copiar(h, (hm + 1) * 16, m, 0);
            Mat.mover(m, 0, -3.4f, 0);
            Mat.girarX(m, q[i] - q[i + 2] + q[i + 3]); Mat.girarZ(m, -.12f * s);
            Mat.copiar(h, (hm + 2) * 16, m, 0);
        }
        float min = 99;
        for (int hp = Modelos.PIE_I; hp <= Modelos.PIE_D; hp += 3) {
            Mat.punto(p3, h, hp * 16, 0, -2, -2); min = Math.min(min, p3[1]);
            Mat.punto(p3, h, hp * 16, 0, -2, 6.5f); min = Math.min(min, p3[1]);
        }
        float manos = 99;
        for (int ha = Modelos.MANO_I; ha <= Modelos.MANO_D; ha++) { Mat.punto(p3, h, ha * 16, 0, -3, -1.8f); manos = Math.min(manos, p3[1]); Mat.punto(p3, h, ha * 16, 0, -5.8f, -.9f); manos = Math.min(manos, p3[1]); }
        min = mezcla(min, Math.min(min, manos), pose[PISO]);
        sube = -min;

        float e = escala(), ancho = 1 + (1 - aplasta) * .55f;
        Mat.identidad(raiz);
        Mat.mover(raiz, pos[0], pos[1] + aire, pos[2]);
        Mat.girarY(raiz, giro);
        Mat.escalar(raiz, e * ancho, e * aplasta, e * ancho);
        Mat.mover(raiz, 0, sube, 0);
        if (vuelta != 0) { Mat.mover(raiz, 0, 14, 0); Mat.girarX(raiz, -vuelta); Mat.mover(raiz, 0, -14, 0); }
        for (int i = 0; i < Modelos.HUESOS; i++) {
            Mat.por(tmp, 0, raiz, 0, h, i * 16);
            Mat.copiar(h, i * 16, tmp, 0);
        }
        Mat.punto(boca, h, Modelos.CABEZA * 16, 0, 3, 7);
        Mat.punto(centro, h, Modelos.CABEZA * 16, 0, 2, 0);
        for (int i = 0; i < 3; i++) lenguaPunta[i] = mezcla(boca[i], presa[i], lengua);
    }
}
