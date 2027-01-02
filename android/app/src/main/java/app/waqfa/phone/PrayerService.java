package app.waqfa.phone;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.content.res.Configuration;
import android.graphics.PixelFormat;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.VolumeProvider;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import java.io.File;
import java.io.IOException;
import org.json.JSONObject;

/** Plays the adhan and holds the lock over the other apps. It runs only while one of the two is needed. */
public class PrayerService extends Service {
  private static final long CALL_TIME = 90000; // how long the lock stays away for someone who has to make a call
  private static PrayerService me;
  private final Handler hand = new Handler(Looper.getMainLooper());
  private MediaPlayer player;
  private AudioFocusRequest focus;
  private volatile String key = "";
  private boolean swept; // the person took the notification away: it does not come back by itself
  private MediaSession keys;
  private BroadcastReceiver louder;
  private String sounding = "";
  private FrameLayout lock;
  private WebView page;
  private long awayUntil;
  private int failures;
  private volatile String edges = "0,0"; // the heights of the bars of the phone

  static boolean busy() { return me != null; }

  /** The adhan or the bell of a prayer can be heard now. */
  static boolean calling() { PrayerService s = me; return s != null && s.player != null && !s.sounding.equals("event"); }
  static void hush() { PrayerService s = me; if (s != null) s.hand.post(s::stopSound); }

  static void begin(Context c, String what, String id) {
    Intent i = new Intent(c, PrayerService.class).putExtra("what", what).putExtra("id", id);
    if (what.equals("stop")) { if (me != null) me.stopSound(); return; }
    if (what.equals("swept")) { if (me != null && me.key.equals(id)) { me.swept = true; me.stopSound(); } return; }
    try { c.startForegroundService(i); } catch (IllegalStateException e) { // Android did not allow the sound now: the words still come
      JSONObject p = Plan.prayer(c, id), v = Plan.event(c, id);
      if (p != null) Notices.show(c, Notices.PRAYER, Notices.prayer(c, p, false)); else if (v != null) Notices.event(c, v);
    }
  }

  /** The prayer was answered, or put off: no sound, no lock, no notification. */
  static void end(Context c, String key) {
    Notices.hide(c, Notices.PRAYER);
    if (me != null && me.key.equals(key)) me.finish();
  }

  static boolean mayLock(Context c, JSONObject p) {
    return p != null && p.optBoolean("lock") && !Plan.done(c, p) && !Plan.isOpen(c, p.optString("key")) && Settings.canDrawOverlays(c) && Plan.until(c, p.optString("key")) <= System.currentTimeMillis();
  }

  /** Brings the lock back after a restart of the phone, or takes it away when the app says the prayer is recorded. */
  static void resume(Context c) {
    long t = System.currentTimeMillis();
    JSONObject p = Plan.current(c, t);
    if (me != null && !me.key.isEmpty()) {
      JSONObject mine = Plan.prayer(c, me.key);
      if (mine == null || Plan.done(c, mine)) { Notices.hide(c, Notices.PRAYER); me.hand.post(me::finish); } else if (!mine.optBoolean("lock")) me.hand.post(me::unlock);
      return;
    }
    if (p == null) return;
    if (Plan.done(c, p)) Notices.hide(c, Notices.PRAYER); else if (mayLock(c, p) && t >= p.optLong("lockAt")) begin(c, "lock", p.optString("key"));
  }

