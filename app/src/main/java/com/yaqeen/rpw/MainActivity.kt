package com.yaqeen.rpw

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * Hosts the Yaqeen screens (HTML in assets/www) in a WebView and connects them to the
 * native audio engine. The page talks to Android through window.YaqeenNative, and Android
 * answers through window.YQ.onNative(message).
 */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private lateinit var audio: AudioEngine
    private val main = Handler(Looper.getMainLooper())
    private var pendingGeo: Pair<String, GeolocationPermissions.Callback>? = null
    private var pageReady = false

    private val deviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) = sendDevices()
        override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) = sendDevices()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Tablets (smallest width 600 dp or more) follow the device rotation; phones stay portrait.
        requestedOrientation =
            if (resources.configuration.smallestScreenWidthDp >= 600) ActivityInfo.SCREEN_ORIENTATION_FULL_USER
            else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT

        audio = AudioEngine(this) { msg -> send(msg) }

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this)
        setContentView(web)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            setGeolocationEnabled(true)
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            textZoom = 100
        }
        web.overScrollMode = WebView.OVER_SCROLL_NEVER
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") return false
                openExternal(url.toString())
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
                sendDevices()
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                if (hasPermission(Manifest.permission.ACCESS_FINE_LOCATION) ||
                    hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                ) {
                    callback.invoke(origin, true, false)
                } else {
                    pendingGeo = origin to callback
                    requestPermissions(
                        arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION),
                        REQ_LOCATION
                    )
                }
            }
        }
        web.addJavascriptInterface(Bridge(), "YaqeenNative")
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")

        (getSystemService(AUDIO_SERVICE) as AudioManager).registerAudioDeviceCallback(deviceCallback, main)
    }

    override fun onDestroy() {
        (getSystemService(AUDIO_SERVICE) as AudioManager).unregisterAudioDeviceCallback(deviceCallback)
        audio.stop()
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Back is handed to the page first")
    override fun onBackPressed() {
        web.evaluateJavascript("window.YQ ? String(YQ.back()) : 'false'") { handled ->
            if (handled?.contains("true") != true) {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
        }
    }

    private fun hasPermission(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    private fun send(msg: JSONObject) {
        val js = "window.YQ && YQ.onNative(" + msg.toString() + ")"
        main.post { if (pageReady) web.evaluateJavascript(js, null) }
    }

    private fun sendDevices() {
        send(audio.info().put("t", "devices"))
    }

    private fun openExternal(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (_: Exception) {
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val granted = grantResults.isNotEmpty() && grantResults.any { it == PackageManager.PERMISSION_GRANTED }
        when (requestCode) {
            REQ_MIC -> send(JSONObject().put("t", "perm").put("mic", granted))
            REQ_LOCATION -> {
                pendingGeo?.let { (origin, cb) -> cb.invoke(origin, granted, false) }
                pendingGeo = null
            }
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun info(): String = audio.info().toString()

        @JavascriptInterface
        fun start(): String {
            if (!hasPermission(Manifest.permission.RECORD_AUDIO)) {
                main.post { requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_MIC) }
                return JSONObject().put("ok", false).put("reason", "permission").toString()
            }
            return audio.start().toString()
        }

        @JavascriptInterface
        fun stop() = audio.stop()

        @JavascriptInterface
        fun setBand(hp: Double, lp: Double) = audio.setBand(hp, lp)

        @JavascriptInterface
        fun share(text: String, subject: String) {
            main.post {
                val i = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, subject)
                    putExtra(Intent.EXTRA_TEXT, text)
                }
                try {
                    startActivity(Intent.createChooser(i, subject))
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) {
            main.post { openExternal(url) }
        }

        @JavascriptInterface
        fun vibrate(ms: Int) {
            val v = getSystemService(VIBRATOR_SERVICE) as? Vibrator ?: return
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createOneShot(ms.toLong(), VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(ms.toLong())
            }
        }

        @JavascriptInterface
        fun keepScreenOn(on: Boolean) {
            main.post {
                if (on) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }

        @JavascriptInterface
        fun version(): String = packageManager.getPackageInfo(packageName, 0).versionName ?: ""
    }

    companion object {
        private const val REQ_MIC = 11
        private const val REQ_LOCATION = 12
    }
}
