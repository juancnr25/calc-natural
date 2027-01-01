package pe.jc.rana;

import java.util.Random;

/** Efectos sintetizados al abrir la app: sin archivos de audio y sin descargas. */
final class Sonidos {
    private Sonidos() {}
    static final int HZ = 22050;
    static final int CROAR = 0, SALTO = 1, CAIDA = 2, LENGUA = 3, CAPTURA = 4, PICADA = 5, MASCAR = 6, LLUVIA = 7, DORMIR = 8, PREMIO = 9, NIVEL = 10,
            INICIO = 11, FIN = 12, TIC = 13, TOQUE = 14, MIMO = 15, BAILE = 16, DIA = 17, NOCHE = 18, TOTAL = 19;

    static short[] crear(int cual) {
        switch (cual) {
            case CROAR: { float[] s = mudo(.52f); croar(s, 0, .17f, 205, 1); croar(s, .22f, .26f, 185, 1); return cerrar(s, .85f); }
            case SALTO: { float[] s = mudo(.2f); barrido(s, 0, .18f, 240, 620, .6f, 0); return cerrar(s, .6f); }
            case CAIDA: { float[] s = mudo(.18f); barrido(s, 0, .14f, 190, 70, .9f, 0); ruido(s, 0, .06f, .35f, .18f, 1); return cerrar(s, .7f); }
            case LENGUA: { float[] s = mudo(.2f); barrido(s, 0, .09f, 320, 1250, .5f, 1); barrido(s, .09f, .1f, 1250, 380, .4f, 1); ruido(s, 0, .05f, .3f, .5f, 2); return cerrar(s, .6f); }
            case CAPTURA: { float[] s = mudo(.24f); nota(s, 0, .1f, 784, .6f); nota(s, .07f, .16f, 1175, .6f); return cerrar(s, .6f); }
            case PICADA: { float[] s = mudo(.4f); for (int i = 0; i < 3; i++) barrido(s, i * .07f, .1f, 180 - i * 25, 120 - i * 20, .7f, 2); return cerrar(s, .7f); }
            case MASCAR: { float[] s = mudo(.9f); for (int i = 0; i < 4; i++) { ruido(s, i * .21f, .07f, .7f, .22f, 3 + i); barrido(s, i * .21f, .08f, 300, 150, .4f, 0); } return cerrar(s, .6f); }
            case LLUVIA: { float[] s = mudo(5.4f); lluvia(s); return cerrar(s, .45f); }
            case DORMIR: { float[] s = mudo(1.3f); nota(s, 0, .5f, 523, .5f); nota(s, .25f, .5f, 392, .5f); nota(s, .5f, .8f, 330, .5f); return cerrar(s, .5f); }
            case PREMIO: { float[] s = mudo(.6f); int[] n = {659, 784, 988, 1319}; for (int i = 0; i < 4; i++) nota(s, i * .07f, .34f, n[i], .5f); return cerrar(s, .6f); }
            case NIVEL: { float[] s = mudo(1.3f); int[] n = {523, 659, 784, 1047, 784, 1047}; for (int i = 0; i < 6; i++) nota(s, i * .11f, i == 5 ? .7f : .2f, n[i], .55f); nota(s, .55f, .7f, 659, .3f); return cerrar(s, .7f); }
            case INICIO: { float[] s = mudo(.6f); nota(s, 0, .12f, 523, .5f); nota(s, .14f, .12f, 523, .5f); nota(s, .28f, .3f, 784, .6f); return cerrar(s, .6f); }
            case FIN: { float[] s = mudo(.9f); int[] n = {784, 659, 784, 1047}; for (int i = 0; i < 4; i++) nota(s, i * .12f, i == 3 ? .5f : .14f, n[i], .55f); return cerrar(s, .6f); }
            case TIC: { float[] s = mudo(.06f); nota(s, 0, .05f, 1400, .6f); return cerrar(s, .5f); }
            case TOQUE: { float[] s = mudo(.07f); barrido(s, 0, .06f, 700, 950, .5f, 0); return cerrar(s, .4f); }
            case MIMO: { float[] s = mudo(.3f); for (int i = 0; i < 5; i++) barrido(s, i * .05f, .04f, 260 + i * 12, 300 + i * 12, .5f, 1); return cerrar(s, .4f); }
            case BAILE: return baile();
            case DIA: return ambiente(false);
            default: return ambiente(true);
        }
    }

    private static float[] mudo(float seg) { return new float[(int) (seg * HZ)]; }
    private static float env(float u, float ataque) { return u < ataque ? u / ataque : (float) Math.pow(1 - (u - ataque) / (1 - ataque), 1.6); }

