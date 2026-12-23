package com.gaiaport;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

/** Calls to platform methods newer than the SDK this is compiled against. */
final class Compat {
    static final String TAG = "GaiaPort", CH_ALARM = "alarm", CH_REMIND = "reminder";

    static void channels(Context c) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel a = new NotificationChannel(CH_ALARM, "Alarms and timers", 4);
            Uri tone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (tone == null) tone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            a.setSound(tone, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            a.enableVibration(true);
            a.setVibrationPattern(new long[] {0, 1000, 1000, 1000});
            a.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationChannel r = new NotificationChannel(CH_REMIND, "Calendar reminders", 4);
            java.lang.reflect.Method m = NotificationManager.class.getMethod("createNotificationChannel", NotificationChannel.class);
            m.invoke(nm, a);
            m.invoke(nm, r);
        } catch (Exception e) { Log.e(TAG, "channels", e); }
    }

    static Notification.Builder builder(Context c, String channel) {
        channels(c);
        try {
            return Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, channel);
        } catch (Exception e) { Log.e(TAG, "builder", e); return new Notification.Builder(c); }
    }

    static void showOverLock(Activity a, boolean on) {
        if (Build.VERSION.SDK_INT >= 27) {
            try {
                Activity.class.getMethod("setShowWhenLocked", boolean.class).invoke(a, on);
                Activity.class.getMethod("setTurnScreenOn", boolean.class).invoke(a, on);
                return;
            } catch (Exception e) { Log.e(TAG, "showOverLock", e); }
        }
        int f = 0x00080000 | 0x00200000; // FLAG_SHOW_WHEN_LOCKED | FLAG_TURN_SCREEN_ON
        if (on) a.getWindow().addFlags(f); else a.getWindow().clearFlags(f);
    }

    static void noForceDark(android.view.View v) {
        if (Build.VERSION.SDK_INT >= 29) try {
            android.view.View.class.getMethod("setForceDarkAllowed", boolean.class).invoke(v, false);
        } catch (Exception e) { Log.w(TAG, "forceDark", e); }
    }

    static boolean notificationsOn(Context c) {
        try {
            return (Boolean) NotificationManager.class.getMethod("areNotificationsEnabled")
                    .invoke(c.getSystemService(Context.NOTIFICATION_SERVICE));
        } catch (Exception e) { return true; }
    }

    static boolean canExact(AlarmManager am) {
        if (Build.VERSION.SDK_INT < 31) return true;
        try { return (Boolean) AlarmManager.class.getMethod("canScheduleExactAlarms").invoke(am); }
        catch (Exception e) { return false; }
    }
}
