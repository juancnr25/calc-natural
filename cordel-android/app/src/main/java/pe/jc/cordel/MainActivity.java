package pe.jc.cordel;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Locale;

/** Cordel: contenedor nativo que carga la PWA incluida en el APK. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int REQ_FILE = 41, REQ_AVISO = 42;

    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private TextToSpeech tts;
    private boolean ttsListo;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF000000);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        setContentView(web);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);

        web.addJavascriptInterface(new Puente(), "AndroidCordel");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                abrir(r.getUrl());
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    startActivityForResult(i, REQ_FILE);
                    return true;
                } catch (Exception e) {
                    fileCb = null;
                    toast("No se pudo abrir el selector de archivos");
                    return false;
                }
            }
        });
        web.loadUrl(inicio(getIntent()));
        crearVoz();
    }

    /** Un enlace o texto compartido desde otra app abre la búsqueda con ese tema. */
    private String inicio(Intent i) {
        String base = "https://" + HOST + "/assets/index.html";
        String l = lectura(i);
        if (!l.isEmpty()) return base + "#/l/" + l;
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction()) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return base;
        String t = i.getStringExtra(Intent.EXTRA_SUBJECT);
        if (t == null || t.isEmpty()) t = i.getStringExtra(Intent.EXTRA_TEXT);
        if (t == null || t.isEmpty()) return base;
        return base + "?st=" + Uri.encode(t.length() > 300 ? t.substring(0, 300) : t);
    }

    /** Lectura elegida desde el aviso de la noche. */
    private static String lectura(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return "";
        String l = i.getStringExtra(Aviso.LECTURA);
        return l != null && l.matches("[a-z0-9-]{2,60}") ? l : "";
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] p, int[] r) {
        super.onRequestPermissionsResult(req, p, r);
        if (req == REQ_AVISO) web.evaluateJavascript("window.__avisoPermiso&&window.__avisoPermiso(" + Aviso.permitido(this) + ")", null);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        String l = lectura(i);
        if (!l.isEmpty()) web.evaluateJavascript("location.hash='#/l/" + l + "'", null);
        else if (Intent.ACTION_SEND.equals(i.getAction())) web.loadUrl(inicio(i));
    }

    /** Las páginas externas se abren en una pestaña de Chrome dentro de la app, con su publicidad y diseño originales. */
    private void abrir(Uri u) {
        if (!"https".equals(u.getScheme()) && !"http".equals(u.getScheme())) return;
        try {
            CustomTabColorSchemeParams c = new CustomTabColorSchemeParams.Builder().setToolbarColor(0xFF000000).setNavigationBarColor(0xFF000000).build();
            new CustomTabsIntent.Builder().setDefaultColorSchemeParams(c).setShowTitle(true).build().launchUrl(this, u);
        } catch (Exception e) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception x) { toast("No hay un navegador para abrir la página"); }
        }
    }

    /* ---------- voz ---------- */
    private void crearVoz() {
        tts = new TextToSpeech(getApplicationContext(), estado -> {
            if (estado != TextToSpeech.SUCCESS || tts == null) return;
            for (Locale l : new Locale[]{new Locale("es", "PE"), new Locale("es", "US"), new Locale("es", "MX"), new Locale("es", "ES"), new Locale("es")}) {
                if (tts.setLanguage(l) >= TextToSpeech.LANG_AVAILABLE) { ttsListo = true; break; }
            }
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { avisarFin(id, true); }
                @Override public void onError(String id) { avisarFin(id, false); }
            });
        });
    }

    private void avisarFin(String id, boolean ok) {
        if (id == null || !id.matches("\\d+")) return;
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.__vozFin&&window.__vozFin(" + id + "," + ok + ")", null); });
    }

    /* ---------- ciclo de vida ---------- */
    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FILE || fileCb == null) return;
        fileCb.onReceiveValue(res == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
        fileCb = null;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.__androidBack ? window.__androidBack() : false", v -> { if (!"true".equals(v)) finish(); });
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.__appPausa && window.__appPausa()", null);
        // no se llama a web.onPause(): la voz debe seguir cuando apagas la pantalla
    }

    @Override
    protected void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); tts = null; }
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    private void toast(final String m) { runOnUiThread(() -> Toast.makeText(MainActivity.this, m, Toast.LENGTH_LONG).show()); }

    /* ---------- puente JavaScript → Android ---------- */
    class Puente {
        @JavascriptInterface
        public void hablar(String texto, float velocidad, String id) {
            if (tts == null || !ttsListo) { avisarFin(id, false); return; }
            tts.setSpeechRate(velocidad);
            if (tts.speak(texto, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) avisarFin(id, false);
        }

        @JavascriptInterface
        public void callar() { if (tts != null) tts.stop(); }

        /** Mantiene la pantalla encendida mientras lee en voz alta. */
        @JavascriptInterface
        public void pantalla(final boolean encendida) {
            runOnUiThread(() -> {
                if (encendida) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void compartir(String texto) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Compartir lectura")));
        }

        /** Pide permiso para notificar (Android 13 o superior). La respuesta llega a __avisoPermiso. */
        @JavascriptInterface
        public void permisoAviso() {
            if (Aviso.permitido(MainActivity.this)) return;
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_AVISO);
                else web.evaluateJavascript("window.__avisoPermiso&&window.__avisoPermiso(false)", null);
            });
        }

        @JavascriptInterface
        public void avisar(int minuto, String agenda) { Aviso.activar(getApplicationContext(), minuto, agenda); }

        @JavascriptInterface
        public void noAvisar() { Aviso.quitar(getApplicationContext()); }

        @JavascriptInterface
        public boolean probarAviso() { return Aviso.mostrar(getApplicationContext(), true); }

        @JavascriptInterface
        public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
        }

        @JavascriptInterface
        public void guardarArchivo(String nombre, String mime, String b64) {
            try {
                byte[] datos = Base64.decode(b64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, nombre);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Cordel");
                    Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (u == null) throw new Exception("sin acceso a Descargas");
                    try (OutputStream os = getContentResolver().openOutputStream(u)) {
                        if (os == null) throw new Exception("sin acceso a Descargas");
                        os.write(datos);
                    }
                    toast("Guardado en Descargas/Cordel");
                } else {
                    File dir = new File(getCacheDir(), "exports");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("sin espacio");
                    File f = new File(dir, new File(nombre).getName());
                    try (FileOutputStream os = new FileOutputStream(f)) { os.write(datos); }
                    Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                    Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    runOnUiThread(() -> startActivity(Intent.createChooser(i, "Guardar " + nombre)));
                }
            } catch (Exception e) { toast("No se pudo guardar: " + e.getMessage()); }
        }
    }
}
