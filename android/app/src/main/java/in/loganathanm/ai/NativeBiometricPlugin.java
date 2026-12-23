package in.loganathanm.ai;

import android.content.Context;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.spec.ECGenParameterSpec;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "NativeBiometric")
public class NativeBiometricPlugin extends Plugin {

    private static final int ALLOWED_AUTHENTICATORS =
        BiometricManager.Authenticators.BIOMETRIC_STRONG
        | BiometricManager.Authenticators.BIOMETRIC_WEAK;

    private String getHardwareLabel() {
        String manufacturer = Build.MANUFACTURER != null ? Build.MANUFACTURER.trim() : "";
        if (!manufacturer.isEmpty()) {
            manufacturer = Character.toUpperCase(manufacturer.charAt(0)) + manufacturer.substring(1);
            return manufacturer + " Biometrics";
        }
        return "Android Biometrics";
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        Context context = getContext();
        String hardwareLabel = getHardwareLabel();
        JSObject ret = new JSObject();
        ret.put("checked", true);
        ret.put("hardwareLabel", hardwareLabel);

        if (context == null) {
            ret.put("available", false);
            ret.put("reason", "unsupported");
            ret.put("unavailableMessage", "Biometric authentication is unavailable in this environment.");
            call.resolve(ret);
            return;
        }

        BiometricManager biometricManager = BiometricManager.from(context);
        int status = biometricManager.canAuthenticate(ALLOWED_AUTHENTICATORS);

        if (status == BiometricManager.BIOMETRIC_SUCCESS) {
            ret.put("available", true);
            ret.put("reason", "ok");
            ret.put("unavailableMessage", "");
        } else if (status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
            ret.put("available", false);
            ret.put("reason", "no_hardware");
            ret.put(
                "unavailableMessage",
                "No fingerprint or face unlock is enrolled on this phone. Add one in Settings → Security → Biometrics."
            );
        } else if (status == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) {
            ret.put("available", false);
            ret.put("reason", "no_hardware");
            ret.put("unavailableMessage", "This device does not have biometric hardware.");
        } else if (status == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE) {
            ret.put("available", false);
            ret.put("reason", "no_hardware");
            ret.put("unavailableMessage", "Biometric sensor is temporarily unavailable. Try again shortly.");
        } else if (status == BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED) {
            ret.put("available", false);
            ret.put("reason", "unsupported");
            ret.put("unavailableMessage", "A security update is required before using biometrics on this device.");
        } else {
            ret.put("available", false);
            ret.put("reason", "unsupported");
            ret.put("unavailableMessage", "Biometric authentication is unavailable on this device.");
        }

        call.resolve(ret);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        String title = call.getString("title", "Verify Identity");
        String subtitle = call.getString("subtitle", "Use your fingerprint or face unlock to continue");
        String description = call.getString("description", "");
        String negativeText = call.getString("negativeButtonText", "Cancel");

        showPrompt(call, title, subtitle, description, negativeText, false);
    }

    @PluginMethod
    public void enroll(PluginCall call) {
        String title = call.getString("title", "Setup Biometric");
        String subtitle = call.getString("subtitle", "Scan your fingerprint or face to link Loga ML Ai");
        String description = call.getString("description", "");
        String negativeText = call.getString("negativeButtonText", "Cancel");

        showPrompt(call, title, subtitle, description, negativeText, true);
    }

    private void showPrompt(
        final PluginCall call,
        final String title,
        final String subtitle,
        final String description,
        final String negativeText,
        final boolean isEnroll
    ) {
        final FragmentActivity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.reject("Biometric prompt could not start because the app screen is not ready.");
            return;
        }

