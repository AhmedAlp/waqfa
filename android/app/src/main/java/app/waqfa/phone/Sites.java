package app.waqfa.phone;

import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.provider.Settings;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** What the small app beside Waqfa (android/sites) noted about the sites in the browser, for those who installed it. */
final class Sites {
  private static final String APP = "app.waqfa.sites";
  private static final Uri NOTES = Uri.parse("content://" + APP);
  static final Set<String> BROWSERS = Set.of("com.android.chrome", "com.chrome.beta", "org.chromium.chrome", "com.brave.browser", "com.microsoft.emmx", "org.mozilla.firefox", "org.mozilla.firefox_beta", "org.mozilla.fenix", "com.sec.android.app.sbrowser", "com.opera.browser", "com.opera.mini.native", "com.vivaldi.browser", "com.duckduckgo.mobile.android", "com.mi.globalbrowser", "com.huawei.browser", "com.kiwibrowser.browser");

  static boolean here(Context c) { return c.getPackageManager().resolveContentProvider(APP, 0) != null; }

  static boolean allowed(Context c) {
    String on = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
    if (on != null) for (String x : on.split(":")) if (new ComponentName(APP, APP + ".Sites").equals(ComponentName.unflattenFromString(x))) return true;
    return false;
  }

  private static String read(Context c, LocalDate d) {
    if (!here(c)) return "";
    try (InputStream in = c.getContentResolver().openInputStream(Uri.withAppendedPath(NOTES, d.toString()))) { return new String(MainActivity.Io.read(in, 4 * 1024 * 1024), StandardCharsets.UTF_8); } catch (IOException | RuntimeException e) { android.util.Log.w("Waqfa", "sites: " + e); return ""; }
  }
  static void forget(Context c, LocalDate d) { if (here(c)) try { c.getContentResolver().call(NOTES, "forget", d == null ? null : d.toString(), null); } catch (RuntimeException e) { android.util.Log.w("Waqfa", "sites: " + e); } }

  /** What a day came to: site -> [time, visits, [[page, time], …]]. A site counts only while its browser was in front. */
  static JSONObject day(Context c, LocalDate d, Tally tally, int sites, int pages) throws JSONException { return sum(read(c, d), tally.spans, sites, pages); }

  static JSONObject sum(String text, List<Tally.Span> spans, int most, int pages) throws JSONException {
    Map<String, long[]> all = new HashMap<>();
    Map<String, Map<String, Long>> inside = new HashMap<>();
    Map<String, String> open = new HashMap<>();
    Map<String, Long> since = new HashMap<>();
    List<String[]> lines = new ArrayList<>();
    for (String l : text.split("\n")) { String[] x = l.split("\t"); if (x.length == 3) lines.add(x); }
    for (Tally.Span s : spans) lines.add(new String[] {"" + Long.MAX_VALUE, s.app, "-"}); // closes what is still open
    for (String[] x : lines) {
      long t = Long.parseLong(x[0]);
      String was = open.put(x[1], x[2]);
      Long from = since.put(x[1], t);
      if (was == null || was.equals("-")) { if (!x[2].equals("-")) visit(all, x[2]); continue; }
      long ms = 0;
      for (Tally.Span s : spans) if (s.app.equals(x[1])) ms += Math.max(0, Math.min(t, s.to) - Math.max(from, s.from));
      String host = host(was);
      all.get(host)[0] += ms;
      inside.computeIfAbsent(host, k -> new HashMap<>()).merge(was.substring(host.length()), ms, Long::sum);
      if (!x[2].equals("-") && !host(x[2]).equals(host)) visit(all, x[2]);
    }
    JSONObject out = new JSONObject();
    List<String> hosts = new ArrayList<>(all.keySet());
    hosts.sort((a, b) -> Long.compare(all.get(b)[0], all.get(a)[0]));
    for (String h : hosts.subList(0, Math.min(most, hosts.size()))) {
      long[] v = all.get(h);
      if (v[0] < 1000) continue;
      List<Map.Entry<String, Long>> p = new ArrayList<>(inside.get(h).entrySet());
      p.sort((a, b) -> Long.compare(b.getValue(), a.getValue()));
      JSONArray list = new JSONArray();
      for (Map.Entry<String, Long> e : p.subList(0, Math.min(pages, p.size()))) if (!e.getKey().isEmpty() && e.getValue() >= 1000) list.put(new JSONArray().put(e.getKey()).put(e.getValue()));
      out.put(h, new JSONArray().put(v[0]).put(v[1]).put(list));
    }
    return out;
  }
  private static String host(String site) { int i = site.indexOf('/'); return i < 0 ? site : site.substring(0, i); }
  private static void visit(Map<String, long[]> all, String site) { all.computeIfAbsent(host(site), k -> new long[2])[1]++; }
}
