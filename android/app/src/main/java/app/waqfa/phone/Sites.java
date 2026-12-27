package app.waqfa.phone;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Context;
import android.provider.Settings;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Notes which site is open in a browser, from the address the browser shows. Android sends this service events from the browsers below and from
 * no other app (res/xml/sites.xml). Nothing else on the page is read, addresses are cut before a "?", and private tabs are left out where the browser shows that they are.
 */
public class Sites extends AccessibilityService {
  static final Set<String> BROWSERS = Set.of("com.android.chrome", "com.chrome.beta", "org.chromium.chrome", "com.brave.browser", "com.microsoft.emmx", "org.mozilla.firefox", "org.mozilla.firefox_beta", "org.mozilla.fenix", "com.sec.android.app.sbrowser", "com.opera.browser", "com.opera.mini.native", "com.vivaldi.browser", "com.duckduckgo.mobile.android", "com.mi.globalbrowser", "com.huawei.browser", "com.kiwibrowser.browser");
  private static final String[] BARS = {"url_bar", "mozac_browser_toolbar_url_view", "ADDRESSBAR_URL_BOX", "location_bar_edit_text", "url_field", "omnibarTextInput", "url", "address_bar"};
  private static final Pattern SITE = Pattern.compile("^(?:https?://)?(?:www\\.)?((?:[\\p{L}\\p{N}-]{1,63}\\.)+[\\p{L}][\\p{L}\\p{N}-]{1,62})(?::\\d+)?(/[^\\s?#]*)?(?:[?#]\\S*)?$");
  private String before = "";

  static boolean allowed(Context c) {
    String on = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
    if (on != null) for (String x : on.split(":")) if (new ComponentName(c, Sites.class).equals(ComponentName.unflattenFromString(x))) return true;
    return false;
  }

  @Override public void onInterrupt() { }

  @Override public void onAccessibilityEvent(AccessibilityEvent e) {
    AccessibilityNodeInfo root = getRootInActiveWindow();
    if (root == null || root.getPackageName() == null || !BROWSERS.contains(root.getPackageName().toString())) return;
    String app = root.getPackageName().toString(), site = secret(root, app) ? "-" : address(root, app);
    if (site == null) return; // the person is typing, or the bar has scrolled away: the same page goes on
    String line = app + "\t" + site;
    if (line.equals(before)) return;
    before = line;
    note(this, System.currentTimeMillis(), line);
  }

  private static boolean secret(AccessibilityNodeInfo root, String app) {
    for (String id : new String[] {"incognito_badge", "incognito_toggle_tabs", "location_bar_incognito_badge"}) if (!root.findAccessibilityNodeInfosByViewId(app + ":id/" + id).isEmpty()) return true;
    return false;
  }

  private static String address(AccessibilityNodeInfo root, String app) {
    for (String id : BARS) for (AccessibilityNodeInfo n : root.findAccessibilityNodeInfosByViewId(app + ":id/" + id)) {
      if (n.isFocused()) return null;
      String s = site(n.getText()); if (s == null) s = site(first(n.getContentDescription()));
      if (s != null) return s;
    }
    return null;
  }
  // "example.com/page. Search or enter address" is what some browsers say about the bar.
  private static CharSequence first(CharSequence t) { return t == null ? null : t.toString().split("\\.?\\s")[0]; }

  /** "example.com/path", or null when this is not an address. */
  static String site(CharSequence text) {
    if (text == null) return null;
    Matcher m = SITE.matcher(text.toString().trim().replaceAll("[\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]", ""));
    if (!m.matches()) return null;
    String path = m.group(2) == null ? "" : m.group(2).replaceAll("/+$", "");
    return m.group(1).toLowerCase(java.util.Locale.ROOT) + (path.length() > 160 ? path.substring(0, 160) : path);
  }

  // ---- the notes of a day ----
  private static File file(Context c, LocalDate d) { return new File(c.getFilesDir(), "sites/" + d); }
  private static synchronized void note(Context c, long t, String line) {
    File f = file(c, LocalDate.now());
    f.getParentFile().mkdirs();
    if (f.length() > 2 * 1024 * 1024) return;
    try (FileOutputStream o = new FileOutputStream(f, true)) { o.write((t + "\t" + line + "\n").getBytes(StandardCharsets.UTF_8)); } catch (IOException e) { android.util.Log.w("Waqfa", "sites: " + e); }
  }
  static synchronized void forget(Context c, LocalDate d) { file(c, d).delete(); }
  static synchronized void forgetAll(Context c) { File[] all = new File(c.getFilesDir(), "sites").listFiles(); if (all != null) for (File f : all) f.delete(); }

  /** What a day came to: site -> [time, visits, [[page, time], …]]. A site counts only while its browser was in front. */
  static JSONObject day(Context c, LocalDate d, Tally tally, int sites, int pages) throws JSONException { return sum(Store.read(c, "sites/" + d), tally.spans, sites, pages); }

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
