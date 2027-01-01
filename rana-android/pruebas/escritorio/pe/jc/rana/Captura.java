package pe.jc.rana;

import android.opengl.GLES30;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.File;
import java.nio.ByteBuffer;

import javax.imageio.ImageIO;

/** Dibuja la escena en la PC. Uso: Captura poses|juego|angulos|revisar|iconos carpeta */
public final class Captura {
    static int W, H;
    static Escena esc;
    static final StringBuilder eventos = new StringBuilder();
    static final Mundo.Oyente MUDO = new Mundo.Oyente() {
        public void evento(String t, String j) { eventos.append(t).append(' ').append(j).append('\n'); }
        public void sonido(int c, float v, float t) { }
        public void vibrar(int c) { }
    };

    static BufferedImage leer(int f) {
        ByteBuffer b = ByteBuffer.allocateDirect(W * H * 4);
        GLES30.glReadPixels(0, 0, W, H, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, b);
        BufferedImage i = new BufferedImage(W, H, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { int o = (x + (H - 1 - y) * W) * 4; i.setRGB(x, y, (b.get(o + 3) & 255) << 24 | (b.get(o) & 255) << 16 | (b.get(o + 1) & 255) << 8 | b.get(o + 2) & 255); }
        if (f == 1) return i;
        BufferedImage r = new BufferedImage(W / f, H / f, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < H / f; y++) for (int x = 0; x < W / f; x++) { // promedio con alfa previo, hace de suavizado
            int a = 0, ro = 0, g = 0, bl = 0;
            for (int q = 0; q < f * f; q++) { int p = i.getRGB(x * f + q % f, y * f + q / f), al = p >>> 24; a += al; ro += (p >> 16 & 255) * al; g += (p >> 8 & 255) * al; bl += (p & 255) * al; }
            r.setRGB(x, y, a == 0 ? 0 : (a / (f * f)) << 24 | (ro / a) << 16 | (g / a) << 8 | bl / a);
        }
        return r;
    }
    static void cuadro(Mundo w, float dt) {
        w.hora = hora;
        esc.sombra(w);
        GLES30.glViewport(0, 0, W, H);
        GLES30.glDepthMask(true);
        GLES30.glClearColor(fondo[0], fondo[1], fondo[2], fondo[3]);
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);
        esc.dibujar(w, W, H, dt);
        int e = GLES30.glGetError();
        if (e != 0) throw new RuntimeException("GL 0x" + Integer.toHexString(e));
    }
    static float hora = 11;
    static float[] fondo = {.10f, .22f, .45f, 1};

    static void ver(Mundo w, float giro, float alto, float d, float cy) {
        float ox = d * Mat.sen(giro) * Mat.cos(alto), oy = cy + d * Mat.sen(alto), oz = d * Mat.cos(giro) * Mat.cos(alto);
        Mat.mirar(w.vista, ox, oy, oz + 1e-4f, 0, cy, 0);
        Mat.perspectiva(w.proy, .5f, W / (float) H, .02f, 20);
        w.camara();
    }
    static Mundo nuevo() { Mundo w = new Mundo(new Estado(), MUDO, 3); w.ar = true; w.e.nombre = "Croa"; return w; }

    public static void main(String[] a) throws Exception {
        File d = new File(a[1]);
        d.mkdirs();
        boolean juego = a[0].equals("juego"), alta = juego || a[0].equals("angulos");
        W = alta ? 1080 : 1024; H = alta ? 2400 : 1024;
        if (a[0].equals("revisar")) W = H = 400;
        GLES30.abrir(W, H);
        System.out.println(GLES30.texto(0x1F01) + " " + GLES30.texto(0x1F02));
        esc = new Escena();
        esc.crear();
        if (a[0].equals("poses")) poses(d); else if (juego) juego(d); else if (a[0].equals("revisar")) System.exit(revisar()); else if (a[0].equals("angulos")) angulos(d); else iconos(d);
    }

