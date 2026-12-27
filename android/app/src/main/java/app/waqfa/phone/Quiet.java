package app.waqfa.phone;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioManager;

/** When the app must not make a sound. */
final class Quiet {
  static boolean inCall(Context c) { return c.getSystemService(AudioManager.class).getMode() != AudioManager.MODE_NORMAL; } // ringing, a phone call, or a call in another app

  static boolean silenced(Context c) {
    int f = c.getSystemService(NotificationManager.class).getCurrentInterruptionFilter();
    return c.getSystemService(AudioManager.class).getRingerMode() != AudioManager.RINGER_MODE_NORMAL || (f != NotificationManager.INTERRUPTION_FILTER_ALL && f != NotificationManager.INTERRUPTION_FILTER_UNKNOWN);
  }

  static boolean mayPlay(Context c, boolean adhan) {
    if (inCall(c) || Plan.get(c).optBoolean("muted") || Plan.get(c).optInt("volume", 70) <= 0) return false;
    if (adhan) return !silenced(c) || Plan.get(c).optBoolean("loud");
    return !silenced(c) && !c.getSystemService(AudioManager.class).isMusicActive();
  }
}
