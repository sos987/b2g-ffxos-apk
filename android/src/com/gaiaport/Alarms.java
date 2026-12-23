package com.gaiaport;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;
import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Persistent alarm list (navigator.mozAlarms) and the queue of messages waiting for a page. */
final class Alarms {
    static final int RING_ID = 1;
    private static final int MAX_ARMED = 100;

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("alarms", Context.MODE_PRIVATE); }

    private static JSONArray load(Context c, String key) {
        try { return new JSONArray(prefs(c).getString(key, "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    private static void save(Context c, String key, JSONArray a) { prefs(c).edit().putString(key, a.toString()).commit(); }

    private static List<JSONObject> list(Context c) {
        JSONArray a = load(c, "list");
        List<JSONObject> l = new ArrayList<JSONObject>();
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null) l.add(o); }
        return l;
    }

    private static void store(Context c, List<JSONObject> l) {
        save(c, "list", new JSONArray(l));
        arm(c, l);
    }

    static synchronized int add(Context c, String app, long at, String data, String info, boolean wall) {
        int id = prefs(c).getInt("next", 1);
        prefs(c).edit().putInt("next", id + 1).commit();
        try {
            JSONObject o = new JSONObject();
            o.put("id", id).put("app", app).put("at", at).put("data", data).put("wall", wall)
             .put("off", TimeZone.getDefault().getOffset(at));
            if (info.length() > 0) o.put("info", new JSONObject(info));
            List<JSONObject> l = list(c);
            // one entry per logical alarm: a natively re-armed repeat is replaced by the page's own
            for (int i = l.size() - 1; i >= 0; i--)
                if (app.equals(l.get(i).optString("app")) && data.equals(l.get(i).optString("data"))) { cancel(c, l.get(i).optInt("id")); l.remove(i); }
            l.add(o);
            store(c, l);
        } catch (JSONException e) { Log.e(Compat.TAG, "add", e); }
        return id;
    }

    static synchronized void remove(Context c, String app, int id) {
        List<JSONObject> l = list(c);
        for (int i = l.size() - 1; i >= 0; i--)
            if (l.get(i).optInt("id") == id && app.equals(l.get(i).optString("app"))) { cancel(c, id); l.remove(i); store(c, l); }
    }

    static synchronized String all(Context c, String app) {
        JSONArray r = new JSONArray();
        for (JSONObject o : list(c)) if (app.equals(o.optString("app"))) try {
            r.put(new JSONObject().put("id", o.getInt("id")).put("date", o.getLong("at")).put("data", parse(o.optString("data"))));
        } catch (JSONException e) { Log.e(Compat.TAG, "all", e); }
        return r.toString();
    }

    private static Object parse(String s) {
        try { return new org.json.JSONTokener(s).nextValue(); } catch (JSONException e) { return JSONObject.NULL; }
    }

    private static PendingIntent fire(Context c, int id, int flags) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction("com.gaiaport.FIRE").putExtra("id", id);
        return PendingIntent.getBroadcast(c, id, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void cancel(Context c, int id) {
        PendingIntent p = fire(c, id, PendingIntent.FLAG_NO_CREATE);
        if (p != null) { ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(p); p.cancel(); }
    }

    /** Hands the next alarms to Android. Called after every change, fired alarm and reboot. */
    private static void arm(Context c, List<JSONObject> l) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        List<JSONObject> s = new ArrayList<JSONObject>(l);
        Collections.sort(s, new Comparator<JSONObject>() {
            public int compare(JSONObject a, JSONObject b) { return Long.compare(a.optLong("at"), b.optLong("at")); }
        });
        int n = 0;
        for (JSONObject o : s) {
            if ("sync".equals(type(o))) continue;           // online calendars are not supported
            int id = o.optInt("id");
            if (n++ >= MAX_ARMED) { cancel(c, id); continue; }
            long at = Math.max(o.optLong("at"), System.currentTimeMillis() + 500);
            PendingIntent p = fire(c, id, PendingIntent.FLAG_UPDATE_CURRENT);
            try {
                if (!Compat.canExact(am)) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
                else if ("clock".equals(o.optString("app"))) am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, open(c, "clock", null, 0)), p);
                else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            } catch (SecurityException e) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            }
        }
    }

    static synchronized void rearm(Context c) { arm(c, list(c)); }

    /** Alarms are set for a wall-clock time, so they move when the phone's time zone does. */
    static synchronized void zoneChanged(Context c) {
        List<JSONObject> l = list(c);
        for (JSONObject o : l) if (o.optBoolean("wall")) try {
            long wall = o.getLong("at") + o.getInt("off"), at = wall - TimeZone.getDefault().getOffset(o.getLong("at"));
            int off = TimeZone.getDefault().getOffset(at);
            o.put("at", wall - off).put("off", off);
        } catch (JSONException e) { Log.e(Compat.TAG, "zone", e); }
        store(c, l);
    }

    private static String type(JSONObject o) {
        Object d = parse(o.optString("data"));
        return d instanceof JSONObject ? ((JSONObject) d).optString("type") : "";
    }

    static PendingIntent open(Context c, String app, String url, int req) {
        Intent i = WebApp.intent(c, app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (url != null) i.putExtra("url", url);
        if (req == RING_ID) i.putExtra("ring", true);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static synchronized void queue(Context c, String app, String type, JSONObject msg, boolean stale) {
        JSONArray q = load(c, "queue." + app);
        try { q.put(new JSONObject().put("type", type).put("message", msg).put("stale", stale).put("t", System.currentTimeMillis())); }
        catch (JSONException e) { return; }
        save(c, "queue." + app, q);
    }

    /** Messages for the page. Alarms nobody reacted to for 10 minutes no longer ring. */
    static synchronized String take(Context c, String app) {
        JSONArray q = load(c, "queue." + app);
        if (q.length() == 0) return "[]";
        prefs(c).edit().remove("queue." + app).commit();
        for (int i = 0; i < q.length(); i++) {
            JSONObject o = q.optJSONObject(i);
            if (System.currentTimeMillis() - o.optLong("t") > 600000L) try { o.put("stale", true); } catch (JSONException e) { /* keep */ }
        }
        return q.toString();
    }

    static synchronized void dismissed(Context c) {
        JSONArray q = load(c, "queue.clock");
        for (int i = 0; i < q.length(); i++) try { q.getJSONObject(i).put("stale", true); } catch (JSONException e) { /* skip */ }
        save(c, "queue.clock", q);
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(RING_ID);
    }

    static synchronized void fired(Context c, int id) {
        List<JSONObject> l = list(c);
        JSONObject a = null;
        for (int i = l.size() - 1; i >= 0; i--) if (l.get(i).optInt("id") == id) a = l.remove(i);
        if (a == null) return;
        String app = a.optString("app");
        JSONObject info = a.optJSONObject("info");
        try {
            JSONObject msg = new JSONObject().put("id", id).put("date", a.getLong("at")).put("data", parse(a.getString("data")));
            if ("clock".equals(app)) {
                long next = next(info, a.getLong("at"));
                if (next > 0) l.add(new JSONObject(a.toString()).put("at", next).put("off", TimeZone.getDefault().getOffset(next)));
            }
            store(c, l);
            boolean live = WebApp.isResumed(app);
            if ("clock".equals(app)) {
                queue(c, app, "alarm", msg, false);
                if (!live) ringNotification(c, info, a.getLong("at"));
            } else if (live) queue(c, app, "alarm", msg, false);
            else reminder(c, id, info, msg.optJSONObject("data"));
            if (live) WebApp.pump(app);
        } catch (JSONException e) { Log.e(Compat.TAG, "fired", e); }
    }

    /** Next occurrence of a repeating clock alarm, or 0. */
    static long next(JSONObject info, long after) {
        JSONArray days = info == null ? null : info.optJSONArray("days");
        if (days == null || days.length() == 0) return 0;
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(Math.max(after, System.currentTimeMillis()));
        cal.set(Calendar.HOUR_OF_DAY, info.optInt("hour"));
        cal.set(Calendar.MINUTE, info.optInt("minute"));
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        for (int i = 0; i < 9; i++) {
            if (cal.getTimeInMillis() > Math.max(after, System.currentTimeMillis()))
                for (int d = 0; d < days.length(); d++)
                    if (days.optInt(d) == cal.get(Calendar.DAY_OF_WEEK) - 1) return cal.getTimeInMillis();
            cal.add(Calendar.DAY_OF_MONTH, 1);
        }
        return 0;
    }

    private static String time(Context c, long t) { return android.text.format.DateFormat.getTimeFormat(c).format(new Date(t)); }

    /** Rings by itself until the ringing screen takes over, so an alarm is never silent. */
    private static void ringNotification(Context c, JSONObject info, long at) {
        String title = info == null ? "" : info.optString("title");
        PendingIntent show = open(c, "clock", null, RING_ID);
        PendingIntent stop = PendingIntent.getBroadcast(c, 0, new Intent(c, AlarmReceiver.class).setAction("com.gaiaport.DISMISS"),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = Compat.builder(c, Compat.CH_ALARM).setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title.length() > 0 ? title : "Alarm").setContentText(time(c, at) + " \u2022 tap to open")
                .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(show).setFullScreenIntent(show, true).setDeleteIntent(stop)
                .addAction(new Notification.Action.Builder(R.drawable.ic_stat, "Stop", stop).build())
                .setOngoing(true).build();
        n.flags |= Notification.FLAG_INSISTENT;
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(RING_ID, n);
    }

    private static void reminder(Context c, int id, JSONObject info, JSONObject data) {
        String title = info == null ? "" : info.optString("title"), text = "";
        if (info != null && info.optLong("start") > 0) {
            Date d = new Date(info.optLong("start"));
            text = DateFormat.getDateInstance(DateFormat.MEDIUM).format(d) + ", " + time(c, d.getTime());
        }
        if (info != null && info.optString("location").length() > 0) text += (text.length() > 0 ? " \u2022 " : "") + info.optString("location");
        String url = data == null ? null : "/alarm-display/" + data.optString("busytimeId");
        notify(c, "calendar", title.length() > 0 ? title : "Calendar event", text, url, 1000 + id);
    }

    static void notify(Context c, String app, String title, String text, String url, int id) {
        Notification n = Compat.builder(c, Compat.CH_REMIND).setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(text)
                .setCategory(Notification.CATEGORY_EVENT).setAutoCancel(true).setContentIntent(open(c, app, url, id)).build();
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(id, n);
    }
}
