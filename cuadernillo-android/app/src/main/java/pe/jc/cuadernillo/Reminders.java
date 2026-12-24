package pe.jc.cuadernillo;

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
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/** Aviso diario y avisos con hora, calculados en el propio celular, sin internet. */
public class Reminders extends BroadcastReceiver {
    static final String PREFS = "cuadernillo";
    private static final String ACTION_DAILY = "pe.jc.cuadernillo.DAILY";
    private static final String CHANNEL = "diario";
    static final String EXTRA_ID = "cuad_id";
    private static final String ACTION_TIMED = "pe.jc.cuadernillo.TIMED";
    private static final String CHANNEL_TIMED = "hora";
    private static final long GRACE = 6 * 3600 * 1000L; // si el celular estuvo apagado, avisa lo de las últimas 6 horas

    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (ACTION_DAILY.equals(a)) notifyNow(c, false);
        else if (ACTION_TIMED.equals(a)) fireTimed(c);
        else { schedule(c); scheduleTimed(c); } // reinicio, actualización de la app o cambio de hora
    }

    /* ---------- avisos con hora: se programa el más próximo y, al sonar, el siguiente ---------- */
    private static long when(JSONObject o) {
        String d = o.optString("d", ""), h = o.optString("h", "");
        if (d.length() != 10 || h.length() != 5) return 0;
        try { return new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).parse(d + " " + h).getTime(); } catch (Exception e) { return 0; }
    }

    static void scheduleTimed(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis(), next = 0;
        try {
            JSONArray arr = new JSONArray(p.getString("items", "[]"));
            for (int k = 0; k < arr.length(); k++) {
                long w = when(arr.getJSONObject(k));
                if (w > now && (next == 0 || w < next)) next = w;
            }
        } catch (Exception ignored) { }
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(c, 8, new Intent(c, Reminders.class).setAction(ACTION_TIMED), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        if (next == 0) return;
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        }
    }

    private static void fireTimed(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis(), last = Math.max(p.getLong("timedAt", 0), now - GRACE);
        boolean ok = Build.VERSION.SDK_INT < 33 || c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (ok && nm != null) {
            if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CHANNEL_TIMED, "Avisos con hora", NotificationManager.IMPORTANCE_HIGH));
            try {
                JSONArray arr = new JSONArray(p.getString("items", "[]"));
                for (int k = 0; k < arr.length(); k++) {
                    JSONObject o = arr.getJSONObject(k);
                    long w = when(o);
                    if (w <= last || w > now + 1000) continue;
                    String id = o.optString("id", ""), s = o.optString("s", "");
                    Intent open = new Intent(c, MainActivity.class).putExtra(EXTRA_ID, id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    PendingIntent pi = PendingIntent.getActivity(c, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL_TIMED) : new Notification.Builder(c);
                    String t = o.optString("t", "Actividad"), body = o.optString("h") + (s.isEmpty() ? "" : " · " + s);
                    b.setSmallIcon(R.drawable.ic_stat).setContentTitle(t).setContentText(body)
                            .setStyle(new Notification.BigTextStyle().bigText(body)).setColor(0xFFF5A623).setContentIntent(pi).setAutoCancel(true);
                    nm.notify(1000 + (id.hashCode() & 0xFFFFF), b.build());
                }
            } catch (Exception ignored) { }
        }
        p.edit().putLong("timedAt", now + 1000).apply();
        scheduleTimed(c);
    }

    static void schedule(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean("on", false)) return;
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, p.getInt("hour", 7));
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) cal.add(Calendar.DAY_OF_YEAR, 1);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(pending(c));
        am.setInexactRepeating(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pending(c));
    }

    static void cancel(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(pending(c));
    }

    private static PendingIntent pending(Context c) {
        Intent i = new Intent(c, Reminders.class).setAction(ACTION_DAILY);
        return PendingIntent.getBroadcast(c, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** @return false si Android no permite mostrar notificaciones. */
    static boolean notifyNow(Context c, boolean test) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        Calendar cal = Calendar.getInstance();
        String today = f.format(cal.getTime());
        cal.add(Calendar.DAY_OF_YEAR, 3);
        String plus3 = f.format(cal.getTime());

        int over = 0, hoy = 0, prox = 0;
        List<String> top = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("items", "[]"));
            for (int k = 0; k < arr.length(); k++) {
                JSONObject o = arr.getJSONObject(k);
                String d = o.optString("d", "");
                if (d.isEmpty()) continue;
                boolean hit = false;
                if (d.compareTo(today) < 0) { over++; hit = true; }
                else if (d.equals(today)) { hoy++; hit = true; }
                else if (d.compareTo(plus3) <= 0) { prox++; hit = true; }
                if (hit && top.size() < 3) {
                    String t = o.optString("t", "");
                    top.add("• " + (t.length() > 60 ? t.substring(0, 60) + "…" : t));
                }
            }
        } catch (Exception ignored) { }

        List<String> parts = new ArrayList<>();
        if (over > 0) parts.add(over + (over == 1 ? " vencida" : " vencidas"));
        if (hoy > 0) parts.add(hoy + " para hoy");
        if (prox > 0) parts.add(prox + " en los próximos 3 días");
        if (parts.isEmpty() && !test) return true;

        String summary = parts.isEmpty() ? "Nada pendiente con fecha. Buen trabajo." : String.join(" · ", parts);
        StringBuilder body = new StringBuilder(summary);
        for (String t : top) body.append("\n").append(t);

        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Recordatorio diario", NotificationManager.IMPORTANCE_DEFAULT));
            b = new Notification.Builder(c, CHANNEL);
        } else {
            b = new Notification.Builder(c);
        }
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(test ? "Prueba de recordatorio" : "Cuadernillo: tu día")
                .setContentText(summary)
                .setStyle(new Notification.BigTextStyle().bigText(body.toString()))
                .setColor(0xFFF5A623)
                .setContentIntent(pi)
                .setAutoCancel(true);
        nm.notify(1, b.build());
        return true;
    }
}
