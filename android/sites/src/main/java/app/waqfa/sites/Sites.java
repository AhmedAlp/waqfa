package app.waqfa.sites;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.LocalDate;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Notes for Waqfa which site is open in a browser, from the address the browser shows. Android sends this service events from the browsers below and from
 * no other app (res/xml/sites.xml). Nothing else on the page is read, addresses are cut before a "?", and private tabs are left out where the browser shows that they are.
 */
public class Sites extends AccessibilityService {
  static final Set<String> BROWSERS = Set.of("com.android.chrome", "com.chrome.beta", "org.chromium.chrome", "com.brave.browser", "com.microsoft.emmx", "org.mozilla.firefox", "org.mozilla.firefox_beta", "org.mozilla.fenix", "com.sec.android.app.sbrowser", "com.opera.browser", "com.opera.mini.native", "com.vivaldi.browser", "com.duckduckgo.mobile.android", "com.mi.globalbrowser", "com.huawei.browser", "com.kiwibrowser.browser");
  private static final String[] BARS = {"url_bar", "mozac_browser_toolbar_url_view", "ADDRESSBAR_URL_BOX", "location_bar_edit_text", "url_field", "omnibarTextInput", "url", "address_bar"};
  private static final Pattern SITE = Pattern.compile("^(?:https?://)?(?:www\\.)?((?:[\\p{L}\\p{N}-]{1,63}\\.)+[\\p{L}][\\p{L}\\p{N}-]{1,62})(?::\\d+)?(/[^\\s?#]*)?(?:[?#]\\S*)?$");
  private String before = "";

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
  static synchronized String day(Context c, String d) { try { return new String(Files.readAllBytes(new File(c.getFilesDir(), "sites/" + LocalDate.parse(d)).toPath()), StandardCharsets.UTF_8); } catch (IOException e) { return ""; } }
  /** Without a day: all of them. */
  static synchronized void forget(Context c, String d) {
    File[] all = new File(c.getFilesDir(), "sites").listFiles();
    if (all != null) for (File f : all) if (d == null || f.getName().equals(d)) f.delete();
  }
}
