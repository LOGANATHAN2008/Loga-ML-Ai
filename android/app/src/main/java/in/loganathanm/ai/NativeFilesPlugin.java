package in.loganathanm.ai;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

@CapacitorPlugin(name = "NativeFiles")
public class NativeFilesPlugin extends Plugin {

    @PluginMethod
    public void saveAndShareFile(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("App context unavailable.");
            return;
        }

        String rawName = call.getString("filename", "export.bin");
        String safeName = (rawName != null ? rawName : "export.bin")
            .replaceAll("[^a-zA-Z0-9._-]", "_");
        if (safeName.isEmpty()) safeName = "export.bin";

        String mimeType = call.getString("mimeType", "application/octet-stream");
        String base64Data = call.getString("base64Data", "");
        if (base64Data == null || base64Data.isEmpty()) {
            call.reject("File data is empty.");
            return;
        }

        try {
            byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
            File exportsDir = new File(context.getCacheDir(), "exports");
            if (!exportsDir.exists()) {
                exportsDir.mkdirs();
            }
            File outFile = new File(exportsDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }

            Uri uri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                outFile
            );

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "application/octet-stream");
            shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
            shareIntent.putExtra(Intent.EXTRA_TITLE, safeName);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(shareIntent, "Save or share " + safeName);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            context.startActivity(chooser);

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("filename", safeName);
            ret.put("bytes", bytes.length);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject(ex.getMessage() != null ? ex.getMessage() : "Could not export file on Android.");
        }
    }
}
