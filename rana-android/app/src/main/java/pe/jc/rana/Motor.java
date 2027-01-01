package pe.jc.rana;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Matrix;
import android.media.Image;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.os.SystemClock;
import android.util.Log;
import android.util.Size;

import com.google.ar.core.Anchor;
import com.google.ar.core.Camera;
import com.google.ar.core.CameraConfig;
import com.google.ar.core.CameraConfigFilter;
import com.google.ar.core.Config;
import com.google.ar.core.Coordinates2d;
import com.google.ar.core.Frame;
import com.google.ar.core.HitResult;
import com.google.ar.core.LightEstimate;
import com.google.ar.core.Plane;
import com.google.ar.core.Pose;
import com.google.ar.core.Session;
import com.google.ar.core.Trackable;
import com.google.ar.core.TrackingState;
import com.google.ar.core.exceptions.CameraNotAvailableException;
import com.google.ar.core.exceptions.NotYetAvailableException;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.ShortBuffer;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.EnumSet;
import java.util.concurrent.ConcurrentLinkedQueue;

import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** Une ARCore, el juego y el dibujo. El mundo solo se toca en el hilo de GL o con la llave tomada. */
final class Motor implements GLSurfaceView.Renderer {
    static final String TAG = "Croa";
    interface Oyente extends Mundo.Oyente {
        void guardar(String partida);
        void foto(Bitmap imagen);
    }

    private final Activity actividad;
    private final Oyente oyente;
    private final Mundo mundo;
    private final Escena escena = new Escena();
    private final Fondo fondo = new Fondo();
    private final ConcurrentLinkedQueue<Runnable> ordenes = new ConcurrentLinkedQueue<>();
    private final Object llave = new Object();

    /** Solo en la compilación de pruebas: pose dictada {x, y, z, inclinación, altura del piso}, porque el emulador no llega a rastrear. */
    boolean ligero;
    volatile double[] simulada;
    /** Estado térmico de Android: 0 normal, 2 moderado, 3 severo. */
    volatile int calor;

    private Session sesion;
    private boolean activa, geometria, hayProfundidad;
    private Boolean esperaCamara;
    private int calorPuesto = -1, ancho, alto, cuenta, fotoPedida;
    private long antes, ultimoEstado, ultimoGuardado, marcaLuz, marcaProf;
    private String jsonAntes = "", rastreoAntes = "";

    private Anchor ancla;
    private Plane plano;
    private final float[] marco = new float[16], marcoInv = new float[16], vistaMundo = new float[16], p3 = new float[3], q3 = new float[3];
    private FloatBuffer prof;

    Motor(Activity a, Oyente o, String partida) {
        actividad = a;
        oyente = o;
        Estado e = Estado.leer(partida);
        mundo = new Mundo(e, o, System.nanoTime());
        Mat.identidad(marco);
        Mat.identidad(marcoInv);
        mundo.aTerrario();
    }

    /* ---------- Vida (hilo principal) ---------- */

    void despertar() {
        synchronized (llave) { mundo.e.volver(System.currentTimeMillis(), LocalDate.now().toEpochDay()); jsonAntes = ""; antes = 0; }
    }
    void dormir() {
        synchronized (llave) { activa = false; if (sesion != null) sesion.pause(); guardar(); }
    }
    private void guardar() {
        mundo.e.ultimo = System.currentTimeMillis();
        ultimoGuardado = SystemClock.elapsedRealtime();
        oyente.guardar(mundo.e.guardar());
    }