    private static void croar(float[] s, float en, float dura, float f, float vol) {
        int o = (int) (en * HZ), n = (int) (dura * HZ);
        double a = 0;
        for (int i = 0; i < n && o + i < s.length; i++) {
            float u = i / (float) n, t = i / (float) HZ;
            a += 2 * Math.PI * f * (1 + .25 * u) / HZ;
            double pulso = .35 + .65 * Math.pow(.5 + .5 * Math.sin(2 * Math.PI * 38 * t), 2);
            double v = Math.sin(a) + .6 * Math.sin(2 * a) + .5 * Math.sin(3 * a + .4) + .3 * Math.sin(5 * a);
            s[o + i] += (float) (v * .4 * pulso) * env(u, .12f) * vol;
        }
    }
    /** forma: 0 seno, 1 triangular, 2 sierra. */
    private static void barrido(float[] s, float en, float dura, float f0, float f1, float vol, int forma) {
        int o = (int) (en * HZ), n = (int) (dura * HZ);
        double a = 0;
        for (int i = 0; i < n && o + i < s.length; i++) {
            float u = i / (float) n;
            a += (f0 + (f1 - f0) * u) / HZ;
            double p = a - Math.floor(a), v = forma == 0 ? Math.sin(2 * Math.PI * p) : forma == 1 ? 4 * Math.abs(p - .5) - 1 : 2 * p - 1;
            s[o + i] += (float) v * vol * env(u, .08f);
        }
    }
    private static void nota(float[] s, float en, float dura, float f, float vol) {
        int o = (int) (en * HZ), n = (int) (dura * HZ);
        for (int i = 0; i < n && o + i < s.length; i++) {
            float u = i / (float) n;
            double a = 2 * Math.PI * f * i / HZ;
            s[o + i] += (float) (Math.sin(a) + .35 * Math.sin(2 * a) * (1 - u) + .18 * Math.sin(4 * a) * Math.max(0, 1 - 4 * u)) * vol * .6f * env(u, .03f);
        }
    }
    private static void ruido(float[] s, float en, float dura, float vol, float filtro, int semilla) {
        Random r = new Random(semilla);
        int o = (int) (en * HZ), n = (int) (dura * HZ);
        float b = 0;
        for (int i = 0; i < n && o + i < s.length; i++) { b += (r.nextFloat() * 2 - 1 - b) * filtro; s[o + i] += b * vol * env(i / (float) n, .05f); }
    }
    private static void lluvia(float[] s) {
        Random r = new Random(5);
        float b = 0, c = 0;
        for (int i = 0; i < s.length; i++) {
            float u = i / (float) s.length, e = Math.min(1, Math.min(u * 12, (1 - u) * 8)), x = r.nextFloat() * 2 - 1;
            b += (x - b) * .45f; c += (b - c) * .06f;
            s[i] = (b - c) * .35f * e;
        }
        for (int i = 0; i < 160; i++) barrido(s, r.nextFloat() * 5.1f, .02f, 1400 + r.nextInt(1500), 2400, .16f, 0);
    }
    private static short[] baile() {
        float[] s = mudo(4.3f);
        int[] mel = {523, 0, 659, 784, 0, 784, 659, 523, 587, 0, 698, 880, 0, 880, 784, 1047};
        int[] bajo = {131, 196, 131, 196, 147, 220, 147, 196};
        float p = .2f * 1.2f;
        for (int i = 0; i < 16; i++) {
            if (mel[i] > 0) nota(s, i * p, .2f, mel[i], .5f);
            if (i % 2 == 0) barrido(s, i * p, .2f, bajo[i / 2], bajo[i / 2], .5f, 1);
            if (i % 2 == 1) ruido(s, i * p, .05f, .5f, .8f, i);
            if (i % 4 == 0) barrido(s, i * p, .12f, 150, 50, .9f, 0);
        }
        nota(s, 3.84f, .42f, 1047, .5f);
        return cerrar(s, .6f);
    }
    /** Seis segundos que se repiten sin corte: aves y chicharras de día, grillos y ranas de noche. */
    private static short[] ambiente(boolean noche) {
        float[] s = mudo(6);
        Random r = new Random(noche ? 9 : 4);
        int n = s.length;
        for (int i = 0; i < n; i++) {
            double t = i / (double) HZ;
            if (noche) {
                double g = Math.pow(Math.max(0, Math.sin(2 * Math.PI * 3 * t)), 3) * (Math.sin(2 * Math.PI * .5 * t) > -.2 ? 1 : 0);
                s[i] += (float) (.16 * Math.sin(2 * Math.PI * 4200 * t) * g * (.5 + .5 * Math.sin(2 * Math.PI * 30 * t)));
                s[i] += (float) (.05 * Math.sin(2 * Math.PI * 5100 * t) * (.5 + .5 * Math.sin(2 * Math.PI * 22 * t)));
            } else s[i] += (float) (.035 * Math.sin(2 * Math.PI * 4700 * t) * (.55 + .45 * Math.sin(2 * Math.PI * 60 * t)) * (.6 + .4 * Math.sin(2 * Math.PI * t / 3)));
        }
        if (noche) for (int i = 0; i < 5; i++) croar(s, .3f + i * 1.13f, .16f, 300 + r.nextInt(160), .22f);
        else for (int i = 0; i < 6; i++) { float en = .2f + i * .92f; int f = 1800 + r.nextInt(1300); for (int j = 0; j < 2 + r.nextInt(3); j++) barrido(s, en + j * .12f, .09f, f, f + 500 - r.nextInt(900), .13f, 0); }
        return cerrar(s, .5f);
    }

    private static short[] cerrar(float[] s, float pico) {
        float m = 1e-4f;
        for (float v : s) m = Math.max(m, Math.abs(v));
        short[] r = new short[s.length];
        for (int i = 0; i < s.length; i++) r[i] = (short) (s[i] / m * pico * 32000);
        return r;
    }
}
