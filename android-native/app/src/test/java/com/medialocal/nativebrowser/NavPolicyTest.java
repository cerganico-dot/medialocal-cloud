package com.medialocal.nativebrowser;
import org.junit.Test;
import static org.junit.Assert.*;
public class NavPolicyTest {
  @Test public void normalHttpsAllowed() {
    assertTrue(NavPolicy.canNavigate("https://www.youtube.com/watch?v=example",false));
    assertTrue(NavPolicy.canNavigate(NavPolicy.HOME,false));
  }
  @Test public void riskySchemesAndCredentialsDenied() {
    for(String bad:new String[]{"file:///data/local/tmp", "intent://video", "javascript:alert(1)",
      "data:text/html,x", "https://user:password@example.org", "http://example.org", "https:///path"})
      assertFalse(bad,NavPolicy.canNavigate(bad,false));
  }
  @Test public void labHttpIsNarrowlyLimited() {
    assertFalse(NavPolicy.canNavigate("http://10.0.2.2:8765/index.html",false));
    assertTrue(NavPolicy.canNavigate("http://10.0.2.2:8765/index.html",true));
    assertFalse(NavPolicy.canNavigate("http://10.0.2.2:8766/index.html",true));
    assertFalse(NavPolicy.canNavigate("http://other.example:8765/",true));
  }
  @Test public void searchUsesOrdinaryWebNavigation() {
    assertEquals("https://www.youtube.com/results?search_query=video+propio",
      NavPolicy.searchOrUrl("video propio",false));
    assertEquals("https://example.org/a", NavPolicy.searchOrUrl("https://example.org/a",false));
  }
  @Test(expected=IllegalArgumentException.class) public void suspiciousSchemeCannotBecomeQuery() {
    NavPolicy.searchOrUrl("javascript:alert(1)",false);
  }
}
