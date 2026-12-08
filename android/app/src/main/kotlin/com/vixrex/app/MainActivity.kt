package com.vixrex.app

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import com.google.android.play.core.review.ReviewManagerFactory
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayOutputStream

class MainActivity : FlutterActivity() {
    private var bridgeChannel: MethodChannel? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val channel = MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            CHANNEL_NAME
        )
        bridgeChannel = channel
        channel.setMethodCallHandler { call, result ->
            when (call.method) {
                "consumeSharedInvoiceFiles" -> {
                    result.success(consumeSharedInvoiceFiles())
                }
                "getInstallReferrer" -> {
                    fetchInstallReferrer(result)
                }
                "requestInAppReview" -> {
                    launchInAppReview(result)
                }
                else -> result.notImplemented()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.action == Intent.ACTION_SEND ||
            intent.action == Intent.ACTION_SEND_MULTIPLE
        ) {
            bridgeChannel?.invokeMethod("onSharedInvoiceAvailable", null)
        }
    }

    private fun consumeSharedInvoiceFiles(): List<Map<String, Any>> {
        val current = intent ?: return emptyList()
        val action = current.action
        if (action != Intent.ACTION_SEND &&
            action != Intent.ACTION_SEND_MULTIPLE
        ) {
            return emptyList()
        }

        val uris = extractStreamUris(current)
        current.action = Intent.ACTION_MAIN
        if (uris.isEmpty()) return emptyList()

        val collected = mutableListOf<Map<String, Any>>()
        var totalBytes = 0
        for (uri in uris.take(MAX_SHARED_FILES)) {
            val mimeType = (contentResolver.getType(uri) ?: "").lowercase()
            val name = resolveDisplayName(uri, mimeType)
            val allowed = mimeType == "application/pdf" ||
                mimeType.startsWith("image/") ||
                name.lowercase().endsWith(".pdf")
            if (!allowed) continue

            val bytes = readBoundedBytes(uri, MAX_TOTAL_BYTES - totalBytes)
                ?: continue
            if (bytes.isEmpty()) continue
            totalBytes += bytes.size
            collected.add(
                mapOf(
                    "name" to name,
                    "mimeType" to if (mimeType.isNotEmpty()) {
                        mimeType
                    } else {
                        "application/pdf"
                    },
                    "bytes" to bytes
                )
            )
            if (totalBytes >= MAX_TOTAL_BYTES) break
        }
        return collected
    }

    private fun extractStreamUris(source: Intent): List<Uri> {
        val list = mutableListOf<Uri>()
        if (source.action == Intent.ACTION_SEND) {
            val single = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                source.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                source.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            if (single != null) list.add(single)
        } else if (source.action == Intent.ACTION_SEND_MULTIPLE) {
            val multi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                source.getParcelableArrayListExtra(
                    Intent.EXTRA_STREAM,
                    Uri::class.java
                )
            } else {
                @Suppress("DEPRECATION")
                source.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
            }
            if (multi != null) list.addAll(multi.filterNotNull())
        }
        if (list.isEmpty() && source.clipData != null) {
            val clip = source.clipData!!
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { list.add(it) }
            }
        }
        return list
    }

    private fun resolveDisplayName(uri: Uri, mimeType: String): String {
        try {
            contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && cursor.moveToFirst()) {
                    val value = cursor.getString(idx)?.trim()
                    if (!value.isNullOrEmpty()) return value
                }
            }
        } catch (_: Exception) {
        }
        return if (mimeType == "application/pdf") "fatura.pdf" else "fatura.jpg"
    }

    private fun readBoundedBytes(uri: Uri, maxBytes: Int): ByteArray? {
        if (maxBytes <= 0) return null
        return try {
            contentResolver.openInputStream(uri)?.use { stream ->
                val out = ByteArrayOutputStream()
                val buffer = ByteArray(16 * 1024)
                var readTotal = 0
                while (true) {
                    val count = stream.read(buffer)
                    if (count <= 0) break
                    readTotal += count
                    if (readTotal > maxBytes) return null
                    out.write(buffer, 0, count)
                }
                out.toByteArray()
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun fetchInstallReferrer(result: MethodChannel.Result) {
        var answered = false
        val client = InstallReferrerClient.newBuilder(applicationContext).build()
        try {
            client.startConnection(object : InstallReferrerStateListener {
                override fun onInstallReferrerSetupFinished(responseCode: Int) {
                    if (answered) return
                    answered = true
                    try {
                        if (responseCode ==
                            InstallReferrerClient.InstallReferrerResponse.OK
                        ) {
                            val details = client.installReferrer
                            result.success(
                                mapOf(
                                    "installReferrer" to
                                        (details.installReferrer ?: ""),
                                    "referrerClickTimestampSeconds" to
                                        details.referrerClickTimestampSeconds,
                                    "installBeginTimestampSeconds" to
                                        details.installBeginTimestampSeconds
                                )
                            )
                        } else {
                            result.success(null)
                        }
                    } catch (_: Exception) {
                        result.success(null)
                    } finally {
                        try {
                            client.endConnection()
                        } catch (_: Exception) {
                        }
                    }
                }

                override fun onInstallReferrerServiceDisconnected() {
                    if (!answered) {
                        answered = true
                        result.success(null)
                    }
                }
            })
        } catch (_: Exception) {
            if (!answered) {
                answered = true
                result.success(null)
            }
        }
    }

    private fun launchInAppReview(result: MethodChannel.Result) {
        try {
            val manager = ReviewManagerFactory.create(applicationContext)
            manager.requestReviewFlow().addOnCompleteListener { request ->
                if (!request.isSuccessful) {
                    result.success(false)
                    return@addOnCompleteListener
                }
                val reviewInfo = request.result
                manager.launchReviewFlow(this, reviewInfo)
                    .addOnCompleteListener {
                        result.success(true)
                    }
            }
        } catch (_: Exception) {
            result.success(false)
        }
    }

    companion object {
        private const val CHANNEL_NAME = "com.vixrex.app/native_bridge"
        private const val MAX_SHARED_FILES = 3
        private const val MAX_TOTAL_BYTES = 4 * 1024 * 1024
    }
}
