package pe.jc.regla;

import android.content.ContentValues;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Agrega el pie con los datos, guarda la foto en la app y deja una copia en la galería. */
final class Fotos {
    private Fotos() {}

    static File carpeta(Context c) {
        File d = new File(c.getFilesDir(), "fotos");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /** Solo nombres generados por la app: evita salir de la carpeta. */
    static File archivo(Context c, String nombre) {
        return nombre != null && nombre.matches("[A-Za-z0-9_-]{1,60}\\.jpg") ? new File(carpeta(c), nombre) : null;
    }

    static Bitmap conPie(Context c, Bitmap foto, String principal, String detalle) {
        int w = foto.getWidth();
        float u = w / 393f;
        String[] lineas = detalle.split("\n");
        int pie = Math.round((50 + 17 * lineas.length) * u);
        Bitmap r = Bitmap.createBitmap(w, foto.getHeight() + pie, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(r);
        cv.drawColor(0xFF000000);
        cv.drawBitmap(foto, 0, 0, null);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xFFF59E0B);
        cv.drawRect(0, foto.getHeight(), w, foto.getHeight() + 2 * u, p);
        float y = foto.getHeight();
        p.setTypeface(Typeface.createFromAsset(c.getAssets(), "fuentes/b612-cota-700.ttf"));
        p.setColor(0xFFFFFFFF);
        ajustar(p, principal, 19 * u, w - 32 * u);
        cv.drawText(principal, 16 * u, y + 30 * u, p);
        p.setTypeface(Typeface.createFromAsset(c.getAssets(), "fuentes/b612-400.ttf"));
        p.setColor(0xFFAEB7BC);
        for (int i = 0; i < lineas.length; i++) {
            ajustar(p, lineas[i], 12 * u, w - 32 * u);
            cv.drawText(lineas[i], 16 * u, y + (51 + 17 * i) * u, p);
        }
        foto.recycle();
        return r;
    }

    private static void ajustar(Paint p, String t, float tam, float ancho) {
        p.setTextSize(tam);
        float m = p.measureText(t);
        if (m > ancho) p.setTextSize(tam * ancho / m);
    }

    static void guardar(Context c, Bitmap b, String nombre) throws IOException {
        try (FileOutputStream os = new FileOutputStream(new File(carpeta(c), nombre))) {
            if (!b.compress(Bitmap.CompressFormat.JPEG, 93, os)) throw new IOException("no se pudo comprimir la foto");
        }
    }

    static boolean aGaleria(Context c, String nombre) {
        if (Build.VERSION.SDK_INT < 29) return false;
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, nombre);
        v.put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg");
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Regla AR");
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri u = c.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        if (u == null) return false;
        try (InputStream in = new FileInputStream(new File(carpeta(c), nombre)); OutputStream os = c.getContentResolver().openOutputStream(u)) {
            if (os == null) throw new IOException();
            byte[] b = new byte[32768];
            for (int n; (n = in.read(b)) > 0; ) os.write(b, 0, n);
        } catch (IOException e) {
            c.getContentResolver().delete(u, null, null);
            return false;
        }
        v.clear();
        v.put(MediaStore.MediaColumns.IS_PENDING, 0);
        c.getContentResolver().update(u, v, null, null);
        return true;
    }
}