    static void poses(File d) throws Exception {
        esc.luzNeutra();
        int c = 400;
        BufferedImage hoja = new BufferedImage(c * 5, c * 4, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = hoja.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        float[][] v = {{0, .08f}, {1.57f, .08f}, {3.14f, .08f}, {-1.57f, .08f}, {0, 1.45f}};
        for (int i = 0; i < 5; i++) { Mundo w = nuevo(); paso(w, .6f, null); ver(w, v[i][0], v[i][1], .85f, .14f); cuadro(w, 0); g.drawImage(leer(2), i * c, 0, c, c, null); }
        int[] est = {Rana.SALTANDO, -1, Rana.CELEBRAR, Rana.DORMIDA, Rana.LENGUA, Rana.BAILE, Rana.MIMO, Rana.BANO, Rana.VOLTERETA, Rana.NEGAR, -2, -3, Rana.SALUDO, Rana.CAER, -4};
        for (int i = 0; i < est.length; i++) {
            Mundo w = nuevo();
            Rana r = w.rana;
            paso(w, .5f, null);
            float t = .7f;
            if (est[i] == -1) r.sentada = true;
            else if (est[i] == -2) r.triste = true;
            else if (est[i] == -3) { w.e.puesto[0] = 2; w.e.puesto[2] = 4; }
            else if (est[i] == -4) { w.e.puesto[0] = 1; w.e.puesto[1] = 3; w.e.piel = 1; }
            else if (est[i] == Rana.SALTANDO) { r.ir(0, 0, .28f); t = .33f; }
            else if (est[i] == Rana.LENGUA) { r.lanzarLengua(new float[]{.12f, .3f, .35f}); t = .155f; }
            else if (est[i] == Rana.BANO) { w.nubeT = 0; r.poner(Rana.BANO); t = 1.6f; }
            else if (est[i] == Rana.CAER) { r.caer(); t = .35f; }
            else { r.poner(est[i]); t = est[i] == Rana.VOLTERETA ? .5f : est[i] == Rana.CELEBRAR ? .25f : .8f; }
            if (est[i] == Rana.BANO) for (float q = 0; q < t; q += 1 / 60f) { w.nubeT = q; w.actualizar(1 / 60f); } else paso(w, t, new float[]{.3f, .3f, 1});
            ver(w, .55f, .18f, est[i] == Rana.VOLTERETA || est[i] == Rana.CAER || est[i] == Rana.SALTANDO ? 1.9f : 1.05f, est[i] == Rana.VOLTERETA || est[i] == Rana.CAER || est[i] == Rana.SALTANDO ? .32f : .17f);
            cuadro(w, 0);
            g.drawImage(leer(2), (i % 5) * c, (1 + i / 5) * c, c, c, null);
        }
        ImageIO.write(hoja, "png", new File(d, "poses.png"));
    }
    static void paso(Mundo w, float t, float[] ojo) { for (float q = 0; q < t; q += 1 / 120f) w.rana.actualizar(1 / 120f, ojo); }

    static void juego(File d) throws Exception {
        float[] h = {11, 18, 22};
        for (int i = 0; i < 3; i++) {
            hora = h[i];
            Mundo w = nuevo();
            w.aTerrario();
            w.hora = hora;
            esc.luzDeHora(hora);
            if (i == 1) { w.e.limpieza = 20; w.camaraTerrario(W / (float) H); w.banar(); }
            if (i == 2) { w.camaraTerrario(W / (float) H); w.empezarCaza(); }
            for (int q = 0; q < (i == 0 ? 60 : 200); q++) { w.camaraTerrario(W / (float) H); w.actualizar(1 / 60f); }
            long t0 = System.nanoTime();
            cuadro(w, 1 / 60f);
            BufferedImage m = leer(1);
            System.out.println("cuadro " + (System.nanoTime() - t0) / 1000000 + " ms");
            ImageIO.write(m, "png", new File(d, "juego-" + (int) h[i] + ".png"));
        }
    }

    /** Ninguna cara puede salir en negro puro: eso delata un cálculo inválido en la tarjeta gráfica. */
    static int revisar() {
        fondo = new float[]{1, 0, 1, 1};
        int malos = 0, vistas = 0;
        int[] est = {Rana.QUIETA, Rana.SALUDO, Rana.BAILE, Rana.CELEBRAR, Rana.VOLTERETA, Rana.DORMIDA, Rana.MIMO, Rana.NEGAR, Rana.BANO, Rana.CAER};
        for (float alto : new float[]{.10f, .28f, 1, 2.5f}) for (int piel = 0; piel < 4; piel++) for (int q : est) for (int g = 0; g < 4; g++) {
            Mundo w = nuevo();
            w.e.piel = piel;
            w.e.puesto[0] = g % 3; w.e.puesto[1] = g == 1 ? 3 : -1; w.e.puesto[2] = g == 2 ? 4 : -1;
            w.rana.alto = alto;
            paso(w, .5f, null);
            if (q == Rana.CAER) w.rana.caer(); else w.rana.poner(q);
            paso(w, .2f + .17f * g, new float[]{alto, alto, 3 * alto});
            for (int i = 0; i <= Modelos.BICHOS; i++) { // un insecto de cada tipo alrededor, al tamaño de juego
                Mundo.Bicho b = new Mundo.Bicho();
                b.tipo = i; b.aleteo = i;
                float f = i * .5f, e = alto / .28f * .0062f;
                Mat.identidad(b.m); Mat.mover(b.m, alto * .9f * Mat.sen(f), alto * (.3f + .07f * i), alto * .9f * Mat.cos(f)); Mat.girarY(b.m, f + g); Mat.girarX(b.m, .3f * g); Mat.escalar(b.m, e, e, e);
                w.bichos.add(b);
            }
            for (int i = 0; i < 8; i++) w.chispa(i % 2 == 0 ? Modelos.NOTA : Modelos.CORAZON, alto * .2f * (i - 4), alto * 1.3f, 0, 0, 0, 0, 0, 1, .0075f * alto / .28f);
            for (Mundo.Chispa c : w.chispas) c.t = .4f;
            esc.luzNeutra();
            if (g == 3) esc.luzDeHora(22);
            ver(w, g * 1.57f + .4f, .25f, alto * 3.6f, alto * .6f);
            cuadro(w, 0);
            BufferedImage m = leer(1);
            int n = 0;
            for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) if ((m.getRGB(x, y) & 0xFFFFFF) == 0) n++;
            vistas++;
            if (n > 20) { if (malos++ < 5) System.out.println("negro: alto " + alto + " piel " + piel + " estado " + q + " giro " + g + ": " + n + " px"); }
        }
        System.out.println(vistas + " vistas, " + malos + " con caras negras");
        return malos > 0 ? 1 : 0;
    }

