package pe.jc.cordel;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** Aviso de la noche. Lo programa el propio celular con la agenda que deja la app: suena sin internet. */
public class Aviso extends BroadcastReceiver {
    static final String LECTURA = "cordel_lectura";
    private static final String PREFS = "aviso", SUENA = "pe.jc.cordel.NOCHE", CANAL = "noche";

    @Override
    public void onReceive(Context c, Intent i) {
        if (SUENA.equals(i.getAction())) mostrar(c, false);
        programar(c); // al sonar se deja listo el de mañana; también tras reiniciar, actualizar o cambiar la hora
    }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static void activar(Context c, int minuto, String agenda) {
        prefs(c).edit().putBoolean("on", true).putInt("min", Math.max(0, Math.min(1439, minuto))).putString("agenda", agenda).apply();
        programar(c);
    }

    static void quitar(Context c) {
        prefs(c).edit().putBoolean("on", false).apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(alarma(c));
    }

    private static PendingIntent alarma(Context c) {
        return PendingIntent.getBroadcast(c, 21, new Intent(c, Aviso.class).setAction(SUENA), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void programar(Context c) {
        SharedPreferences p = prefs(c);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null || !p.getBoolean("on", false)) return;
        int m = p.getInt("min", 1260);
        Calendar q = Calendar.getInstance();
        q.set(Calendar.HOUR_OF_DAY, m / 60);
        q.set(Calendar.MINUTE, m % 60);
        q.set(Calendar.SECOND, 0);
        q.set(Calendar.MILLISECOND, 0);
        if (q.getTimeInMillis() <= System.currentTimeMillis() + 1000) q.add(Calendar.DAY_OF_YEAR, 1);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, q.getTimeInMillis(), alarma(c));
    }

    static boolean permitido(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return false;
        return Build.VERSION.SDK_INT < 33 || c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
    }

    /** @return false si Android no deja mostrar notificaciones. */
    static boolean mostrar(Context c, boolean prueba) {
        if (!permitido(c)) return false;
        String hoy = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()), titulo = "Tu lectura de esta noche", texto = "Abre Cordel y sigue donde te quedaste.", id = "";
        try {
            JSONArray l = new JSONArray(prefs(c).getString("agenda", "[]"));
            for (int k = 0; k < l.length(); k++) {
                JSONObject o = l.getJSONObject(k);
                if (!hoy.equals(o.optString("f"))) continue;
                titulo = (prueba ? "Prueba: " : "Para esta noche: ") + o.optString("t");
                texto = o.optString("d");
                id = o.optString("id");
                break;
            }
        } catch (Exception ignored) { }
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CANAL, "Aviso de la noche", NotificationManager.IMPORTANCE_DEFAULT));
            b = new Notification.Builder(c, CANAL);
        } else {
            b = new Notification.Builder(c);
        }
        Intent abrir = new Intent(c, MainActivity.class).putExtra(LECTURA, id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        b.setSmallIcon(R.drawable.ic_aviso).setContentTitle(titulo).setContentText(texto)
                .setStyle(new Notification.BigTextStyle().bigText(texto)).setColor(0xFFF59E1B)
                .setContentIntent(PendingIntent.getActivity(c, 22, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).setAutoCancel(true);
        nm.notify(21, b.build());
        return true;
    }
}
