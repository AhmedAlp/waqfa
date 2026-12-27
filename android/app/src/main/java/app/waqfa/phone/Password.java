package app.waqfa.phone;

import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** The password itself is never kept, only something it can be checked against. */
final class Password {
  private static final int ROUNDS = 120000;

  static String hash(String text) {
    byte[] salt = new byte[16];
    new SecureRandom().nextBytes(salt);
    return Base64.getEncoder().encodeToString(salt) + ":" + Base64.getEncoder().encodeToString(derive(text, salt));
  }

  static boolean check(String text, String stored) {
    String[] x = stored == null ? new String[0] : stored.split(":");
    if (x.length != 2 || text == null || text.isEmpty()) return false;
    return MessageDigest.isEqual(derive(text, Base64.getDecoder().decode(x[0])), Base64.getDecoder().decode(x[1]));
  }

  private static byte[] derive(String text, byte[] salt) {
    try { return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(new PBEKeySpec(text.toCharArray(), salt, ROUNDS, 256)).getEncoded(); } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
  }
}
