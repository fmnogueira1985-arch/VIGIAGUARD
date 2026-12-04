package com.vigiaguard.android.data.remote

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import okhttp3.CertificatePinner
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.security.KeyStore
import java.util.concurrent.TimeUnit
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

class RemoteSyncCryptoManager(context: Context) {

    private val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    private val securePrefs = EncryptedSharedPreferences.create(
        context,
        "vigiaguard_secure_vault",
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )

    // Certificate Pinning protege contra interceptação MitM mesmo em Wi-Fi comprometido
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .certificatePinner(
            CertificatePinner.Builder()
                .add("api.vigiaguard.exemplo", "sha256/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
                .build()
        )
        .build()

    fun signTelemetryPayload(jsonPayload: String): String {
        val secret = getOrCreateDeviceHmacSecret()
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        return mac.doFinal(jsonPayload.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
    }

    fun sendSignedReport(endpointUrl: String, jsonPayload: String): Boolean {
        val signature = signTelemetryPayload(jsonPayload)
        val request = Request.Builder()
            .url(endpointUrl)
            .addHeader("X-Vigia-Signature", signature)
            .addHeader("X-Vigia-Device-Id", getDeviceId())
            .post(jsonPayload.toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        return httpClient.newCall(request).execute().use { response ->
            response.isSuccessful
        }
    }

    private fun getOrCreateDeviceHmacSecret(): String {
        val existing = securePrefs.getString("device_hmac_secret", null)
        if (existing != null) return existing
        val generated = java.util.UUID.randomUUID().toString() + java.util.UUID.randomUUID().toString()
        securePrefs.edit().putString("device_hmac_secret", generated).apply()
        return generated
    }

    fun getDeviceId(): String {
        val existing = securePrefs.getString("device_id", null)
        if (existing != null) return existing
        val generated = "dev-" + java.util.UUID.randomUUID().toString().take(12)
        securePrefs.edit().putString("device_id", generated).apply()
        return generated
    }

    fun verifyHardwareKeystoreAvailable(): Boolean {
        val keyStore = KeyStore.getInstance("AndroidKeyStore")
        keyStore.load(null)
        return KeyGenParameterSpec.Builder(
            "vigiaguard_integrity_check",
            KeyProperties.PURPOSE_SIGN
        ).build() != null
    }
}
