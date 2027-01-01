package pe.jc.regla;

import android.app.Activity;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Typeface;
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

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedQueue;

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
     * desde afuera {x, y, z, inclinación en grados, altura del piso}. En la app publicada queda en false.
     */
    boolean ligero;
    volatile double[] simulada;

    private Session sesion;
    private boolean activa, geometria, linterna, hayLinterna;
    private int ancho, alto;

    // ajustes que llegan desde la interfaz
    private volatile String unidad = "auto";
    private volatile double factor = 1, errorEscala = 0.01;
    private volatile boolean conIman = true, conLupa = true;

    // estado de la medición (solo hilo de GL)
    private String figura = "distancia";
    private static final class Fijo {
        final Anchor ancla;
        final double[] p;
        Fijo(Anchor a, double[] p) { ancla = a; this.p = p; }
        double[] donde() { if (ancla == null) return p; Pose q = ancla.getPose(); return Geo.v(q.tx(), q.ty(), q.tz()); }
        void soltar() { if (ancla != null) ancla.detach(); }
    }
    private final List<Fijo> anclas = new ArrayList<>();
    private final List<Double> margenes = new ArrayList<>();
    private double[] normal = {0, 1, 0};
    private boolean cerrada;
    private Geo.Figura congelada;
    private double margenFinal;
    private Trackable tocado;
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
            if (i < 0) return;
            anclas.remove(i).soltar();
            margenes.remove(i);
        });
    }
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
        for (Fijo a : anclas) a.soltar();
        anclas.clear();
        margenes.clear();
        cerrada = false;
        congelada = null;
        fotoPedida = false;
        normal = Geo.v(0, 1, 0);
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
        if (anclas.isEmpty()) normal = Geo.enderezar(mira.n);
        anclas.add(a);
        margenes.add(margenMira());
        soltarIman();
        pulso.limpiar();
        JSONObject j = new JSONObject();
        poner(j, "k", anclas.size());
        oyente.evento("fijado", j);
        if (anclas.size() >= Geo.maximo(figura)) completar();
    }

    private Fijo anclar(double[] p) {
        if (simulada != null) return new Fijo(null, p);
        Pose pose = Pose.makeTranslation((float) p[0], (float) p[1], (float) p[2]);
        // pegado a la superficie detectada, el punto se corrige junto con ella
        boolean pegado = mira.tipo.equals("plano") || mira.tipo.equals("profundidad") || mira.tipo.equals("punto");
        if (pegado && tocado != null && tocado.getTrackingState() == TrackingState.TRACKING && anclas.size() < 2) {
            try { return new Fijo(tocado.createAnchor(pose), p); } catch (Exception e) { Log.w("ReglaAR", "ancla en superficie", e); }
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
        tocado = null;
        if (sigue) {
            if (sim == null) cam.getViewMatrix(vista, 0);
            else {
                Matrix.setRotateM(vista, 0, (float) -sim[3], 1, 0, 0);
                Matrix.translateM(vista, 0, (float) -sim[0], (float) -sim[1], (float) -sim[2]);
            }
            cam.getProjectionMatrix(proy, 0, 0.05f, 60f);
            Matrix.multiplyMM(vp, 0, proy, 0, vista, 0);
            Geo.Rayo rayo = Matrix.invertM(inv, 0, vp, 0) ? rayo(0, 0) : null;
            Geo.Mira toque = rayo == null || congelada != null ? null : sim == null ? tocar(f, 0, 0) : tocarPiso(rayo, sim[4]);
            mira = rayo == null ? null : Geo.apuntar(figura, puntos(), normal, rayo, toque);
            boolean nuevo = true; // falso mientras el imán sostiene el último punto sin haberlo visto en este cuadro
            if (mira == null || mira.cierra || congelada != null || !conIman) soltarIman();
            else nuevo = imantar(f, sim, toque);
            if (mira != null) {
                lejos = Geo.dist(rayo.o, mira.p);
                if (!mira.cierra && nuevo) pulso.agregar(mira.p, lejos);
            } else pulso.limpiar();
        } else { soltarIman(); pulso.limpiar(); }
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

    private void soltarIman() { pegado = null; miraPegada = null; marcaPegada = null; perdido = 0; }

    /** Píxeles desde el centro de la pantalla, hacia la derecha y hacia arriba; null si queda detrás de la cámara. */
    private double[] desdeCentro(double[] p) {
        double w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
        if (w < 0.03) return null;
        return new double[]{(vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12]) / w * ancho / 2, (vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13]) / w * alto / 2};
    }

    /** Lleva la mira a la esquina o al borde más claro. Devuelve false si solo sostiene el punto del cuadro anterior. */
    private boolean imantar(Frame f, double[] sim, Geo.Mira toque) {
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
            return false;
        }
        if (h == null) { if (pegado != null) pulso.limpiar(); soltarIman(); return true; }

        double ox = h.x * paso, oy = h.y * paso;
        Geo.Rayo r = rayo((float) (2 * ox / ancho), (float) (2 * oy / alto));
        Trackable central = tocado;
        Geo.Mira t = sim == null ? tocar(f, (float) ox, (float) oy) : tocarPiso(r, sim[4]);
        if (toque != null && toque.tipo.equals("plano") && (t == null || !t.tipo.equals("plano"))) {
            // el plano detectado casi nunca llega hasta su propia esquina: se prolonga el que está bajo la mira
            double[] p = Geo.cortePlano(r, toque.p, toque.n, 0.06, 15);
            if (p != null && Geo.dist(p, toque.p) < 0.3 * Geo.dist(r.o, toque.p)) { t = new Geo.Mira(p, toque.n, "plano"); tocado = central; }
        }
        Geo.Mira m = Geo.apuntar(figura, puntos(), normal, r, t);
        if (m == null || m.cierra) { tocado = central; soltarIman(); return true; }
        boolean otro = pegado == null || pegado.esquina != h.esquina || (h.esquina && Math.hypot(h.x - px, h.y - py) > 6);
        if (otro) pulso.limpiar();
        pegado = h;
        perdido = 0;
        mira = miraPegada = m;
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

    private Geo.Mira tocarPiso(Geo.Rayo r, double y) {
        double[] p = Geo.cortePlano(r, Geo.v(0, y, 0), Geo.v(0, 1, 0), 0.06, 15);
        return p == null ? null : new Geo.Mira(p, Geo.v(0, 1, 0), "plano");
    }

    /** Primera superficie útil a (dx, dy) píxeles del centro. Si un plano y un punto de profundidad coinciden, gana el plano: promedia más datos. */
    private Geo.Mira tocar(Frame f, float dx, float dy) {
        Geo.Mira suelto = null;
        Trackable quien = null;
        double d0 = 0;
        for (HitResult h : f.hitTest(ancho / 2f + dx, alto / 2f - dy)) {
            Trackable t = h.getTrackable();
            Pose p = h.getHitPose();
            double d = h.getDistance();
            if (d < 0.1 || d > 15) continue;
            if (suelto != null && d - d0 > 0.05 + 0.04 * d0) break;
            if (t instanceof Plane && ((Plane) t).isPoseInPolygon(p) && t.getTrackingState() == TrackingState.TRACKING) {
                tocado = t;
                return new Geo.Mira(Geo.v(p.tx(), p.ty(), p.tz()), ejeY(p), "plano");
            }
            boolean punto = t instanceof Point && ((Point) t).getOrientationMode() == Point.OrientationMode.ESTIMATED_SURFACE_NORMAL;
            if (suelto == null && (t instanceof DepthPoint || punto)) {
                suelto = new Geo.Mira(Geo.v(p.tx(), p.ty(), p.tz()), ejeY(p), t instanceof DepthPoint ? "profundidad" : "punto");
                quien = t;
                d0 = d;
            }
        }
        tocado = quien;
        return suelto;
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
            lienzo.rotuloTramo(fig.verts.get(i), fig.verts.get((i + 1) % nv), Geo.textoLongitud(l, unidad), vivo ? Lienzo.AMBAR : Lienzo.CIAN);
        }
    }

    private void sacarFoto() {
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
        oyente.foto(bm, congelada == null ? null : medida());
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
        poner(j, "apunta", mira != null);
        if (mira != null) {
            poner(j, "tipo", mira.tipo);
            poner(j, "lejos", lejos * factor);
            poner(j, "firme", firmeza());
            poner(j, "cierra", mira.cierra);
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
