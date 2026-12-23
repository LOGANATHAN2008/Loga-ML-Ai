package in.loganathanm.ai;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "NativeLaunch")
public class NativeLaunchPlugin extends Plugin {

    private static final Pattern SHARE_PATH_PATTERN = Pattern.compile(
        "(?:^|/)(?:share/)?([a-zA-Z0-9_-]{8,64})/?$"
    );

    private static JSObject pendingAction = null;
    private static NativeLaunchPlugin activeInstance = null;

    @Override
    public void load() {
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void handleIntent(Intent intent) {
        if (intent == null) return;

        JSObject action = null;

        // 1. Check notification tap extras
        String threadId = intent.getStringExtra("threadId");
        String actionView = intent.getStringExtra("actionView");
        if ((threadId != null && !threadId.trim().isEmpty())
                || (actionView != null && !actionView.trim().isEmpty())) {
            action = new JSObject();
            action.put("type", "notification");
            if (threadId != null && !threadId.trim().isEmpty()) {
                action.put("threadId", threadId.trim());
            }
            if (actionView != null && !actionView.trim().isEmpty()) {
                action.put("actionView", actionView.trim());
            }
            intent.removeExtra("threadId");
            intent.removeExtra("actionView");
        }

        // 2. Check shared chat deep link (App Link https://ai.loganathanm.in/share/... or in.loganathanm.ai://share/...)
        if (action == null && Intent.ACTION_VIEW.equals(intent.getAction())) {
            Uri data = intent.getData();
            if (data != null) {
                String scheme = data.getScheme() != null ? data.getScheme().toLowerCase() : "";
                String host = data.getHost() != null ? data.getHost().toLowerCase() : "";
                String path = data.getPath() != null ? data.getPath() : "";
                String candidate = null;

                if ("https".equals(scheme) || "http".equals(scheme)) {
                    if (path.startsWith("/share/")) {
                        candidate = path.substring("/share/".length());
                    }
                } else if ("in.loganathanm.ai".equals(scheme)) {
                    if ("share".equals(host)) {
                        candidate = path.replaceFirst("^/+", "");
                    } else if (path.startsWith("/share/")) {
                        candidate = path.substring("/share/".length());
                    }
                }

                if (candidate != null) {
                    Matcher m = SHARE_PATH_PATTERN.matcher(candidate.trim());
                    if (m.find()) {
                        String shareId = m.group(1);
                        action = new JSObject();
                        action.put("type", "share");
                        action.put("shareId", shareId);
                        action.put("url", data.toString());
                    }
                }
            }
        }

        if (action == null) return;

        if (activeInstance != null && activeInstance.hasListeners("launchAction")) {
            activeInstance.notifyListeners("launchAction", action);
        } else {
            pendingAction = action;
        }
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        if (context == null) {
            ret.put("packageName", "in.loganathanm.ai");
            ret.put("isAdminApp", false);
            call.resolve(ret);
            return;
        }
        String pkg = context.getPackageName();
        boolean isAdmin = pkg != null && pkg.endsWith(".admin");
        try {
            int boolId = context.getResources().getIdentifier("is_admin_app", "bool", pkg);
            if (boolId != 0) {
                isAdmin = context.getResources().getBoolean(boolId);
            }
        } catch (Exception ignored) {
            // Fallback to package suffix
        }
        ret.put("packageName", pkg);
        ret.put("isAdminApp", isAdmin);
        call.resolve(ret);
    }

    @PluginMethod
    public void openUserApp(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }
        try {
            Intent launch = context.getPackageManager().getLaunchIntentForPackage("in.loganathanm.ai");
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(launch);
                call.resolve();
                return;
            }
        } catch (Exception ignored) {
            // Fall through to browser URL
        }
        try {
            String url = call.getString("url", "https://ai.loganathanm.in");
            Intent browser = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            browser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(browser);
        } catch (Exception ignored) {
            // Non-fatal
        }
        call.resolve();
    }

    @PluginMethod
    public void consumePendingLaunch(PluginCall call) {
        JSObject out = new JSObject();
        if (pendingAction != null) {
            out.put("action", pendingAction);
            pendingAction = null;
        } else {
            out.put("action", JSObject.NULL);
        }
        call.resolve(out);
    }
}
