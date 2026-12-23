package in.loganathanm.ai;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "NativeUpdater")
public class NativeUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile boolean isDownloading = false;

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        if (context == null) {
            ret.put("versionName", "1.0.4");
            ret.put("versionCode", 5);
            call.resolve(ret);
            return;
        }
        try {
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.4");
            ret.put("versionCode", code);
        } catch (PackageManager.NameNotFoundException ex) {
            ret.put("versionName", "1.0.4");
            ret.put("versionCode", 5);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndInstall(final PluginCall call) {
        final Context context = getContext();
        if (context == null) {
            call.reject("App context unavailable.");
            return;
        }

        final String urlStr = call.getString("url", "");
        if (urlStr == null || (!urlStr.startsWith("https://") && !urlStr.startsWith("http://"))) {
            call.reject("A valid HTTPS download link is required for in-app updates.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !context.getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + context.getPackageName())
                );
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(permIntent);
            } catch (Exception ignored) {
                // Ignore if OEM blocks settings intent
            }
            JSObject ret = new JSObject();
            ret.put("status", "permission_required");
            ret.put("message", "Allow 'Install unknown apps' for Loga ML Ai, then tap Download Now again.");
            call.resolve(ret);
            return;
        }

        if (isDownloading) {
            JSObject ret = new JSObject();
            ret.put("status", "already_downloading");
            call.resolve(ret);
            return;
        }

        final String safeVer = (call.getString("versionName", "latest") + "")
            .replaceAll("[^a-zA-Z0-9._-]", "");
        isDownloading = true;

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                File updatesDir = new File(context.getCacheDir(), "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }
                File apkFile = new File(updatesDir, "LogaMLAi-" + safeVer + ".apk");
                if (apkFile.exists()) {
                    apkFile.delete();
                }

                // Follow up to 5 HTTP redirects (e.g. GitHub Releases -> S3/CDN)
                String currentUrl = urlStr;
                int redirects = 0;
                while (redirects < 5) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(60000);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty("User-Agent", "LogaMLAi-Android-Updater");
                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_TEMP
                            || code == HttpURLConnection.HTTP_MOVED_PERM
                            || code == 307
                            || code == 308) {
                        String nextLoc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (nextLoc == null || nextLoc.isEmpty()) {
                            throw new IllegalStateException("Redirect missing Location header.");
                        }
                        currentUrl = nextLoc;
                        redirects++;
                        continue;
                    }
                    if (code < 200 || code >= 300) {
                        throw new IllegalStateException("Download failed (HTTP " + code + ").");
                    }
                    break;
                }

                if (conn == null) {
                    throw new IllegalStateException("Could not connect to update server.");
                }

                long totalBytes = conn.getContentLengthLong();
                long downloadedBytes = 0;
                int lastProgress = -1;

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(apkFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        downloadedBytes += read;
                        int pct = totalBytes > 0
                            ? (int) Math.min(100, (downloadedBytes * 100L) / totalBytes)
                            : -1;
                        if (pct != lastProgress) {
                            lastProgress = pct;
                            JSObject prog = new JSObject();
                            prog.put("status", "downloading");
                            prog.put("progress", pct);
                            prog.put("downloadedBytes", downloadedBytes);
                            prog.put("totalBytes", totalBytes);
                            notifyListeners("downloadProgress", prog);
                        }
                    }
                    out.flush();
                }

                if (!apkFile.exists() || apkFile.length() < 100_000L) {
                    throw new IllegalStateException("Downloaded APK file appears incomplete.");
                }

                JSObject installing = new JSObject();
                installing.put("status", "installing");
                installing.put("progress", 100);
                notifyListeners("downloadProgress", installing);

                Uri apkUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(installIntent);

                JSObject ok = new JSObject();
                ok.put("status", "installing");
                ok.put("progress", 100);
                call.resolve(ok);
            } catch (Exception ex) {
                JSObject errEvt = new JSObject();
                errEvt.put("status", "error");
                errEvt.put("message", ex.getMessage() != null ? ex.getMessage() : "Update download failed.");
                notifyListeners("downloadProgress", errEvt);
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Update download failed.");
            } finally {
                if (conn != null) conn.disconnect();
                isDownloading = false;
            }
        });
    }
}