  @Override public IBinder onBind(Intent i) { return null; }
  @Override public void onCreate() { me = this; }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    String what = i == null ? "lock" : i.getStringExtra("what"), which = i == null ? "" : i.getStringExtra("id");
    if (i == null) { JSONObject p = Plan.current(this, System.currentTimeMillis()); which = p == null ? "" : p.optString("key"); }
    if ("event".equals(what)) { event(which); return START_NOT_STICKY; }
    JSONObject p = Plan.prayer(this, which == null ? "" : which);
    if (p == null) { front(new Notification.Builder(this, App.COUNT).setSmallIcon(R.drawable.notice).build(), false); finish(); return START_NOT_STICKY; }
    boolean first = what.equals("prayer"), sound = first && p.optBoolean("adhan") && Quiet.mayPlay(this, true);
    if (!key.isEmpty() && !key.equals(which)) unlock();
    key = which;
    swept = false;
    front(Notices.prayer(this, p, sound), sound);
    if (first && !sound && getSystemService(AudioManager.class).getRingerMode() != AudioManager.RINGER_MODE_SILENT) getSystemService(Vibrator.class).vibrate(VibrationEffect.createWaveform(new long[] {0, 300, 200, 300}, -1));
    if (sound) adhan(p); else if (what.equals("again") && Quiet.mayPlay(this, true)) play("again", "", "bell.wav", 1, 0, 0);
    hand.removeCallbacks(watch);
    hand.post(watch);
    return START_STICKY;
  }

  private void front(Notification n, boolean sound) {
    int type = sound ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0;
    if (android.os.Build.VERSION.SDK_INT >= 34) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
    else if (type == 0) type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
    startForeground(Notices.PRAYER, n, type);
  }

  // ---- sound ----
  private void event(String id) {
    JSONObject e = Plan.event(this, id);
    if (key.isEmpty()) front(new Notification.Builder(this, App.COUNT).setSmallIcon(R.drawable.notice).setContentTitle(e == null ? "" : e.optString("title")).build(), true);
    if (e != null) {
      Notices.event(this, e);
      JSONObject v = e.optJSONObject("voice");
      if (v != null && player == null && new File(getFilesDir(), "own/" + v.optString("file")).exists()) { play("event", "own/" + v.optString("file"), "", v.optDouble("gain", 1), v.optDouble("from"), v.optDouble("to")); return; }
    }
    if (key.isEmpty() && player == null) finish();
  }

  // The adhan the person chose, the one for Fajr where there is one, or a bell while none has been downloaded yet.
  private void adhan(JSONObject p) {
    String own = "";
    for (String f : p.optString("sound").split(",")) if (!f.isEmpty() && new File(getFilesDir(), "own/" + f).exists()) { own = "own/" + f; break; }
    play("adhan", own, "bell.wav", 1, 0, 0);
  }

  private void play(String name, String own, String asset, double gain, double from, double to) {
    stopSound();
    AudioAttributes a = new AudioAttributes.Builder().setUsage(name.equals("event") ? AudioAttributes.USAGE_NOTIFICATION_EVENT : AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    MediaPlayer m = new MediaPlayer();
    try {
      m.setAudioAttributes(a);
      if (!own.isEmpty()) m.setDataSource(new File(getFilesDir(), own).getPath()); else { AssetFileDescriptor f = getAssets().openFd("web/" + asset); m.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength()); f.close(); }
      m.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
      m.setOnCompletionListener(x -> { if (player == m) stopSound(); });
      m.setOnErrorListener((x, k, e) -> { if (player == m) stopSound(); return true; });
      m.prepare();
      float v = (float) Math.min(1, gain * Plan.get(this).optInt("volume", 70) / 100.0);
      m.setVolume(v, v);
      if (from > 0) m.seekTo((int) (from * 1000));
      focus = new AudioFocusRequest.Builder(name.equals("event") ? AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK : AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(a).setOnAudioFocusChangeListener(x -> { if (x == AudioManager.AUDIOFOCUS_LOSS || x == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) stopSound(); }, hand).build();
      getSystemService(AudioManager.class).requestAudioFocus(focus);
      player = m;
      sounding = name;
      m.start();
      if (!name.equals("event")) { listen(); MainActivity.say("call"); }
      if (to > 0) hand.postDelayed(() -> { if (player == m) stopSound(); }, (long) ((to - from) * 1000));
    } catch (IOException | IllegalStateException e) { m.release(); player = null; quieted(); }
  }

  // While the adhan is heard, a press on either volume key silences it, as for a ringing phone. The volume itself stays as it is.
  // Android sends the keys to the app that is playing, also with the screen off. Where another app gets them, or the slider is moved, the change of the volume tells.
  private void listen() {
    deaf();
    keys = new MediaSession(this, "Waqfa adhan");
    keys.setPlaybackToRemote(new VolumeProvider(VolumeProvider.VOLUME_CONTROL_RELATIVE, 1, 1) { @Override public void onAdjustVolume(int by) { if (by != 0) hush(); } });
    keys.setCallback(new MediaSession.Callback() { @Override public void onPause() { hush(); } @Override public void onStop() { hush(); } }, hand);
    keys.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP | PlaybackState.ACTION_PLAY_PAUSE).setState(PlaybackState.STATE_PLAYING, 0, 1).build());
    keys.setActive(true);
    louder = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { if (i.getIntExtra("android.media.EXTRA_VOLUME_STREAM_VALUE", 0) != i.getIntExtra("android.media.EXTRA_PREV_VOLUME_STREAM_VALUE", 0)) hush(); } };
    IntentFilter f = new IntentFilter("android.media.VOLUME_CHANGED_ACTION");
    if (android.os.Build.VERSION.SDK_INT >= 33) registerReceiver(louder, f, RECEIVER_NOT_EXPORTED); else registerReceiver(louder, f);
  }

  private void deaf() {
    if (keys != null) keys.release();
    if (louder != null) unregisterReceiver(louder);
    keys = null;
    louder = null;
  }

  private void stopSound() {
    if (player == null) return;
    deaf();
    MediaPlayer m = player;
    player = null;
    m.release();
    if (focus != null) getSystemService(AudioManager.class).abandonAudioFocusRequest(focus);
    focus = null;
    quieted();
  }

  // The sound is over: the answers take the place of the Stop button.
  private void quieted() {
    if (!sounding.equals("event")) MainActivity.say("call");
    sounding = "";
    JSONObject p = Plan.prayer(this, key);
    if (key.isEmpty()) { finish(); return; }
    if (p != null && !swept && !Plan.done(this, p)) Notices.show(this, Notices.PRAYER, Notices.prayer(this, p, false));
    if (page != null) tell(); else if (key.equals("try")) finish();
  }

  // ---- the lock ----
  private final Runnable watch = new Runnable() {
    @Override public void run() {
      JSONObject p = Plan.prayer(PrayerService.this, key);
      long t = System.currentTimeMillis();
      if (p == null || t >= p.optLong("end") || Plan.done(PrayerService.this, p)) { finish(); return; }
      if (Quiet.inCall(PrayerService.this) && player != null) stopSound();
      if (!mayLock(PrayerService.this, p)) { // only the notification: it stays when the sound is over, and the service goes
        unlock();
        if (player == null) { stopForeground(swept ? STOP_FOREGROUND_REMOVE : STOP_FOREGROUND_DETACH); key = ""; stopSelf(); return; }
      } else if (failures < 3) {
        boolean away = t < awayUntil || Quiet.inCall(PrayerService.this) || watching();
        if (lock == null && !away) lock();
        if (lock != null) lock.setVisibility(away ? View.GONE : View.VISIBLE);
      }
      hand.postDelayed(this, 1000);
    }
  };

  // A phone held sideways shows a film or a game: the lock waits until it is over, as on the PC. A tablet is always held like that.
  private boolean watching() {
    Configuration f = getResources().getConfiguration();
    return f.orientation == Configuration.ORIENTATION_LANDSCAPE && f.smallestScreenWidthDp < 600;
  }

  private void lock() {
    lock = new FrameLayout(this) { @Override public boolean dispatchKeyEvent(KeyEvent e) { int k = e.getKeyCode(); if (calling() && (k == KeyEvent.KEYCODE_VOLUME_DOWN || k == KeyEvent.KEYCODE_VOLUME_UP || k == KeyEvent.KEYCODE_VOLUME_MUTE)) { stopSound(); return true; } return k == KeyEvent.KEYCODE_BACK || super.dispatchKeyEvent(e); } };
    page = Web.make(this, new Bridge(this), () -> hand.post(() -> { failures++; unlock(); })); // a page that cannot draw its buttons must never hold the phone
    lock.setBackgroundColor(0xFF0B1430); // covers at once, before the page is drawn
    lock.addView(page, new FrameLayout.LayoutParams(-1, -1));
    Button call = new Button(this);
    call.setText(Plan.words(this).optString("call", "Phone"));
    call.setAllCaps(false);
    call.setTextColor(0xFFFFFFFF);
    call.setBackgroundColor(0);
    call.setOnClickListener(v -> { awayUntil = System.currentTimeMillis() + CALL_TIME; lock.setVisibility(View.GONE); startActivity(new Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); });
    int gap = Math.round(12 * getResources().getDisplayMetrics().density);
    FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
    lock.addView(call, at);
    lock.setOnApplyWindowInsetsListener((v, in) -> {
      if (android.os.Build.VERSION.SDK_INT >= 30) {
        android.graphics.Insets b = in.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()), k = in.getInsets(WindowInsets.Type.ime());
        page.setPadding(0, 0, 0, 0);
        ((FrameLayout.LayoutParams) page.getLayoutParams()).bottomMargin = k.bottom;
        page.requestLayout();
        at.bottomMargin = b.bottom + gap / 2;
        call.setLayoutParams(at);
        call.setVisibility(k.bottom > 0 ? View.GONE : View.VISIBLE);
        float d = getResources().getDisplayMetrics().density;
        edges = Math.round(b.top / d) + "," + Math.round(b.bottom / d);
        page.evaluateJavascript("globalThis.edges && edges('" + edges + "')", null);
      }
      return in;
    });
    WindowManager.LayoutParams l = new WindowManager.LayoutParams(-1, -1, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.OPAQUE);
    l.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
    l.setTitle("Waqfa lock");
    if (android.os.Build.VERSION.SDK_INT >= 30) { l.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; l.setFitInsetsTypes(0); }
    try { getSystemService(WindowManager.class).addView(lock, l); } catch (WindowManager.BadTokenException | SecurityException e) { failures++; page.destroy(); page = null; lock = null; return; }
    if (android.os.Build.VERSION.SDK_INT >= 30) { WindowInsetsController k = lock.getWindowInsetsController(); if (k != null) { k.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); k.hide(WindowInsets.Type.statusBars()); } }
    page.loadUrl(Web.HOME + "lock.html?main=1");
  }

  private void tell() { page.evaluateJavascript("globalThis.phoneEvent && phoneEvent('hush')", null); }

  private void unlock() {
    if (lock == null) return;
    getSystemService(WindowManager.class).removeViewImmediate(lock);
    page.destroy();
    lock = null;
    page = null;
  }

  private void finish() {
    hand.removeCallbacks(watch);
    key = "";
    MediaPlayer m = player;
    player = null;
    deaf();
    if (m != null) { m.release(); MainActivity.say("call"); if (focus != null) getSystemService(AudioManager.class).abandonAudioFocusRequest(focus); }
    unlock();
    stopForeground(STOP_FOREGROUND_REMOVE);
    stopSelf();
  }

  @Override public void onDestroy() { finish(); if (me == this) me = null; }

  /** What the lock page may do besides. */
  static final class Bridge extends Web.Bridge {
    private final PrayerService s;
    Bridge(PrayerService s) { super(s); this.s = s; }
    @JavascriptInterface public String edges() { return s.edges; }
    @JavascriptInterface public boolean sounding() { return s.player != null; }

    /** until: when it comes back, or 0 when the prayer is settled. The page has already saved what happened. */
    @JavascriptInterface public void open(String name, String until) {
      long u = Long.parseLong(until);
      String key = name.isEmpty() ? s.key : name; // the page found no prayer to ask about
      if (u > 0) Plan.later(s, key, u); else { Plan.answered(s, key); Plan.opened(s, key); }
      Alarms.set(s);
      s.hand.post(() -> { end(s, key); MainActivity.changed(); });
    }
  }
}
