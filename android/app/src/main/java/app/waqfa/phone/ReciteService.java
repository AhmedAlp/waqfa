package app.waqfa.phone;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.os.PowerManager;

/** Keeps the app awake while the Quran is recited. The sound itself comes from the page. */
public class ReciteService extends Service {
  static volatile boolean on;
  private PowerManager.WakeLock awake;

  static void set(Context c, boolean start, String title, String stop) {
    Intent i = new Intent(c, ReciteService.class).putExtra("title", title).putExtra("stop", stop);
    if (!start) { c.stopService(i); return; }
    try { c.startForegroundService(i); } catch (IllegalStateException e) { /* it goes on as long as the app is in front */ }
  }

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    boolean stop = i != null && i.getBooleanExtra("end", false);
    if (i == null || stop) { MainActivity.say("recite"); stopSelf(); return START_NOT_STICKY; }
    PendingIntent end = PendingIntent.getService(this, 1, new Intent(this, ReciteService.class).putExtra("end", true), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification n = new Notification.Builder(this, App.COUNT).setSmallIcon(R.drawable.notice).setColor(0xFF1F4193).setContentTitle(i.getStringExtra("title")).setOngoing(true).setVisibility(Notification.VISIBILITY_PUBLIC).setContentIntent(Notices.open(this, "quran")).addAction(new Notification.Action.Builder(null, i.getStringExtra("stop"), end).build()).build();
    startForeground(3, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
    on = true;
    if (awake == null) { awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "waqfa:recite"); awake.acquire(6 * 3600000L); }
    return START_NOT_STICKY;
  }

  @Override public void onTaskRemoved(Intent i) { stopSelf(); }
  @Override public void onDestroy() { on = false; if (awake != null && awake.isHeld()) awake.release(); }
}