    void abrirAR() throws Exception {
        synchronized (llave) {
            boolean nueva = sesion == null;
            if (nueva) {
                Session s = new Session(actividad);
                try {
                    elegirCamara(s, ligero);
                    Config c = new Config(s);
                    c.setPlaneFindingMode(Config.PlaneFindingMode.HORIZONTAL);
                    c.setFocusMode(Config.FocusMode.AUTO);
                    c.setUpdateMode(Config.UpdateMode.LATEST_CAMERA_IMAGE);
                    c.setLightEstimationMode(ligero ? Config.LightEstimationMode.DISABLED : Config.LightEstimationMode.ENVIRONMENTAL_HDR);
                    hayProfundidad = !ligero && s.isDepthModeSupported(Config.DepthMode.AUTOMATIC);
                    c.setDepthMode(hayProfundidad ? Config.DepthMode.AUTOMATIC : Config.DepthMode.DISABLED);
                    s.configure(c);
                } catch (Exception e) { s.close(); throw e; }
                sesion = s;
                esperaCamara = null;
                calorPuesto = -1;
            }
            try { sesion.resume(); } catch (Exception e) { if (nueva) { sesion.close(); sesion = null; } throw e; }
            activa = geometria = true;
            rastreoAntes = "";
            fondo.reiniciar();
            if (nueva) { soltar(); mundo.aRealidad(this::haySuelo); }
        }
    }
    void cerrarAR() {
        synchronized (llave) {
            activa = false;
            soltar();
            if (sesion != null) { sesion.close(); sesion = null; }
            if (mundo.ar) mundo.aTerrario();
            jsonAntes = "";
        }
    }
    boolean abierta() { return sesion != null; }

    /** Cámara a 30 cuadros y hasta 1080p: la pantalla del Xiaomi 12 no gana nada con más y el chip se calienta menos. */
    private static void elegirCamara(Session s, boolean chica) {
        CameraConfigFilter f = new CameraConfigFilter(s).setFacingDirection(CameraConfig.FacingDirection.BACK).setTargetFps(EnumSet.of(CameraConfig.TargetFps.TARGET_FPS_30));
        CameraConfig mejor = null;
        for (CameraConfig c : s.getSupportedCameraConfigs(f)) if (mejor == null || (chica ? puntos(c) < puntos(mejor) : puntos(c) > puntos(mejor))) mejor = c;
        if (mejor != null) s.setCameraConfig(mejor);
    }
    private static long puntos(CameraConfig c) {
        Size t = c.getTextureSize(), i = c.getImageSize();
        return Math.min((long) t.getWidth() * t.getHeight(), 1920L * 1080) * 10 - (long) i.getWidth() * i.getHeight();
    }

    /* ---------- Órdenes desde la interfaz ---------- */

    interface Accion { void en(Mundo m); }
    void orden(Accion a) { ordenes.add(() -> a.en(mundo)); }
    void tocar(float x, float y) { ordenes.add(() -> tocarAhora(x, y)); }
    void recolocar() { ordenes.add(() -> { soltar(); mundo.levantar(); }); }
    void foto() { ordenes.add(() -> fotoPedida = 1); }
    void reenviar() { ordenes.add(() -> jsonAntes = ""); }

    private void soltar() {
        if (ancla != null) { ancla.detach(); ancla = null; }
        plano = null;
        Mat.identidad(marco);
        Mat.identidad(marcoInv);
    }

    /* ---------- GL ---------- */

    @Override public void onSurfaceCreated(GL10 x, EGLConfig c) {
        fondo.crear();
        escena.crear();
        geometria = true;
        int[] v = new int[1];
        GLES30.glGetIntegerv(GLES30.GL_SAMPLES, v, 0);
        Log.i(TAG, "GL " + GLES30.glGetString(GLES30.GL_RENDERER) + ", suavizado " + v[0] + "x");
    }
    @Override public void onSurfaceChanged(GL10 x, int w, int h) { ancho = w; alto = h; geometria = true; }

    @Override public void onDrawFrame(GL10 x) {
        ritmo();
        long t = SystemClock.elapsedRealtimeNanos();
        float dt = antes == 0 ? 1 / 60f : (t - antes) / 1e9f;
        antes = t;
        synchronized (llave) {
            if (ancho == 0) return;
            try {
                if (mundo.ar) { if (sesion != null && activa) cuadroAR(dt); }
                else cuadroTerrario(dt);
            } catch (CameraNotAvailableException e) { activa = false; oyente.evento("falla", "{\"codigo\":\"camara\"}"); }
            catch (Exception e) { Log.e(TAG, "cuadro", e); }
            estado();
        }
    }

