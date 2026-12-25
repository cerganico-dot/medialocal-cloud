package com.medialocal.nativebrowser;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

final class NavPolicy {
    private NavPolicy() {}
    static final String HOME = "https://cerganico-dot.github.io/medialocal-cloud/";
    static final String VIDEO_WEB = "https://www.youtube.com/";

    static boolean canNavigate(String url, boolean debugFixture) {
        try {
            URI uri = new URI(url);
            if (uri.getHost() == null || uri.getRawUserInfo() != null) return false;
            if ("https".equalsIgnoreCase(uri.getScheme())) return true;
            return debugFixture && "http".equalsIgnoreCase(uri.getScheme())
                && "10.0.2.2".equals(uri.getHost()) && uri.getPort() == 8765;
        } catch (Exception ignored) {
            return false;
        }
    }
    static String searchOrUrl(String input, boolean debugFixture) {
        String value = input == null ? "" : input.trim();
        if (value.isEmpty()) return HOME;
        if (canNavigate(value, debugFixture)) return value;
        if (value.matches("^[A-Za-z][A-Za-z0-9+.-]*:.*")) {
            throw new IllegalArgumentException("Solo direcciones HTTPS");
        }
        try { return VIDEO_WEB + "results?search_query=" + URLEncoder.encode(value, "UTF-8"); }
        catch(java.io.UnsupportedEncodingException impossible) { throw new IllegalStateException(impossible); }
    }
}