    static void angulos(File d) throws Exception {
        for (int i = 0; i < 6; i++) {
            Mundo w = nuevo();
            w.aTerrario();
            hora = w.hora = 11;
            esc.luzDeHora(11);
            w.camGiro = .35f + i * 1.05f; w.camAlto = i == 2 ? .35f : .17f;
            if (i % 2 == 1) { w.camaraTerrario(W / (float) H); w.empezarCaza(); }
            for (int q = 0; q < 260; q++) { w.camaraTerrario(W / (float) H); w.actualizar(1 / 60f); }
            cuadro(w, 1 / 60f);
            ImageIO.write(leer(1), "png", new File(d, "angulo-" + i + ".png"));
        }
    }

    static void iconos(File d) throws Exception {
        fondo = new float[]{0, 0, 0, 0};
        esc.luzNeutra();
        for (int i = 0; i <= Modelos.BICHOS; i++) {
            Mundo w = nuevo();
            w.colocada = true;
            Mundo.Bicho b = new Mundo.Bicho();
            b.tipo = i; b.aleteo = i == 8 || i == 3 ? .3f : .5f;
            Mat.identidad(b.m); Mat.girarY(b.m, .65f); Mat.escalar(b.m, .01f, .01f, .01f);
            w.bichos.add(b);
            w.rana.pos[1] = -50; w.rana.actualizar(.001f, null);
            ver(w, 0, .62f, i == 8 ? .36f : i == 6 ? .34f : .27f, .01f);
            cuadro(w, 0);
            guardar(leer(4), new File(d, "b" + i + ".png"), 160);
        }
        for (int i = 0; i < Modelos.PRECIOS.length; i++) {
            Mundo w = nuevo();
            w.e.puesto[i == 3 ? 1 : i == 4 ? 2 : 0] = i;
            paso(w, .5f, null);
            ver(w, i == 4 ? 2.5f : .5f, .16f, i == 4 ? .62f : .5f, i == 4 ? .15f : .23f);
            cuadro(w, 0);
            guardar(leer(4), new File(d, "a" + i + ".png"), 200);
        }
        for (int i = 0; i < 4; i++) { Mundo w = nuevo(); w.e.piel = i; paso(w, .5f, null); ver(w, .45f, .12f, .78f, .145f); cuadro(w, 0); guardar(leer(4), new File(d, "p" + i + ".png"), 200); }
        Mundo w = nuevo();
        paso(w, .5f, new float[]{.35f, .3f, 1});
        ver(w, .42f, .14f, .52f, .205f);
        cuadro(w, 0);
        ImageIO.write(leer(2), "png", new File(d, "icono.png"));
    }
    static void guardar(BufferedImage i, File f, int n) throws Exception {
        int x0 = i.getWidth(), y0 = i.getHeight(), x1 = 0, y1 = 0;
        for (int y = 0; y < i.getHeight(); y++) for (int x = 0; x < i.getWidth(); x++) if ((i.getRGB(x, y) >>> 24) > 120) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        int l = Math.max(x1 - x0, y1 - y0) + 8, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        BufferedImage r = new BufferedImage(n, n, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = r.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.drawImage(i, 0, 0, n, n, cx - l / 2, cy - l / 2, cx - l / 2 + l, cy - l / 2 + l, null);
        ImageIO.write(r, "png", f);
    }
}
