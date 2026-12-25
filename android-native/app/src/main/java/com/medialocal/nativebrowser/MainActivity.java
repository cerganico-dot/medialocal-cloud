package com.medialocal.nativebrowser;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.text.InputType;
import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.ProgressBar;
import android.widget.Toast;
import org.mozilla.geckoview.AllowOrDeny;
import org.mozilla.geckoview.ContentBlocking;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoSessionSettings;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.WebRequestError;
import java.util.List;

public final class MainActivity extends Activity {
    private static GeckoRuntime runtime;
    static final int VIEW_ID = 0x244501;
    static final int INPUT_ID = 0x244502;
    static final int GO_ID = 0x244503;
    static final int BACK_ID = 0x244504;
    private GeckoSession session;
    private GeckoView browser;
    private LinearLayout toolbar;
    private EditText input;
    private TextView status;
    private Button back;
    private ProgressBar progress;
    private boolean canGoBack;
    private boolean fullScreen;
    private String lastTitle = "";
    private String lastUrl = "";
    private boolean testMode;

    private int dp(float n) { return (int)(n * getResources().getDisplayMetrics().density + 0.5f); }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(16,17,18));
        getWindow().setNavigationBarColor(Color.rgb(16,17,18));
        String fixture = BuildConfig.DEBUG ? getIntent().getStringExtra("debug_fixture_url") : null;
        testMode = fixture != null && NavPolicy.canNavigate(fixture, true) && fixture.startsWith("http://10.0.2.2:8765/");
        LinearLayout root = new LinearLayout(this);
        root.setBackgroundColor(Color.rgb(16,17,18)); root.setOrientation(LinearLayout.VERTICAL);
        toolbar = new LinearLayout(this); toolbar.setOrientation(LinearLayout.VERTICAL);
        toolbar.setPadding(dp(5),dp(3),dp(5),dp(3));
        LinearLayout buttons = new LinearLayout(this);
        TextView brand = new TextView(this); brand.setText("MediaLocal · Gecko");
        brand.setTextSize(15); brand.setTextColor(Color.WHITE);
        brand.setGravity(android.view.Gravity.CENTER_VERTICAL);
        buttons.addView(brand,new LinearLayout.LayoutParams(0,dp(44),1));
        back = button("Atrás",v -> goBack()); back.setId(BACK_ID); back.setEnabled(false);
        buttons.addView(back);
        buttons.addView(button("Inicio",v -> open(NavPolicy.HOME)));
        buttons.addView(button("Web de video",v -> open(NavPolicy.VIDEO_WEB)));
        toolbar.addView(buttons);
        LinearLayout address = new LinearLayout(this);
        input = new EditText(this); input.setId(INPUT_ID);
        input.setSingleLine(true); input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.LTGRAY);
        input.setHint("Buscar videos o escribir URL HTTPS");
        input.setTextSize(14); input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        input.setImeOptions(EditorInfo.IME_ACTION_GO);
        input.setOnEditorActionListener((v,id,event) -> {
            if (id == EditorInfo.IME_ACTION_GO) { submit(); return true; }
            return false;
        });
        address.addView(input,new LinearLayout.LayoutParams(0,dp(48),1));
        Button go = button("Ir",v -> submit()); go.setId(GO_ID); address.addView(go);
        toolbar.addView(address);
        status = new TextView(this); status.setTextSize(12); status.setTextColor(Color.rgb(174,221,216));
        status.setPadding(dp(4),dp(2),dp(4),dp(3));
        status.setText("Protección general de rastreo Mozilla · no es Brave Shields");
        toolbar.addView(status);
        progress = new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        progress.setVisibility(View.GONE); progress.setMax(100);
        toolbar.addView(progress,new LinearLayout.LayoutParams(-1,dp(3)));
        root.addView(toolbar,new LinearLayout.LayoutParams(-1,-2));
        browser = new GeckoView(this); browser.setId(VIEW_ID);
        root.addView(browser,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);

        if(runtime == null) {
            ContentBlocking.Settings protection = new ContentBlocking.Settings.Builder()
                .cookieBehavior(ContentBlocking.CookieBehavior.ACCEPT_NON_TRACKERS)
                .enhancedTrackingProtectionLevel(ContentBlocking.EtpLevel.DEFAULT)
                .build();
            runtime = GeckoRuntime.create(getApplicationContext(),new GeckoRuntimeSettings.Builder()
                .contentBlocking(protection).build());
        }
        session = new GeckoSession(new GeckoSessionSettings.Builder()
            .useTrackingProtection(true).build());
        session.setNavigationDelegate(new GeckoSession.NavigationDelegate() {
            @Override public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession s, LoadRequest request) {
                if (!NavPolicy.canNavigate(request.uri,testMode)) {
                    status.setText("Navegación externa o no HTTPS bloqueada.");
                    return GeckoResult.fromValue(AllowOrDeny.DENY);
                }
                if(request.target == TARGET_WINDOW_NEW) {
                    if(request.hasUserGesture) browser.post(() -> open(request.uri));
                    return GeckoResult.fromValue(AllowOrDeny.DENY);
                }
                return GeckoResult.fromValue(AllowOrDeny.ALLOW);
            }
            @Override public void onLocationChange(GeckoSession s,String url,
                    List<GeckoSession.PermissionDelegate.ContentPermission> permissions,Boolean hasUserGesture) {
                if (url != null && NavPolicy.canNavigate(url,testMode)) {
                    lastUrl = url;
                    input.setText(url); input.setSelection(0);
                }
            }
            @Override public void onCanGoBack(GeckoSession s, boolean value) {
                canGoBack=value; back.setEnabled(value);
            }
            @Override public GeckoResult<String> onLoadError(GeckoSession s,String uri,WebRequestError error) {
                status.setText("No se pudo cargar la página. Probá volver o reintentar.");
                return null;
            }
        });
        session.setProgressDelegate(new GeckoSession.ProgressDelegate() {
            @Override public void onPageStart(GeckoSession s, String url) {
                progress.setVisibility(View.VISIBLE); progress.setProgress(0);
                status.setText("Cargando… · motor Gecko");
                lastTitle = "";
            }
            @Override public void onProgressChange(GeckoSession s,int percent) {progress.setProgress(percent);}
            @Override public void onPageStop(GeckoSession s,boolean success) {
                progress.setVisibility(View.GONE);
                status.setText(success ? "Motor Gecko · protección general contra rastreo" : "No se pudo cargar la página.");
            }
        });
        session.setContentDelegate(new GeckoSession.ContentDelegate() {
            @Override public void onTitleChange(GeckoSession s,String title) {lastTitle = title == null ? "" : title;}
            @Override public void onFullScreen(GeckoSession s,boolean enabled) {setVideoFullScreen(enabled);}
        });
        session.open(runtime);
        browser.setSession(session);
        open(testMode ? fixture : NavPolicy.HOME);
    }
    private Button button(String label,View.OnClickListener listener) {
        Button b = new Button(this); b.setText(label); b.setAllCaps(false);
        b.setTextSize(12); b.setMinWidth(0); b.setMinimumWidth(0);
        b.setPadding(dp(5),0,dp(5),0); b.setOnClickListener(listener); return b;
    }
    private void submit() {
        try {
            String value=NavPolicy.searchOrUrl(input.getText().toString(),testMode);
            ((InputMethodManager)getSystemService(Context.INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(input.getWindowToken(),0);
            input.clearFocus(); browser.requestFocus(); open(value);
        } catch(IllegalArgumentException ex) { Toast.makeText(this,ex.getMessage(),Toast.LENGTH_SHORT).show(); }
    }
    private void open(String url) {
        if(session != null && NavPolicy.canNavigate(url,testMode)) session.loadUri(url);
    }
    private void goBack() {
        if(fullScreen) { session.exitFullScreen(); setVideoFullScreen(false); return; }
        if(canGoBack) session.goBack();
    }
    @Override public void onBackPressed() {
        if(fullScreen || canGoBack) goBack(); else super.onBackPressed();
    }
    private void setVideoFullScreen(boolean enabled) {
        fullScreen=enabled; toolbar.setVisibility(enabled?View.GONE:View.VISIBLE);
        if(enabled) getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
    }
    GeckoView viewForTest() { return browser; }
    String titleForTest() {return lastTitle;}
    String urlForTest() {return lastUrl;}
    boolean trackingForTest() {return session.getSettings().getUseTrackingProtection();}
    @Override protected void onDestroy() {
        if(browser != null) browser.releaseSession();
        if(session != null && session.isOpen()) session.close();
        session=null; super.onDestroy();
    }
}
