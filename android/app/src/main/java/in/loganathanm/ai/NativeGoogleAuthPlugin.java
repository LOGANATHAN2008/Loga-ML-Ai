package in.loganathanm.ai;

import android.content.Context;
import android.net.Uri;
import android.os.CancellationSignal;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.util.concurrent.Executor;

@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {

    private String resolveServerClientId(PluginCall call) {
        if (call != null) {
            String fromJs = call.getString("serverClientId", "");
            if (fromJs != null && !fromJs.trim().isEmpty()) {
                return fromJs.trim();
            }
        }
        Context context = getContext();
        if (context != null) {
            int resId = context.getResources().getIdentifier(
                "default_web_client_id",
                "string",
                context.getPackageName()
            );
            if (resId != 0) {
                String fromRes = context.getString(resId);
                if (fromRes != null && !fromRes.trim().isEmpty()) {
                    return fromRes.trim();
                }
            }
        }
        return "";
    }

    @PluginMethod
    public void getConfiguration(PluginCall call) {
        String fromJs = call.getString("serverClientId", "");
        boolean hasJs = fromJs != null && !fromJs.trim().isEmpty();

        boolean hasGoogleServices = false;
        Context context = getContext();
        if (context != null) {
            int resId = context.getResources().getIdentifier(
                "default_web_client_id",
                "string",
                context.getPackageName()
            );
            if (resId != 0) {
                String val = context.getString(resId);
                hasGoogleServices = val != null && !val.trim().isEmpty();
            }
        }

        JSObject ret = new JSObject();
        ret.put("configured", hasJs || hasGoogleServices);
        ret.put("source", hasJs ? "js" : (hasGoogleServices ? "google_services" : "none"));
        call.resolve(ret);
    }

    @PluginMethod
    public void signIn(final PluginCall call) {
        final FragmentActivity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.reject("Google Sign-In could not start because the app screen is not ready.");
            return;
        }

        final String serverClientId = resolveServerClientId(call);
        if (serverClientId.isEmpty()) {
            call.reject(
                "Google Sign-In inside the Android app needs Firebase Android setup: add android/app/google-services.json (with SHA-1 in Firebase Console) or set VITE_GOOGLE_WEB_CLIENT_ID and rebuild.",
                "NOT_CONFIGURED"
            );
            return;
        }

        activity.runOnUiThread(() -> {
            CredentialManager credentialManager = CredentialManager.create(activity);
            Executor executor = ContextCompat.getMainExecutor(activity);
            // Start with the explicit Google Sign-In dialog so users can always pick any account
            // cleanly, with fallback to GetGoogleIdOption if needed.
            launchSignInWithGoogleOption(activity, credentialManager, executor, serverClientId, call);
        });
    }

    private void launchSignInWithGoogleOption(
        final FragmentActivity activity,
        final CredentialManager credentialManager,
        final Executor executor,
        final String serverClientId,
        final PluginCall call
    ) {
        GetSignInWithGoogleOption signInOption = new GetSignInWithGoogleOption.Builder(serverClientId)
            .build();
        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(signInOption)
            .build();

        credentialManager.getCredentialAsync(
            activity,
            request,
            new CancellationSignal(),
            executor,
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(@NonNull GetCredentialResponse response) {
                    handleCredentialResponse(response, call);
                }

                @Override
                public void onError(@NonNull GetCredentialException e) {
                    if (e instanceof GetCredentialCancellationException) {
                        call.reject("Google sign-in was cancelled.", "CANCELLED");
                        return;
                    }
                    // Fallback to GetGoogleIdOption when SignInWithGoogleOption reports NoCredential
                    if (e instanceof NoCredentialException) {
                        launchGoogleIdOptionFallback(activity, credentialManager, executor, serverClientId, call);
                        return;
                    }
                    rejectMappedCredentialError(e, call);
                }
            }
        );
    }

    private void launchGoogleIdOptionFallback(
        final FragmentActivity activity,
        final CredentialManager credentialManager,
        final Executor executor,
        final String serverClientId,
        final PluginCall call
    ) {
        GetGoogleIdOption googleIdOption = new GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setAutoSelectEnabled(false)
            .setServerClientId(serverClientId)
            .build();
        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build();

        credentialManager.getCredentialAsync(
            activity,
            request,
            new CancellationSignal(),
            executor,
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(@NonNull GetCredentialResponse response) {
                    handleCredentialResponse(response, call);
                }

                @Override
                public void onError(@NonNull GetCredentialException e) {
                    rejectMappedCredentialError(e, call);
                }
            }
        );
    }

    private void handleCredentialResponse(@NonNull GetCredentialResponse response, @NonNull PluginCall call) {
        Credential credential = response.getCredential();
        if (credential instanceof CustomCredential
                && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
            try {
                GoogleIdTokenCredential googleCred = GoogleIdTokenCredential.createFrom(credential.getData());
                String idToken = googleCred.getIdToken();
                if (idToken == null || idToken.isEmpty()) {
                    call.reject("Google did not return a valid ID token. Please try again.", "MISSING_TOKEN");
                    return;
                }
                JSObject ret = new JSObject();
                ret.put("idToken", idToken);
                ret.put("email", googleCred.getId() != null ? googleCred.getId() : "");
                ret.put("displayName", googleCred.getDisplayName() != null ? googleCred.getDisplayName() : "");
                Uri photo = googleCred.getProfilePictureUri();
                ret.put("photoUrl", photo != null ? photo.toString() : "");
                call.resolve(ret);
                return;
            } catch (Exception ex) {
                call.reject(
                    "Could not parse Google Sign-In response: " + ex.getMessage(),
                    "PARSE_ERROR"
                );
                return;
            }
        }
        call.reject("Unsupported credential type returned by Google.", "UNSUPPORTED_CREDENTIAL");
    }

    private void rejectMappedCredentialError(@NonNull GetCredentialException e, @NonNull PluginCall call) {
        String msg = e.getMessage() != null ? e.getMessage() : "";
        if (e instanceof GetCredentialCancellationException) {
            call.reject("Google sign-in was cancelled.", "CANCELLED");
        } else if (e instanceof NoCredentialException) {
            call.reject(
                "No Google account is ready on this device. Add a Google account in Phone Settings or check SHA-1 & google-services.json in Firebase Console.",
                "NO_CREDENTIAL"
            );
        } else if (msg.contains("10:") || msg.contains("DEVELOPER_ERROR") || msg.contains("28444")) {
            call.reject(
                "Google Sign-In configuration mismatch (SHA-1 / Web Client ID). Add Android app in.loganathanm.ai with this APK's SHA-1 fingerprint in Firebase Console.",
                "DEVELOPER_ERROR"
            );
        } else {
            call.reject(
                !msg.isEmpty() ? msg : "Google Sign-In failed on this Android device.",
                "GOOGLE_AUTH_FAILED"
            );
        }
    }

    @PluginMethod
    public void signOut(final PluginCall call) {
        final FragmentActivity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            CredentialManager credentialManager = CredentialManager.create(activity);
            Executor executor = ContextCompat.getMainExecutor(activity);
            credentialManager.clearCredentialStateAsync(
                new ClearCredentialStateRequest(),
                new CancellationSignal(),
                executor,
                new CredentialManagerCallback<Void, ClearCredentialException>() {
                    @Override
                    public void onResult(Void unused) {
                        call.resolve();
                    }

                    @Override
                    public void onError(@NonNull ClearCredentialException e) {
                        // Non-fatal during sign-out cleanup
                        call.resolve();
                    }
                }
            );
        });
    }
}
