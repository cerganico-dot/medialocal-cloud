package com.medialocal.nativebrowser;
import android.content.Intent;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.widget.EditText;
import androidx.test.core.app.ActivityScenario;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Function;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class InsideBrowserTest {
    private static final String BASE="http://10.0.2.2:8765/";
    private static <T> T read(ActivityScenario<MainActivity> sc,Function<MainActivity,T> query) {
        AtomicReference<T> value=new AtomicReference<>();
        sc.onActivity(a -> value.set(query.apply(a)));
        return value.get();
    }
    private static void waitTitle(ActivityScenario<MainActivity> sc, String expected) {
        long end=SystemClock.elapsedRealtime()+45000;
        String last="";
        while(SystemClock.elapsedRealtime()<end) {
            last=read(sc,MainActivity::titleForTest);
            if(expected.equals(last)) return;
            SystemClock.sleep(200);
        }
        fail("expected "+expected+" actual "+last+" at "+read(sc,MainActivity::urlForTest));
    }
    private static void tapContent(ActivityScenario<MainActivity> sc,int x,int y) {
        int[] loc=read(sc,a -> {
            int[] xy=new int[2]; a.viewForTest().getLocationOnScreen(xy);
            float d=a.getResources().getDisplayMetrics().density;
            return new int[]{xy[0]+(int)(x*d),xy[1]+(int)(y*d)};
        });
        long t=SystemClock.uptimeMillis();
        MotionEvent down=MotionEvent.obtain(t,t,MotionEvent.ACTION_DOWN,loc[0],loc[1],0);
        MotionEvent up=MotionEvent.obtain(t,t+100,MotionEvent.ACTION_UP,loc[0],loc[1],0);
        InstrumentationRegistry.getInstrumentation().sendPointerSync(down);
        InstrumentationRegistry.getInstrumentation().sendPointerSync(up);
        down.recycle(); up.recycle();
    }
    @Test public void localVideoAndSameWindowNavigation() {
        Intent launch=new Intent(ApplicationProvider.getApplicationContext(),MainActivity.class);
        launch.putExtra("debug_fixture_url",BASE+"index.html");
        try(ActivityScenario<MainActivity> sc=ActivityScenario.launch(launch)) {
            waitTitle(sc,"ML-FIXTURE-READY");
            assertEquals(Boolean.TRUE,read(sc,MainActivity::trackingForTest));
            assertEquals(BASE+"index.html",read(sc,MainActivity::urlForTest));
            tapContent(sc,75,45);
            waitTitle(sc,"ML-VIDEO-ENDED");
            tapContent(sc,75,100);
            waitTitle(sc,"ML-SAME-WINDOW");
            assertEquals(BASE+"next.html",read(sc,MainActivity::urlForTest));
            sc.onActivity(a -> a.findViewById(MainActivity.BACK_ID).performClick());
            long limit=SystemClock.elapsedRealtime()+15000;
            while(! (BASE+"index.html").equals(read(sc,MainActivity::urlForTest)) && SystemClock.elapsedRealtime()<limit) SystemClock.sleep(100);
            assertEquals(BASE+"index.html",read(sc,MainActivity::urlForTest));
            sc.onActivity(a->{
                ((EditText)a.findViewById(MainActivity.INPUT_ID)).setText(BASE+"next.html");
                a.findViewById(MainActivity.GO_ID).performClick();
            });
            waitTitle(sc,"ML-SAME-WINDOW");
        }
    }
}
