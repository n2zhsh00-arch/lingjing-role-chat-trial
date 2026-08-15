package com.lingjing.trial;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String PREFS = "lingjing_app";
    private static final String SERVER_URL = "server_url";

    private WebView webView;
    private ProgressBar progressBar;
    private TextView connectionLabel;
    private SharedPreferences preferences;
    private String activeServerUrl = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        preferences = getSharedPreferences(PREFS, MODE_PRIVATE);
        configureWindow();
        buildAppShell();

        String storedUrl = preferences.getString(SERVER_URL, "");
        String initialUrl = storedUrl == null || storedUrl.trim().isEmpty()
                ? normalizeUrl(BuildConfig.DEFAULT_SERVER_URL)
                : normalizeUrl(storedUrl);
        if (initialUrl.isBlank()) {
            showServerDialog(true);
        } else {
            connectTo(initialUrl);
        }
    }

    private void configureWindow() {
        getWindow().setStatusBarColor(Color.rgb(247, 243, 236));
        getWindow().setNavigationBarColor(Color.rgb(18, 16, 23));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
    }

    private void buildAppShell() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(247, 243, 236));

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(16), 0, dp(8), 0);
        toolbar.setBackgroundColor(Color.rgb(247, 243, 236));
        root.addView(toolbar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(50)));

        LinearLayout titleGroup = new LinearLayout(this);
        titleGroup.setOrientation(LinearLayout.VERTICAL);
        toolbar.addView(titleGroup, new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        TextView title = new TextView(this);
        title.setText("灵境");
        title.setTextColor(Color.rgb(26, 22, 32));
        title.setTextSize(17);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        titleGroup.addView(title);

        connectionLabel = new TextView(this);
        connectionLabel.setText("等待连接");
        connectionLabel.setTextColor(Color.rgb(113, 104, 122));
        connectionLabel.setTextSize(10);
        connectionLabel.setSingleLine(true);
        titleGroup.addView(connectionLabel);

        Button refreshButton = toolbarButton("刷新");
        refreshButton.setContentDescription("刷新角色与对话数据");
        refreshButton.setOnClickListener(view -> {
            if (!activeServerUrl.isEmpty()) webView.reload();
        });
        toolbar.addView(refreshButton);

        Button settingsButton = toolbarButton("服务器");
        settingsButton.setContentDescription("设置网页版服务地址");
        settingsButton.setOnClickListener(view -> showServerDialog(false));
        toolbar.addView(settingsButton);

        FrameLayout content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(247, 243, 236));
        content.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3));
        progressParams.gravity = Gravity.TOP;
        content.addView(progressBar, progressParams);

        configureWebView();
        setContentView(root);
    }

    private Button toolbarButton(String label) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextSize(12);
        button.setTextColor(Color.rgb(74, 55, 143));
        button.setAllCaps(false);
        button.setBackgroundColor(Color.TRANSPARENT);
        button.setMinWidth(0);
        button.setMinimumWidth(0);
        button.setPadding(dp(10), 0, dp(10), 0);
        return button;
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setUserAgentString(settings.getUserAgentString() + " LingjingAndroid/0.2.0");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, false);

        webView.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int progress) {
                progressBar.setProgress(progress);
                progressBar.setVisibility(progress < 100 ? View.VISIBLE : View.GONE);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                Uri server = Uri.parse(activeServerUrl);
                if (target.getHost() != null && target.getHost().equalsIgnoreCase(server.getHost())) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, target));
                } catch (Exception ignored) {
                    Toast.makeText(MainActivity.this, "无法打开这个链接", Toast.LENGTH_SHORT).show();
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                connectionLabel.setText(serverLabel(activeServerUrl));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    connectionLabel.setText("连接失败 · 点“服务器”检查地址");
                }
            }

        });
    }

    private void showServerDialog(boolean required) {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(22), dp(8), dp(22), 0);

        TextView explanation = new TextView(this);
        explanation.setText("填写网页版正在使用的服务地址。App 会直接加载同一客户前端，因此管理后台发布、编辑或下架角色后，刷新 App 就会同步。\n\n本地试用时，手机与电脑需在同一网络，并填写电脑的局域网地址，例如 http://192.168.1.20:3000。");
        explanation.setTextColor(Color.rgb(70, 64, 75));
        explanation.setTextSize(14);
        explanation.setLineSpacing(0, 1.15f);
        panel.addView(explanation);

        EditText input = new EditText(this);
        input.setHint("https://你的服务域名");
        input.setSingleLine(true);
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        input.setText(activeServerUrl.isEmpty()
                ? preferences.getString(SERVER_URL, BuildConfig.DEFAULT_SERVER_URL)
                : activeServerUrl);
        panel.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(required ? "连接灵境服务" : "网页版服务地址")
                .setView(panel)
                .setPositiveButton("连接", null)
                .setNegativeButton(required ? "退出" : "取消", (target, which) -> {
                    if (required) finish();
                })
                .create();
        dialog.setCanceledOnTouchOutside(!required);
        dialog.setCancelable(!required);
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(view -> {
                    String candidate = normalizeUrl(input.getText().toString());
                    if (!isValidServerUrl(candidate)) {
                        input.setError("请输入以 http:// 或 https:// 开头的有效地址");
                        return;
                    }
                    preferences.edit().putString(SERVER_URL, candidate).apply();
                    connectTo(candidate);
                    dialog.dismiss();
                }));
        dialog.show();
    }

    private void connectTo(String serverUrl) {
        activeServerUrl = normalizeUrl(serverUrl);
        connectionLabel.setText("正在连接 · " + serverLabel(activeServerUrl));
        webView.loadUrl(activeServerUrl + "/");
    }

    private static String normalizeUrl(String value) {
        if (value == null) return "";
        String normalized = value.trim();
        while (normalized.endsWith("/")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        return normalized;
    }

    private static boolean isValidServerUrl(String value) {
        if (value.isEmpty()) return false;
        Uri uri = Uri.parse(value);
        String scheme = uri.getScheme();
        return uri.getHost() != null
                && scheme != null
                && (scheme.toLowerCase(Locale.ROOT).equals("http")
                || scheme.toLowerCase(Locale.ROOT).equals("https"));
    }

    private static String serverLabel(String url) {
        Uri uri = Uri.parse(url);
        return uri.getHost() == null ? "未连接" : uri.getHost()
                + (uri.getPort() > 0 ? ":" + uri.getPort() : "");
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
