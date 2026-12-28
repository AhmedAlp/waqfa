package app.waqfa.phone;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;

/** Every notification of the app. */
final class Notices {
  static final int PRAYER = 1, COUNT = 2, UPDATE = 4, WATCH = 5, USAGE = 6, EVENT = 10;

  static PendingIntent open(Context c, String tab) {
    return PendingIntent.getActivity(c, tab.hashCode(), new Intent(c, MainActivity.class).setAction("open " + tab).putExtra("tab", tab).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  private static Notification.Builder base(Context c, String channel, String title, String text) {
    return new Notification.Builder(c, channel).setSmallIcon(R.drawable.notice).setColor(0xFF1F4193).setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setVisibility(Notification.VISIBILITY_PUBLIC);
  }

  private static Notification.Action act(Context c, String word, String what, String id) { return new Notification.Action.Builder(null, Plan.words(c).optString(word), AlarmReceiver.press(c, what, id)).build(); }

  /** The prayer: with a Stop button while the adhan is heard, in the small form too, then with the answers. Who takes it away silences the adhan. */
  static Notification prayer(Context c, JSONObject p, boolean sounding) {
    String key = p.optString("key");
    Notification.Builder b = base(c, App.PRAYER, p.optString("call"), p.optString("callText")).setCategory(Notification.CATEGORY_ALARM).setWhen(p.optLong("start")).setShowWhen(true).setOnlyAlertOnce(true).setContentIntent(open(c, "today"));
    boolean real = !key.equals("try");
    b.setDeleteIntent(AlarmReceiver.press(c, "swept", key));
    if (sounding) {
      android.widget.RemoteViews v = new android.widget.RemoteViews(c.getPackageName(), R.layout.call);
      v.setTextViewText(R.id.title, p.optString("call"));
      v.setTextViewText(R.id.text, p.optString("callText"));
      v.setTextViewText(R.id.stop, Plan.words(c).optString("stop"));
      v.setOnClickPendingIntent(R.id.stop, AlarmReceiver.press(c, "stop", key));
      b.setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(v).setCustomBigContentView(v).setCustomHeadsUpContentView(v);
    }
    if (sounding) b.addAction(act(c, "stop", "stop", key)); else if (real) b.addAction(act(c, "mosque", "mosque", key)).addAction(act(c, "home", "home", key));
    if (real && !(p.optBoolean("lock") && android.provider.Settings.canDrawOverlays(c))) b.addAction(act(c, "later", "later", key)); // the lock has its own button, which counts
    long left = p.optLong("end") - System.currentTimeMillis();
    if (left > 0) b.setTimeoutAfter(left);
    return b.build();
  }

  static void event(Context c, JSONObject e) {
    Notification.Builder b = base(c, App.REMIND, e.optString("title"), e.optString("text")).setContentIntent(open(c, e.optString("tab", "today"))).setAutoCancel(true);
    if (e.has("until")) b.setTimeoutAfter(Math.max(1000, e.optLong("until") - System.currentTimeMillis()));
    c.getSystemService(NotificationManager.class).notify(e.optString("group", e.optString("id")), EVENT, b.build());
  }

  /** An app has taken long: something better is offered. */
  static void usage(Context c, String app, String title, String text, String go, String quiet, String tab) {
    show(c, USAGE, base(c, App.REMIND, title, text).setContentIntent(open(c, tab)).setAutoCancel(true).setTimeoutAfter(20 * 60000)
        .addAction(new Notification.Action.Builder(null, go, open(c, tab)).build()).addAction(new Notification.Action.Builder(null, quiet, AlarmReceiver.press(c, "quietapp", app)).build()).build());
  }

  /** Android wants the person's yes for a new version. */
  static void update(Context c, String version) { show(c, UPDATE, base(c, App.REMIND, Plan.words(c).optString("update", "Waqfa {v}").replace("{v}", version), Plan.words(c).optString("updateL")).setContentIntent(open(c, "today")).setAutoCancel(true).build()); }

  static void show(Context c, int id, Notification n) { c.getSystemService(NotificationManager.class).notify(id, n); }
  static void hide(Context c, int id) { c.getSystemService(NotificationManager.class).cancel(id); }

  /** A quiet line with the next prayer and the time left, when it is switched on. */
  static void countdown(Context c) {
    JSONObject n = Plan.next(c, System.currentTimeMillis());
    if (!Plan.get(c).optBoolean("countdown") || n == null) { hide(c, COUNT); return; }
    show(c, COUNT, new Notification.Builder(c, App.COUNT).setSmallIcon(R.drawable.notice).setColor(0xFF1F4193).setContentTitle(n.optString("title") + "  " + n.optString("at")).setContentText(n.optString("day"))
        .setUsesChronometer(true).setChronometerCountDown(true).setWhen(n.optLong("start")).setShowWhen(true).setOngoing(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_STATUS).setVisibility(Notification.VISIBILITY_PUBLIC).setContentIntent(open(c, "today")).build());
  }
}
