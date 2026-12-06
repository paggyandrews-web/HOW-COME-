package com.howcome.psc;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/**
 * Daily mock test reminders (2026-12-06, app 3.1).
 * The 7 PM Cloud Function (daily_mock_reminder) sends a data-only message with
 * title / body / url. This shows it, and tapping it opens that mock inside the app.
 */
public class PushService extends FirebaseMessagingService {

    static final String CHANNEL_ID = "daily_mock";

    @Override
    public void onMessageReceived(RemoteMessage message) {
        Map<String, String> data = message.getData();
        String title = data.get("title");
        String body = data.get("body");
        if (message.getNotification() != null) {
            if (title == null) title = message.getNotification().getTitle();
            if (body == null) body = message.getNotification().getBody();
        }
        if (title == null) title = "HOW COME?";
        if (body == null) body = "";
        String path = data.get("url");
        if (path == null || !path.startsWith("/")) path = "/";
        show(this, title, body, "https://howcome.in" + path);
    }

    // A new token is picked up and saved by the website the next time the app opens
    // (refreshPushToken in src/utils/notifications.js), because only the site knows who is signed in.
    @Override
    public void onNewToken(String token) { }

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID,
                        "Daily mock test reminders", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("A reminder at 7 PM when the new free mock test goes live");
                nm.createNotificationChannel(ch);
            }
        }
    }

    private static void show(Context ctx, String title, String body, String url) {
        ensureChannel(ctx);
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(url), ctx, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent tap = PendingIntent.getActivity(ctx, url.hashCode(), open, flags);

        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(ctx, CHANNEL_ID)
                : new Notification.Builder(ctx).setPriority(Notification.PRIORITY_HIGH);
        b.setSmallIcon(R.drawable.ic_stat_notify)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setColor(0xFF1A9D8E)
                .setAutoCancel(true)
                .setContentIntent(tap);

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(url.hashCode(), b.build());
    }
}
