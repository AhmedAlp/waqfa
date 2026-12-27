package app.waqfa.phone;

import android.app.usage.UsageEvents;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Counts one day from what Android noted: which app was in front, from when to when. */
final class Tally {
  static final class App { long ms; int opens; }
  static final class Span { final String app; final long from; long to; Span(String app, long from) { this.app = app; this.from = from; } }

  private static final long BLINK = 1500, REST = 60000; // a step between two pages of an app, and a pause that begins a new sitting
  final Map<String, App> apps = new HashMap<>();
  final long[] hours = new long[24];
  final List<Span> spans = new ArrayList<>(); // only for the apps in 'follow'
  private final Set<String> hidden = new HashSet<>(), follow = new HashSet<>();
  private final long day;
  String now = ""; // the app in front, or nothing while the screen is off
  long last, sitting; // the time of the last event, and since when the person has been in this app
  private String page = "", before = "", seat = "";
  private long since, left;

  /** hidden: the home screen and the like, which are not counted. */
  Tally(long day, Set<String> hidden, Set<String> follow) { this.day = day; this.hidden.addAll(hidden); this.follow.addAll(follow); }

  void feed(UsageEvents events) {
    UsageEvents.Event e = new UsageEvents.Event();
    while (events.getNextEvent(e)) feed(e.getEventType(), e.getPackageName(), e.getClassName(), e.getTimeStamp());
  }

  void feed(int type, String app, String cls, long t) {
    last = Math.max(last, t);
    switch (type) {
      case UsageEvents.Event.ACTIVITY_RESUMED:
        if (app.equals(now)) { page = String.valueOf(cls); break; }
        close(t);
        now = app; page = String.valueOf(cls); since = t;
        if (!app.equals(before)) of(app).opens++;
        if (!app.equals(seat) || t - left > REST) sitting = t;
        seat = app; before = app;
        if (follow.contains(app)) spans.add(new Span(app, t));
        break;
      case UsageEvents.Event.ACTIVITY_PAUSED: case UsageEvents.Event.ACTIVITY_STOPPED:
        if (app.equals(now) && page.equals(String.valueOf(cls))) close(t);
        break;
      case UsageEvents.Event.SCREEN_NON_INTERACTIVE: case UsageEvents.Event.KEYGUARD_SHOWN: case UsageEvents.Event.DEVICE_SHUTDOWN:
        close(t); before = "";
        break;
      default: break;
    }
  }

  private App of(String app) { return apps.computeIfAbsent(app, k -> new App()); }

  private void close(long t) {
    if (now.isEmpty()) return;
    add(now, since, t);
    if (follow.contains(now) && !spans.isEmpty()) spans.get(spans.size() - 1).to = t;
    left = t; now = ""; page = "";
  }

  private void add(String app, long from, long to) {
    if (to <= from) return;
    of(app).ms += to - from;
    if (hidden.contains(app)) return;
    for (long a = from; a < to; ) { int h = (int) Math.min(23, Math.max(0, (a - day) / 3600000L)); long end = h == 23 ? to : Math.min(to, day + (h + 1) * 3600000L); hours[h] += end - a; a = end; }
  }

  /** Counts up to this moment without ending what is going on. */
  void until(long t) {
    if (now.isEmpty() || t <= since) return;
    add(now, since, t); since = t;
    if (follow.contains(now) && !spans.isEmpty()) spans.get(spans.size() - 1).to = t;
  }

  boolean counts(String app) { return !app.isEmpty() && !hidden.contains(app); }
  long total() { long n = 0; for (Map.Entry<String, App> e : apps.entrySet()) if (!hidden.contains(e.getKey())) n += e.getValue().ms; return n; }
  long ms(String app) { App a = apps.get(app); return a == null ? 0 : a.ms; }
  /** Only what was really used, not what passed by. */
  Map<String, App> used() { Map<String, App> out = new HashMap<>(); for (Map.Entry<String, App> e : apps.entrySet()) if (!hidden.contains(e.getKey()) && e.getValue().ms >= BLINK) out.put(e.getKey(), e.getValue()); return out; }
}
