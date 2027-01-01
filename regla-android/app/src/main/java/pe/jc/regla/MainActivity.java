package pe.jc.regla;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.opengl.GLSurfaceView;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import com.google.ar.core.ArCoreApk;
import com.google.ar.core.exceptions.UnavailableDeviceNotCompatibleException;
import com.google.ar.core.exceptions.UnavailableUserDeclinedInstallationException;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Regla AR: la interfaz es la web de regla/ y la medición corre en Motor con ARCore, debajo del WebView. */
public class MainActivity extends Activity implements Motor.Oyente {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int PERMISO = 7;

    private FrameLayout raiz;
    private WebView web;
    private GLSurfaceView visor;
    private Motor motor;
    private final ExecutorService tareas = Executors.newSingleThreadExecutor();
    private boolean webLista, midiendo, volumenFija = true, pidioInstalar, visible;
    private String pendiente, marcoDeInsets = "", mimeArchivo;
    private Uri archivo; // el último que se guardó, para compartirlo o abrirlo
    private int vx, vy, vw, vh;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);

        motor = new Motor(this, this);
        boolean pruebas = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        motor.ligero = pruebas && getIntent().getBooleanExtra("ligero", false);
        WebView.setWebContentsDebuggingEnabled(pruebas);
        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        raiz.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(raiz);
        raiz.setOnApplyWindowInsetsListener((v, i) -> { bordes(i); return i; });

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder().setDomain(HOST)
                .addPathHandler("/fotos/", new WebViewAssetLoader.InternalStoragePathHandler(this, Fotos.carpeta(this)))
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Puente(), "AndroidRegla");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return loader.shouldInterceptRequest(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { Log.w("ReglaAR", "enlace", e); }
                return true;
            }
        });
        pendiente = figuraDe(getIntent());
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private static String figuraDe(Intent i) {
        String f = i == null ? null : i.getStringExtra("figura");
        return f != null && f.matches("[a-z]{4,12}") ? f : null;
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String f = figuraDe(i);
        if (f == null) return;
        pendiente = f;
        if (webLista) abrirPendiente();
    }

    private void abrirPendiente() {
        if (pendiente == null) return;
        js("abrir", "{\"figura\":\"" + pendiente + "\"}");
        pendiente = null;
    }

    private void bordes(WindowInsets i) {
        float d = getResources().getDisplayMetrics().density;
        int a, b, t = 0;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            a = s.top; b = s.bottom; t = i.getInsets(WindowInsets.Type.ime()).bottom;
        } else { a = i.getSystemWindowInsetTop(); b = i.getSystemWindowInsetBottom(); }
        marcoDeInsets = "{\"arriba\":" + a / d + ",\"abajo\":" + b / d + ",\"teclado\":" + t / d + "}";
        if (webLista) js("bordes", marcoDeInsets);
    }

    private void js(String tipo, String json) {
        web.evaluateJavascript("window.Regla&&Regla.nativo('" + tipo + "'," + json + ")", null);
    }

    /* ---------- Medición ---------- */

    private void iniciar() {
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, PERMISO);
            return;
        }
        try {
            if (ArCoreApk.getInstance().requestInstall(this, !pidioInstalar) == ArCoreApk.InstallStatus.INSTALL_REQUESTED) {
                pidioInstalar = true; // al volver de la tienda, onResume sigue desde aquí
                return;
            }
            pidioInstalar = false;
            motor.abrir();
        } catch (UnavailableUserDeclinedInstallationException e) { falla("instalar"); return;
        } catch (UnavailableDeviceNotCompatibleException e) { falla("incompatible"); return;
        } catch (Exception e) { Log.e("ReglaAR", "abrir", e); falla("camara"); return; }
        ponerVisor();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        js("abierta", "{\"linterna\":" + motor.hayLinterna() + "}");
    }

    private void falla(String codigo) { parar(); js("falla", "{\"codigo\":\"" + codigo + "\"}"); }

    private void ponerVisor() {
        if (visor == null) {
            visor = new GLSurfaceView(this);
            visor.setPreserveEGLContextOnPause(true);
            visor.setEGLContextClientVersion(2);
            visor.setEGLConfigChooser(8, 8, 8, 0, 0, 0);
            visor.setRenderer(motor);
            visor.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
            raiz.addView(visor, 0, marco());
        } else visor.onResume();
    }
    private FrameLayout.LayoutParams marco() {
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(vw > 0 ? vw : -1, vh > 0 ? vh : -1, Gravity.TOP | Gravity.LEFT);
        p.leftMargin = vx;
        p.topMargin = vy;
        return p;
    }

    private void parar() {
        midiendo = false;
        pidioInstalar = false;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (visor != null) { visor.onPause(); raiz.removeView(visor); visor = null; }
        motor.cerrar();
    }

    @Override protected void onResume() {
        super.onResume();
        visible = true;
        web.onResume();
        if (midiendo) iniciar();
    }
    @Override protected void onPause() {
        super.onPause();
        visible = false;
        if (visor != null) visor.onPause();
        motor.pausar();
        web.onPause();
    }
    @Override protected void onDestroy() {
        motor.cerrar();
        tareas.shutdown();
        web.destroy();
        super.onDestroy();
    }

    @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) {
        super.onRequestPermissionsResult(q, p, r);
        if (q != PERMISO || !midiendo) return;
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) { if (visible) iniciar(); }
        else falla(shouldShowRequestPermissionRationale(Manifest.permission.CAMERA) ? "permiso" : "permiso_ajustes");
    }

    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (midiendo && volumenFija && (k == KeyEvent.KEYCODE_VOLUME_DOWN || k == KeyEvent.KEYCODE_VOLUME_UP)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) js("volumen", "{}");
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.Regla&&Regla.atras())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    /* ---------- Avisos del motor (llegan desde el hilo de GL) ---------- */

    @Override public void evento(String tipo, JSONObject datos) { runOnUiThread(() -> { if (midiendo) js(tipo, datos.toString()); }); }

    @Override public void foto(Bitmap imagen, JSONObject medida) {
        boolean cabe = medida == null || medida.optBoolean("cabe", true);
        runOnUiThread(() -> web.evaluateJavascript("JSON.stringify(Regla.pieDeFoto())", r -> tareas.execute(() -> guardarFoto(imagen, r, cabe))));
    }

    private void guardarFoto(Bitmap imagen, String textos, boolean cabe) {
        try {
            JSONObject t = new JSONObject((String) new org.json.JSONTokener(textos).nextValue());
            Bitmap b = Fotos.conPie(this, imagen, t.getString("principal"), t.getString("detalle"));
            String nombre = "regla-" + System.currentTimeMillis() + ".jpg";
            Fotos.guardar(this, b, nombre);
            b.recycle();
            boolean galeria = Fotos.aGaleria(this, nombre);
            runOnUiThread(() -> js("foto", "{\"archivo\":\"" + nombre + "\",\"galeria\":" + galeria + ",\"cabe\":" + cabe + "}"));
        } catch (Exception e) {
            Log.e("ReglaAR", "foto", e);
            runOnUiThread(() -> js("foto", "{\"error\":true}"));
        }
    }

    /* ---------- Puente ---------- */

    private final class Puente {
        @JavascriptInterface public void listo() {
            runOnUiThread(() -> {
                webLista = true;
                if (!marcoDeInsets.isEmpty()) js("bordes", marcoDeInsets);
                abrirPendiente();
            });
        }

        @JavascriptInterface public void iniciar(String figura) {
            runOnUiThread(() -> {
                midiendo = true;
                motor.figura(figura);
                if (visible) MainActivity.this.iniciar();
            });
        }
        @JavascriptInterface public void parar() { runOnUiThread(MainActivity.this::parar); }

        /** Rectángulo de la cámara en la pantalla, en píxeles CSS. */
        @JavascriptInterface public void visor(double x, double y, double w, double h) {
            runOnUiThread(() -> {
                float d = getResources().getDisplayMetrics().density;
                vx = (int) Math.round(x * d); vy = (int) Math.round(y * d); vw = (int) Math.round(w * d); vh = (int) Math.round(h * d);
                if (visor != null) visor.setLayoutParams(marco());
            });
        }

        @JavascriptInterface public void ajustes(String unidad, double factor, double error, int muestras, boolean volumen) {
            volumenFija = volumen;
            motor.ajustes(unidad, factor, error, muestras);
        }
        /** Agrega las pulgadas al rótulo de la línea. */
        @JavascriptInterface public void pulgadas(boolean si) { motor.pulgadas(si); }
        @JavascriptInterface public void ayudas(boolean iman, boolean lupa) { motor.ayudas(iman, lupa); }
        /** 0: automático, 1: seguir el plano del punto anterior, 2: tomar la superficie que se ve detrás. */
        @JavascriptInterface public void plano(int modo) { motor.plano(modo); }
        @JavascriptInterface public void figura(String f) { motor.figura(f); }
        @JavascriptInterface public void fijar() { motor.fijar(); }
        @JavascriptInterface public void deshacer() { motor.deshacer(); }
        @JavascriptInterface public void terminar() { motor.terminar(); }
        @JavascriptInterface public void nueva() { motor.nueva(); }
        @JavascriptInterface public void foto() { motor.foto(); }
        @JavascriptInterface public void linterna(boolean on) { motor.linterna(on); }

        /** Solo hace algo en la compilación de pruebas. */
        @JavascriptInterface public void simular(double x, double y, double z, double inclinacion, double piso) {
            if (motor.ligero) motor.simulada = mesa == null ? new double[]{x, y, z, inclinacion, piso} : new double[]{x, y, z, inclinacion, piso, mesa[0], mesa[1], mesa[2], mesa[3], mesa[4]};
        }
        private double[] mesa;
        /** Mesa inventada entre (x0, z0) y (x1, z1), a la altura dada. Vale desde la próxima pose. */
        @JavascriptInterface public void simularMesa(double x0, double x1, double z0, double z1, double altura) { mesa = altura < -90 ? null : new double[]{x0, x1, z0, z1, altura}; }

        @JavascriptInterface public void vibrar(String tipo) {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= 29) {
                int e = tipo.equals("fijar") ? VibrationEffect.EFFECT_HEAVY_CLICK : tipo.equals("listo") ? VibrationEffect.EFFECT_DOUBLE_CLICK : tipo.equals("toque") ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_TICK;
                v.vibrate(VibrationEffect.createPredefined(e));
            } else if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(tipo.equals("tecla") ? 6 : 18, VibrationEffect.DEFAULT_AMPLITUDE));
            else v.vibrate(tipo.equals("tecla") ? 6 : 18);
        }

        @JavascriptInterface public void compartir(String nombre, String texto) {
            File f = Fotos.archivo(MainActivity.this, nombre);
            Intent i = new Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_TEXT, texto);
            if (f != null && f.exists()) {
                Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                i.setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri("", u));
            } else i.setType("text/plain");
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Compartir medición")));
        }

        @JavascriptInterface public void borrarFoto(String nombre) {
            File f = Fotos.archivo(MainActivity.this, nombre);
            if (f != null && f.exists() && !f.delete()) Log.w("ReglaAR", "no se borró " + nombre);
        }

        @JavascriptInterface public void abrirAjustes() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))));
        }

        @JavascriptInterface public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
        }

        /** Devuelve la carpeta donde quedó, o vacío si falló. */
        @JavascriptInterface public String guardarArchivo(String nombre, String mime, String b64) {
            try {
                byte[] datos = Base64.decode(b64, Base64.DEFAULT);
                String limpio = new File(nombre).getName();
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, limpio);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Regla AR");
                    Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (u == null) return "";
                    try (OutputStream os = getContentResolver().openOutputStream(u)) { if (os == null) return ""; os.write(datos); }
                    archivo = u;
                    mimeArchivo = mime;
                    return "Descargas/Regla AR";
                }
                File f = new File(Fotos.carpeta(MainActivity.this), limpio);
                try (FileOutputStream os = new FileOutputStream(f)) { os.write(datos); }
                archivo = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                mimeArchivo = mime;
                compartirArchivo();
                return "la app que elijas";
            } catch (Exception e) { Log.e("ReglaAR", "archivo", e); return ""; }
        }

        @JavascriptInterface public void compartirArchivo() {
            if (archivo == null) return;
            Intent i = new Intent(Intent.ACTION_SEND).setType(mimeArchivo).putExtra(Intent.EXTRA_STREAM, archivo).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri("", archivo));
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Compartir archivo")));
        }

        @JavascriptInterface public void abrirArchivo() {
            if (archivo == null) return;
            Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(archivo, mimeArchivo).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            runOnUiThread(() -> { try { startActivity(i); } catch (Exception e) { js("sin_app", "{}"); } });
        }
    }
}
