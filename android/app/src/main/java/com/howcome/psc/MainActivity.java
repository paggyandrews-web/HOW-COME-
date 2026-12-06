package com.howcome.psc;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.view.ViewGroup;

import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

import org.json.JSONObject;

public class MainActivity extends Activity {

    private WebView webView;
    private static final String URL = "https://howcome.in/";
    private static final int REQ_PUSH = 7;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // howcome.in/store links (shared on Telegram) open in Chrome, not in the app:
        // the Store is web-only (Google Play Payments policy). 2026-12-04, app 3.0
        if (savedInstanceState == null && openStoreInBrowser(getIntent())) {
            finish();
            return;
        }

        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#000000"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#000000"));

        // Wrap the WebView in a container and pad the CONTAINER by the system
        // bars. Padding the WebView itself does not shrink the web viewport,
        // so position:fixed elements (the bottom nav) ended up hidden behind
        // the navigation bar.
        final FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#000000"));
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Android 15 (API 35) enforces edge-to-edge, and Android 16 (API 36)
        // removed the opt-out flag. Without this the page would render beneath
        // the status bar and the gesture/navigation bar, hiding the app header
        // and the bottom nav. Inset the WebView by the system bars instead.
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                int left, top, right, bottom;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    Insets bars = insets.getInsets(
                            WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    left = bars.left; top = bars.top; right = bars.right; bottom = bars.bottom;
                } else {
                    left = insets.getSystemWindowInsetLeft();
                    top = insets.getSystemWindowInsetTop();
                    right = insets.getSystemWindowInsetRight();
                    bottom = insets.getSystemWindowInsetBottom();
                }
                v.setPadding(left, top, right, bottom);
                // Consume the insets so the WebView doesn't add the same
                // space a second time via CSS env(safe-area-inset-*).
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    return WindowInsets.CONSUMED;
                }
                return insets.consumeSystemWindowInsets();
            }
        });

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        // Lock text rendering to 100% regardless of the device's system
        // "Font size" accessibility setting. Without this, WebView inherits
        // that OS-level scale and blows up every font size and emoji icon
        // in the app for users who've bumped up their phone's text size.
        settings.setTextZoom(100);

        // Tell the website it is running inside the Play Store app, so it hides
        // the shop and prices here (Google Play Payments policy). The site checks
        // for "HowComeApp/" — see src/utils/platform.js.
        settings.setUserAgentString(settings.getUserAgentString() + " HowComeApp/3.1");

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri.toString();
                if (url.startsWith("https://howcome.in")) {
                    return false;
                }
                // Links to www.howcome.in or the old how-come.vercel.app address stay
                // inside the app (opened on howcome.in).
                String inApp = toAppUrl(uri);
                if (inApp != null) {
                    view.loadUrl(inApp);
                    return true;
                }
                // External link (e.g. the PSC Thulasi confirmation portal) —
                // hand it off to the device's own browser instead of silently
                // swallowing the navigation.
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                    startActivity(intent);
                } catch (ActivityNotFoundException e) {
                    // No browser available on this device; nothing more we can do.
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient());

        // Daily mock test reminders (app 3.1): the website calls window.HowComeAndroid
        // to ask for notification permission and get this phone's push token.
        // Only added when Firebase is set up (google-services.json was in the build).
        if (!FirebaseApp.getApps(this).isEmpty()) {
            PushService.ensureChannel(this);
            webView.addJavascriptInterface(new PushBridge(), "HowComeAndroid");
        }

        String deepLink = getDeepLink(getIntent());
        if (deepLink != null) {
            webView.loadUrl(deepLink);
        } else if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(URL);
        }
    }

    // App already running in the background and the user taps another shared
    // link (launchMode="singleTask" routes it here instead of a new window).
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (openStoreInBrowser(intent)) return;
        String deepLink = getDeepLink(intent);
        if (deepLink != null && webView != null) {
            webView.loadUrl(deepLink);
        }
    }

    // A tapped howcome.in/store link: hand it to Chrome (or the default browser)
    // and return true. Sent to the browser explicitly, so it can't loop back here.
    private boolean openStoreInBrowser(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return false;
        String url = toAppUrl(intent.getData());
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        String path = uri.getPath() == null ? "" : uri.getPath();
        if (!path.equals("/store") && !path.startsWith("/store/")) return false;
        Intent chrome = new Intent(Intent.ACTION_VIEW, uri).setPackage("com.android.chrome")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(chrome); return true; } catch (ActivityNotFoundException e) { /* no Chrome */ }
        Intent browser = new Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        browser.setSelector(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER));
        try { startActivity(browser); return true; } catch (ActivityNotFoundException e) { return false; }
    }

    // Returns the URL to open for a tapped link, or null for a normal launch.
    private String getDeepLink(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return null;
        }
        return toAppUrl(intent.getData());
    }

    // The app runs on howcome.in (hosted on Cloudflare). Older shared links may
    // still use how-come.vercel.app or www.howcome.in — open the same page on
    // howcome.in, where the user's login lives.
    private static String toAppUrl(Uri data) {
        if (data == null || !"https".equals(data.getScheme())) return null;
        String host = data.getHost();
        if (host == null) return null;
        if (!host.equals("how-come.vercel.app")
                && !host.equals("howcome.in")
                && !host.equals("www.howcome.in")) {
            return null;
        }
        return data.buildUpon().authority("howcome.in").build().toString();
    }

    // ── Push notifications bridge (app 3.1) ─────────────────────────────
    private class PushBridge {
        /** "granted" | "default" (can still ask) | "denied" (turned off in phone settings). */
        @JavascriptInterface
        public String pushStatus() { return pushPermission(); }

        /** Asks for permission if needed, then replies via window.__howcomePush(status, token). */
        @JavascriptInterface
        public void requestPush() {
            runOnUiThread(new Runnable() {
                @Override public void run() { startPushRequest(); }
            });
        }
    }

    private SharedPreferences prefs() {
        return getSharedPreferences("push", Context.MODE_PRIVATE);
    }

    private String pushPermission() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        boolean on = nm == null || nm.areNotificationsEnabled();
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
                return on ? "granted" : "denied";
            }
            boolean asked = prefs().getBoolean("asked", false);
            // After a second "Don't allow" Android stops showing the dialog.
            if (asked && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                return "denied";
            }
            return "default";
        }
        return on ? "granted" : "denied";
    }

    private void startPushRequest() {
        String status = pushPermission();
        if ("granted".equals(status)) {
            sendTokenToPage();
        } else if ("default".equals(status) && Build.VERSION.SDK_INT >= 33) {
            prefs().edit().putBoolean("asked", true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_PUSH);
        } else {
            replyToPage(status, "");
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_PUSH) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            sendTokenToPage();
        } else {
            replyToPage(pushPermission(), "");
        }
    }

    private void sendTokenToPage() {
        try {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
                String token = task.isSuccessful() && task.getResult() != null ? task.getResult() : "";
                replyToPage("granted", token);
            });
        } catch (Exception e) {
            replyToPage("granted", "");
        }
    }

    private void replyToPage(final String status, final String token) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (webView == null) return;
                webView.evaluateJavascript("window.__howcomePush && window.__howcomePush("
                        + JSONObject.quote(status) + "," + JSONObject.quote(token) + ")", null);
            }
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }
}
