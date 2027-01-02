package pe.jc.regla;

import android.app.Activity;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Typeface;
import android.media.Image;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import android.os.SystemClock;
import android.util.Log;
import android.util.Size;

import com.google.ar.core.Anchor;
import com.google.ar.core.Camera;
import com.google.ar.core.CameraConfig;
import com.google.ar.core.CameraConfigFilter;
import com.google.ar.core.Config;
import com.google.ar.core.DepthPoint;
import com.google.ar.core.Frame;
import com.google.ar.core.HitResult;
import com.google.ar.core.Plane;
import com.google.ar.core.Point;
import com.google.ar.core.Pose;
import com.google.ar.core.Session;
import com.google.ar.core.Trackable;
import com.google.ar.core.TrackingState;
import com.google.ar.core.exceptions.CameraNotAvailableException;
import com.google.ar.core.exceptions.NotYetAvailableException;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** Sesión de ARCore, puntería, puntos anclados y dibujo. Todo lo de GL corre en el hilo de GLSurfaceView. */
final class Motor implements GLSurfaceView.Renderer {
    interface Oyente {
        void evento(String tipo, JSONObject datos);
        void foto(Bitmap imagen, JSONObject medida);
    }

    private final Activity actividad;
    private final Oyente oyente;
    private final Fondo fondo = new Fondo();
    private final Lienzo lienzo;
    private final Estabilidad pulso = new Estabilidad();
    private final Iman iman = new Iman();
    private final ConcurrentLinkedQueue<Runnable> ordenes = new ConcurrentLinkedQueue<>();
    private final Object llave = new Object();
    private final float densidad;

    /**
     * Solo para la prueba en emulador, que no tiene potencia para el rastreo de ARCore: cámara chica y pose dictada
     * desde afuera {x, y, z, inclinación en grados, altura del piso}. Con cinco números más {x0, x1, z0, z1, altura} agrega una
     * mesa que solo se ve en la profundidad, sin plano detectado. En la app publicada queda en false.
     */
    boolean ligero;
    volatile double[] simulada;

    private Session sesion;
    private boolean activa, geometria, linterna, hayLinterna, profundo;
    private int ancho, alto;

    // ajustes que llegan desde la interfaz
    private volatile String unidad = "auto";
    private volatile double factor = 1, errorEscala = 0.01;
    private volatile boolean conIman = true, conLupa = true, conPulgadas = true;

    // estado de la medición (solo hilo de GL)
    private String figura = "distancia";
    private static final class Fijo {
        private Anchor ancla;
        private double[] p;
        double[] n = {0, 1, 0};  // inclinación de la superficie donde quedó
        Trackable quien;         // plano detectado al que pertenece, si lo hay
        Fijo(Anchor a, double[] p) { ancla = a; this.p = p; }
        double[] donde() { if (ancla == null) return p; Pose q = ancla.getPose(); return Geo.v(q.tx(), q.ty(), q.tz()); }
        void soltar() { if (ancla != null) ancla.detach(); ancla = null; }
        void mover(Anchor a, double[] q) { soltar(); ancla = a; p = q; }

        // para corregirlo con las imágenes que llegan después; ver Rastro
        Toma toma;               // imagen en la que se fijó; null si no está sobre algo que se vea
        double[] enToma;         // dónde estaba, respecto de esa cámara: derecha, abajo, adelante
        double margen0, menos, mas, base;
        final Rastro.Juez juez = new Rastro.Juez();
    }
    private final List<Fijo> anclas = new ArrayList<>();
    private final List<Double> margenes = new ArrayList<>();
    private double[] normal = {0, 1, 0};
    private boolean cerrada;
    private Geo.Figura congelada;
    private double margenFinal;
    private boolean fotoPedida;
    private long ultimoEstado, inicio;
    private final float[] vista = new float[16], proy = new float[16], vp = new float[16], inv = new float[16];

    Motor(Activity a, Oyente o) {
        actividad = a;
        oyente = o;
        densidad = a.getResources().getDisplayMetrics().density;
        lienzo = new Lienzo(Typeface.createFromAsset(a.getAssets(), "fuentes/b612-cota-700.ttf"));
    }

    /* ---------- Vida de la sesión (hilo principal) ---------- */

    void abrir() throws Exception {
        synchronized (llave) {
            if (sesion == null) {
                Session s = new Session(actividad);
                try {
                    elegirCamara(s, ligero);
                    Config c = new Config(s);
                    c.setUpdateMode(Config.UpdateMode.BLOCKING); // un cuadro por imagen de cámara: menos calor y batería
                    c.setPlaneFindingMode(Config.PlaneFindingMode.HORIZONTAL_AND_VERTICAL);
                    c.setLightEstimationMode(Config.LightEstimationMode.DISABLED);
                    c.setDepthMode(!ligero && s.isDepthModeSupported(Config.DepthMode.AUTOMATIC) ? Config.DepthMode.AUTOMATIC : Config.DepthMode.DISABLED);
                    s.configure(c);
                    profundo = c.getDepthMode() == Config.DepthMode.AUTOMATIC;
                    coincide = discrepa = 0;
                } catch (Exception e) { s.close(); throw e; }
                sesion = s;
                hayLinterna = tieneLinterna(s);
                linterna = false;
            }
            sesion.resume();
            geometria = true;
            activa = true;
            inicio = SystemClock.elapsedRealtime();
        }
    }

    void pausar() {
        synchronized (llave) {
            activa = false;
            if (sesion != null) sesion.pause();
        }
    }

    void cerrar() {
        synchronized (llave) {
            activa = false;
            ordenes.clear();
            vaciar();
            for (Toma t : tomas) t.soltar();
            tomas.clear();
            corrigiendo = false;
            if (sesion != null) { sesion.pause(); sesion.close(); sesion = null; }
        }
    }

    boolean abierta() { return sesion != null; }
    boolean hayLinterna() { return hayLinterna; }

    /** Textura de cámara más grande y, a igual textura, la imagen de análisis más chica: fotos nítidas sin cargar la CPU. */
    private static void elegirCamara(Session s, boolean chica) {
        CameraConfigFilter f = new CameraConfigFilter(s).setFacingDirection(CameraConfig.FacingDirection.BACK)
                .setTargetFps(EnumSet.of(CameraConfig.TargetFps.TARGET_FPS_30));
        CameraConfig mejor = null;
        for (CameraConfig c : s.getSupportedCameraConfigs(f)) if (mejor == null || (chica ? puntos(c) < puntos(mejor) : puntos(c) > puntos(mejor))) mejor = c;
        if (mejor != null) s.setCameraConfig(mejor);
    }
    private static long puntos(CameraConfig c) {
        Size t = c.getTextureSize(), i = c.getImageSize();
        long tex = (long) t.getWidth() * t.getHeight();
        return Math.min(tex, 1920L * 1440) * 10 - (long) i.getWidth() * i.getHeight();
    }

