package pe.jc.rana;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.opengl.EGL14;
import android.opengl.GLSurfaceView;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Log;
import android.view.SurfaceHolder;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.webkit.WebViewAssetLoader;

import com.google.ar.core.ArCoreApk;
import com.google.ar.core.exceptions.UnavailableDeviceNotCompatibleException;
import com.google.ar.core.exceptions.UnavailableUserDeclinedInstallationException;

import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Croa: la escena 3D corre en Motor y los botones son una página propia, transparente, puesta encima. */
public class MainActivity extends Activity implements Motor.Oyente {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int PERMISO = 7;

    private WebView web;
    private GLSurfaceView visor;
    private Motor motor;
    private Audio audio;
    private SharedPreferences datos;
    private final ExecutorService tareas = Executors.newSingleThreadExecutor();
    private PowerManager.OnThermalStatusChangedListener termico;
    private boolean webLista, quiereAR, pidioInstalar, visible;
    private volatile boolean vibra = true;
    private String bordes = "";
    private Uri ultimaFoto;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setNavigationBarContrastEnforced(false);
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setAttributes(lp);

        datos = getSharedPreferences("croa", MODE_PRIVATE);
        audio = new Audio(this);
        motor = new Motor(this, this, datos.getString("partida", null));
        boolean pruebas = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        motor.ligero = pruebas && getIntent().getBooleanExtra("ligero", false);

        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.BLACK);
        visor = new GLSurfaceView(this);
        visor.setPreserveEGLContextOnPause(true);
        visor.setEGLContextClientVersion(3);
        visor.setEGLConfigChooser(MainActivity::elegirSuperficie);
        visor.setRenderer(motor);
        visor.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
        visor.getHolder().addCallback(new SurfaceHolder.Callback() {
            @Override public void surfaceCreated(SurfaceHolder h) { }
            @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int a) {
                if (Build.VERSION.SDK_INT >= 30) try { h.getSurface().setFrameRate(60, android.view.Surface.FRAME_RATE_COMPATIBILITY_DEFAULT); } catch (Exception e) { Log.w(Motor.TAG, "60 Hz", e); }
            }
            @Override public void surfaceDestroyed(SurfaceHolder h) { }
        });
        raiz.addView(visor, new FrameLayout.LayoutParams(-1, -1));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        raiz.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(raiz);
        pantallaCompleta();
        raiz.setOnApplyWindowInsetsListener((v, i) -> { medirBordes(i); return i; });

        WebView.setWebContentsDebuggingEnabled(pruebas);
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder().setDomain(HOST).addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Puente(), "Nativo");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return loader.shouldInterceptRequest(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
            /** Si Android mata el proceso de la interfaz por memoria, se rehace la pantalla en vez de cerrar el juego. */
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { Log.w(Motor.TAG, "interfaz reiniciada"); webLista = false; recreate(); return true; }
        });
        web.loadUrl("https://" + HOST + "/index.html");

        termico = e -> { int antes = motor.calor; motor.calor = e; if (e >= 2 && antes < 2) js("aviso", "{\"c\":\"calor\"}"); };
        ((PowerManager) getSystemService(Context.POWER_SERVICE)).addThermalStatusListener(termico);
    }

    /** Suavizado 4x si existe: en chips Adreno casi no cuesta. */
    private static javax.microedition.khronos.egl.EGLConfig elegirSuperficie(javax.microedition.khronos.egl.EGL10 egl, javax.microedition.khronos.egl.EGLDisplay d) {
        for (int[] op : new int[][]{{24, 4}, {16, 4}, {24, 0}, {16, 0}}) {
            int[] at = {EGL14.EGL_RENDERABLE_TYPE, 0x40, EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 0, EGL14.EGL_DEPTH_SIZE, op[0], EGL14.EGL_SAMPLE_BUFFERS, op[1] > 0 ? 1 : 0, EGL14.EGL_SAMPLES, op[1], EGL14.EGL_NONE};
            int[] n = new int[1];
            javax.microedition.khronos.egl.EGLConfig[] c = new javax.microedition.khronos.egl.EGLConfig[32];
            if (!egl.eglChooseConfig(d, at, c, 32, n) || n[0] == 0) continue;
            int[] v = new int[1];
            for (int i = 0; i < n[0]; i++) if (egl.eglGetConfigAttrib(d, c[i], EGL14.EGL_RED_SIZE, v) && v[0] == 8) return c[i]; // evita los de 10 bits
            return c[0];
        }
        throw new IllegalArgumentException("sin configuración EGL");
    }

    @SuppressWarnings("deprecation")
    private void pantallaCompleta() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
        } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }
    @Override public void onWindowFocusChanged(boolean si) { super.onWindowFocusChanged(si); if (si) pantallaCompleta(); }

    private void medirBordes(WindowInsets i) {
        float d = getResources().getDisplayMetrics().density;
        int a, t = 0;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets s = i.getInsetsIgnoringVisibility(WindowInsets.Type.statusBars() | WindowInsets.Type.displayCutout());
            a = s.top;
            t = i.getInsets(WindowInsets.Type.ime()).bottom;
        } else a = i.getStableInsetTop();
        bordes = "{\"arriba\":" + a / d + ",\"teclado\":" + t / d + "}";
        js("bordes", bordes);
    }

    private void js(String tipo, String json) { runOnUiThread(() -> { if (webLista) web.evaluateJavascript("Croa.nativo('" + tipo + "'," + json + ")", null); }); }

    /* ---------- Realidad aumentada ---------- */

    private void abrirAR() {
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{Manifest.permission.CAMERA}, PERMISO); return; }
        try {
            if (ArCoreApk.getInstance().requestInstall(this, !pidioInstalar) == ArCoreApk.InstallStatus.INSTALL_REQUESTED) { pidioInstalar = true; return; } // onResume sigue desde aquí
            pidioInstalar = false;
            motor.abrirAR();
            audio.ambiente(-1);
            js("modo", "{\"ar\":true}");
        } catch (UnavailableUserDeclinedInstallationException e) { falla("instalar");
        } catch (UnavailableDeviceNotCompatibleException e) { falla("incompatible");
        } catch (Exception e) { Log.e(Motor.TAG, "abrir", e); falla("camara"); }
    }
    private void falla(String codigo) { cerrarAR(); js("falla", "{\"codigo\":\"" + codigo + "\"}"); }
    private void cerrarAR() {
        quiereAR = pidioInstalar = false;
        motor.cerrarAR();
        sonarAmbiente();
        js("modo", "{\"ar\":false}");
    }
    private void sonarAmbiente() { int h = java.time.LocalTime.now().getHour(); audio.ambiente(h < 6 || h > 17 ? Sonidos.NOCHE : Sonidos.DIA); }

    @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) {
        super.onRequestPermissionsResult(q, p, r);
        if (q != PERMISO || !quiereAR) return;
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) { if (visible) abrirAR(); }
        else falla(shouldShowRequestPermissionRationale(Manifest.permission.CAMERA) ? "permiso" : "permiso_ajustes");
    }

    @Override protected void onResume() {
        super.onResume();
        visible = true;
        motor.despertar();
        web.onResume();
        visor.onResume();
        audio.seguir();
        if (quiereAR) { if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) abrirAR(); } else sonarAmbiente();
    }
    @Override protected void onPause() {
        super.onPause();
        visible = false;
        visor.onPause();
        motor.dormir();
        web.onPause();
        audio.pausar();
    }
    @Override protected void onDestroy() {
        ((PowerManager) getSystemService(Context.POWER_SERVICE)).removeThermalStatusListener(termico);
        motor.cerrarAR();
        audio.cerrar();
        tareas.shutdown();
        web.destroy();
        super.onDestroy();
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { web.evaluateJavascript("!!(window.Croa&&Croa.atras())", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }

    /* ---------- Avisos del motor (hilo de GL) ---------- */

    @Override public void evento(String tipo, String json) {
        if (tipo.equals("falla")) runOnUiThread(() -> falla("camara")); else js(tipo, json);
    }
    @Override public void sonido(int cual, float vol, float tono) { audio.tocar(cual, vol, tono); }
    @Override public void vibrar(int cual) { vibracion(cual == Mundo.V_GOLPE ? VibrationEffect.EFFECT_HEAVY_CLICK : cual == Mundo.V_FIESTA ? VibrationEffect.EFFECT_DOUBLE_CLICK : cual == Mundo.V_CAPTURA ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_TICK); }
    private void vibracion(int efecto) {
        if (!vibra) return;
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createPredefined(efecto));
    }
    @Override public void guardar(String partida) { datos.edit().putString("partida", partida).apply(); }

    @Override public void foto(Bitmap b) {
        tareas.execute(() -> {
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, "croa-" + System.currentTimeMillis() + ".jpg");
                v.put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Croa");
                Uri u = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new IllegalStateException("la galería no aceptó la foto");
                try (OutputStream o = getContentResolver().openOutputStream(u)) { if (o == null || !b.compress(Bitmap.CompressFormat.JPEG, 94, o)) throw new IllegalStateException("no se pudo escribir la foto"); }
                ultimaFoto = u;
                js("foto", "{\"ok\":true}");
            } catch (Exception e) { Log.e(Motor.TAG, "foto", e); js("foto", "{\"ok\":false}"); }
            b.recycle();
        });
    }

    /* ---------- Puente con la interfaz ---------- */

    private final class Puente {
        @JavascriptInterface public void listo() { runOnUiThread(() -> { webLista = true; if (!bordes.isEmpty()) js("bordes", bordes); motor.reenviar(); }); }
        @JavascriptInterface public void ar(boolean si) { runOnUiThread(() -> { if (si) { quiereAR = true; if (visible) abrirAR(); } else cerrarAR(); }); }
        @JavascriptInterface public void tocar(double x, double y) { motor.tocar((float) x, (float) y); }
        @JavascriptInterface public void arrastrar(double x, double y, double dx, double dy) { motor.orden(m -> { if (!m.frotar((float) x, (float) y) && !m.ar) m.girarCamara((float) dx, (float) dy); }); }
        @JavascriptInterface public void pellizcar(double f) { motor.orden(m -> m.tamano((float) f)); }
        @JavascriptInterface public void comer(int b) { motor.orden(m -> m.darComida(b)); }
        @JavascriptInterface public void banar() { motor.orden(Mundo::banar); }
        @JavascriptInterface public void dormir() { motor.orden(Mundo::dormir); }
        @JavascriptInterface public void truco(int n) { motor.orden(m -> m.truco(n)); }
        @JavascriptInterface public void cazar() { motor.orden(Mundo::empezarCaza); }
        @JavascriptInterface public void dejarCaza() { motor.orden(Mundo::abandonarCaza); }
        @JavascriptInterface public void recolocar() { motor.recolocar(); }
        @JavascriptInterface public void foto() { motor.foto(); }
        @JavascriptInterface public void nombre(String n) { String l = n.trim(); motor.orden(m -> { m.e.nombre = l.length() > 14 ? l.substring(0, 14) : l; m.e.version++; }); }
        @JavascriptInterface public void accesorio(int a) { motor.orden(m -> compra(m.e.accesorio(a))); }
        @JavascriptInterface public void piel(int p) { motor.orden(m -> compra(m.e.vestirPiel(p))); }
        private void compra(int r) { if (r == 0) sonido(Sonidos.CAPTURA, .7f, 1); else evento("aviso", "{\"c\":\"gotas\"}"); }
        @JavascriptInterface public void cobrar(int i) { motor.orden(m -> { if (m.e.cobrar(i)) { sonido(Sonidos.PREMIO, .8f, 1); MainActivity.this.vibrar(Mundo.V_FIESTA); } }); }
        @JavascriptInterface public void ajustes(boolean sonido, boolean vib, boolean fluido) {
            vibra = vib;
            audio.activar(sonido);
            motor.orden(m -> { m.e.sonido = sonido; m.e.vibra = vib; m.e.fluido = fluido; });
        }
        @JavascriptInterface public void tecla() { vibracion(VibrationEffect.EFFECT_TICK); }
        @JavascriptInterface public void compartir() {
            runOnUiThread(() -> { if (ultimaFoto != null) startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, ultimaFoto).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Compartir foto")); });
        }
        @JavascriptInterface public void abrirAjustes() { runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)))); }
        @JavascriptInterface public String version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }
        /** Solo hace algo en la compilación de pruebas. */
        @JavascriptInterface public void simular(double x, double y, double z, double inclinacion, double piso) { if (motor.ligero) motor.simulada = new double[]{x, y, z, inclinacion, piso}; }
    }
}
