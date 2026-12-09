package com.vixrex.app

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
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
    private val pendingSharedFiles = mutableListOf<Map<String, Any>>()

    override fun onCreate(savedInstanceState: Bundle?) {
        if (captureSharedInvoiceIntent(intent)) {
            setIntent(Intent(Intent.ACTION_MAIN))
        }
        super.onCreate(savedInstanceState)
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val channel = MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            CHANNEL_NAME
        )
        bridgeChannel = channel
        channel.setMethodCallHandler { call, result ->
            when (call.method) {
                "hasPendingSharedInvoiceFiles" -> {
                    captureSharedInvoiceIntent(intent)
                    result.success(pendingSharedFiles.isNotEmpty())
                }
                "consumeSharedInvoiceFiles" -> {
                    captureSharedInvoiceIntent(intent)
                    val snapshot = pendingSharedFiles.toList()
                    pendingSharedFiles.clear()
                    result.success(snapshot)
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
        if (captureSharedInvoiceIntent(intent)) {
            val cleanIntent = Intent(Intent.ACTION_MAIN)
            super.onNewIntent(cleanIntent)
            setIntent(cleanIntent)
            bridgeChannel?.invokeMethod("onSharedInvoiceAvailable", null)
            return
        }
        super.onNewIntent(intent)
        setIntent(intent)
    }

    private fun captureSharedInvoiceIntent(source: Intent?): Boolean {
        val current = source ?: return false
        val action = current.action
        if (action != Intent.ACTION_SEND &&
            action != Intent.ACTION_SEND_MULTIPLE &&
            action != Intent.ACTION_VIEW
        ) {
            return false
        }

        val uris = extractStreamUris(current)
        if (uris.isEmpty()) return false

        val collected = mutableListOf<Map<String, Any>>()
        var totalBytes = 0
        for (uri in uris.take(MAX_SHARED_FILES)) {
            val rawMime = (contentResolver.getType(uri) ?: "").lowercase()
            val bytes = readBoundedBytes(uri, MAX_TOTAL_BYTES - totalBytes)
                ?: continue
            if (bytes.isEmpty()) continue

            val isPdf = rawMime == "application/pdf" || hasPdfSignature(bytes)
            val resolvedMime = when {
                isPdf -> "application/pdf"
                rawMime.startsWith("image/") -> rawMime
                else -> ""
            }
            val rawName = resolveDisplayName(uri, resolvedMime)
            val allowed = isPdf ||
                rawMime.startsWith("image/") ||
                rawName.lowercase().endsWith(".pdf")
            if (!allowed) continue

            val finalMime = if (resolvedMime.isNotEmpty()) {
                resolvedMime
            } else {
                "application/pdf"
            }
            val finalName = if (finalMime == "application/pdf" &&
                !rawName.lowercase().endsWith(".pdf")
            ) {
                "$rawName.pdf"
            } else {
                rawName
            }

            totalBytes += bytes.size
            collected.add(
                mapOf(
                    "name" to finalName,
                    "mimeType" to finalMime,
                    "bytes" to bytes
                )
            )
            if (totalBytes >= MAX_TOTAL_BYTES) break
        }

        current.action = Intent.ACTION_MAIN
        current.data = null
        if (collected.isEmpty()) return false

        pendingSharedFiles.clear()
        pendingSharedFiles.addAll(collected)
        return true
    }

    private fun hasPdfSignature(bytes: ByteArray): Boolean {
        return bytes.size >= 5 &&
            bytes[0] == 0x25.toByte() &&
            bytes[1] == 0x50.toByte() &&
            bytes[2] == 0x44.toByte() &&
            bytes[3] == 0x46.toByte() &&
            bytes[4] == 0x2D.toByte()
    }

    private fun extractStreamUris(source: Intent): List<Uri> {
        val list = mutableListOf<Uri>()
        when (source.action) {
            Intent.ACTION_SEND -> {
                val single =
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        source.getParcelableExtra(
                            Intent.EXTRA_STREAM,
                            Uri::class.java
                        )
                    } else {
                        @Suppress("DEPRECATION")
                        source.getParcelableExtra(Intent.EXTRA_STREAM)
                    }
                if (single != null) list.add(single)
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                val multi =
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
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
            Intent.ACTION_VIEW -> {
                val dataUri = source.data
                val scheme = dataUri?.scheme?.lowercase()
                if (dataUri != null && (scheme == "content" || scheme == "file")) {
                    list.add(dataUri)
                }
            }
        }
        if (list.isEmpty() && source.clipData != null) {
            val clip = source.clipData!!
            for (i in 0 until clip.itemCount) {
                val uri = clip.getItemAt(i)?.uri ?: continue
                val scheme = uri.scheme?.lowercase()
                if (source.action != Intent.ACTION_VIEW ||
                    scheme == "content" ||
                    scheme == "file"
                ) {
                    list.add(uri)
                }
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
