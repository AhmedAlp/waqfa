package app.waqfa.phone;

import android.annotation.SuppressLint;
import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

public class MainActivity extends Activity {
  private static final int NOTIFY = 1, PLACE = 2, PICK = 3, SAVE = 4, MIC = 5, MOST = 30 * 1024 * 1024;
  private static MainActivity me;
  private WebView page;
  private String tab = "", picking = "", writing = "";
  private boolean ready, seen;

  /** The person is looking at the app. */
  static boolean front() { MainActivity a = me; return a != null && a.seen; }
  static void show(Intent i) { MainActivity a = me; if (a != null) a.runOnUiThread(() -> { try { a.startActivity(i); } catch (android.content.ActivityNotFoundException | SecurityException e) { android.util.Log.w("Waqfa", "show: " + e); } }); }

  /** The records changed outside the page. */
  static void changed() { say("changed"); }
  static void say(String what) { MainActivity a = me; if (a != null) a.runOnUiThread(() -> { if (a.ready) a.tell(what, ""); }); }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    me = this;
    if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
    else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    getWindow().setNavigationBarContrastEnforced(false);
    open();
    come(getIntent());
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
  }

  private void open() {
    ready = false;
    page = Web.make(this, new Bridge(this), () -> runOnUiThread(this::recreate));
    page.setWebChromeClient(new android.webkit.WebChromeClient() { @Override public void onPermissionRequest(android.webkit.PermissionRequest r) { runOnUiThread(() -> listen(r)); } });
    setContentView(page);
    page.setOnApplyWindowInsetsListener((v, in) -> { bars(in); return in; });
    page.loadUrl(Web.HOME + "home.html");
  }

  // The pages draw behind the bars of the phone and are told how high those are. The keyboard makes the page shorter.
  private String edges = "";
  private void bars(WindowInsets in) {
    int top, bottom, keys = 0;
    if (Build.VERSION.SDK_INT >= 30) {
      android.graphics.Insets s = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
      top = s.top; bottom = s.bottom; keys = in.getInsets(WindowInsets.Type.ime()).bottom;
      page.setTranslationX(0);
    } else { top = in.getSystemWindowInsetTop(); bottom = in.getStableInsetBottom(); keys = in.getSystemWindowInsetBottom() > bottom ? in.getSystemWindowInsetBottom() : 0; }
    android.widget.FrameLayout.LayoutParams l = (android.widget.FrameLayout.LayoutParams) page.getLayoutParams();
    if (l.bottomMargin != keys) { l.bottomMargin = keys; page.setLayoutParams(l); }
    float d = getResources().getDisplayMetrics().density;
    edges = "document.documentElement.style.setProperty('--st','" + Math.round(top / d) + "px');document.documentElement.style.setProperty('--sb','" + (keys > 0 ? 0 : Math.round(bottom / d)) + "px')";
    if (ready) page.evaluateJavascript(edges, null);
  }

  private void come(Intent i) { String t = i == null ? null : i.getStringExtra("tab"); if (t != null) { tab = t; i.removeExtra("tab"); if (ready) tell("tab", take()); } }
  private String take() { String t = tab; tab = ""; return t; }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); come(i); }
  @Override protected void onStart() { super.onStart(); seen = true; Watch.set(getApplicationContext()); Updates.opened(getApplicationContext()); }
  @Override protected void onStop() { super.onStop(); seen = false; Updates.left(getApplicationContext()); }
  @Override protected void onResume() { super.onResume(); page.onResume(); if (ready) tell("resume", ""); }
  @Override protected void onPause() { super.onPause(); if (ready) tell("pause", ""); } // the page is not stopped: a recitation goes on with the screen off
  @Override protected void onDestroy() { if (me == this) me = null; page.destroy(); super.onDestroy(); }

  private void back() { page.evaluateJavascript("globalThis.phoneBack ? phoneBack() : false", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }
  @SuppressLint("GestureBackNavigation") @SuppressWarnings("deprecation") @Override public void onBackPressed() { back(); }

  void tell(String what, String value) { page.evaluateJavascript("globalThis.phoneEvent && phoneEvent(" + JSONObject.quote(what) + "," + JSONObject.quote(value) + ")", null); }

  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
    super.onRequestPermissionsResult(code, p, r);
    boolean yes = r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED;
    if (code == MIC) { android.webkit.PermissionRequest m = mic; mic = null; if (m != null) { if (yes) m.grant(new String[] {android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else m.deny(); } return; }
    if (code == PLACE) { if (yes) place(); else tell("place", ""); return; }
    if (code == NOTIFY && !yes && !shouldShowRequestPermissionRationale(p.length > 0 ? p[0] : "")) go(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
    tell("resume", "");
  }

  private void go(Intent i) { try { startActivity(i); } catch (android.content.ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } }

  // The microphone, for the recitation test only and only while the person has it on. Android asks once.
  private android.webkit.PermissionRequest mic;
  private void listen(android.webkit.PermissionRequest r) {
    String sound = android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE;
    if (!Web.HOME.startsWith(r.getOrigin().toString()) || r.getResources().length != 1 || !sound.equals(r.getResources()[0])) { r.deny(); return; }
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { r.grant(new String[] {sound}); return; }
    if (mic != null) mic.deny();
    mic = r;
    requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, MIC);
  }

  // The place is asked once, rounded to about a kilometre, and stays on the phone.
  @SuppressWarnings({"deprecation", "MissingPermission"})
  private void place() {
    LocationManager m = getSystemService(LocationManager.class);
    java.util.function.Consumer<Location> got = l -> tell("place", l == null ? "" : Math.round(l.getLatitude() * 100) / 100.0 + "," + Math.round(l.getLongitude() * 100) / 100.0);
    if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) { got.accept(null); return; }
    Location last = null;
    for (String p : m.getProviders(true)) { Location l = m.getLastKnownLocation(p); if (l != null && (last == null || l.getTime() > last.getTime())) last = l; }
    if (last != null && System.currentTimeMillis() - last.getTime() < 6 * 3600000L) { got.accept(last); return; }
    Location old = last;
    if (Build.VERSION.SDK_INT >= 30 && m.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) m.getCurrentLocation(LocationManager.NETWORK_PROVIDER, new CancellationSignal(), getMainExecutor(), l -> got.accept(l == null ? old : l)); else got.accept(old);
  }

  @Override protected void onActivityResult(int code, int result, Intent i) {
    super.onActivityResult(code, result, i);
    Uri u = result == RESULT_OK && i != null ? i.getData() : null;
    String what = picking, text = writing;
    picking = writing = "";
    if (code != PICK && code != SAVE) return;
    if (u == null) { tell("picked", what + "\n"); return; }
    new Thread(() -> {
      String answer = "";
      try {
        if (code == SAVE) { try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { o.write(text.getBytes(StandardCharsets.UTF_8)); } answer = "ok"; } else {
          byte[] b;
          try (InputStream in = getContentResolver().openInputStream(u)) { b = Io.read(in, MOST); }
          if (what.equals("backup")) answer = new String(b, StandardCharsets.UTF_8);
          else { String f = what + "-" + System.currentTimeMillis() + (what.equals("photo") ? ".jpg" : ".audio"); if (Store.write(this, "own/" + f, b)) answer = f + "\n" + name(u); }
        }
      } catch (IOException | SecurityException | NullPointerException e) { answer = "!"; }
      String a = answer;
      runOnUiThread(() -> tell("picked", what + "\n" + a));
    }).start();
  }

  private String name(Uri u) {
    try (android.database.Cursor q = getContentResolver().query(u, new String[] {android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) { return q != null && q.moveToFirst() ? q.getString(0) : ""; }
  }

  static final class Io {
    static byte[] read(InputStream in, int most) throws IOException {
      java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
      byte[] b = new byte[65536];
      for (int n; (n = in.read(b)) > 0; ) { o.write(b, 0, n); if (o.size() > most) throw new IOException("too large"); }
      return o.toByteArray();
    }
  }

  static final class Bridge extends Web.Bridge {
    private final MainActivity a;
    Bridge(MainActivity a) { super(a.getApplicationContext()); this.a = a; }

    @JavascriptInterface public String ready() { a.runOnUiThread(() -> { a.ready = true; a.page.evaluateJavascript(a.edges, null); }); return a.take(); }

    @JavascriptInterface public String updates() { return Updates.state(); }
    @JavascriptInterface public void update() { Updates.press(c); }

    @JavascriptInterface public String usage() { return Usage.report(c); }
    /** Phone time behind a password: no picture of it in the list of open apps. */
    @JavascriptInterface public void cover(boolean on) {
      a.runOnUiThread(() -> { if (Build.VERSION.SDK_INT >= 33) a.setRecentsScreenshotEnabled(!on); else if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE); else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE); });
    }
    @JavascriptInterface public void usageForget() { Usage.forget(c); }

    /** What the person has allowed so far. */
    @JavascriptInterface public String allowed() throws JSONException {
      return new JSONObject().put("notify", c.getSystemService(NotificationManager.class).areNotificationsEnabled()).put("overlay", Settings.canDrawOverlays(c))
          .put("exact", Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms()).put("battery", c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName()))
          .put("usage", Usage.allowed(c)).put("sites", Sites.allowed(c)).put("silenced", Quiet.silenced(c)).put("version", BuildInfo.version(c)).toString();
    }

    @JavascriptInterface public void ask(String what) {
      a.runOnUiThread(() -> {
        Uri me = Uri.parse("package:" + a.getPackageName());
        switch (what) {
          case "notify": if (Build.VERSION.SDK_INT >= 33 && a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) a.requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, NOTIFY); else a.go(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, a.getPackageName())); break;
          case "overlay": a.go(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, me)); break;
          case "exact": if (Build.VERSION.SDK_INT >= 31) a.go(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, me)); break;
          case "usage": a.go(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, me)); break;
          case "sites": a.go(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); break;
          case "about": a.go(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me)); break;
          case "battery": a.go(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); break;
          case "place": if (a.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) a.place(); else a.requestPermissions(new String[] {Manifest.permission.ACCESS_COARSE_LOCATION}, PLACE); break;
          default: break;
        }
      });
    }

    @JavascriptInterface public void pick(String what) {
      String type = what.equals("photo") ? "image/*" : what.equals("backup") ? "*/*" : "audio/*";
      a.runOnUiThread(() -> { a.picking = what; a.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type), PICK); });
    }

    @JavascriptInterface public void saveAs(String name, String text) {
      a.runOnUiThread(() -> { a.picking = "saved"; a.writing = text; a.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE); });
    }

    @JavascriptInterface public void copy(String text) { c.getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Waqfa", text)); }
    @JavascriptInterface public void awake(boolean on) { a.runOnUiThread(() -> { if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }); }

    /** light: dark signs on a light page. full: the bars are hidden for reading. */
    @JavascriptInterface public void bars(boolean light, boolean full) {
      a.runOnUiThread(() -> {
        if (Build.VERSION.SDK_INT < 30) return;
        WindowInsetsController k = a.getWindow().getInsetsController();
        int on = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        k.setSystemBarsAppearance(light ? on : 0, on);
        k.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (full) k.hide(WindowInsets.Type.systemBars()); else k.show(WindowInsets.Type.systemBars());
      });
    }

    /** Shows how a prayer or a dhikr is called out, without touching the records. */
    @JavascriptInterface public void tryCall(String what) {
      a.runOnUiThread(() -> {
        Plan.state(c).edit().remove("done try").remove("until try").commit();
        if (what.equals("adhan")) PrayerService.begin(c, "prayer", "try"); else { JSONObject e = Plan.event(c, "try"); if (e != null && e.has("voice") && Quiet.mayPlay(c, false)) PrayerService.begin(c, "event", "try"); else if (e != null) Notices.event(c, e); }
      });
    }

    /** A recitation goes on while the screen is off only as long as a notification stands for it. */
    @JavascriptInterface public void reciting(boolean on, String title, String stop) { a.runOnUiThread(() -> ReciteService.set(c, on, title, stop)); }
  }

  static final class BuildInfo {
    static String version(android.content.Context c) { try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (PackageManager.NameNotFoundException e) { return ""; } }
  }
}
