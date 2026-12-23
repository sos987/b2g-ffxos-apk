package com.gaiaport;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Vibrator;
import android.text.format.DateFormat;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** window.GaiaNative: what the page-side API stand-ins call. Methods run on a WebView background thread. */
final class Bridge {
    private final WebApp a;
    private MediaPlayer player;

    Bridge(WebApp a) { this.a = a; }

    private void ui(Runnable r) { a.runOnUiThread(r); }

    @JavascriptInterface public boolean is24h() { return DateFormat.is24HourFormat(a); }

    @JavascriptInterface public String listApps() {
        PackageManager pm = a.getPackageManager();
        List<ResolveInfo> l = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
        java.util.Collections.sort(l, new ResolveInfo.DisplayNameComparator(pm));
        JSONArray r = new JSONArray();
        for (ResolveInfo i : l) {
            String pkg = i.activityInfo.packageName;
            if (pkg.equals(a.getPackageName())) continue;
            try {
                r.put(new JSONObject().put("id", new ComponentName(pkg, i.activityInfo.name).flattenToShortString())
                        .put("name", String.valueOf(i.loadLabel(pm)))
                        .put("removable", (i.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) == 0)
                        .put("version", pm.getPackageInfo(pkg, 0).lastUpdateTime));
            } catch (Exception e) { Log.w(Compat.TAG, "skipping " + pkg); }
        }
        return r.toString();
    }

    @JavascriptInterface public void launch(final String id) {
        ui(new Runnable() { @Override public void run() {
            try {
                if (id.startsWith("gaia:")) {
                    String app = id.substring(5);
                    if (!WebApp.isResumed(app)) a.startActivity(WebApp.intent(a, app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } else a.startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
                        .setComponent(ComponentName.unflattenFromString(id))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
            } catch (Exception e) { Log.e(Compat.TAG, "launch " + id, e); }
        } });
    }

    @JavascriptInterface public void uninstall(final String id) {
        final ComponentName c = ComponentName.unflattenFromString(id);
        if (c == null) return;
        ui(new Runnable() { @Override public void run() {
            try { a.startActivity(new Intent(Intent.ACTION_DELETE, Uri.fromParts("package", c.getPackageName(), null))); }
            catch (Exception e) { Log.e(Compat.TAG, "uninstall", e); }
        } });
    }

    /** Opens the phone's own dialer with the number filled in; the user decides whether to call. */
    @JavascriptInterface public void dial(final String number) {
        ui(new Runnable() { @Override public void run() {
            try { a.startActivity(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null))); }
            catch (Exception e) { Log.e(Compat.TAG, "dial", e); }
        } });
    }

    @JavascriptInterface public void toast(final String text) {
        ui(new Runnable() { @Override public void run() { android.widget.Toast.makeText(a, text, android.widget.Toast.LENGTH_LONG).show(); } });
    }

    @JavascriptInterface public void openUrl(final String url) {
        if (!url.startsWith("https://") && !url.startsWith("http://")) return;
        ui(new Runnable() { @Override public void run() {
            try { a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { Log.e(Compat.TAG, "openUrl", e); }
        } });
    }

    @JavascriptInterface public int alarmAdd(double at, String data, String info, boolean wall) {
        int id = Alarms.add(a.getApplicationContext(), a.app, (long) at, data, info, wall);
        if (!data.contains("\"type\":\"sync\"")) ui(new Runnable() { @Override public void run() { a.askNotifications(); } });
        return id;
    }

    @JavascriptInterface public void alarmRemove(int id) { Alarms.remove(a.getApplicationContext(), a.app, id); }

    @JavascriptInterface public String alarmAll() { return Alarms.all(a.getApplicationContext(), a.app); }

    @JavascriptInterface public String takeMessages() { return Alarms.take(a.getApplicationContext(), a.app); }

    @JavascriptInterface public void postNotification(String title, String body, String tag) {
        Alarms.notify(a.getApplicationContext(), a.app, title, body, tag.startsWith("/") ? tag : null, 100000 + (tag.hashCode() & 0xFFFF));
    }

    @JavascriptInterface public synchronized void playAlarm(String url, boolean loop, double volume) {
        stopAlarm();
        String path = Assets.path(Uri.parse(url));
        if (path == null) return;
        MediaPlayer p = new MediaPlayer();
        try {
            AssetFileDescriptor f = a.getAssets().openFd(path);
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            p.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength());
            f.close();
            p.setLooping(loop);
            p.setVolume((float) volume, (float) volume);
            p.prepare();
            p.start();
            player = p;
        } catch (Exception e) { Log.e(Compat.TAG, "playAlarm " + path, e); p.release(); }
    }

    @JavascriptInterface public synchronized void stopAlarm() {
        if (player != null) { try { player.stop(); } catch (IllegalStateException e) { /* already stopped */ } player.release(); player = null; }
    }

    @JavascriptInterface public void vibrate(String pattern) {
        Vibrator v = (Vibrator) a.getSystemService(Context.VIBRATOR_SERVICE);
        try {
            JSONArray p = new JSONArray(pattern);
            long[] t = new long[p.length() + 1];
            long sum = 0;
            for (int i = 0; i < p.length(); i++) { t[i + 1] = Math.min(10000, Math.max(0, p.getLong(i))); sum += t[i + 1]; }
            if (sum == 0) v.cancel();
            else v.vibrate(t, -1, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        } catch (JSONException e) { Log.e(Compat.TAG, "vibrate", e); }
    }

    @JavascriptInterface public void keepScreen(final boolean on) {
        ui(new Runnable() { @Override public void run() {
            if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } });
    }

    @JavascriptInterface public void ringing(final boolean on) {
        ui(new Runnable() { @Override public void run() { a.ringing(on); } });
    }
}
