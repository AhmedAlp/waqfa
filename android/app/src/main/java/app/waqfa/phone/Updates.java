package app.waqfa.phone;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.NetworkCapabilities;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Finds a new version on GitHub, downloads it and installs it when the person is not using the app, as the PC app does.
 * Android itself refuses a file that was not signed with the key of the installed app.
 */
public class Updates extends JobService {
  private static final String FROM = "https://github.com/AhmedAlp/waqfa/releases/download/android/", DONE = "app.waqfa.phone.INSTALLED";
  private static final int JOB = 1, LEFT = 2, MOST = 200 * 1024 * 1024;
  private static final long NEAR = 10 * 60000; // no update this close to a prayer
  private static volatile String status = "idle", version = "";
  private static volatile Intent confirm; // Android wants to ask the person first

  // ---- when ----
  static void plan(Context c) {
    JobScheduler s = c.getSystemService(JobScheduler.class);
    if (s.getPendingJob(JOB) == null) s.schedule(new JobInfo.Builder(JOB, new ComponentName(c, Updates.class)).setPeriodic(12 * 3600000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED).setPersisted(true).build());
  }

  @Override public boolean onStartJob(JobParameters p) {
    new Thread(() -> {
      if (p.getJobId() == LEFT && status.equals("ready")) install(this, false); else look(this, false);
      jobFinished(p, p.getJobId() == LEFT && status.equals("ready") && !quiet(this)); // an adhan is heard, or a prayer is near: again a little later
    }).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return false; }

