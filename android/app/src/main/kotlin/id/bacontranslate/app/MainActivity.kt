package id.bacontranslate.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * Bacon Translate wrapper: one Activity, one system WebView, no tracking.
 *
 * The page is loaded from the live website so the app always shows the
 * latest version and the APK stays tiny. Translation text is sent to the
 * same translation service the website uses; nothing else leaves the
 * device. History stays in WebView local storage on the device, and
 * photo OCR runs on the device in the page, exactly like the website.
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private lateinit var errorView: LinearLayout
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0A0A0C"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true // local history, on-device only
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                allowFileAccess = false
                allowContentAccess = false
                setSupportZoom(false)
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val url = request.url
                    // Keep the translator itself inside the app; send every
                    // other link (Privacy details, Source, ...) to the
                    // system browser instead of trapping it in the WebView.
                    return if (url.host == APP_HOST) {
                        false
                    } else {
                        openExternally(url)
                        true
                    }
                }

                override fun onReceivedError(
                    view: WebView,
                    request: WebResourceRequest,
                    error: WebResourceError
                ) {
                    if (request.isForMainFrame) {
                        errorView.visibility = View.VISIBLE
                        webView.visibility = View.GONE
                    }
                }

                override fun onPageFinished(view: WebView, url: String?) {
                    errorView.visibility = View.GONE
                    webView.visibility = View.VISIBLE
                }
            }
            webChromeClient = object : WebChromeClient() {
                // "Translate image": system photo picker via GET_CONTENT.
                // No storage or camera permission is needed for this.
                override fun onShowFileChooser(
                    view: WebView,
                    callback: ValueCallback<Array<Uri>>,
                    params: FileChooserParams
                ): Boolean {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = callback
                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "image/*"
                    }
                    return try {
                        @Suppress("DEPRECATION")
                        startActivityForResult(
                            Intent.createChooser(intent, null),
                            REQUEST_PICK_IMAGE
                        )
                        true
                    } catch (e: ActivityNotFoundException) {
                        filePathCallback = null
                        false
                    }
                }
            }
        }

        errorView = buildErrorView()

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0A0A0C"))
            addView(
                webView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )
            addView(
                errorView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )
        }
        setContentView(root)

        if (savedInstanceState == null) {
            webView.loadUrl(APP_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    private fun buildErrorView(): LinearLayout {
        val density = resources.displayMetrics.density
        fun dp(value: Int) = (value * density).toInt()

        val title = TextView(this).apply {
            text = getString(R.string.offline_title)
            setTextColor(Color.WHITE)
            textSize = 24f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
        }
        val body = TextView(this).apply {
            text = getString(R.string.offline_body)
            setTextColor(Color.parseColor("#C9C9D1"))
            textSize = 16f
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, dp(28))
        }
        val retry = Button(this).apply {
            text = getString(R.string.retry)
            setTextColor(Color.WHITE)
            textSize = 16f
            isAllCaps = false
            background = GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(
                    Color.parseColor("#FF7A59"),
                    Color.parseColor("#FFB347")
                )
            ).apply { cornerRadius = dp(28).toFloat() }
            setPadding(dp(40), dp(14), dp(40), dp(14))
            setOnClickListener {
                errorView.visibility = View.GONE
                webView.visibility = View.VISIBLE
                webView.reload()
            }
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(36), dp(36), dp(36), dp(36))
            visibility = View.GONE
            addView(title)
            addView(body)
            addView(
                retry,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            )
        }
    }

    private fun openExternally(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, uri.toString(), Toast.LENGTH_LONG).show()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQUEST_PICK_IMAGE) {
            val uri = if (resultCode == RESULT_OK) data?.data else null
            filePathCallback?.onReceiveValue(
                if (uri != null) arrayOf(uri) else null
            )
            filePathCallback = null
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    private companion object {
        const val APP_HOST = "numoforge.github.io"
        const val APP_URL = "https://numoforge.github.io/Bacon-Translate/"
        const val REQUEST_PICK_IMAGE = 1001
    }
}