    private boolean tieneLinterna(Session s) {
        try {
            CameraManager m = (CameraManager) actividad.getSystemService(Context.CAMERA_SERVICE);
            return Boolean.TRUE.equals(m.getCameraCharacteristics(s.getCameraConfig().getCameraId()).get(CameraCharacteristics.FLASH_INFO_AVAILABLE));
        } catch (Exception e) { return false; }
    }

    /* ---------- Órdenes desde la interfaz ---------- */

    void ajustes(String unidad, double factor, double error, int muestras) {
        this.unidad = unidad;
        this.factor = factor > 0.5 && factor < 2 ? factor : 1;
        this.errorEscala = error;
        ordenes.add(() -> pulso.capacidad(muestras));
    }
    void pulgadas(boolean si) { conPulgadas = si; }
    void ayudas(boolean iman, boolean lupa) { conIman = iman; conLupa = lupa; }
    void figura(String f) { ordenes.add(() -> { vaciar(); figura = f; }); }
    void nueva() { ordenes.add(this::vaciar); }
    void fijar() { ordenes.add(this::fijarAhora); }
    void terminar() { ordenes.add(this::terminarAhora); }
    void deshacer() {
        ordenes.add(() -> {
            congelada = null;
            if (cerrada) { cerrada = false; return; }
            int i = anclas.size() - 1;
            modoPlano = Relieve.AUTO;
            sellada = false;
            if (i < 0) return;
            olvidar(anclas.remove(i));
            margenes.remove(i);
        });
    }
    /** Relieve.AUTO, FIJO (seguir el plano del punto anterior) o LIBRE (tomar lo que se ve detrás). Vale para el punto que se está apuntando. */
    void plano(int modo) { ordenes.add(() -> { modoPlano = modo; soltarIman(); pulso.limpiar(); }); }
    void foto() { ordenes.add(() -> fotoPedida = true); }
    void linterna(boolean on) {
        ordenes.add(() -> {
            if (!hayLinterna) return;
            Config c = sesion.getConfig();
            c.setFlashMode(on ? Config.FlashMode.TORCH : Config.FlashMode.OFF);
            sesion.configure(c);
            linterna = on;
        });
    }

    private void vaciar() {
        for (Fijo a : anclas) olvidar(a);
        anclas.clear();
        sellada = false;
        margenes.clear();
        cerrada = false;
        congelada = null;
        fotoPedida = false;
        normal = Geo.v(0, 1, 0);
        modoPlano = Relieve.AUTO;
        soltarIman();
        pulso.limpiar();
    }

    /* ---------- Medición ---------- */

    private Geo.Mira mira;
    private double lejos;

    private List<double[]> puntos() {
        List<double[]> r = new ArrayList<>();
        for (Fijo a : anclas) r.add(a.donde());
        return r;
    }

    private double[] apuntado() {
        if (mira == null) return null;
        return pulso.lista() && !mira.cierra ? pulso.punto() : mira.p;
    }

    /** Al cerrar un polígono la mira toma el primer vértice, que ya tiene su margen. */
    private double firmeza() { return mira.cierra ? 1 : pulso.firmeza(lejos); }
    private double margenMira() {
        return mira.cierra ? margenes.get(0) : Geo.margenPunto(pulso.lista() ? pulso.sigma() : 0.01 + 0.005 * lejos, lejos, mira.tipo);
    }

    private void fijarAhora() {
        if (congelada != null) return;
        if (mira == null) { aviso("sin_superficie"); return; }
        List<double[]> pts = puntos();
        if (mira.cierra) { cerrada = true; completar(); return; }
        double[] p = apuntado();
        if (!pts.isEmpty() && Geo.dist(pts.get(pts.size() - 1), p) < 0.015) { aviso("repetido"); return; }
        if (pts.size() == 2 && Geo.minimo(figura) == 3 && !figura.equals("poligono")) {
            pts.add(p);
            Geo.Figura f = Geo.resolver(figura, pts, normal, false);
            if (f.area < 2e-4) { aviso("aplastada"); return; }
        }
        Fijo a = anclar(p);
        if (a == null) { aviso("sin_rastreo"); return; }
        a.n = Geo.enderezar(mira.n);
        a.quien = elegida == null ? null : (Trackable) elegida.quien;
        modoPlano = Relieve.AUTO;
        if (anclas.isEmpty()) normal = a.n;
        anclas.add(a);
        margenes.add(margenMira());
        prepararCorreccion(a);
        soltarIman();
        pulso.limpiar();
        JSONObject j = new JSONObject();
        poner(j, "k", anclas.size());
        oyente.evento("fijado", j);
        if (anclas.size() >= Geo.maximo(figura)) completar();
        corregir();
    }

    private Fijo anclar(double[] p) {
        if (simulada != null) return new Fijo(null, p);
        Pose pose = Pose.makeTranslation((float) p[0], (float) p[1], (float) p[2]);
        // pegado a la superficie detectada, el punto se corrige junto con ella
        Trackable t = mira.tipo.equals("plano") && elegida != null ? (Trackable) elegida.quien : null;
        if (t != null && t.getTrackingState() == TrackingState.TRACKING && anclas.size() < 2) {
            try { return new Fijo(t.createAnchor(pose), p); } catch (Exception e) { Log.w("ReglaAR", "ancla en superficie", e); }
        }
        try { return new Fijo(sesion.createAnchor(pose), p); } catch (Exception e) { Log.w("ReglaAR", "ancla", e); return null; }
    }

    private void terminarAhora() {
        if (congelada != null || anclas.size() < Geo.minimo(figura)) return;
        if (figura.equals("poligono")) cerrada = true;
        else if (!figura.equals("ruta")) return;
        completar();
    }

    private void completar() {
        congelada = Geo.resolver(figura, puntos(), normal, cerrada);
        margenFinal = margen(congelada, 0);
        JSONObject j = medida();
        Log.i("ReglaAR", "MEDIDA " + j);
        oyente.evento("completa", j);
    }

    /* ---------- Corrección de los puntos fijados ---------- */

    /** Imagen de la cámara con un ancla en el lugar desde donde se tomó, para que su posición se corrija junto con el mapa. */
    private static final class Toma {
        final Rastro.Vista imagen;
        final Anchor ancla;
        int usos; // puntos que se fijaron en ella
        Toma(Rastro.Vista imagen, Anchor ancla) { this.imagen = imagen; this.ancla = ancla; }
        Rastro.Vista ahora() {
            if (ancla == null || ancla.getTrackingState() != TrackingState.TRACKING) return imagen;
            return Motor.enPose(imagen, ancla.getPose());
        }
        void soltar() { if (ancla != null) ancla.detach(); }
    }
    private static final int TOMAS = 14;
    private final ArrayDeque<Toma> tomas = new ArrayDeque<>();
    private final ExecutorService taller = Executors.newSingleThreadExecutor();
    private boolean corrigiendo, sellada; // sellada: la medida ya tiene foto o se está guardando y no debe cambiar
    private int tomaFb, tomaTx, tomaAlto;  // donde se dibuja la cámara para leerla
    private ByteBuffer tomaPx;
    private byte[] tomaBytes;
    private Frame cuadroActual;
    private Pose poseAntes;
    private long instanteAntes, simDesde;
    private double[] simAntes;

