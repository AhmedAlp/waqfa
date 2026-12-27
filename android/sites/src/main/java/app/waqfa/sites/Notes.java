package app.waqfa.sites;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Hands the notes to Waqfa. Android lets only an app in that was signed with the same key (the permission in the manifest). */
public class Notes extends ContentProvider {
  @Override public boolean onCreate() { return true; }

  /** content://app.waqfa.sites/2027-01-31: the notes of that day. */
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) {
    byte[] b = Sites.day(getContext(), u.getLastPathSegment()).getBytes(StandardCharsets.UTF_8);
    try {
      ParcelFileDescriptor[] p = ParcelFileDescriptor.createPipe();
      new Thread(() -> { try (OutputStream o = new ParcelFileDescriptor.AutoCloseOutputStream(p[1])) { o.write(b); } catch (IOException e) { /* Waqfa stopped reading */ } }).start();
      return p[0];
    } catch (IOException e) { throw new IllegalStateException(e); }
  }

  @Override public Bundle call(String what, String day, Bundle more) {
    getContext().enforceCallingPermission("app.waqfa.phone.SITES", null); // Android itself does not check it for this one
    if (what.equals("forget")) Sites.forget(getContext(), day);
    return null;
  }

  @Override public Cursor query(Uri u, String[] a, String b, String[] c, String d) { return null; }
  @Override public String getType(Uri u) { return "text/plain"; }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int delete(Uri u, String a, String[] b) { return 0; }
  @Override public int update(Uri u, ContentValues v, String a, String[] b) { return 0; }
}
