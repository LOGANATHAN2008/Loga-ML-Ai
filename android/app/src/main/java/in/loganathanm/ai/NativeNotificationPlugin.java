package in.loganathanm.ai;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(
    name = "NativeNotification",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
    }
)
public class NativeNotificationPlugin extends Plugin {

    private static final String CHANNEL_ID = "loga_ml_ai_replies";
    private static final String CHANNEL_NAME = "Loga ML Ai Replies";
    private static final String CHANNEL_DESC = "Alerts when AI replies, voice tasks, or code runs finish.";
    private static final AtomicInteger NEXT_ID = new AtomicInteger(2000);

    @Override
    public void load() {
        ensureChannel(getContext());
    }

    private void ensureChannel(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            CHANNEL_NAME,
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription(CHANNEL_DESC);
        channel.enableVibration(true);
        channel.enableLights(true);
        manager.createNotificationChannel(channel);
    }

    private String resolveStatus() {
        Context context = getContext();
        if (context == null) return "unsupported";

        boolean systemEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            PermissionState perm = getPermissionState("notifications");
            if (perm == PermissionState.GRANTED) {
                return systemEnabled ? "granted" : "denied";
            }
            if (!systemEnabled && perm == PermissionState.DENIED) {
                return "denied";
            }
            if (perm == PermissionState.PROMPT || perm == PermissionState.PROMPT_WITH_RATIONALE) {
                return "default";
            }
            return systemEnabled ? "granted" : "denied";
        }
        return systemEnabled ? "granted" : "denied";
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("status", resolveStatus());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            JSObject ret = new JSObject();
            ret.put("status", "unsupported");
            call.resolve(ret);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            PermissionState perm = getPermissionState("notifications");
            if (perm == PermissionState.GRANTED) {
                boolean enabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
                JSObject ret = new JSObject();
                ret.put("status", enabled ? "granted" : "denied");
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
            return;
        }

        boolean enabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
        JSObject ret = new JSObject();
        ret.put("status", enabled ? "granted" : "denied");
        call.resolve(ret);
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("status", resolveStatus());
        call.resolve(ret);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }
        try {
            Intent intent = new Intent();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
            } else {
                intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", context.getPackageName(), null));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception ignored) {
            // Non-fatal fallback
        }
        call.resolve();
    }

    @PluginMethod
    public void show(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        if (context == null) {
            ret.put("shown", false);
            ret.put("reason", "App context unavailable");
            call.resolve(ret);
            return;
        }

        ensureChannel(context);

        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) {
            ret.put("shown", false);
            ret.put("reason", "Notifications are turned off in Android settings.");
            call.resolve(ret);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED) {
            ret.put("shown", false);
            ret.put("reason", "Permission is default");
            call.resolve(ret);
            return;
        }

        String title = call.getString("title", "Loga ML Ai");
        String body = call.getString("body", "");
        String tag = call.getString("tag", "");
        String threadId = call.getString("threadId", "");
        String actionView = call.getString("actionView", "");

        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (threadId != null && !threadId.isEmpty()) intent.putExtra("threadId", threadId);
        if (actionView != null && !actionView.isEmpty()) intent.putExtra("actionView", actionView);

        int notifId = (tag != null && !tag.isEmpty()) ? tag.hashCode() : NEXT_ID.incrementAndGet();
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pendingIntent = PendingIntent.getActivity(context, notifId, intent, piFlags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title != null && !title.isEmpty() ? title : "Loga ML Ai")
            .setContentText(body != null ? body : "")
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body != null ? body : ""))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_SOUND | NotificationCompat.DEFAULT_VIBRATE)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent);

        try {
            NotificationManagerCompat.from(context).notify(notifId, builder.build());
            ret.put("shown", true);
            ret.put("via", "native");
        } catch (SecurityException ex) {
            ret.put("shown", false);
            ret.put("reason", ex.getMessage() != null ? ex.getMessage() : "Notification permission required");
        }

        call.resolve(ret);
    }
}