    /** c: posición de la cámara según la pantalla, con X a la derecha, Y hacia arriba y -Z hacia adelante. Las filas de la imagen crecen hacia arriba. */
    private static Rastro.Vista enPose(Rastro.Vista v, Pose c) {
        float[] x = c.getXAxis(), y = c.getYAxis(), z = c.getZAxis();
        return v.en(centro(c), Geo.v(x[0], x[1], x[2]), Geo.v(y[0], y[1], y[2]), Geo.v(-z[0], -z[1], -z[2]));
    }

    /** Guarda una imagen cada pocos centímetros de camino. Con el celular muy rápido la imagen sale torcida y no sirve. */
    private void mirarCamino(Frame f, double[] sim) {
        cuadroActual = f;
        double z = mira == null ? 1 : Math.max(0.3, lejos), prisa = 0;
        long t = f.getTimestamp();
        if (sim != null) { // en el emulador la cámara tarda en llegar a la pose dictada
            if (sim != simAntes) { simAntes = sim; simDesde = SystemClock.elapsedRealtime(); }
            if (SystemClock.elapsedRealtime() - simDesde < 2200) return;
        } else {
            Pose c = f.getCamera().getDisplayOrientedPose();
            if (poseAntes != null && t > instanteAntes) {
                double dt = (t - instanteAntes) / 1e9;
                prisa = (giro(poseAntes, c) + Geo.dist(centro(poseAntes), centro(c)) / z) / dt;
            }
            poseAntes = c;
            instanteAntes = t;
        }
        double[] o = ojoDeCamara();
        double camino = 1e9;
        double[] ade = adelante();
        for (Toma a : tomas) {
            Rastro.Vista v = a.ahora();
            camino = Math.min(camino, Geo.dist(v.o, o) / z + 0.35 * Math.acos(Math.max(-1, Math.min(1, Geo.punto(v.ade, ade)))));
        }
        if (camino < 0.03 || prisa > (camino > 0.1 ? 1.2 : 0.55)) return;
        tomar(f, sim);
        corregir();
    }
    private static double[] centro(Pose p) { return Geo.v(p.tx(), p.ty(), p.tz()); }
    private static double giro(Pose a, Pose b) { double w = Math.abs(a.inverse().compose(b).qw()); return 2 * Math.acos(Math.min(1, w)); }
    /** Posición de la cámara que usa el dibujo de este cuadro. */
    private double[] ojoDeCamara() {
        double x = vista[12], y = vista[13], z = vista[14];
        return Geo.v(-(vista[0] * x + vista[1] * y + vista[2] * z), -(vista[4] * x + vista[5] * y + vista[6] * z), -(vista[8] * x + vista[9] * y + vista[10] * z));
    }

    private static final int TOMA_ANCHO = 640;

