package app.waqfa.phone;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/** The home screen widget: the next prayer with the time left, and the five times of the day. */
public class TimesWidget extends AppWidgetProvider {
  private static final int[] NAME = {R.id.n0, R.id.n1, R.id.n2, R.id.n3, R.id.n4}, TIME = {R.id.t0, R.id.t1, R.id.t2, R.id.t3, R.id.t4};

  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { draw(c); }

  static void draw(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    if (m == null) return;
    ComponentName me = new ComponentName(c, TimesWidget.class);
    if (m.getAppWidgetIds(me).length == 0) return;
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.times);
    v.setOnClickPendingIntent(R.id.box, Notices.open(c, "today"));
    long t = System.currentTimeMillis();
    JSONObject n = Plan.next(c, t);
    v.setTextViewText(R.id.next, n == null ? Plan.words(c).optString("openMe", "Waqfa") : n.optString("title") + "  " + n.optString("at"));
    v.setViewVisibility(R.id.left, n == null ? View.GONE : View.VISIBLE);
    if (n != null) { v.setChronometerCountDown(R.id.left, true); v.setChronometer(R.id.left, SystemClock.elapsedRealtime() + n.optLong("start") - t, null, true); }
    JSONArray a = Plan.list(c, "prayers");
    int from = 0;
    if (n != null) for (int i = 0; i < a.length(); i++) if (a.optJSONObject(i).optString("date").equals(n.optString("date"))) { from = i; break; }
    for (int i = 0; i < 5; i++) {
      JSONObject p = a.optJSONObject(from + i);
      v.setTextViewText(NAME[i], p == null ? "" : p.optString("title"));
      v.setTextViewText(TIME[i], p == null ? "" : p.optString("at"));
      int col = p != null && n != null && p.optString("key").equals(n.optString("key")) ? 0xFFFFD98A : 0xFFFFFFFF;
      v.setTextColor(TIME[i], col);
    }
    m.updateAppWidget(me, v);
  }
}