  /** The app was opened: once in a while it looks too, over Wi-Fi only. */
  static void opened(Context c) {
    android.net.ConnectivityManager m = c.getSystemService(android.net.ConnectivityManager.class);
    NetworkCapabilities n = m.getNetworkCapabilities(m.getActiveNetwork());
    if (n != null && n.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) && (!kept(c).getString("asks", "").isEmpty() || System.currentTimeMillis() - kept(c).getLong("looked", 0) > 6 * 3600000L)) new Thread(() -> look(c, false)).start();
  }

  /** The person left the app: a version that is ready goes in, unless they come back at once. A job, because Android stops an app's own clock soon after it is left. */
  static void left(Context c) {
    if (status.equals("ready")) c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(LEFT, new ComponentName(c, Updates.class)).setMinimumLatency(30000).setOverrideDeadline(60000).setBackoffCriteria(10 * 60000, JobInfo.BACKOFF_POLICY_LINEAR).build());
  }

  // ---- what the page sees and asks ----
  static String state() { try { return new JSONObject().put("status", status).put("version", version).toString(); } catch (JSONException e) { return "{}"; } }
  static void press(Context c) { new Thread(() -> { if (status.equals("ready")) install(c, true); else look(c, true); }).start(); }
  private static void set(String s, String v) { status = s; version = v; MainActivity.say("update"); }

  // ---- the work ----
  private static SharedPreferences kept(Context c) { return c.getSharedPreferences("updates", MODE_PRIVATE); }
  private static File file(Context c) { return new File(c.getCacheDir(), "update.apk"); }

  // The test app on an emulator gets its next version from the computer beside it.
  private static String from(Context c) {
    File f = new File(c.getFilesDir(), "updates-from");
    if ((c.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0 && f.exists()) try { return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8).trim(); } catch (IOException e) { return FROM; }
    return FROM;
  }

  private static synchronized void look(Context c, boolean asked) {
    if (status.equals("ready") && file(c).exists()) { if (!asked) install(c, false); return; }
    set("checking", "");
    try {
      JSONObject n;
      try (InputStream in = open(from(c) + "android.json")) { n = new JSONObject(new String(MainActivity.Io.read(in, 65536), StandardCharsets.UTF_8)); }
      kept(c).edit().putLong("looked", System.currentTimeMillis()).apply();
      int code = n.getInt("code");
      String name = n.getString("version"), apk = n.getString("file"), sum = n.getString("sha256");
      if (code <= mine(c)) { Files.deleteIfExists(file(c).toPath()); kept(c).edit().remove("asks").apply(); set("latest", ""); return; }
      if (!apk.matches("[A-Za-z0-9._-]+\\.apk")) throw new IOException("name");
      if (!file(c).exists() || !sum(file(c)).equals(sum)) {
        set("downloading", name);
        File part = new File(c.getCacheDir(), "update.part");
        try (InputStream in = open(from(c) + apk); OutputStream out = new FileOutputStream(part)) {
          byte[] b = new byte[65536];
          long all = 0;
          for (int k; (k = in.read(b)) > 0; ) { out.write(b, 0, k); if ((all += k) > MOST) throw new IOException("too large"); }
        }
        if (!sum(part).equals(sum) || !part.renameTo(file(c))) throw new IOException("not the file that was published");
      }
      set("ready", name);
      if (!asked) install(c, false);
    } catch (IOException | JSONException | RuntimeException e) {
      android.util.Log.w("Waqfa", "update: " + e);
      set(asked ? "failed" : "idle", "");
    }
  }

  private static InputStream open(String url) throws IOException {
    HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
    h.setConnectTimeout(15000);
    h.setReadTimeout(30000);
    h.setUseCaches(false);
    h.setRequestProperty("User-Agent", "Mozilla/5.0");
    if (h.getResponseCode() != 200) { h.disconnect(); throw new IOException(url + ": " + h.getResponseCode()); }
    return h.getInputStream();
  }

  private static String sum(File f) throws IOException {
    try (InputStream in = new FileInputStream(f)) {
      MessageDigest d = MessageDigest.getInstance("SHA-256");
      byte[] b = new byte[65536];
      for (int k; (k = in.read(b)) > 0; ) d.update(b, 0, k);
      StringBuilder s = new StringBuilder();
      for (byte x : d.digest()) s.append(String.format("%02x", x));
      return s.toString();
    } catch (NoSuchAlgorithmException e) { throw new IOException(e); }
  }

  private static long mine(Context c) { try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).getLongVersionCode(); } catch (PackageManager.NameNotFoundException e) { return Long.MAX_VALUE; } }

  // Installing closes the app for a moment: never while it is used, during an adhan, a lock or a recitation, or just before a prayer.
  private static boolean quiet(Context c) {
    long t = System.currentTimeMillis();
    JSONObject next = Plan.next(c, t);
    return !MainActivity.front() && !PrayerService.busy() && !ReciteService.on && (next == null || Math.min(next.optLong("start"), next.optLong("lockAt", Long.MAX_VALUE)) - t > NEAR);
  }

  // Android asks as long as the person has not allowed Waqfa to install apps. It leads there by itself the first time, and from Android 12 on that was the only question.
  private static boolean asks(Context c) { return version.equals(kept(c).getString("asks", "")) && !(Build.VERSION.SDK_INT >= 31 && c.getPackageManager().canRequestPackageInstalls()); }

  private static synchronized void install(Context c, boolean asked) {
    if (asked && confirm != null) { MainActivity.show(confirm); return; }
    if (!asked && (!quiet(c) || asks(c))) return;
    if (!file(c).exists()) { set("idle", ""); return; }
    PackageInstaller p = c.getPackageManager().getPackageInstaller();
    PackageInstaller.SessionParams o = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
    o.setAppPackageName(c.getPackageName()); // nothing else can be installed this way
    if (Build.VERSION.SDK_INT >= 31) o.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
    try {
      for (PackageInstaller.SessionInfo old : p.getMySessions()) p.abandonSession(old.getSessionId());
      int id = p.createSession(o);
      try (PackageInstaller.Session s = p.openSession(id)) {
        try (InputStream in = new FileInputStream(file(c)); OutputStream out = s.openWrite("waqfa", 0, file(c).length())) {
          byte[] b = new byte[65536];
          for (int k; (k = in.read(b)) > 0; ) out.write(b, 0, k);
          s.fsync(out);
        }
        s.commit(PendingIntent.getBroadcast(c, id, new Intent(c, Answer.class).setAction(DONE).putExtra("version", version), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
      }
    } catch (IOException | RuntimeException e) { android.util.Log.w("Waqfa", "install: " + e); set("failed", ""); }
  }

  /** What Android says about the installation. When it works, the app has already been replaced. */
  public static class Answer extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
      int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
      if (s == PackageInstaller.STATUS_SUCCESS) return;
      confirm = null;
      if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) {
        confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
        String v = i.getStringExtra("version");
        if (MainActivity.front()) MainActivity.show(confirm); else { kept(c).edit().putString("asks", v).apply(); Notices.update(c, v); } // said once for each version
        return;
      }
      android.util.Log.w("Waqfa", "install: " + s + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
      if (s != PackageInstaller.STATUS_FAILURE_ABORTED) { file(c).delete(); set("failed", ""); }
    }
  }
}
