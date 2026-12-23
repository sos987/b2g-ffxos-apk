package com.gaiaport;

import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Serves https://APP.gaia.localhost/... from the APK. Nothing is ever fetched from the network. */
final class Assets {
    static final String HOST = ".gaia.localhost";
    private static final Map<String, String> TYPES = new HashMap<String, String>();
    static {
        String[] t = {"html", "text/html", "js", "application/javascript", "css", "text/css", "json", "application/json",
            "webapp", "application/json", "png", "image/png", "jpg", "image/jpeg", "gif", "image/gif", "svg", "image/svg+xml",
            "woff", "font/woff", "woff2", "font/woff2", "ttf", "font/ttf", "opus", "audio/ogg", "ogg", "audio/ogg", "txt", "text/plain"};
        for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
    }

    /** Asset path for one of our own URLs, or null. */
    static String path(Uri u) {
        String h = u.getHost(), p = u.getPath();
        if (h == null || p == null || !h.endsWith(HOST) || p.contains("..")) return null;
        return "web/" + h.substring(0, h.length() - HOST.length()) + p;
    }

    static WebResourceResponse serve(Context c, Uri u) {
        String path = path(u);
        if (path == null) return reply("text/plain", 403, "Blocked", new ByteArrayInputStream(new byte[0]));
        try {
            if (path.startsWith("web/homescreen/android-icon/")) {
                String id = path.substring("web/homescreen/android-icon/".length());
                return reply("image/png", 200, "OK", icon(c, id.substring(0, id.length() - 4)));
            }
            String ext = path.substring(path.lastIndexOf('.') + 1), type = TYPES.get(ext);
            return reply(type == null ? "application/octet-stream" : type, 200, "OK", c.getAssets().open(path));
        } catch (Exception e) {
            Log.w(Compat.TAG, "not found: " + path);
            return reply("text/plain", 404, "Not Found", new ByteArrayInputStream(new byte[0]));
        }
    }

    private static WebResourceResponse reply(String type, int code, String why, InputStream s) {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Cache-Control", "no-cache");
        boolean text = type.startsWith("text/") || type.endsWith("javascript") || type.endsWith("json");
        return new WebResourceResponse(type, text ? "utf-8" : null, code, why, h, s);
    }

    private static InputStream icon(Context c, String id) throws Exception {
        Drawable d = c.getPackageManager().getActivityIcon(ComponentName.unflattenFromString(id));
        Bitmap b = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888);
        d.setBounds(0, 0, 192, 192);
        d.draw(new Canvas(b));
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, o);
        b.recycle();
        return new ByteArrayInputStream(o.toByteArray());
    }
}
