package app.waqfa.phone;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Process;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The time spent in each app. Android keeps the details for about a week; what a day came to is kept here, on this phone only. */
final class Usage {
  private static final int KEEP = 400, BACK = 7, SITES = 80, PAGES = 12;
  private static final String FILE = "usage.json";

  @SuppressWarnings("deprecation")
  static boolean allowed(Context c) { return c.getSystemService(AppOpsManager.class).unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName()) == AppOpsManager.MODE_ALLOWED; }

  static long start(LocalDate d) { return d.atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli(); }

  // The home screen and the parts of Android that only pass by are not counted.
  static Set<String> hidden(Context c) {
    Set<String> s = new HashSet<>(List.of("com.android.systemui", "android", "com.google.android.permissioncontroller", "com.android.permissioncontroller", "com.android.packageinstaller", "com.google.android.packageinstaller"));
    for (ResolveInfo r : c.getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)) s.add(r.activityInfo.packageName);
    s.remove("com.android.settings"); // it stands in as a home screen while the phone starts
    return s;
  }

  static Tally tally(Context c, LocalDate d, long now) {
    long from = start(d), to = Math.min(now, start(d.plusDays(1)));
    Tally t = new Tally(from, hidden(c), Sites.BROWSERS);
    UsageEvents e = c.getSystemService(UsageStatsManager.class).queryEvents(from, to);
    if (e != null) t.feed(e);
    t.until(to);
    return t;
  }

  private static JSONObject read(Context c) {
    JSONObject o;
    try { o = new JSONObject(Store.read(c, FILE)); } catch (JSONException e) { o = new JSONObject(); }
    try { for (String k : new String[] {"days", "names", "kinds"}) if (o.optJSONObject(k) == null) o.put(k, new JSONObject()); } catch (JSONException e) { throw new IllegalStateException(e); }
    return o;
  }

  /** Writes down what this day came to so far, now and then: Android forgets the time of an app that is deleted, and every day after about a week. */
  static void keep(Context c) { if (allowed(c)) report(c); }

  // What was written down before stands where Android knows less by now.
  static JSONObject merge(JSONObject now, JSONObject was) throws JSONException {
    if (was == null) return now;
    for (String part : new String[] {"a", "s"}) {
      JSONObject old = was.optJSONObject(part), x = now.optJSONObject(part);
      if (old == null) continue;
      if (x == null) { now.put(part, old); continue; }
      for (Iterator<String> i = old.keys(); i.hasNext(); ) { String k = i.next(); JSONArray a = old.getJSONArray(k), b = x.optJSONArray(k); if (b == null || b.optLong(0) < a.optLong(0)) x.put(k, a); }
    }
    JSONArray h = now.optJSONArray("h"), g = was.optJSONArray("h");
    if (h != null && g != null) for (int i = 0; i < Math.min(h.length(), g.length()); i++) if (g.optLong(i) > h.optLong(i)) h.put(i, g.optLong(i));
    return now;
  }

  /** Everything the page shows: each day with its apps, hours and sites, and the names of the apps. Days that are over are kept. */
  static synchronized String report(Context c) {
    JSONObject o = read(c);
    try {
      if (!allowed(c)) return o.put("allowed", false).toString();
      long now = System.currentTimeMillis();
      LocalDate today = LocalDate.now();
      JSONObject days = o.getJSONObject("days"), names = o.getJSONObject("names"), kinds = o.getJSONObject("kinds");
      JSONObject live = o.optJSONObject("live"); // the day that is not over: {"day": …, "sum": …}
      String begun = live == null ? "" : live.optString("day");
      for (int n = BACK; n >= 1; n--) {
        LocalDate d = today.minusDays(n);
        if (days.has(d.toString()) || d.toString().compareTo(o.optString("from")) < 0) continue;
        JSONObject x = day(c, d, now);
        if (begun.equals(d.toString())) x = merge(x, live.optJSONObject("sum"));
        if (x.getJSONObject("a").length() > 0) days.put(d.toString(), x);
        Sites.forget(c, d);
      }
      for (Iterator<String> i = days.keys(); i.hasNext(); ) if (i.next().compareTo(today.minusDays(KEEP).toString()) < 0) i.remove();
      if (!begun.isEmpty() && begun.compareTo(today.toString()) < 0 && !days.has(begun)) days.put(begun, live.getJSONObject("sum")); // the phone was off for longer than Android remembers
      JSONObject sum = day(c, today, now);
      if (begun.equals(today.toString())) sum = merge(sum, live.optJSONObject("sum"));
      days.remove(today.toString());
      JSONObject one = new JSONObject().put("x", sum);
      names(c, days, names, kinds);
      names(c, one, names, kinds);
      Store.write(c, FILE, o.put("live", new JSONObject().put("day", today.toString()).put("sum", sum)).toString().getBytes(StandardCharsets.UTF_8));
      o.remove("live");
      days.put(today.toString(), sum);
      return o.put("allowed", true).put("sites", Sites.allowed(c)).toString();
    } catch (JSONException e) { return "{}"; }
  }

  private static JSONObject day(Context c, LocalDate d, long now) throws JSONException {
    Tally t = tally(c, d, now);
    JSONObject apps = new JSONObject();
    for (Map.Entry<String, Tally.App> e : t.used().entrySet()) apps.put(e.getKey(), new JSONArray().put(e.getValue().ms).put(e.getValue().opens));
    JSONArray hours = new JSONArray();
    for (long h : t.hours) hours.put(h);
    JSONObject out = new JSONObject().put("a", apps).put("h", hours), sites = Sites.day(c, d, t, SITES, PAGES);
    return sites.length() > 0 ? out.put("s", sites) : out;
  }

  private static void names(Context c, JSONObject days, JSONObject names, JSONObject kinds) throws JSONException {
    for (Iterator<String> i = days.keys(); i.hasNext(); ) for (Iterator<String> k = days.getJSONObject(i.next()).getJSONObject("a").keys(); k.hasNext(); ) { String p = k.next(); if (!kinds.has(p)) { names.put(p, name(c, p)); kinds.put(p, kind(c, p)); } }
  }

  static String name(Context c, String app) {
    PackageManager m = c.getPackageManager();
    try { return m.getApplicationLabel(m.getApplicationInfo(app, 0)).toString(); } catch (PackageManager.NameNotFoundException e) { String[] x = app.split("\\."); return x[x.length - 1]; }
  }

  /** 'loose' for apps made to keep people watching or scrolling, as their makers told Android. */
  static String kind(Context c, String app) {
    try {
      int k = c.getPackageManager().getApplicationInfo(app, 0).category;
      return k == ApplicationInfo.CATEGORY_SOCIAL || k == ApplicationInfo.CATEGORY_VIDEO || k == ApplicationInfo.CATEGORY_GAME ? "loose" : "";
    } catch (PackageManager.NameNotFoundException e) { return ""; }
  }

  static InputStream icon(Context c, String app) throws IOException {
    try {
      Drawable d = c.getPackageManager().getApplicationIcon(app);
      Bitmap b = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888);
      d.setBounds(0, 0, 96, 96);
      d.draw(new Canvas(b));
      ByteArrayOutputStream o = new ByteArrayOutputStream();
      b.compress(Bitmap.CompressFormat.PNG, 100, o);
      return new ByteArrayInputStream(o.toByteArray());
    } catch (PackageManager.NameNotFoundException e) { throw new IOException(e); }
  }

  /** The person wants the history gone. Counting begins again today; Android's own notes of earlier days are not read any more. */
  static synchronized void forget(Context c) {
    Sites.forgetAll(c);
    try { Store.write(c, FILE, new JSONObject().put("from", LocalDate.now().toString()).toString().getBytes(StandardCharsets.UTF_8)); } catch (JSONException e) { new File(c.getFilesDir(), FILE).delete(); }
  }
}
