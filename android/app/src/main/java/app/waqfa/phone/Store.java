package app.waqfa.phone;

import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The files of the app. The app page and the lock page both write the records, so each save names the version it began from. */
final class Store {
  private static long rev = 1;

  static synchronized String load(Context c) {
    String t = read(c, "waqfa.json");
    try { if (!t.isEmpty()) new JSONObject(t); } catch (JSONException e) { new File(c.getFilesDir(), "waqfa.json").renameTo(new File(c.getFilesDir(), "waqfa.json.broken")); t = ""; }
    return rev + "\n" + t;
  }

  /** letters: how many answers from the notifications are part of this text now. */
  static synchronized String save(Context c, String text, String from, int letters) {
    if (!String.valueOf(rev).equals(from) || !write(c, "waqfa.json", text.getBytes(StandardCharsets.UTF_8))) return "";
    if (letters > 0) { JSONArray a = inboxList(c), rest = new JSONArray(); for (int i = letters; i < a.length(); i++) rest.put(a.opt(i)); write(c, "inbox.json", rest.toString().getBytes(StandardCharsets.UTF_8)); }
    return String.valueOf(++rev);
  }

  static synchronized String rev() { return String.valueOf(rev); }

  static String read(Context c, String name) {
    try { return new String(Files.readAllBytes(new File(c.getFilesDir(), name).toPath()), StandardCharsets.UTF_8); } catch (IOException e) { return ""; }
  }

  static boolean write(Context c, String name, byte[] b) {
    File f = new File(c.getFilesDir(), name), t = new File(c.getFilesDir(), name + ".tmp");
    if (f.getParentFile() != null) f.getParentFile().mkdirs();
    try (FileOutputStream o = new FileOutputStream(t)) { o.write(b); o.getFD().sync(); } catch (IOException e) { return false; }
    try { Files.move(t.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE); return true; } catch (IOException e) { return false; }
  }

  // What was answered on a notification while no page was open. A page takes it over, and it is removed when that is saved.
  static synchronized void answer(Context c, String what, String key) {
    try {
      JSONArray a = inboxList(c);
      a.put(new JSONObject().put("do", what).put("key", key).put("at", System.currentTimeMillis()));
      write(c, "inbox.json", a.toString().getBytes(StandardCharsets.UTF_8));
    } catch (JSONException e) { throw new IllegalStateException(e); }
  }

  static synchronized String inbox(Context c) { return inboxList(c).toString(); }

  private static JSONArray inboxList(Context c) { try { return new JSONArray(read(c, "inbox.json")); } catch (JSONException e) { return new JSONArray(); } }
}
