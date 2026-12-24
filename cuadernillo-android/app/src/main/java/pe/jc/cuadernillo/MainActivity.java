package pe.jc.cuadernillo;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** Cuadernillo de apuntes: contenedor nativo que carga la PWA incluida en el APK. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int REQ_FILE = 41;
    private static final int REQ_NOTIF = 42;
    private static final int REQ_MIC = 43;

    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private Uri cameraUri;
    private PermissionRequest micReq;
    private volatile String shared; // texto compartido desde otra app, o "id:..." al tocar un aviso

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
        s.setDatabaseEnabled(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);

        web.addJavascriptInterface(new Bridge(), "AndroidCuad");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                return openChooser(cb, p);
            }

            @Override
            public void onPermissionRequest(PermissionRequest r) {
                runOnUiThread(() -> askMic(r));
            }
        });
        readIntent(getIntent());
        web.loadUrl("https://" + HOST + "/assets/index.html");
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        readIntent(i); // onResume avisa a la página, que lo recoge con takeShared()
    }

    private void readIntent(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        if (Intent.ACTION_SEND.equals(i.getAction())) {
            CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (t != null && t.length() > 0) shared = t.length() > 8000 ? t.subSequence(0, 8000).toString() : t.toString();
        } else if (i.getStringExtra(Reminders.EXTRA_ID) != null) {
            shared = "id:" + i.getStringExtra(Reminders.EXTRA_ID);
        }
    }

    /* ---------- micrófono para la práctica de charla (solo la página incluida en el APK) ---------- */
    private void askMic(PermissionRequest r) {
        boolean audio = false;
        for (String x : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) audio = true;
        if (!audio || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
        if (checkSelfPermission("android.permission.RECORD_AUDIO") == PackageManager.PERMISSION_GRANTED) {
            r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            return;
        }
        if (micReq != null) micReq.deny();
        micReq = r;
        requestPermissions(new String[]{"android.permission.RECORD_AUDIO"}, REQ_MIC);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req != REQ_MIC || micReq == null) return;
        if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) micReq.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else micReq.deny();
        micReq = null;
    }

    /* ---------- selector de archivos: cámara, galería, Excel y JSON ---------- */
    private boolean openChooser(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams p) {
        if (fileCb != null) fileCb.onReceiveValue(null);
        fileCb = cb;
        cameraUri = null;
        try {
            Intent intent;
            boolean images = false;
            String[] accept = p.getAcceptTypes();
            if (accept != null) for (String a : accept) if (a != null && a.startsWith("image/")) images = true;

            if (p.isCaptureEnabled()) {
                File dir = new File(getCacheDir(), "camara");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, "foto_" + System.currentTimeMillis() + ".jpg");
                cameraUri = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
                intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                intent.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else {
                intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(images ? "image/*" : "*/*");
            }
            startActivityForResult(intent, REQ_FILE);
            return true;
        } catch (Exception e) {
            if (fileCb != null) fileCb.onReceiveValue(null);
            fileCb = null;
            toast("No se pudo abrir: " + e.getMessage());
            return false;
        }
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req != REQ_FILE || fileCb == null) return;
        Uri[] res = null;
        if (result == RESULT_OK) {
            if (cameraUri != null) res = new Uri[]{cameraUri};
            else if (data != null && data.getData() != null) res = new Uri[]{data.getData()};
        }
        fileCb.onReceiveValue(res);
        fileCb = null;
        cameraUri = null;
    }

    /* ---------- ciclo de vida ---------- */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.__androidBack ? window.__androidBack() : false", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.__appResume && window.__appResume()", null);
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private void toast(final String msg) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show());
    }

    /* ---------- puente JavaScript → Android ---------- */
    class Bridge {
        @JavascriptInterface
        public void saveFile(String name, String mime, String b64) {
            try {
                byte[] data = Base64.decode(b64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Cuadernillo");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) throw new Exception("sin acceso a Descargas");
                    try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                        if (os == null) throw new Exception("sin acceso a Descargas");
                        os.write(data);
                    }
                    toast("Guardado en Descargas/Cuadernillo: " + name);
                } else {
                    File dir = new File(getCacheDir(), "exports");
                    if (!dir.exists()) dir.mkdirs();
                    File f = new File(dir, name);
                    try (FileOutputStream os = new FileOutputStream(f)) { os.write(data); }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".files", f);
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType(mime);
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    runOnUiThread(() -> startActivity(Intent.createChooser(send, "Guardar o compartir " + name)));
                }
            } catch (Exception e) {
                toast("No se pudo guardar: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void copy(final String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Cuadernillo", text));
            });
        }

        /** Abre una app instalada; si no está en el celular, abre su página en el navegador. */
        @JavascriptInterface
        public void openApp(final String pkg, final String url) {
            runOnUiThread(() -> {
                Intent app = getPackageManager().getLaunchIntentForPackage(pkg);
                if (app != null) {
                    try { startActivity(app); return; } catch (Exception ignored) { }
                }
                toast("No encontré la app instalada: abro la página");
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                catch (Exception e) { toast("No se pudo abrir: " + e.getMessage()); }
            });
        }

        @JavascriptInterface
        public void updateItems(String json) {
            if (json.equals(prefs().getString("items", ""))) return;
            prefs().edit().putString("items", json).apply();
            Reminders.scheduleTimed(MainActivity.this);
        }

        /** Pide el permiso de notificaciones cuando una actividad tiene hora. */
        @JavascriptInterface
        public void ensureNotify() { askNotificationPermission(); }

        @JavascriptInterface
        public String takeShared() { String s = shared; shared = null; return s; }

        @JavascriptInterface
        public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
        }

        /** Abre la impresión de Android, donde se puede guardar como PDF. */
        @JavascriptInterface
        public void print(final String name) {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (pm == null) { toast("Este celular no permite imprimir"); return; }
                try {
                    pm.print(name, web.createPrintDocumentAdapter(name), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                } catch (Exception e) { toast("No se pudo abrir la impresión: " + e.getMessage()); }
            });
        }

        @JavascriptInterface
        public void enableReminders(int hour) {
            prefs().edit().putBoolean("on", true).putInt("hour", hour).apply();
            Reminders.schedule(MainActivity.this);
            askNotificationPermission();
        }

        @JavascriptInterface
        public void disableReminders() {
            prefs().edit().putBoolean("on", false).apply();
            Reminders.cancel(MainActivity.this);
        }

        @JavascriptInterface
        public void testReminder() {
            askNotificationPermission();
            if (!Reminders.notifyNow(MainActivity.this, true)) toast("Permite las notificaciones del Cuadernillo en Ajustes de Android");
        }
    }

    private SharedPreferences prefs() { return getSharedPreferences(Reminders.PREFS, MODE_PRIVATE); }

    private void askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            runOnUiThread(() -> requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF));
        }
    }
}
