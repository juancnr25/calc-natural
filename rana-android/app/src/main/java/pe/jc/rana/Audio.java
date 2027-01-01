package pe.jc.rana;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.util.Log;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Arma los efectos una sola vez, los guarda en caché y los toca con poca demora. */
final class Audio {
    private static final int VERSION = 1;
    private final SoundPool pool = new SoundPool.Builder().setMaxStreams(8).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
    private final int[] ids = new int[Sonidos.TOTAL];
    private final boolean[] listo = new boolean[Sonidos.TOTAL];
    private volatile boolean activo = true;
    private int fondo = -1, corriente;

    Audio(Context c) {
        pool.setOnLoadCompleteListener((p, id, e) -> {
            synchronized (this) {
                for (int i = 0; i < ids.length; i++) if (ids[i] == id) { listo[i] = e == 0; if (i == fondo) arrancar(); }
            }
        });
        File d = c.getCacheDir();
        new Thread(() -> {
            for (int i = 0; i < ids.length; i++) {
                try {
                    File f = new File(d, "s" + VERSION + "-" + i + ".wav");
                    if (!f.exists()) escribir(f, Sonidos.crear(i));
                    synchronized (this) { ids[i] = pool.load(f.getPath(), 1); }
                } catch (Exception e) { Log.w(Motor.TAG, "sonido " + i, e); }
            }
        }, "sonidos").start();
    }

    private static void escribir(File f, short[] s) throws IOException {
        File t = new File(f.getPath() + ".tmp");
        byte[] b = new byte[44 + s.length * 2];
        int n = s.length * 2;
        poner(b, 0, "RIFF"); int4(b, 4, 36 + n); poner(b, 8, "WAVEfmt "); int4(b, 16, 16); b[20] = 1; b[22] = 1; int4(b, 24, Sonidos.HZ); int4(b, 28, Sonidos.HZ * 2); b[32] = 2; b[34] = 16; poner(b, 36, "data"); int4(b, 40, n);
        for (int i = 0; i < s.length; i++) { b[44 + i * 2] = (byte) s[i]; b[45 + i * 2] = (byte) (s[i] >> 8); }
        try (OutputStream o = new BufferedOutputStream(new FileOutputStream(t))) { o.write(b); }
        if (!t.renameTo(f)) throw new IOException("no se pudo guardar " + f);
    }
    private static void poner(byte[] b, int o, String s) { for (int i = 0; i < s.length(); i++) b[o + i] = (byte) s.charAt(i); }
    private static void int4(byte[] b, int o, int v) { for (int i = 0; i < 4; i++) b[o + i] = (byte) (v >> 8 * i); }

    synchronized void tocar(int cual, float vol, float tono) { if (activo && listo[cual]) pool.play(ids[cual], vol, vol, 1, 0, Math.max(.5f, Math.min(2, tono))); }

    synchronized void activar(boolean si) {
        if (si == activo) return;
        activo = si;
        if (!si) pool.autoPause(); else { corriente = 0; arrancar(); }
    }
    /** cual: Sonidos.DIA, Sonidos.NOCHE o -1 para callar. */
    synchronized void ambiente(int cual) {
        if (cual == fondo) return;
        if (corriente != 0) pool.stop(corriente);
        corriente = 0;
        fondo = cual;
        arrancar();
    }
    private void arrancar() { if (activo && fondo >= 0 && listo[fondo] && corriente == 0) corriente = pool.play(ids[fondo], .22f, .22f, 0, -1, 1); }
    void pausar() { pool.autoPause(); }
    void seguir() { if (activo) pool.autoResume(); }
    void cerrar() { pool.release(); }
}
