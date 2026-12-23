package com.gaiaport;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.Toast;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** One Gaia app in one WebView. */
public abstract class WebApp extends Activity {
    private static final Map<String, Class<?>> CLASSES = new HashMap<String, Class<?>>();
    static {
        CLASSES.put("clock", ClockActivity.class);
        CLASSES.put("calendar", CalendarActivity.class);
        CLASSES.put("communications/dialer", PhoneActivity.class);
        CLASSES.put("communications/contacts", ContactsActivity.class);
        CLASSES.put("sms", MessagesActivity.class);
        CLASSES.put("settings", SettingsActivity.class);
        CLASSES.put("music", MusicActivity.class);
        CLASSES.put("gallery", GalleryActivity.class);
        CLASSES.put("video", VideoActivity.class);
        CLASSES.put("email", EmailActivity.class);
        CLASSES.put("costcontrol", UsageActivity.class);
        CLASSES.put("calculator", CalculatorActivity.class);
    }
    private static final Map<String, WebApp> RESUMED = new HashMap<String, WebApp>();

    final String app;
    private final int statusColor, navColor, background;
    private final String path;
    private final boolean home;
    WebView web;
    Bridge bridge;
    private boolean fromAlarm;
    private BroadcastReceiver packages;

    /** @param app asset folder, plus "/entry" when one folder holds several apps */
    WebApp(String app, String path, int statusColor, int navColor, int background) {
        this.app = app; this.path = path; this.statusColor = statusColor; this.navColor = navColor; this.background = background;
        home = app.equals("homescreen");
    }

    static Intent intent(Context c, String app) {
        Class<?> k = CLASSES.get(app);
        if (k == null) k = HomeActivity.class;
        return new Intent(c, k);
    }

    static boolean isResumed(String app) { return RESUMED.containsKey(app); }

    static void pump(String app) { WebApp a = RESUMED.get(app); if (a != null) a.js("__gaia.pump()"); }

    private static boolean light(int c) { return Color.alpha(c) == 255 && Color.red(c) > 220 && Color.green(c) > 220; }

    void js(String code) { if (web != null) web.evaluateJavascript("window.__gaia&&(" + code + ")", null); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Compat.channels(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        getWindow().setStatusBarColor(statusColor);
        getWindow().setNavigationBarColor(navColor);

        FrameLayout root = new FrameLayout(this);
        int flags = 0;
        if (light(navColor)) flags |= 0x10; // SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        if (light(statusColor)) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (home) {
            flags |= View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            ImageView paper = new ImageView(this);
            paper.setScaleType(ImageView.ScaleType.CENTER_CROP);
            paper.setImageBitmap(BitmapFactory.decodeResource(getResources(), R.drawable.wallpaper));
            root.addView(paper, new FrameLayout.LayoutParams(-1, -1));
        } else root.setBackgroundColor(background);
        Compat.noForceDark(root);

        web = new WebView(this);
        final FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-1, -1);
        root.addView(web, lp);
        setContentView(root);
        root.setSystemUiVisibility(flags);
        if (home) root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                lp.setMargins(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
                web.setLayoutParams(lp);
                return in.consumeSystemWindowInsets();
            }
        });
        setUp();
        web.loadUrl("https://" + app.split("/")[0] + Assets.HOST + path);
        if (home) watchPackages();
        // don't replay an old alarm or reminder when Android merely restores the task
        if (b == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) handle(getIntent());
    }

    @SuppressWarnings("deprecation")
    private void setUp() {
        Compat.noForceDark(web);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        if (home) {
            web.setHapticFeedbackEnabled(false);
            // the page does its own long-press drag and drop
            web.setOnLongClickListener(new View.OnLongClickListener() { @Override public boolean onLongClick(View v) { return true; } });
        }
        bridge = new Bridge(this);
        web.addJavascriptInterface(bridge, "GaiaNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String scheme = r.getUrl().getScheme();
                if ("blob".equals(scheme) || "data".equals(scheme)) return null;
                return Assets.serve(WebApp.this, r.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (Assets.path(Uri.parse(url)) != null) return false;
                bridge.openUrl(url);
                return true;
            }
            // API 26+: keep a dead renderer from taking the launcher down with it
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                Log.e(Compat.TAG, app + ": page process gone, reloading");
                bridge.stopAlarm();
                ((ViewGroup) v.getParent()).removeView(v);
                v.destroy();
                web = null;
                recreate();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR)
                    Log.e(Compat.TAG, app + ": " + m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
            @Override public Bitmap getDefaultVideoPoster() { return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888); }
        });
    }

    private void handle(Intent i) {
        if (i == null) return;
        if (i.getBooleanExtra("ring", false)) {
            i.removeExtra("ring");
            fromAlarm = true;
            Compat.showOverLock(this, true);
        }
        String url = i.getStringExtra("url");
        if (url != null) {
            i.removeExtra("url");
            try { Alarms.queue(this, app, "notification", new JSONObject().put("clicked", true).put("imageURL", "icon.png?" + url), false); }
            catch (JSONException e) { Log.e(Compat.TAG, "url", e); }
        }
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        handle(i);
        if (home && i.hasCategory(Intent.CATEGORY_HOME)) js("__gaia.home()");
    }

    @Override protected void onResume() {
        super.onResume();
        RESUMED.put(app, this);
        js("__gaia.pump()");
    }

    @Override protected void onPause() {
        if (RESUMED.get(app) == this) RESUMED.remove(app);
        js("__gaia.reconcile()");
        super.onPause();
    }

    /** The page opened (true) or closed (false) its ringing screen. */
    void ringing(boolean on) {
        if (on) {
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(Alarms.RING_ID);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            if (fromAlarm) { fromAlarm = false; Compat.showOverLock(this, false); moveTaskToBack(true); }
        }
    }

    private void watchPackages() {
        packages = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                if (Intent.ACTION_PACKAGE_REMOVED.equals(i.getAction()) && i.getBooleanExtra(Intent.EXTRA_REPLACING, false)) return;
                js("__gaia.refreshApps()");
            }
        };
        IntentFilter f = new IntentFilter(Intent.ACTION_PACKAGE_ADDED);
        f.addAction(Intent.ACTION_PACKAGE_REMOVED);
        f.addAction(Intent.ACTION_PACKAGE_CHANGED);
        f.addDataScheme("package");
        registerReceiver(packages, f);
    }

    void askNotifications() {
        if (Compat.notificationsOn(this)) return;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 1);
        else warn();
    }

    private void warn() { Toast.makeText(this, "Notifications are off, so alarms and reminders can't alert you.", Toast.LENGTH_LONG).show(); }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (r.length > 0 && r[0] != PackageManager.PERMISSION_GRANTED) warn();
    }

    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("!!(window.__gaia&&__gaia.back())", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
                if (!"true".equals(v) && !(home && isDefaultHome())) moveTaskToBack(true);
            }
        });
    }

    private boolean isDefaultHome() {
        android.content.pm.ResolveInfo r = getPackageManager().resolveActivity(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
        return r != null && r.activityInfo != null && getPackageName().equals(r.activityInfo.packageName);
    }

    @Override protected void onDestroy() {
        if (packages != null) unregisterReceiver(packages);
        if (bridge != null) bridge.stopAlarm();
        if (web != null) { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }
}
