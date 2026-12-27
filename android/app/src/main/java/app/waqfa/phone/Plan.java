package app.waqfa.phone;

import android.content.Context;
import android.content.SharedPreferences;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** What the pages worked out for the coming weeks: prayers, messages and every word that is shown. The phone only follows it, also while the app is closed. */
final class Plan {
  private static JSONObject now;

  static synchronized JSONObject get(Context c) {
    if (now == null) try { now = new JSONObject(Store.read(c, "plan.json")); } catch (JSONException e) { now = new JSONObject(); }
    return now;
  }

  static synchronized void set(Context c, String text) throws JSONException {
    now = new JSONObject(text);
    Store.write(c, "plan.json", text.getBytes(StandardCharsets.UTF_8));
  }

  static JSONObject words(Context c) { JSONObject w = get(c).optJSONObject("words"); return w == null ? new JSONObject() : w; }
  static JSONArray list(Context c, String name) { JSONArray a = get(c).optJSONArray(name); return a == null ? new JSONArray() : a; }
  static JSONObject prayer(Context c, String key) { return key.equals("try") ? get(c).optJSONObject("tryPrayer") : find(list(c, "prayers"), "key", key); }
  static JSONObject event(Context c, String id) { return id.equals("try") ? get(c).optJSONObject("tryDhikr") : find(list(c, "events"), "id", id); }

  static JSONObject current(Context c, long t) {
    JSONArray a = list(c, "prayers");
    for (int i = 0; i < a.length(); i++) { JSONObject p = a.optJSONObject(i); if (p.optLong("lockAt") <= t && t < p.optLong("end")) return p; }
    return null;
  }

  static JSONObject next(Context c, long t) {
    JSONArray a = list(c, "prayers");
    for (int i = 0; i < a.length(); i++) { JSONObject p = a.optJSONObject(i); if (p.optLong("start") > t) return p; }
    return null;
  }

  private static JSONObject find(JSONArray a, String k, String v) {
    for (int i = 0; i < a.length(); i++) if (a.optJSONObject(i).optString(k).equals(v)) return a.optJSONObject(i);
    return null;
  }

  // ---- small facts about each prayer that must outlive the plan ----
  static SharedPreferences state(Context c) { return c.getSharedPreferences("state", Context.MODE_PRIVATE); }
  static boolean done(Context c, JSONObject p) { return p.optBoolean("done") || state(c).getBoolean("done " + p.optString("key"), false); }
  static long until(Context c, String key) { return state(c).getLong("until " + key, 0); }
  static void later(Context c, String key, long until) { state(c).edit().putLong("until " + key, until).commit(); }
  static void answered(Context c, String key) { state(c).edit().putBoolean("done " + key, true).commit(); }

  /** The lock was opened for good: whatever the next plan says, it does not come back for this prayer. */
  static void opened(Context c, String key) { state(c).edit().putBoolean("open " + key, true).commit(); }
  static boolean isOpen(Context c, String key) { return state(c).getBoolean("open " + key, false); }

  static long rang(Context c, String what, String key) { return state(c).getLong("rang-" + what + " " + key, 0); }
  static void ring(Context c, String what, String key, long at) { state(c).edit().putLong("rang-" + what + " " + key, at).commit(); }

  /** The answer was taken back in the app, or the day is long over. */
  static void tidy(Context c, long t) {
    SharedPreferences.Editor e = state(c).edit();
    for (String k : state(c).getAll().keySet()) {
      String[] x = k.split(" ", 2);
      if (x.length < 2) continue;
      JSONObject p = prayer(c, x[1]);
      if (p == null || p.optLong("end") < t || (x[0].equals("done") && !p.optBoolean("done"))) e.remove(k);
    }
    e.commit();
  }
}
