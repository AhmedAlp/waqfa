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

  static List<At> coming(Context c, long t) {
    List<At> out = new ArrayList<>();
    JSONArray p = Plan.list(c, "prayers"), e = Plan.list(c, "events");
    for (int i = 0; i < p.length(); i++) {
      JSONObject x = p.optJSONObject(i);
      String key = x.optString("key");
      if (x.optLong("start") > t) out.add(new At(x.optLong("start"), "prayer", key));
      if (x.optLong("lockAt") > t && x.optLong("lockAt") < x.optLong("start")) out.add(new At(x.optLong("lockAt"), "lock", key));
      long u = Plan.until(c, key);
      if (u > t && u < x.optLong("end") && !Plan.done(c, x)) out.add(new At(u, "again", key));
    }
    for (int i = 0; i < e.length(); i++) { JSONObject x = e.optJSONObject(i); if (x.optLong("at") > t) out.add(new At(x.optLong("at"), "event", x.optString("id"))); }
    out.sort((a, b) -> Long.compare(a.at, b.at));
    return out;
  }
}
