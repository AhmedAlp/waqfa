package app.waqfa.phone;

import android.annotation.SuppressLint;
import android.content.Context;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Shows the pages that come with the app. They live at an address of their own that never leaves the phone. */
final class Web {
  static final String HOME = "https://waqfa.invalid/";
  // The only places the pages may read from: fonts of the mushaf, recitations, tafsir. Nothing is ever sent there but the address of the file.
  private static final Set<String> SOURCES = Set.of("cdn.jsdelivr.net", "cdn.islamic.network", "everyayah.com", "www.mp3quran.net", "cdn.mp3quran.net", "api.alquran.cloud", "quran-tafsir.net", "raw.githubusercontent.com", "tilawa.dev");
  private static final Map<String, String> TYPES = Map.of("html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "svg", "image/svg+xml", "jpg", "image/jpeg", "png", "image/png", "woff2", "font/woff2", "mp3", "audio/mpeg");

  @SuppressLint("SetJavaScriptEnabled")
  static WebView make(Context c, Bridge bridge, Runnable broken) {
    WebView.setWebContentsDebuggingEnabled((c.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
    WebView w = new WebView(c);
    WebSettings s = w.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100);
    s.setSafeBrowsingEnabled(false); // it would ask Google about addresses, and only the app's own pages are ever shown
    w.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS); // no password is offered to a password service
    w.setBackgroundColor(0xFF0B1430);
    w.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
    w.addJavascriptInterface(bridge, "Phone");
    w.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return answer(c, r); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !r.getUrl().toString().startsWith(HOME); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { broken.run(); return true; }
    });
    return w;
  }

  private static WebResourceResponse none(int code) { return new WebResourceResponse("text/plain", "utf-8", code, "no", new HashMap<>(), new ByteArrayInputStream(new byte[0])); }

  private static WebResourceResponse answer(Context c, WebResourceRequest r) {
    Uri u = r.getUrl();
    if (!u.toString().startsWith(HOME)) return none(403);
    String p = u.getPath() == null ? "" : u.getPath().substring(1);
    if (p.contains("..")) return none(403);
    try {
      if (p.equals("net")) return fetch(u.getQueryParameter("u"), u.getQueryParameter("r"));
      if (p.startsWith("icon/")) return new WebResourceResponse("image/png", null, Usage.icon(c, p.substring(5)));
      InputStream in = p.startsWith("own/") ? new FileInputStream(new File(c.getFilesDir(), p)) : c.getAssets().open("web/" + p);
      String t = TYPES.getOrDefault(p.substring(p.lastIndexOf('.') + 1), "application/octet-stream");
      return new WebResourceResponse(t, t.startsWith("text") || t.endsWith("json") || t.endsWith("xml") ? "utf-8" : null, in);
    } catch (IOException e) { if (p.equals("net")) android.util.Log.w("Waqfa", "download: " + e); return none(404); }
  }

  private static WebResourceResponse fetch(String url, String range) throws IOException {
    if (url == null) return none(400);
    URL u = new URL(url);
    if (!u.getProtocol().equals("https") || !SOURCES.contains(u.getHost()) || u.getPort() != -1) return none(403);
    HttpURLConnection h = (HttpURLConnection) u.openConnection();
    h.setConnectTimeout(15000);
    h.setReadTimeout(30000);
    h.setInstanceFollowRedirects(false);
    h.setRequestProperty("User-Agent", "Mozilla/5.0");
    if (range != null && !range.matches("bytes=\\d+-\\d+")) return none(400);
    if (range != null) h.setRequestProperty("Range", range);
    int code = h.getResponseCode();
    if (code != 200 && code != 206) { h.disconnect(); return none(code >= 400 ? code : 502); }
    Map<String, String> head = new HashMap<>();
    head.put("Cache-Control", "no-store");
    return new WebResourceResponse("application/octet-stream", null, 200, "ok", head, h.getInputStream());
  }

  /** What both pages may ask of the phone. */
  static class Bridge {
    final Context c;
    Bridge(Context c) { this.c = c; }
    @JavascriptInterface public String load() { return Store.load(c); }
    @JavascriptInterface public String rev() { return Store.rev(); }
    @JavascriptInterface public String save(String text, String rev, int letters) { return Store.save(c, text, rev, letters); }
    @JavascriptInterface public String inbox() { return Store.inbox(c); }
    @JavascriptInterface public String hash(String text) { return Password.hash(text); }
    @JavascriptInterface public boolean check(String text, String stored) { return Password.check(text, stored); }
    @JavascriptInterface public boolean has(String file) { return ok(file) && new File(c.getFilesDir(), "own/" + file).exists(); }
    @JavascriptInterface public boolean keep(String file, String base64) { return ok(file) && Store.write(c, "own/" + file, android.util.Base64.decode(base64, android.util.Base64.DEFAULT)); }
    @JavascriptInterface public String system() { return java.util.Locale.getDefault().getLanguage(); }
    @JavascriptInterface public boolean calling() { return PrayerService.calling(); }
    @JavascriptInterface public void hushAdhan() { PrayerService.hush(); }
    @JavascriptInterface public boolean quiet() { return Quiet.inCall(c) || Quiet.silenced(c); }

    /** A new plan: the alarms, the widget and the notifications follow it. */
    @JavascriptInterface public boolean plan(String text) {
      try { Plan.set(c, text); } catch (org.json.JSONException e) { return false; }
      Plan.tidy(c, System.currentTimeMillis());
      App.channels(c);
      Alarms.set(c);
      Notices.countdown(c);
      TimesWidget.draw(c);
      PrayerService.resume(c);
      Watch.set(c);
      return true;
    }
    static boolean ok(String file) { return file.matches("[a-z0-9-]{1,40}\\.(mp3|jpg|audio)"); }
  }
}
