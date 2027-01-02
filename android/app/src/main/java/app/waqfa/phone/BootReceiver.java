package app.waqfa.phone;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a restart, an update or a change of the clock Android has forgotten the alarms. */
public class BootReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    Alarms.set(c);
    Notices.countdown(c);
    TimesWidget.draw(c);
    PrayerService.resume(c);
    Watch.set(c);
  }
}
