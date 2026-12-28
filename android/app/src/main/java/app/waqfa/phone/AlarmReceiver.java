package app.waqfa.phone;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;

/** A moment of the plan has come, or a button on a notification was pressed. */
public class AlarmReceiver extends BroadcastReceiver {
  static final long LATE = 20 * 60000; // an alarm this late (the phone was off) is no longer called out

  @Override public void onReceive(Context c, Intent i) {
    String what = i.getStringExtra("what"), id = i.getStringExtra("id");
    if (what == null || id == null) return;
    long t = System.currentTimeMillis();
    switch (what) {
      case "prayer": case "again": case "lock": {
        JSONObject p = Plan.prayer(c, id);
        long at = i.getLongExtra("at", t);
        if (Plan.rang(c, what, id) >= at) break; // asked for twice, called once
        Plan.ring(c, what, id, at);
        if (p != null && !Plan.done(c, p) && t < p.optLong("end")) PrayerService.begin(c, what.equals("prayer") && t - p.optLong("start") > LATE ? "again" : what, id);
        break;
      }
      case "event": {
        JSONObject e = Plan.event(c, id);
        if (e == null || t - e.optLong("at") > LATE || (e.has("until") && t >= e.optLong("until"))) break;
        if (e.optBoolean("awake") && !c.getSystemService(android.os.PowerManager.class).isInteractive()) break; // a dhikr is for someone who is using the phone
        if (e.has("voice") && Quiet.mayPlay(c, false)) PrayerService.begin(c, "event", id); else Notices.event(c, e);
        break;
      }
      case "quietapp": Watch.quiet(c, id); return;
      case "stop": case "swept": PrayerService.begin(c, what, id); break;
      case "mosque": case "home": {
        Store.answer(c, what, id);
        Plan.answered(c, id);
        PrayerService.end(c, id);
        MainActivity.changed();
        break;
      }
      case "later": {
        long u = t + Plan.get(c).optInt("snooze", 5) * 60000L;
        Plan.later(c, id, u);
        PrayerService.end(c, id);
        break;
      }
      default: break;
    }
    Notices.countdown(c);
    TimesWidget.draw(c);
    Alarms.set(c);
    PendingResult r = goAsync();
    if (r != null) new Thread(() -> { try { Usage.keep(c); } finally { r.finish(); } }).start();
  }

  static android.app.PendingIntent press(Context c, String what, String id) {
    Intent i = new Intent(c, AlarmReceiver.class).setAction("app.waqfa.phone." + what).putExtra("what", what).putExtra("id", id);
    return android.app.PendingIntent.getBroadcast(c, 100, i, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
  }
}
