package app.waqfa.phone;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Asks Android to wake the app at the next few moments of the plan. Each time one of them comes, the following ones are asked for. */
final class Alarms {
  static final int AHEAD = 12;
  // A moment that has just passed and was not called yet stays on the list. Without this, setting the alarms in the second between a moment and its call would lose the prayer.
  private static final long GRACE = 3 * 60000;
  private static final class At { final long at; final String what, id; At(long at, String what, String id) { this.at = at; this.what = what; this.id = id; } }

  static void set(Context c) {
    AlarmManager m = c.getSystemService(AlarmManager.class);
    List<At> list = coming(c, System.currentTimeMillis());
    boolean exact = android.os.Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms();
    for (int i = 0; i < AHEAD; i++) {
      PendingIntent p = PendingIntent.getBroadcast(c, i, intent(c, i < list.size() ? list.get(i) : null), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      if (i >= list.size()) { m.cancel(p); continue; }
      if (exact) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, list.get(i).at, p); else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, list.get(i).at, p);
    }
  }

  private static Intent intent(Context c, At a) {
    Intent i = new Intent(c, AlarmReceiver.class).setAction("app.waqfa.phone.MOMENT");
    if (a != null) i.putExtra("what", a.what).putExtra("id", a.id).putExtra("at", a.at);
    return i;
  }

  private static boolean due(Context c, String what, String key, long at, long t, boolean done) { return at > t || (!done && t - at < GRACE && Plan.rang(c, what, key) < at); }

  static List<At> coming(Context c, long t) {
    List<At> out = new ArrayList<>();
    JSONArray p = Plan.list(c, "prayers"), e = Plan.list(c, "events");
    for (int i = 0; i < p.length(); i++) {
      JSONObject x = p.optJSONObject(i);
      String key = x.optString("key");
      if (x.optLong("end") <= t) continue;
      boolean done = Plan.done(c, x);
      if (due(c, "prayer", key, x.optLong("start"), t, done)) out.add(new At(x.optLong("start"), "prayer", key));
      if (x.optLong("lockAt") < x.optLong("start") && due(c, "lock", key, x.optLong("lockAt"), t, done)) out.add(new At(x.optLong("lockAt"), "lock", key));
      long u = Plan.until(c, key);
      if (u > 0 && u < x.optLong("end") && !done && due(c, "again", key, u, t, false)) out.add(new At(u, "again", key));
    }
    for (int i = 0; i < e.length(); i++) { JSONObject x = e.optJSONObject(i); if (x.optLong("at") > t) out.add(new At(x.optLong("at"), "event", x.optString("id"))); }
    out.sort((a, b) -> Long.compare(a.at, b.at));
    return out;
  }
}