    /**
     * Lee lo que la cámara muestra en el visor, con la misma posición y perspectiva con que se dibujan las líneas: si la
     * corrección calza en la imagen, el punto se ve en su sitio. No pide la imagen a ARCore porque esa vía congela la cámara en el emulador.
     */
    private Toma tomar(Frame f, double[] sim) {
        int w = TOMA_ANCHO, h = Math.round(w * (alto / (float) ancho));
        if (tomaFb == 0 || tomaAlto != h) {
            int[] n = new int[1];
            if (tomaFb == 0) {
                GLES20.glGenFramebuffers(1, n, 0); tomaFb = n[0];
                GLES20.glGenTextures(1, n, 0); tomaTx = n[0];
            }
            GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tomaTx);
            GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, w, h, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_NEAREST);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_NEAREST);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, tomaFb);
            GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, tomaTx, 0);
            tomaAlto = h;
            tomaPx = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder());
            tomaBytes = new byte[w * h * 4];
        }
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, tomaFb);
        GLES20.glViewport(0, 0, w, h);
        fondo.dibujarRecorte(0, 0, 1, 1);
        tomaPx.position(0);
        GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, tomaPx);
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0);
        GLES20.glViewport(0, 0, ancho, alto);
        tomaPx.position(0);
        tomaPx.get(tomaBytes);
        byte[] y = new byte[w * h];
        for (int i = 0, k = 0; i < y.length; i++, k += 4) y[i] = (byte) ((77 * (tomaBytes[k] & 255) + 150 * (tomaBytes[k + 1] & 255) + 29 * (tomaBytes[k + 2] & 255)) >> 8);

        Rastro.Vista v = new Rastro.Vista(y, w, h, proy[0] * w / 2, proy[5] * h / 2, (1 - proy[8]) * w / 2 - 0.5, (1 - proy[9]) * h / 2 - 0.5)
                .en(ojoDeCamara(), Geo.v(vista[0], vista[4], vista[8]), Geo.v(vista[1], vista[5], vista[9]), adelante());
        Anchor a = null;
        if (sim == null) try { a = sesion.createAnchor(f.getCamera().getDisplayOrientedPose()); } catch (RuntimeException e) { Log.w("ReglaAR", "ancla de imagen", e); }
        Toma t = new Toma(v, a);
        tomas.addLast(t);
        if (ligero) volcar(v);
        if (tomas.size() > TOMAS) { Toma vieja = tomas.removeFirst(); if (vieja.usos == 0) vieja.soltar(); }
        return t;
    }

    private int volcadas; // TEMPORAL
    private void volcar(Rastro.Vista v) {
        try {
            java.io.File d = new java.io.File(actividad.getFilesDir(), "tomas");
            d.mkdirs();
            JSONObject j = new JSONObject();
            poner(j, "w", v.w); poner(j, "h", v.h); poner(j, "f", new JSONArray(Arrays.asList(v.fx, v.fy, v.cx, v.cy)));
            for (Object[] x : new Object[][]{{"o", v.o}, {"der", v.der}, {"aba", v.aba}, {"ade", v.ade}}) { double[] q = (double[]) x[1]; poner(j, (String) x[0], new JSONArray(Arrays.asList(q[0], q[1], q[2]))); }
            poner(j, "t", SystemClock.elapsedRealtime()); poner(j, "desde", simDesde);
            try (java.io.FileOutputStream o = new java.io.FileOutputStream(new java.io.File(d, String.format(java.util.Locale.US, "%04d.bin", volcadas++)))) { o.write((j + "\n").getBytes()); o.write(v.y); }
        } catch (Exception e) { Log.w("ReglaAR", "volcar", e); }
    }
    private void olvidar(Fijo a) {
        a.soltar();
        if (a.toma != null && --a.toma.usos == 0 && !tomas.contains(a.toma)) a.toma.soltar();
        a.toma = null;
    }

    /** Anota en qué imagen se fijó el punto. No se corrige lo que no está sobre algo visible: la plomada o un plano prolongado en el aire. */
    private void prepararCorreccion(Fijo a) {
        if (mira == null || elegida == null || elegida.mira == null || Geo.dist(elegida.mira.p, mira.p) > 1e-6) return;
        boolean bordeDelPlano = elegida.mismo && pegado != null;
        if (elegida.mismo && !bordeDelPlano || simulada != null && SystemClock.elapsedRealtime() - simDesde < 2200) return;
        Toma t = tomar(cuadroActual, simulada);
        Rastro.Vista v = t.imagen;
        double[] d = Geo.resta(a.donde(), v.o);
        a.enToma = Geo.v(Geo.punto(d, v.der), Geo.punto(d, v.aba), Geo.punto(d, v.ade));
        a.margen0 = 0.004 + lejos * (mira.tipo.equals("plano") ? 0.01 : mira.tipo.equals("prolongado") ? 0.03 : 0.05);
        a.menos = bordeDelPlano ? 0.08 : pegado != null ? 0.6 : 0.3; // en un borde, el punto pudo caer en lo que se ve detrás
        a.mas = bordeDelPlano ? 0.08 : 0.35;
        a.juez.borde = pegado != null;
        a.toma = t;
        t.usos++;
    }

    private static final class Trabajo {
        Fijo punto;
        Rastro.Vista ref;
        List<Rastro.Vista> otras;
        double[] p, n;
        Rastro.Ajuste ajuste;
    }

    /** Recalcula en otro hilo los puntos que tienen imágenes desde más lejos que la última vez. */
    private void corregir() {
        if (corrigiendo || sellada) return;
        List<Trabajo> l = new ArrayList<>();
        for (Fijo a : anclas) {
            if (a.toma == null) continue;
            Trabajo t = new Trabajo();
            t.punto = a;
            t.ref = a.toma.ahora();
            t.p = Geo.suma(t.ref.o, Geo.suma(Geo.por(t.ref.der, a.enToma[0]), Geo.suma(Geo.por(t.ref.aba, a.enToma[1]), Geo.por(t.ref.ade, a.enToma[2]))));
            t.n = a.n;
            t.otras = new ArrayList<>();
            double base = 0;
            boolean nueva = false;
            for (Toma x : tomas) {
                Rastro.Vista v = x == a.toma ? null : x.ahora();
                if (v == null || !v.ve(t.p, Rastro.ORILLA)) continue;
                t.otras.add(v);
                base = Math.max(base, Rastro.base(t.ref, v, t.p));
                nueva |= x == tomas.peekLast();
            }
            // la última imagen tiene que aportar algo, salvo en el punto recién fijado
            if (base >= Rastro.BASE && base >= a.base * 0.9 && (nueva || a.toma == tomas.peekLast())) l.add(t);
        }
        if (l.isEmpty()) return;
        corrigiendo = true;
        taller.execute(() -> {
            for (Trabajo t : l) try { t.ajuste = Rastro.ajustar(t.ref, t.otras, t.p, t.n, t.punto.menos, t.punto.mas); } catch (RuntimeException x) { Log.w("ReglaAR", "ajuste", x); }
            ordenes.add(() -> {
                corrigiendo = false;
                for (Trabajo t : l) if (t.ajuste != null) aplicar(t);
            });
        });
    }

    private void aplicar(Trabajo t) {
        Fijo a = t.punto;
        Rastro.Ajuste j = t.ajuste;
        int i = anclas.indexOf(a);
        if (i < 0 || sellada || j.base < a.base * 0.9) return;
        Log.i("ReglaAR", "AJUSTE i=" + i + " n=" + t.otras.size() + " tomas=" + volcadas + " base=" + j.base + " parecido=" + j.parecido + " sigma=" + j.sigma + " p=" + Arrays.toString(j.p) + " de=" + Arrays.toString(t.p) + " margen=" + a.margen0);
        Rastro.Ajuste q = a.juez.oir(t.p, a.margen0, t.ref, t.otras, j);
        if (q == null) return;
        double corre = Geo.dist(q.p, a.donde()), d = Geo.dist(a.toma.ahora().o, q.p);
        a.base = Math.max(a.base, j.base);
        margenes.set(i, Math.sqrt(0.003 * 0.003 + 4 * q.sigma * q.sigma + 0.003 * 0.003 * d * d));
        if (corre > 0.001) {
            Anchor nueva = null;
            if (simulada == null) try { nueva = sesion.createAnchor(Pose.makeTranslation((float) q.p[0], (float) q.p[1], (float) q.p[2])); } catch (RuntimeException e) { return; }
            a.mover(nueva, q.p);
        }
        JSONObject o = new JSONObject();
        poner(o, "i", i);
        poner(o, "corre", corre);
        poner(o, "base", j.base);
        poner(o, "parecido", j.parecido);
        if (ligero) poner(o, "p", new JSONArray(Arrays.asList(q.p[0], q.p[1], q.p[2])));
        Log.i("ReglaAR", "CORRIGE " + o);
        oyente.evento("corrige", o);
        if (congelada != null) {
            congelada = Geo.resolver(figura, puntos(), normal, cerrada);
            margenFinal = margen(congelada, 0);
            JSONObject m = medida();
            poner(m, "afinada", true);
            oyente.evento("completa", m);
        }
    }

    /** Separación entre donde está la cámara y donde tomó las imágenes que ven la mira: sin ella la distancia es una suposición. */
    private double paralaje() {
        if (mira == null) return 1;
        double[] o = ojoDeCamara(), a = Geo.unidad(Geo.resta(o, mira.p));
        double m = 0;
        for (Toma t : tomas) {
            Rastro.Vista v = t.ahora();
            if (!v.ve(mira.p, 0)) continue;
            double c = Geo.punto(a, Geo.unidad(Geo.resta(v.o, mira.p)));
            m = Math.max(m, Math.sqrt(Math.max(0, 1 - c * c)));
        }
        return m;
    }

    /** Margen del total. extra = margen del punto que aún se está apuntando. */
    private double margen(Geo.Figura f, double extra) {
        List<Double> e = new ArrayList<>(margenes);
        if (extra > 0) e.add(extra);
        if (e.size() < 2 || f.lados.isEmpty()) return 0;
        double s = 0;
        for (int i = 0; i < f.lados.size(); i++) {
            double m = Geo.margenTramo(e.get(Math.min(i, e.size() - 1)), e.get(Math.min(i + 1, e.size() - 1)), f.lados.get(i), errorEscala);
            s += m * m;
        }
        return Math.sqrt(s) * factor;
    }

    private JSONObject medida() {
        Geo.Figura f = congelada;
        JSONObject j = new JSONObject();
        poner(j, "figura", figura);
        poner(j, "total", f.total * factor);
        poner(j, "crudo", f.total);
        poner(j, "factor", factor);
        poner(j, "area", f.area * factor * factor);
        poner(j, "margen", margenFinal);
        poner(j, "desnivel", f.desnivel * factor);
        poner(j, "horizontal", f.horizontal * factor);
        poner(j, "desvio", f.desvio * factor);
        poner(j, "cerrada", f.cerrada);
        JSONArray lados = new JSONArray(), verts = new JSONArray(), ang = new JSONArray(), diag = new JSONArray();
        try {
            for (double l : f.lados) lados.put(l * factor);
            for (double a : f.angulos) ang.put(a);
            for (double d : f.diagonales) diag.put(d * factor);
            double[] o = f.verts.get(0);
            for (double[] p : f.verts) verts.put(new JSONArray(new double[]{(p[0] - o[0]) * factor, (p[1] - o[1]) * factor, (p[2] - o[2]) * factor}));
        } catch (JSONException e) { throw new IllegalStateException(e); }
        poner(j, "lados", lados); poner(j, "angulos", ang); poner(j, "diagonales", diag); poner(j, "verts", verts);
        return j;
    }

    private void aviso(String codigo) { JSONObject j = new JSONObject(); poner(j, "codigo", codigo); oyente.evento("aviso", j); }
    private static void poner(JSONObject j, String k, Object v) { try { j.put(k, v); } catch (JSONException e) { throw new IllegalArgumentException(k, e); } }

    /* ---------- GL ---------- */

    @Override public void onSurfaceCreated(GL10 x, EGLConfig c) {
        tomaFb = 0; // el contexto anterior ya no existe
        GLES20.glClearColor(0, 0, 0, 1);
        fondo.crear();
        lienzo.crear();
        crearRecorte();
        geometria = true;
    }
    @Override public void onSurfaceChanged(GL10 x, int w, int h) { ancho = w; alto = h; geometria = true; }

    @Override public void onDrawFrame(GL10 x) {
        GLES20.glViewport(0, 0, ancho, alto);
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
        synchronized (llave) {
            if (sesion == null || !activa || ancho == 0) return;
            try { cuadro(); }
            catch (CameraNotAvailableException e) { activa = false; aviso("camara"); }
            catch (Exception e) { Log.e("ReglaAR", "cuadro", e); }
        }
    }

    private void cuadro() throws CameraNotAvailableException {
        if (geometria) {
            int giro = actividad.getWindowManager().getDefaultDisplay().getRotation();
            sesion.setDisplayGeometry(giro, ancho, alto);
            geometria = false;
        }
        sesion.setCameraTextureName(fondo.textura());
        Frame f = sesion.update();
        if (f.getTimestamp() == 0) return;
        fondo.actualizar(f);

        Camera cam = f.getCamera();
        double[] sim = simulada;
        boolean sigue = sim != null || cam.getTrackingState() == TrackingState.TRACKING;
        mira = null;
        elegida = null;
        if (sigue) {
            if (sim == null) cam.getViewMatrix(vista, 0);
            else {
                Matrix.setRotateM(vista, 0, (float) -sim[3], 1, 0, 0);
                Matrix.translateM(vista, 0, (float) -sim[0], (float) -sim[1], (float) -sim[2]);
            }
            cam.getProjectionMatrix(proy, 0, 0.05f, 60f);
            Matrix.multiplyMM(vp, 0, proy, 0, vista, 0);
            Geo.Rayo rayo = Matrix.invertM(inv, 0, vp, 0) ? rayo(0, 0) : null;
            if (rayo != null && congelada == null) {
                leerMapa(f, sim);
                elegida = superficie(f, sim, 0, 0, Relieve.NADA);
                mira = Geo.apuntar(figura, puntos(), normal, rayo, elegida.mira);
            }
            boolean nuevo = true; // falso mientras el imán sostiene el último punto sin haberlo visto en este cuadro
            if (mira == null || mira.cierra || !conIman) soltarIman();
            else nuevo = imantar(f, sim);
            if (mira != null) {
                lejos = Geo.dist(rayo.o, mira.p);
                if (!mira.cierra && nuevo) pulso.agregar(mira.p, lejos);
            } else pulso.limpiar();
            mirarCamino(f, sim);
        } else { soltarIman(); pulso.limpiar(); poseAntes = null; }
        fondo.dibujar(false);

        for (Runnable r; (r = ordenes.poll()) != null; ) r.run();

        if (sigue) {
            dibujar(ancho, alto, densidad, false);
            if (conLupa && mira != null && congelada == null) lupa();
            if (fotoPedida) { fotoPedida = false; sacarFoto(); }
        }
        long t = SystemClock.elapsedRealtime();
        if (t - ultimoEstado > 80) { ultimoEstado = t; estado(cam, sigue, t); }
    }

    /* ---------- Imán y lupa ---------- */

    private static final float RECORTE = 52, ALCANCE = 18; // en dp: lado del recorte que se analiza y hasta dónde atrae
    private final ByteBuffer pixeles = ByteBuffer.allocateDirect(Iman.N * Iman.N * 4).order(ByteOrder.nativeOrder());
    private final byte[] bytes = new byte[Iman.N * Iman.N * 4];
    private final float[] gris = new float[Iman.N * Iman.N];
    private int recorteFb;
    private Iman.Hallazgo pegado;       // lo último que tomó el imán
    private Geo.Mira miraPegada;
    private Relieve.Eleccion elegidaPegada;
    private double[] marcaPegada;       // punto del espacio sobre el rayo, para seguirlo de un cuadro al otro
    private int perdido;

    private void crearRecorte() {
        int[] t = new int[1], b = new int[1];
        GLES20.glGenTextures(1, t, 0);
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, t[0]);
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, Iman.N, Iman.N, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_NEAREST);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_NEAREST);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glGenFramebuffers(1, b, 0);
        recorteFb = b[0];
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, recorteFb);
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, t[0], 0);
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0);
    }

    private void soltarIman() { pegado = null; miraPegada = null; elegidaPegada = null; marcaPegada = null; perdido = 0; }

    /** Píxeles desde el centro de la pantalla, hacia la derecha y hacia arriba; null si queda detrás de la cámara. */
    private double[] desdeCentro(double[] p) {
        double w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
        if (w < 0.03) return null;
        return new double[]{(vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12]) / w * ancho / 2, (vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13]) / w * alto / 2};
    }

    /** Lleva la mira a la esquina o al borde más claro. Devuelve false si solo sostiene el punto del cuadro anterior. */
    private boolean imantar(Frame f, double[] sim) {
        float lado = RECORTE * densidad;
        double paso = lado / Iman.N, px = Double.NaN, py = Double.NaN;
        double[] antes = marcaPegada == null ? null : desdeCentro(marcaPegada);
        if (antes != null) { px = antes[0] / paso; py = antes[1] / paso; }

        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, recorteFb);
        GLES20.glViewport(0, 0, Iman.N, Iman.N);
        fondo.dibujarRecorte(0, 0, lado / ancho, lado / alto);
        pixeles.position(0);
        GLES20.glReadPixels(0, 0, Iman.N, Iman.N, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, pixeles);
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0);
        GLES20.glViewport(0, 0, ancho, alto);
        pixeles.position(0);
        pixeles.get(bytes);
        for (int i = 0; i < gris.length; i++) gris[i] = 0.299f * (bytes[4 * i] & 255) + 0.587f * (bytes[4 * i + 1] & 255) + 0.114f * (bytes[4 * i + 2] & 255);
        Iman.Hallazgo h = iman.buscar(gris, ALCANCE * densidad / paso, px, py);

        boolean cerca = antes != null && Math.hypot(antes[0], antes[1]) < ALCANCE * 1.25 * densidad;
        if (cerca && perdido < 4 && (h == null || (pegado.esquina && !h.esquina))) { // un cuadro movido no suelta la esquina
            perdido++;
            mira = miraPegada;
            elegida = elegidaPegada;
            return false;
        }
        if (h == null) { if (pegado != null) pulso.limpiar(); soltarIman(); return true; }

        double ox = h.x * paso, oy = h.y * paso;
        Geo.Rayo r = rayo((float) (2 * ox / ancho), (float) (2 * oy / alto));
        Relieve.Eleccion t = superficie(f, sim, ox, oy, h.esquina ? Relieve.ESQUINA : Relieve.BORDE);
        Geo.Mira m = Geo.apuntar(figura, puntos(), normal, r, t.mira);
        if (m == null || m.cierra) { soltarIman(); return true; }
        boolean otro = pegado == null || pegado.esquina != h.esquina || (h.esquina && Math.hypot(h.x - px, h.y - py) > 6);
        if (otro) pulso.limpiar();
        pegado = h;
        perdido = 0;
        mira = miraPegada = m;
        elegida = elegidaPegada = t;
        marcaPegada = Geo.suma(r.o, Geo.por(r.d, Geo.dist(r.o, m.p)));
        return true;
    }

    private void lupa() {
        double[] c = apuntado() == null ? null : desdeCentro(pegado == null ? mira.p : marcaPegada);
        if (c == null) c = new double[2];
        float r = 56 * densidad, m = r / 3.2f, x = r + 12 * densidad;
        fondo.dibujarLupa(x, alto - x, r, ancho, alto, (float) (2 * c[0] / ancho), (float) (2 * c[1] / alto), 2 * m / ancho, 2 * m / alto, pegado == null ? Lienzo.BLANCO : Lienzo.CIAN);
    }

    /** Rayo que sale de la cámara por un punto de la pantalla, de -1 a 1. */
    private Geo.Rayo rayo(float x, float y) {
        float[] a = new float[4], b = new float[4];
        Matrix.multiplyMV(a, 0, inv, 0, new float[]{x, y, -1, 1}, 0);
        Matrix.multiplyMV(b, 0, inv, 0, new float[]{x, y, 1, 1}, 0);
        double[] o = Geo.v(a[0] / a[3], a[1] / a[3], a[2] / a[3]), l = Geo.v(b[0] / b[3], b[1] / b[3], b[2] / b[3]);
        return new Geo.Rayo(o, Geo.resta(l, o));
    }

    /* ---------- Superficie bajo la mira ---------- */

    private int modoPlano = Relieve.AUTO;
    private Relieve.Eleccion elegida;
    private short[] mapa = new short[0];       // profundidad del cuadro, en milímetros
    private int mapaAncho, mapaAlto, coincide, discrepa;
    private boolean hayMapa;
    private double[] simulado;

    /** Copia el mapa de profundidad del cuadro. Tarda unos segundos en aparecer: ARCore lo arma con el movimiento del celular. */
    private void leerMapa(Frame f, double[] sim) {
        hayMapa = false;
        simulado = sim;
        if (sim != null) { hayMapa = sim.length > 9; return; }
        if (discrepa > 30 && discrepa > 2 * coincide || !profundo) return;
        try (Image im = f.acquireDepthImage16Bits()) {
            Image.Plane p = im.getPlanes()[0];
            ByteBuffer b = p.getBuffer().order(ByteOrder.nativeOrder());
            mapaAncho = im.getWidth();
            mapaAlto = im.getHeight();
            if (mapa.length != mapaAncho * mapaAlto) mapa = new short[mapaAncho * mapaAlto];
            for (int j = 0; j < mapaAlto; j++) for (int i = 0; i < mapaAncho; i++) mapa[j * mapaAncho + i] = b.getShort(j * p.getRowStride() + i * p.getPixelStride());
            hayMapa = true;
        } catch (NotYetAvailableException e) { // aún no hay mapa: se trabaja con los planos detectados
        } catch (RuntimeException e) { Log.w("ReglaAR", "profundidad", e); }
    }

    /** Metros sobre el eje de la cámara a (x, y) píxeles del centro, hacia la derecha y hacia arriba. 0 si no hay dato. */
    private double profundidad(double x, double y) {
        double a = x / ancho + 0.5, b = y / alto + 0.5;
        if (a < 0 || b < 0 || a >= 1 || b >= 1) return 0;
        if (simulado != null) return fingida(rayo((float) (2 * a - 1), (float) (2 * b - 1)), simulado);
        int i = (int) Math.floor(fondo.enTextura(0, a, b) * mapaAncho), j = (int) Math.floor(fondo.enTextura(1, a, b) * mapaAlto);
        return i < 0 || j < 0 || i >= mapaAncho || j >= mapaAlto ? 0 : (mapa[j * mapaAncho + i] & 0xFFFF) / 1000.0;
    }

    private final Relieve.Ojo ojo = new Relieve.Ojo() {
        @Override public double[] proyectar(double[] p) {
            double[] q = desdeCentro(p);
            return q == null ? null : new double[]{q[0], q[1], -(vista[2] * p[0] + vista[6] * p[1] + vista[10] * p[2] + vista[14])};
        }
        @Override public double profundidad(double x, double y) { return Motor.this.profundidad(x, y); }
    };

    /** Piso y mesa inventados para la prueba en emulador. */
    private double fingida(Geo.Rayo r, double[] m) {
        double[] p = Geo.cortePlano(r, Geo.v(0, m[9], 0), Geo.v(0, 1, 0), 0.01, 30);
        if (p == null || p[0] < m[5] || p[0] > m[6] || p[2] < m[7] || p[2] > m[8]) p = Geo.cortePlano(r, Geo.v(0, m[4], 0), Geo.v(0, 1, 0), 0.01, 30);
        return p == null ? 0 : Geo.punto(Geo.resta(p, r.o), adelante());
    }

    private double[] adelante() { return Geo.v(-vista[2], -vista[6], -vista[10]); }

    private Relieve.Muestras muestras(double ox, double oy, double radio, double paso) {
        int lado = (int) (radio / paso);
        Relieve.Muestras m = new Relieve.Muestras((2 * lado + 1) * (2 * lado + 1));
        for (int j = -lado; j <= lado; j++) for (int i = -lado; i <= lado; i++) {
            double u = i * paso, v = j * paso;
            if (Math.hypot(u, v) <= radio) m.agregar(u, v, profundidad(ox + u * densidad, oy + v * densidad));
        }
        return m;
    }

    /** Superficie que toca la mira a (ox, oy) píxeles del centro. En un borde gana el objeto de adelante; ver Relieve. */
    private Relieve.Eleccion superficie(Frame f, double[] sim, double ox, double oy, int tomado) {
        Geo.Rayo r = rayo((float) (2 * ox / ancho), (float) (2 * oy / alto));
        Geo.Mira visto = null;
        boolean fondoVisible = false;
        if (hayMapa) {
            double focal = proy[5] * alto / 2 / densidad;
            List<Relieve.Hoja> hojas = Relieve.hojas(muestras(ox, oy, Relieve.RADIO, Relieve.PASO), focal);
            Relieve.Hoja h = Relieve.frente(hojas, tomado);
            if (h != null) {
                fondoVisible = Relieve.hayFondo(hojas, h);
                visto = enHoja(Relieve.afinar(h, muestras(ox, oy, 66, 8), focal), ox, oy);
            }
        }
        Geo.Mira suelto = null;
        if (sim == null && (visto == null || coincide + discrepa < 60)) suelto = tocar(f, (float) ox, (float) oy);
        if (visto != null && suelto != null && tomado == Relieve.NADA && !fondoVisible && suelto.tipo.equals("profundidad")) {
            // control: el mapa leído aquí debe decir lo mismo que el toque de ARCore; si no, se deja de usar
            double a = Geo.dist(r.o, visto.p), b = Geo.dist(r.o, suelto.p);
            if (Math.abs(a - b) < 0.05 + 0.12 * b) coincide++; else discrepa++;
        }
        Fijo ultimo = anclas.isEmpty() || figura.equals("altura") ? null : anclas.get(anclas.size() - 1);
        Relieve.Plano previo = ultimo == null ? null : new Relieve.Plano(ultimo.donde(), Relieve.enderezar(ultimo.n), 0, ultimo.quien); // una inclinación de pocos grados torcería la línea
        // en "a nivel" los dos puntos suelen estar a distinta altura: no se sugiere igualarlos
        boolean seguido = visto != null && previo != null && Relieve.acompana(ojo, previo.p, visto.p);
        return Relieve.elegir(r, visto, suelto, planos(r, sim), previo, tomado != Relieve.NADA, fondoVisible, seguido, figura.equals("nivel") ? Relieve.LIBRE : modoPlano);
    }

    private Geo.Mira enHoja(Relieve.Hoja h, double ox, double oy) {
        double[][] p = new double[3][];
        double[] eje = adelante();
        for (int i = 0; i < 3; i++) {
            double u = i == 1 ? 20 : 0, v = i == 2 ? 20 : 0;
            Geo.Rayo r = rayo((float) (2 * (ox + u * densidad) / ancho), (float) (2 * (oy + v * densidad) / alto));
            p[i] = Geo.suma(r.o, Geo.por(r.d, 1 / h.en(u, v) / Geo.punto(r.d, eje)));
        }
        double[] n = Geo.unidad(Geo.cruz(Geo.resta(p[1], p[0]), Geo.resta(p[2], p[0])));
        return new Geo.Mira(p[0], Relieve.enderezar(Geo.punto(n, eje) > 0 ? Geo.por(n, -1) : n), "profundidad");
    }

    /** Planos detectados que cruza el rayo, con lo que falta para llegar a la parte que ARCore ya vio. */
    private List<Relieve.Plano> planos(Geo.Rayo r, double[] sim) {
        List<Relieve.Plano> l = new ArrayList<>();
        if (sim != null) { l.add(new Relieve.Plano(Geo.v(0, sim[4], 0), Geo.v(0, 1, 0), 0, null)); return l; }
        for (Plane q : sesion.getAllTrackables(Plane.class)) {
            if (q.getTrackingState() != TrackingState.TRACKING || q.getSubsumedBy() != null) continue;
            Pose c = q.getCenterPose();
            double[] o = Geo.v(c.tx(), c.ty(), c.tz()), n = ejeY(c);
            if (Geo.punto(n, r.d) >= 0) continue; // se ve por detrás
            double[] p = Geo.cortePlano(r, o, n, 0.08, 15);
            if (p == null) continue;
            float[] local = c.inverse().transformPoint(new float[]{(float) p[0], (float) p[1], (float) p[2]});
            FloatBuffer b = q.getPolygon();
            if (b == null || b.remaining() < 6) continue;
            float[] pol = new float[b.remaining()];
            b.get(pol);
            double fuera = Relieve.fuera(pol, local[0], local[2]);
            if (fuera < 0.6) l.add(new Relieve.Plano(o, n, fuera, q));
        }
        return l;
    }

    /** Respaldo cuando no hay mapa: el primer punto de profundidad o de textura que ARCore toca a (dx, dy) píxeles del centro. */
    private Geo.Mira tocar(Frame f, float dx, float dy) {
        for (HitResult h : f.hitTest(ancho / 2f + dx, alto / 2f - dy)) {
            Trackable t = h.getTrackable();
            double d = h.getDistance();
            if (d < 0.1 || d > 15) continue;
            boolean punto = t instanceof Point && ((Point) t).getOrientationMode() == Point.OrientationMode.ESTIMATED_SURFACE_NORMAL;
            if (!(t instanceof DepthPoint) && !punto) continue;
            Pose p = h.getHitPose();
            return new Geo.Mira(Geo.v(p.tx(), p.ty(), p.tz()), ejeY(p), punto ? "punto" : "profundidad");
        }
        return null;
    }
    private static double[] ejeY(Pose p) { float[] y = p.getYAxis(); return Geo.v(y[0], y[1], y[2]); }

    private void dibujar(float w, float h, float dp, boolean paraFoto) {
        lienzo.empezar(w, h, dp, vp, paraFoto);
        List<double[]> pts = puntos();
        int fijos = pts.size();
        boolean lista = congelada != null;
        double[] cursor = lista ? null : apuntado();
        if (cursor != null && !(mira.cierra)) pts.add(cursor);
        Geo.Figura fig = Geo.resolver(figura, pts, normal, cerrada || (cursor != null && mira.cierra));
        if (fig.cerrada) lienzo.relleno(fig.verts, lista ? 0x3322D3EE : 0x2EF59E0B);

        int nv = fig.verts.size();
        if (figura.equals("altura") && nv > 0 && !lista) {
            double[] b = fig.verts.get(0);
            lienzo.linea(fig.verts.get(nv - 1), Geo.v(b[0], b[1] + (cursor != null && cursor[1] < b[1] - 0.05 ? -4 : 4), b[2]), 1.6f, 0xB3FFFFFF, 6);
        }
        for (int i = 0; i < fig.lados.size(); i++) {
            boolean vivo = !lista && (fig.cerrada && fijos < 3 ? i > 0 || fijos < 2 : i == fig.lados.size() - 1 && cursor != null);
            lienzo.cota(fig.verts.get(i), fig.verts.get((i + 1) % nv), vivo ? Lienzo.AMBAR : Lienzo.CIAN, 0);
        }
        if ((figura.equals("nivel") || figura.equals("altura")) && pts.size() == 2 && Geo.dist(pts.get(1), fig.verts.get(1)) > 0.01)
            lienzo.linea(pts.get(1), fig.verts.get(1), 1.6f, 0xB3FFFFFF, 6);
        if (figura.equals("poligono") && !fig.cerrada && pts.size() >= 3) lienzo.linea(pts.get(pts.size() - 1), pts.get(0), 1.6f, 0xB3FFFFFF, 6);
        for (int i = 0; i < nv; i++) if (lista || i < fijos) lienzo.vertice(fig.verts.get(i), 4f, Lienzo.BLANCO);

        if (!paraFoto && !lista) {
            if (mira != null) lienzo.anillo(cursor, mira.n, 0.05 * Math.max(0.25, lejos), firmeza(), mira.cierra ? Lienzo.CIAN : Lienzo.AMBAR);
            double[] q = pegado == null ? null : desdeCentro(marcaPegada);
            if (q != null) lienzo.marcaIman((float) q[0], (float) q[1], pegado.esquina, (float) pegado.dx, (float) pegado.dy, Lienzo.CIAN);
            else lienzo.cruz(0xE6FFFFFF);
        }
        rotular(fig, lista, fijos, true); // el tramo que se está midiendo tiene prioridad
        if (fig.cerrada) lienzo.rotuloCentro(Geo.centro(fig.verts), Geo.textoArea((lista ? congelada.area : fig.area) * factor * factor, unidad), Lienzo.BLANCO);
        rotular(fig, lista, fijos, false);
        lienzo.terminar();
    }

    private void rotular(Geo.Figura fig, boolean lista, int fijos, boolean vivos) {
        int nv = fig.verts.size();
        for (int i = 0; i < fig.lados.size(); i++) {
            if (fig.cerrada && nv == 4 && i >= 2 && !figura.equals("poligono")) break; // lados opuestos iguales: se rotulan una vez
            boolean vivo = !lista && i >= Math.max(0, fijos - 1);
            if (vivo != vivos) continue;
            double l = (lista && i < congelada.lados.size() ? congelada.lados.get(i) : fig.lados.get(i)) * factor;
            lienzo.rotuloTramo(fig.verts.get(i), fig.verts.get((i + 1) % nv), Geo.textoLongitud(l, unidad) + (conPulgadas && Geo.esLineal(figura) ? "   " + Geo.textoPulgadas(l) : ""), vivo ? Lienzo.AMBAR : Lienzo.CIAN);
        }
    }

    private void sacarFoto() {
        if (congelada != null) sellada = true; // la cifra de la foto y la guardada son la misma
        int w = Math.max(1080, Math.min(1440, ancho)), h = Math.round(w * (alto / (float) ancho));
        int[] fb = new int[1], tx = new int[1];
        GLES20.glGenTextures(1, tx, 0);
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tx[0]);
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, w, h, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glGenFramebuffers(1, fb, 0);
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fb[0]);
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, tx[0], 0);
        GLES20.glViewport(0, 0, w, h);
        fondo.dibujar(true);
        dibujar(w, h, densidad * w / ancho, true);
        ByteBuffer px = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder());
        GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, px);
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0);
        GLES20.glDeleteFramebuffers(1, fb, 0);
        GLES20.glDeleteTextures(1, tx, 0);
        GLES20.glViewport(0, 0, ancho, alto);
        Gl.revisar("foto");
        Bitmap bm = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        px.rewind();
        bm.copyPixelsFromBuffer(px);
        JSONObject j = congelada == null ? null : medida();
        if (j != null) poner(j, "cabe", cabe());
        oyente.foto(bm, j);
    }

    /** Verdadero si todos los vértices se ven en pantalla. */
    private boolean cabe() {
        for (double[] p : congelada.verts) {
            double[] q = desdeCentro(p);
            if (q == null || Math.abs(q[0]) > ancho * 0.49 || Math.abs(q[1]) > alto * 0.49) return false;
        }
        return true;
    }

    private void estado(Camera cam, boolean sigue, long t) {
        JSONObject j = new JSONObject();
        String r = "ok";
        if (!sigue) {
            switch (cam.getTrackingFailureReason()) {
                case INSUFFICIENT_LIGHT: r = "luz"; break;
                case EXCESSIVE_MOTION: r = "rapido"; break;
                case INSUFFICIENT_FEATURES: r = "textura"; break;
                case CAMERA_UNAVAILABLE: r = "camara"; break;
                default: r = "iniciando";
            }
        }
        poner(j, "rastreo", r);
        poner(j, "k", anclas.size());
        poner(j, "seg", (t - inicio) / 1000);
        poner(j, "completa", congelada != null);
        poner(j, "linterna", linterna);
        if (congelada == null && anclas.isEmpty()) poner(j, "paralaje", paralaje());
        poner(j, "apunta", mira != null);
        if (mira != null) {
            poner(j, "tipo", mira.tipo);
            poner(j, "lejos", lejos * factor);
            poner(j, "firme", firmeza());
            poner(j, "cierra", mira.cierra);
            boolean avisa = elegida != null && !figura.equals("nivel") && mira == (pegado == null ? elegida.mira : miraPegada);
            poner(j, "mismo", avisa && elegida.mismo);
            poner(j, "detras", avisa ? elegida.detras * factor : 0);
            if (!anclas.isEmpty()) { // para decir "más abajo", "más arriba" o "por detrás"
                Fijo u = anclas.get(anclas.size() - 1);
                poner(j, "hacia", Math.abs(u.n[1]) < 0.99 ? "atras" : mira.p[1] < u.donde()[1] ? "abajo" : "arriba");
            }
            poner(j, "iman", pegado == null ? "" : pegado.esquina ? "esquina" : "borde");
            if (ligero) poner(j, "p", new JSONArray(Arrays.asList(apuntado()[0], apuntado()[1], apuntado()[2])));
            if (congelada == null && !anclas.isEmpty()) {
                List<double[]> pts = puntos();
                if (!mira.cierra) pts.add(apuntado());
                Geo.Figura f = Geo.resolver(figura, pts, normal, mira.cierra);
                double e = margenMira();
                int i = Math.min(anclas.size() - 1, f.lados.size() - 1);
                double tramo = i < 0 ? 0 : f.lados.get(i);
                poner(j, "total", f.total * factor);
                poner(j, "area", f.area * factor * factor);
                poner(j, "tramo", tramo * factor);
                poner(j, "margen", figura.equals("ruta") ? margen(f, e) : Geo.margenTramo(margenes.get(margenes.size() - 1), e, tramo, errorEscala) * factor);
                poner(j, "desnivel", f.desnivel * factor);
                poner(j, "horizontal", f.horizontal * factor);
            }
        }
        oyente.evento("estado", j);
    }
}