        final BiometricManager biometricManager = BiometricManager.from(activity);
        final int canAuth = biometricManager.canAuthenticate(ALLOWED_AUTHENTICATORS);
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            if (canAuth == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
                call.reject("No fingerprint or face unlock is enrolled on this phone. Add one in Settings → Security → Biometrics.");
            } else if (canAuth == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) {
                call.reject("This device does not have biometric hardware.");
            } else {
                call.reject("Biometric sensor is currently unavailable on this device.");
            }
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);

        activity.runOnUiThread(() -> {
            try {
                Executor executor = ContextCompat.getMainExecutor(activity);
                BiometricPrompt.AuthenticationCallback callback =
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(
                            @NonNull BiometricPrompt.AuthenticationResult result
                        ) {
                            super.onAuthenticationSucceeded(result);
                            if (!settled.compareAndSet(false, true)) return;

                            JSObject ret = new JSObject();
                            ret.put("verified", true);
                            ret.put("deviceLabel", getHardwareLabel());
                            ret.put("enrolledAt", System.currentTimeMillis());

                            if (isEnroll) {
                                byte[] randomId = new byte[32];
                                new SecureRandom().nextBytes(randomId);
                                String credentialIdB64Url = Base64.encodeToString(
                                    randomId,
                                    Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING
                                );
                                ret.put("credentialIdB64Url", credentialIdB64Url);
                                ret.put("alg", -7);

                                String publicKeyB64 = tryGenerateKeystorePublicKey(credentialIdB64Url);
                                if (publicKeyB64 != null && !publicKeyB64.isEmpty()) {
                                    ret.put("publicKeySpkiB64", publicKeyB64);
                                }
                            }

                            call.resolve(ret);
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                            super.onAuthenticationError(errorCode, errString);
                            if (!settled.compareAndSet(false, true)) return;

                            if (errorCode == BiometricPrompt.ERROR_USER_CANCELED
                                    || errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON
                                    || errorCode == BiometricPrompt.ERROR_CANCELED) {
                                call.reject("Fingerprint prompt was cancelled. Tap Continue with Biometric to try again.", "CANCELLED");
                            } else if (errorCode == BiometricPrompt.ERROR_LOCKOUT) {
                                call.reject("Too many failed biometric attempts. Wait 30 seconds and try again.", "LOCKOUT");
                            } else if (errorCode == BiometricPrompt.ERROR_LOCKOUT_PERMANENT) {
                                call.reject("Biometrics locked. Unlock your phone with your PIN/pattern first.", "LOCKOUT");
                            } else if (errorCode == BiometricPrompt.ERROR_NO_BIOMETRICS) {
                                call.reject("No fingerprint or face unlock is enrolled in phone Settings.", "NO_BIOMETRICS");
                            } else {
                                call.reject(
                                    errString != null && errString.length() > 0
                                        ? errString.toString()
                                        : "Biometric verification could not be completed.",
                                    "ERROR_" + errorCode
                                );
                            }
                        }

                        @Override
                        public void onAuthenticationFailed() {
                            super.onAuthenticationFailed();
                            // Keep prompt open so the user can retry their finger/face scan.
                        }
                    };

                BiometricPrompt prompt = new BiometricPrompt(activity, executor, callback);
                BiometricPrompt.PromptInfo.Builder builder = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title != null && !title.isEmpty() ? title : "Verify Identity")
                    .setAllowedAuthenticators(ALLOWED_AUTHENTICATORS)
                    .setNegativeButtonText(
                        negativeText != null && !negativeText.isEmpty() ? negativeText : "Cancel"
                    )
                    .setConfirmationRequired(false);

                if (subtitle != null && !subtitle.isEmpty()) {
                    builder.setSubtitle(subtitle);
                }
                if (description != null && !description.isEmpty()) {
                    builder.setDescription(description);
                }

                prompt.authenticate(builder.build());
            } catch (Exception ex) {
                if (settled.compareAndSet(false, true)) {
                    call.reject(
                        ex.getMessage() != null
                            ? ex.getMessage()
                            : "Biometric prompt failed to open."
                    );
                }
            }
        });
    }

    /**
     * Generates a hardware-backed EC P-256 keypair inside AndroidKeyStore when supported
     * so enrolled credentials carry a real device public key without breaking Class 2 face unlock.
     */
    private String tryGenerateKeystorePublicKey(String suffix) {
        try {
            String alias = "loga_bio_" + suffix.substring(0, Math.min(16, suffix.length()));
            KeyPairGenerator kpg = KeyPairGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_EC,
                "AndroidKeyStore"
            );
            KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                alias,
                KeyProperties.PURPOSE_SIGN | KeyProperties.PURPOSE_VERIFY
            )
                .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256)
                .build();
            kpg.initialize(spec);
            KeyPair kp = kpg.generateKeyPair();
            return Base64.encodeToString(kp.getPublic().getEncoded(), Base64.NO_WRAP);
        } catch (Exception ignored) {
            return null;
        }
    }
}
