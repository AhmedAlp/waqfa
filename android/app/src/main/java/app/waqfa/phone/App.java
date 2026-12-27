package app.waqfa.phone;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;

public class App extends Application {
  static final String PRAYER = "prayer", REMIND = "remind", COUNT = "count";

  @Override public void onCreate() {
    super.onCreate();
    channels(this);
    Updates.plan(this);
  }

  // The names follow the language of the app, so this runs again when it changes. The app plays the sounds itself: a channel's own sound would come on top.
  static void channels(android.content.Context c) {
    org.json.JSONObject w = Plan.words(c);
    NotificationManager m = c.getSystemService(NotificationManager.class);
    add(m, PRAYER, w.optString("chPrayer", "Prayer times"), NotificationManager.IMPORTANCE_HIGH);
    add(m, REMIND, w.optString("chRemind", "Reminders"), NotificationManager.IMPORTANCE_DEFAULT);
    add(m, COUNT, w.optString("chCount", "Next prayer"), NotificationManager.IMPORTANCE_LOW);
  }

  private static void add(NotificationManager m, String id, String name, int level) {
    NotificationChannel ch = new NotificationChannel(id, name, level);
    ch.setSound(null, null);
    ch.setShowBadge(false);
    m.createNotificationChannel(ch);
  }
}