    /** La pantalla del Xiaomi 12 corre a 120 Hz: se dibuja a 60, o a 30 en modo fresco o con el equipo caliente. */
    private void ritmo() {
        if (antes == 0) return;
        long paso = mundo.e.fluido && calor < 2 ? 15_400_000L : 32_000_000L, falta = paso - (SystemClock.elapsedRealtimeNanos() - antes);
        if (falta > 1_000_000) SystemClock.sleep(falta / 1_000_000);
    }

    private void limpiarPantalla() {
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        GLES30.glViewport(0, 0, ancho, alto);
        GLES30.glDepthMask(true);
        GLES30.glClearColor(0, 0, 0, 1);
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);
    }
    private void atender() { for (Runnable r; (r = ordenes.poll()) != null; ) r.run(); }

    private void cuadroTerrario(float dt) {
        LocalTime h = LocalTime.now();
        mundo.hora = h.getHour() + h.getMinute() / 60f;
        mundo.camaraTerrario(ancho / (float) alto);
        atender();
        if (mundo.ar) return;
        mundo.actualizar(dt);
        escena.luzDeHora(mundo.hora);
        escena.sombra(mundo);
        limpiarPantalla();
        escena.dibujar(mundo, ancho, alto, dt);
        sacarFoto();
    }

    private void cuadroAR(float dt) throws CameraNotAvailableException {
        if (geometria) {
            sesion.setDisplayGeometry(actividad.getWindowManager().getDefaultDisplay().getRotation(), ancho, alto);
            geometria = false;
        }
        configurar();
        sesion.setCameraTextureName(fondo.textura());
        Frame f = sesion.update();
        if (f.getTimestamp() == 0) return;
        fondo.actualizar(f);
        Camera cam = f.getCamera();
        double[] sim = simulada;
        boolean sigue = sim != null || cam.getTrackingState() == TrackingState.TRACKING;
        if (ancla != null && ancla.getTrackingState() == TrackingState.STOPPED) { soltar(); mundo.levantar(); }
        cuadro = f;
        if (sigue) {
            if (sim == null) { cam.getViewMatrix(vistaMundo, 0); cam.getProjectionMatrix(mundo.proy, 0, .04f, 30); }
            else {
                Mat.identidad(vistaMundo);
                Mat.girarX(vistaMundo, (float) Math.toRadians(-sim[3]));
                Mat.mover(vistaMundo, (float) -sim[0], (float) -sim[1], (float) -sim[2]);
                Mat.perspectiva(mundo.proy, 1.05f, ancho / (float) alto, .04f, 30);
            }
            enfocar();
            luz(f);
            profundidad(f);
            if (!mundo.colocada) apuntar(f);
            atender();
            if (!mundo.ar) return;
            mundo.actualizar(dt);
            escena.sombra(mundo);
        } else { mundo.miraLista = false; }
        limpiarPantalla();
        fondo.dibujar();
        if (sigue) escena.dibujar(mundo, ancho, alto, dt);
        sacarFoto();
        rastreo(cam, sigue);
    }
    private Frame cuadro;

    /** Con el chip caliente ARCore trabaja a 30 y, si sigue subiendo, sin mapa de profundidad. */
    private void configurar() {
        boolean espera = !mundo.e.fluido || calor >= 2;
        int c = Math.min(calor, 3);
        if (esperaCamara != null && esperaCamara == espera && (c >= 3) == (calorPuesto >= 3)) return;
        esperaCamara = espera;
        calorPuesto = c;
        Config k = sesion.getConfig();
        k.setUpdateMode(espera ? Config.UpdateMode.BLOCKING : Config.UpdateMode.LATEST_CAMERA_IMAGE);
        boolean conProf = hayProfundidad && c < 3;
        k.setDepthMode(conProf ? Config.DepthMode.AUTOMATIC : Config.DepthMode.DISABLED);
        if (!conProf) escena.hayProf = false;
        sesion.configure(k);
    }

    /** Lleva la cámara al marco del juego, que nace en el ancla. */
    private void enfocar() {
        if (ancla != null) { ancla.getPose().toMatrix(marco, 0); Mat.inversaRigida(marcoInv, marco); }
        Mat.por(mundo.vista, vistaMundo, marco);
        mundo.camara();
    }

    private final float[] sh = new float[27], dirLuz = new float[3], intLuz = new float[3];
    private void luz(Frame f) {
        if (ligero) { escena.luzNeutra(); return; }
        LightEstimate e = f.getLightEstimate();
        if (e.getState() != LightEstimate.State.VALID) { if (marcaLuz == 0) escena.luzNeutra(); return; }
        if (e.getTimestamp() == marcaLuz) return;
        boolean primera = marcaLuz == 0;
        marcaLuz = e.getTimestamp();
        float[] d = e.getEnvironmentalHdrMainLightDirection(), i = e.getEnvironmentalHdrMainLightIntensity(), a = e.getEnvironmentalHdrAmbientSphericalHarmonics();
        System.arraycopy(d, 0, dirLuz, 0, 3);
        System.arraycopy(i, 0, intLuz, 0, 3);
        System.arraycopy(a, 0, sh, 0, 27);
        escena.luzReal(sh, dirLuz, intLuz, marco, primera ? 1 : .08f);
    }

    private static final float[] ESQ = {0, 1, 1, 1, 0, 0};
    private final float[] esq = new float[6];
    private void profundidad(Frame f) {
        if (!hayProfundidad || calorPuesto >= 3 || ++cuenta % 2 != 0) return;
        try (Image i = f.acquireDepthImage16Bits()) {
            if (i.getTimestamp() == marcaProf) return;
            marcaProf = i.getTimestamp();
            int w = i.getWidth(), h = i.getHeight();
            Image.Plane p = i.getPlanes()[0];
            ByteBuffer b = p.getBuffer().order(ByteOrder.nativeOrder());
            int fila = p.getRowStride() / 2;
            ShortBuffer s = b.asShortBuffer();
            if (prof == null || prof.capacity() < w * h) prof = Fondo.buf(w * h);
            prof.clear();
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int mm = s.get(y * fila + x) & 0xFFFF; prof.put(mm == 0 ? 30 : mm * .001f); } // sin dato = lejos: no recorta a la rana
            prof.flip();
            escena.subirProfundidad(prof, w, h);
        } catch (NotYetAvailableException e) { return; }
        f.transformCoordinates2d(Coordinates2d.VIEW_NORMALIZED, ESQ, Coordinates2d.TEXTURE_NORMALIZED, esq);
        escena.profB[0] = esq[0]; escena.profB[1] = esq[1];
        escena.profA[0] = esq[2] - esq[0]; escena.profA[1] = esq[4] - esq[0];
        escena.profA[2] = esq[3] - esq[1]; escena.profA[3] = esq[5] - esq[1];
    }

    /* ---------- Suelo real ---------- */

    private Plane tocado;
    /** Punto del suelo bajo (x, y) en píxeles, en coordenadas del mundo. Solo superficies que miran hacia arriba. */
    private float[] suelo(Frame f, float x, float y) {
        double[] s = simulada;
        if (s != null) {
            float a = 2 * x / ancho - 1, b = 1 - 2 * y / alto;
            float[] inv = new float[16];
            Mat.inversaRigida(inv, vistaMundo);
            Mat.direccion(q3, inv, a / mundo.proy[0], b / mundo.proy[5], -1);
            if (q3[1] > -.02f) return null;
            float k = ((float) s[4] - inv[13]) / q3[1];
            p3[0] = inv[12] + q3[0] * k; p3[1] = (float) s[4]; p3[2] = inv[14] + q3[2] * k;
            return p3;
        }
        for (HitResult h : f.hitTest(x, y)) {
            Trackable t = h.getTrackable();
            if (!(t instanceof Plane) || h.getDistance() > 8) continue;
            Plane p = (Plane) t;
            if (p.getType() != Plane.Type.HORIZONTAL_UPWARD_FACING || !p.isPoseInPolygon(h.getHitPose()) || p.getTrackingState() != TrackingState.TRACKING) continue;
            Pose q = h.getHitPose();
            tocado = p;
            p3[0] = q.tx(); p3[1] = q.ty(); p3[2] = q.tz();
            return p3;
        }
        return null;
    }
    private void apuntar(Frame f) {
        float[] p = suelo(f, ancho / 2f, alto * .55f);
        boolean antesLista = mundo.miraLista;
        mundo.miraLista = p != null;
        if (p != null) for (int i = 0; i < 3; i++) mundo.mira[i] = antesLista ? Mat.mezcla(mundo.mira[i], p[i], .35f) : p[i];
    }
    private boolean haySuelo(float x, float y, float z) {
        if (simulada != null) return true;
        Plane p = plano;
        while (p != null && p.getSubsumedBy() != null) p = p.getSubsumedBy();
        plano = p;
        if (p == null || p.getTrackingState() != TrackingState.TRACKING) return false;
        Mat.punto(q3, marco, 0, x, y, z);
        return p.isPoseInPolygon(Pose.makeTranslation(q3[0], q3[1], q3[2]));
    }

    private void tocarAhora(float x, float y) {
        if (!mundo.ar) { mundo.tocar(x, y, null); return; }
        tocado = null;
        float[] p = cuadro == null ? null : suelo(cuadro, x * ancho, y * alto);
        if (!mundo.colocada) {
            if (p == null && mundo.miraLista) p = mundo.mira;
            if (p == null) { oyente.evento("aviso", "{\"c\":\"sin_suelo\"}"); return; }
            soltar();
            if (simulada != null) { marco[12] = p[0]; marco[13] = p[1]; marco[14] = p[2]; Mat.inversaRigida(marcoInv, marco); }
            else {
                try {
                    Pose q = Pose.makeTranslation(p[0], p[1], p[2]);
                    plano = tocado;
                    ancla = tocado != null ? tocado.createAnchor(q) : sesion.createAnchor(q);
                } catch (Exception e) { Log.w(TAG, "ancla", e); oyente.evento("aviso", "{\"c\":\"sin_suelo\"}"); return; }
            }
            enfocar();
            mundo.colocar();
            return;
        }
        float[] local = null;
        if (p != null) { local = new float[3]; Mat.punto(local, marcoInv, 0, p[0], p[1], p[2]); }
        if (!mundo.cazando && tocado != null) plano = tocado;
        mundo.tocar(x, y, local);
    }

    /* ---------- Avisos a la interfaz ---------- */

    private void rastreo(Camera cam, boolean sigue) {
        String r = mundo.colocada ? "jugando" : mundo.miraLista ? "listo" : "buscando";
        if (!sigue) switch (cam.getTrackingFailureReason()) {
            case INSUFFICIENT_LIGHT: r = "luz"; break;
            case EXCESSIVE_MOTION: r = "rapido"; break;
            case INSUFFICIENT_FEATURES: r = "textura"; break;
            default: r = mundo.colocada ? "perdido" : "buscando";
        }
        if (r.equals(rastreoAntes)) return;
        rastreoAntes = r;
        oyente.evento("rastreo", "{\"r\":\"" + r + "\"}");
    }

    private void estado() {
        long t = SystemClock.elapsedRealtime();
        if (t - ultimoEstado > 250) {
            ultimoEstado = t;
            String j = mundo.e.json();
            if (!j.equals(jsonAntes)) { jsonAntes = j; oyente.evento("estado", j); }
        }
        if (t - ultimoGuardado > 15000) guardar();
    }

    private void sacarFoto() {
        if (fotoPedida == 0) return;
        fotoPedida = 0;
        ByteBuffer px = ByteBuffer.allocateDirect(ancho * alto * 4).order(ByteOrder.nativeOrder());
        GLES30.glReadPixels(0, 0, ancho, alto, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, px);
        Bitmap b = Bitmap.createBitmap(ancho, alto, Bitmap.Config.ARGB_8888);
        b.copyPixelsFromBuffer(px);
        b.setHasAlpha(false);
        Matrix m = new Matrix();
        m.setScale(1, -1);
        oyente.foto(Bitmap.createBitmap(b, 0, 0, ancho, alto, m, false));
    }
}
