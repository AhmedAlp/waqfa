package app.waqfa.phone;

import android.app.Notification;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

/** Says so when an app takes long, and offers the Quran instead. It looks every few seconds while the screen is on, and rests while it is off. */
public class Watch extends Service {
  private static final long STEP = 15000, MIN = 60000;
  private static volatile boolean running;
  private HandlerThread thread;
  private Handler hand;
  private Tally tally;
  private LocalDate day;
  private long read, kept;
  private String line = "";
  private final Map<String, String> kinds = new HashMap<>();
  private final BroadcastReceiver screen = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { hand.removeCallbacks(look); hand.post(look); } };

  private static JSONObject wish(Context c) { JSONObject u = Plan.get(c).optJSONObject("usage"); return u == null ? new JSONObject() : u; }

  /** Runs exactly while it is wanted and allowed. */
  static void set(Context c) {
    boolean on = wish(c).optBoolean("on") && Usage.allowed(c);
    Intent i = new Intent(c, Watch.class);
    if (!on) { if (running) c.stopService(i); return; }
    if (!running) try { c.startForegroundService(i); } catch (IllegalStateException e) { /* it starts when the app is opened */ }
  }

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public void onCreate() {
    running = true;
    thread = new HandlerThread("watch");
    thread.start();
    hand = new Handler(thread.getLooper());
    IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_ON);
    f.addAction(Intent.ACTION_SCREEN_OFF);
    registerReceiver(screen, f);
  }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    Notification n = say(wish(this).optString("title"), "");
    if (android.os.Build.VERSION.SDK_INT >= 34) startForeground(Notices.WATCH, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(Notices.WATCH, n);
    hand.removeCallbacks(look);
    hand.post(look);
    return START_STICKY;
  }

  @Override public void onDestroy() { running = false; unregisterReceiver(screen); thread.quitSafely(); }

  private Notification say(String title, String text) {
    return new Notification.Builder(this, App.COUNT).setSmallIcon(R.drawable.notice).setColor(0xFF1F4193).setContentTitle(title).setContentText(text).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_STATUS).setContentIntent(Notices.open(this, "usage")).build();
  }

  private final Runnable look = new Runnable() {
    @Override public void run() {
      if (!running) return;
      JSONObject w = wish(Watch.this);
      if (!w.optBoolean("on") || !Usage.allowed(Watch.this)) { stopSelf(); return; }
      step(w);
      boolean on = getSystemService(PowerManager.class).isInteractive();
      long t = System.currentTimeMillis();
      if (Math.abs(t - kept) > (on ? 5 : 1) * MIN) { kept = t; Usage.keep(Watch.this); }
      if (on) hand.postDelayed(this, STEP);
    }
  };

  private void step(JSONObject w) {
    long t = System.currentTimeMillis();
    LocalDate today = LocalDate.now();
    if (tally == null || !today.equals(day) || t < read) { day = today; tally = Usage.tally(this, today, t); } // also when the clock was set back
    else { UsageEvents e = getSystemService(UsageStatsManager.class).queryEvents(tally.last + 1, t); if (e != null) tally.feed(e); tally.until(t); }
    read = t;
    String app = tally.now;
    String s = w.optString("title").replace("{t}", span(w, tally.total()));
    if (!s.equals(line)) { line = s; Notices.show(this, Notices.WATCH, say(s, "")); }
    if (tally.counts(app) && !app.equals(getPackageName()) && !Quiet.inCall(this) && !PrayerService.busy()) warn(w, app, t);
  }

  // At most one of the three at a time, and each only when a new step is reached.
  private void warn(JSONObject w, String app, long t) {
    SharedPreferences p = getSharedPreferences("watch", MODE_PRIVATE);
    if (!day.toString().equals(p.getString("day", ""))) p.edit().clear().putString("day", day.toString()).commit();
    if (p.getBoolean("quiet " + app, false)) return;
    String name = Usage.name(this, app);
    JSONObject limits = w.optJSONObject("limits");
    long limit = limits == null ? 0 : limits.optLong(app) * MIN, used = tally.ms(app), all = w.optLong("total") * MIN, sum = tally.total(), nudge = w.optLong("nudge") * MIN, sat = t - tally.sitting;
    if (limit > 0 && used >= limit && step(p, "limit " + app, (used - limit) / (10 * MIN) + 1)) { tell(w, app, w.optString("limit"), name, used); return; }
    if (all > 0 && sum >= all && step(p, "all", (sum - all) / (30 * MIN) + 1)) { tell(w, app, w.optString("all"), name, sum); return; }
    if (nudge > 0 && sat >= nudge && kinds.computeIfAbsent(app, k -> Usage.kind(this, k)).equals("loose") && step(p, "sat " + app + " " + tally.sitting, sat / nudge)) tell(w, app, w.optString("sat"), name, sat);
  }

  private static boolean step(SharedPreferences p, String key, long n) {
    if (p.getLong(key, 0) >= n) return false;
    p.edit().putLong(key, n).commit();
    return true;
  }

  private void tell(JSONObject w, String app, String title, String name, long ms) { Notices.usage(this, app, title.replace("{a}", name).replace("{t}", span(w, ms)), w.optString("read"), w.optString("go"), w.optString("quiet"), w.optString("tab", "quran")); }

  private static String span(JSONObject w, long ms) { long m = ms / MIN; return (m >= 60 ? w.optString("h") : w.optString("m")).replace("{h}", String.valueOf(m / 60)).replace("{m}", String.valueOf(m % 60)); }

  /** "Not again today for this app." */
  static void quiet(Context c, String app) { c.getSharedPreferences("watch", MODE_PRIVATE).edit().putBoolean("quiet " + app, true).commit(); Notices.hide(c, Notices.USAGE); }
}
