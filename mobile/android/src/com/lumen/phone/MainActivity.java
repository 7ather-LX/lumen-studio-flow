package com.lumen.phone;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.app.WallpaperManager;
import android.util.Log;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Lumen Phone companion. A deliberately read-only WebView shell:
 * the desktop serves the UI and originals; this Activity only adds QR pairing,
 * MediaStore saving and wallpaper setting. No generation code is shipped on mobile.
 */
public class MainActivity extends Activity {
  private static final int REQ_SCAN = 101, REQ_CAMERA = 102;
  private static final String LOCAL_HOME = "file:///android_asset/www/index.html";
  private WebView web;
  private final Handler ui = new Handler(Looper.getMainLooper());
  private String pendingScan = "";
  private SharedPreferences prefs;
  private long lastMainError = 0;

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    prefs = getSharedPreferences("lumen_pair", MODE_PRIVATE);
    Window window = getWindow();
    window.setStatusBarColor(Color.rgb(7, 16, 12));
    window.setNavigationBarColor(Color.rgb(7, 16, 12));
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(Color.rgb(7, 16, 12));
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(7, 16, 12));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(true); s.setAllowContentAccess(false);
    s.setMediaPlaybackRequiresUserGesture(false); s.setSupportZoom(false); s.setBuiltInZoomControls(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setCacheMode(WebSettings.LOAD_DEFAULT);
    s.setUserAgentString(s.getUserAgentString() + " LumenPhone/0.1.0");
    web.addJavascriptInterface(new Bridge(), "LumenNative");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        String u = request.getUrl().toString();
        if (u.startsWith("http://") || u.startsWith("https://") || u.startsWith("file:///android_asset/")) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); } catch (Exception ignored) {}
        return true;
      }
      @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame() && request.getUrl().toString().startsWith("http")) showLocalError();
      }
      @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
        if (request.isForMainFrame() && response.getStatusCode() >= 400) showLocalError();
      }
    });
    web.setWebChromeClient(new android.webkit.WebChromeClient());
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    setContentView(root);
    if (saved != null) { web.restoreState(saved); if (web.getUrl() == null) routeInitial(); } else if (!consumePairIntent(getIntent())) routeInitial();
  }
  @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); setIntent(intent); if (intent != null && !consumePairIntent(intent)) routeInitial(); }
  private boolean consumePairIntent(Intent intent) { if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) { consumePairText(intent.getData().toString(), ""); return true; } return false; }
  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); if (web != null) web.saveState(out); }
  private void routeInitial() { String url = prefs.getString("url", ""), token = prefs.getString("token", ""); if (url.startsWith("http") && !token.isEmpty()) loadRemote(url, token); else web.loadUrl(LOCAL_HOME); }
  private void loadRemote(String base, String token) {
    lastMainError = 0;
    web.loadUrl(base.replaceAll("#.*$", "") + "/#t=" + Uri.encode(token));
  }
  private void showLocalError() {
    long now = System.currentTimeMillis(); if (now - lastMainError < 1600) return; lastMainError = now;
    web.loadUrl(LOCAL_HOME + "#error=network");
  }
  private boolean allowedDesktopUrl(String raw) {
    try {
      Uri u = Uri.parse(raw); if (!"http".equals(u.getScheme()) && !"https".equals(u.getScheme())) return false;
      String base = prefs.getString("url", ""), lan = prefs.getString("lan", "");
      return (!base.isEmpty() && raw.startsWith(base)) || (!lan.isEmpty() && raw.startsWith(lan));
    } catch (Exception e) { return false; }
  }
  private void nativeResult(String id, boolean ok, String message) {
    try {
      JSONObject obj = new JSONObject(); obj.put("ok", ok); obj.put("message", message == null ? "" : message);
      final String js = "window.__lumenNativeResult(" + JSONObject.quote(id) + "," + JSONObject.quote(obj.toString()) + ")";
      ui.post(new Runnable() { public void run() { if (web != null) web.evaluateJavascript(js, null); } });
    } catch (Exception e) { Log.e("LumenPhone", "nativeResult", e); }
  }
  private void toast(String text) { ui.post(new Runnable() { public void run() { Toast.makeText(MainActivity.this, text, Toast.LENGTH_SHORT).show(); } }); }
  private InputStream openStream(String raw) throws Exception {
    if (!allowedDesktopUrl(raw)) throw new SecurityException("不允许访问非已配对电脑地址");
    HttpURLConnection c = (HttpURLConnection) new URL(raw).openConnection(); c.setInstanceFollowRedirects(false); c.setConnectTimeout(18000); c.setReadTimeout(90000); c.setRequestProperty("Accept", "image/*,*/*;q=0.8");
    int status = c.getResponseCode(); if (status != 200) { c.disconnect(); throw new IllegalStateException("电脑返回 HTTP " + status); } return c.getInputStream();
  }
  private static String safeName(String name, String fallbackExt) {
    String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_"); if (n.isEmpty()) n = "lumen-" + System.currentTimeMillis() + fallbackExt;
    if (!n.matches("(?i).+\\.(png|jpe?g|webp)")) n += fallbackExt; return n;
  }
  private String saveToGalleryBlocking(String rawUrl, String name) throws Exception {
    String clean = safeName(name, ".png"); String lower = clean.toLowerCase(), mime = lower.endsWith(".webp") ? "image/webp" : (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) ? "image/jpeg" : "image/png";
    ContentResolver resolver = getContentResolver(); ContentValues values = new ContentValues();
    values.put(MediaStore.Images.Media.DISPLAY_NAME, clean); values.put(MediaStore.Images.Media.MIME_TYPE, mime);
    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Lumen"); values.put(MediaStore.Images.Media.IS_PENDING, 1);
    Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values); if (uri == null) throw new IllegalStateException("系统相册无法创建条目");
    InputStream in = null; OutputStream out = null;
    try {
      in = openStream(rawUrl); out = resolver.openOutputStream(uri); if (out == null) throw new IllegalStateException("无法写入系统相册");
      byte[] buffer = new byte[131072]; int n; long total = 0; while ((n = in.read(buffer)) > 0) { out.write(buffer, 0, n); total += n; }
      out.flush(); values.clear(); values.put(MediaStore.Images.Media.IS_PENDING, 0); resolver.update(uri, values, null, null);
      return "原始大图已保存到系统相册 · Pictures/Lumen · " + clean + "（" + (total / 1024) + " KB）";
    } catch (Exception e) { try { resolver.delete(uri, null, null); } catch (Exception ignored) {} throw e; }
    finally { try { if (in != null) in.close(); } catch (Exception ignored) {} try { if (out != null) out.close(); } catch (Exception ignored) {} }
  }
  private String setWallpaperBlocking(String rawUrl, String name, String target) throws Exception {
    String clean = safeName(name, ".png"); File temp = new File(getCacheDir(), "wallpaper-" + UUID.randomUUID() + clean.substring(clean.lastIndexOf('.')));
    InputStream in = null; FileOutputStream out = null;
    try { in = openStream(rawUrl); out = new FileOutputStream(temp); byte[] b = new byte[131072]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n); }
    finally { try { if (in != null) in.close(); } catch (Exception ignored) {} try { if (out != null) out.close(); } catch (Exception ignored) {} }
    BitmapFactory.Options bounds = new BitmapFactory.Options(); bounds.inJustDecodeBounds = true; BitmapFactory.decodeFile(temp.getAbsolutePath(), bounds);
    BitmapFactory.Options opts = new BitmapFactory.Options(); opts.inSampleSize = 1; int longest = Math.max(bounds.outWidth, bounds.outHeight);
    while (longest > 0 && longest / opts.inSampleSize > 4608) opts.inSampleSize *= 2;
    Bitmap bitmap = BitmapFactory.decodeFile(temp.getAbsolutePath(), opts);
    if (bitmap == null) { temp.delete(); throw new IllegalStateException("壁纸图片解码失败"); }
    try {
      int flags = "system".equals(target) ? WallpaperManager.FLAG_SYSTEM : "lock".equals(target) ? WallpaperManager.FLAG_LOCK : (WallpaperManager.FLAG_SYSTEM | WallpaperManager.FLAG_LOCK);
      WallpaperManager wm = WallpaperManager.getInstance(this); wm.setBitmap(bitmap, null, true, flags);
      String label = "system".equals(target) ? "主屏幕" : "lock".equals(target) ? "锁屏" : "主屏幕和锁屏"; return "已把原始大图设为" + label + "壁纸（" + bitmap.getWidth() + " × " + bitmap.getHeight() + "）。";
    } finally { try { bitmap.recycle(); } catch (Exception ignored) {} try { temp.delete(); } catch (Exception ignored) {} }
  }
  private void runAsync(String id, String action) {
    new Thread(new Runnable() { public void run() {
      try {
        if (action.startsWith("save:")) { String[] p = action.substring(5).split("\\n", 2); nativeResult(id, true, saveToGalleryBlocking(p[0], p[1])); }
        else if (action.startsWith("wall:")) { String[] p = action.substring(5).split("\\n", 3); nativeResult(id, true, setWallpaperBlocking(p[0], p[1], p[2])); }
      } catch (Throwable e) { nativeResult(id, false, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()); }
    } }).start();
  }
  private final class Bridge {
    @JavascriptInterface public void saveToGallery(String reqId, String url, String name) { runAsync(reqId, "save:" + url + "\n" + name); }
    @JavascriptInterface public void setWallpaper(String reqId, String url, String name, String target) { runAsync(reqId, "wall:" + url + "\n" + name + "\n" + target); }
    @JavascriptInterface public String getLanUrl() { return prefs.getString("lan", ""); }
    @JavascriptInterface public void switchToLan() { ui.post(new Runnable() { public void run() { String lan = prefs.getString("lan", ""), token = prefs.getString("token", ""); if (lan.startsWith("http") && !token.isEmpty()) loadRemote(lan, token); else toast("没有可用的局域网地址，请重新扫码"); } }); }
    @JavascriptInterface public void disconnect() { ui.post(new Runnable() { public void run() { prefs.edit().clear().apply(); web.clearHistory(); web.loadUrl(LOCAL_HOME); } }); }
    @JavascriptInterface public void scanQr(String reqId) { ui.post(new Runnable() { public void run() { pendingScan = reqId; if (checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startScanner(); else requestPermissions(new String[]{android.Manifest.permission.CAMERA}, REQ_CAMERA); } }); }
    @JavascriptInterface public void pasteLink(String reqId) { ui.post(new Runnable() { public void run() { try { android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); CharSequence text = cm.getPrimaryClip() != null && cm.getPrimaryClip().getItemCount() > 0 ? cm.getPrimaryClip().getItemAt(0).coerceToText(MainActivity.this) : ""; nativeResult(reqId, text != null && !text.toString().trim().isEmpty(), text == null ? "" : text.toString().trim()); } catch (Exception e) { nativeResult(reqId, false, "无法读取剪贴板：" + e.getMessage()); } } }); }
  }
  private void startScanner() { try { startActivityForResult(new Intent(this, ScanActivity.class), REQ_SCAN); } catch (Exception e) { if (!pendingScan.isEmpty()) nativeResult(pendingScan, false, "无法打开相机：" + e.getMessage()); pendingScan = ""; } }
  @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    if (requestCode == REQ_CAMERA) { if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) startScanner(); else if (!pendingScan.isEmpty()) { nativeResult(pendingScan, false, "相机权限被拒绝。请到系统设置→应用→Lumen 手机伴侣→权限，允许相机后再扫码；也可改用粘贴链接。"); pendingScan = ""; } }
  }
  @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    super.onActivityResult(requestCode, resultCode, data); if (requestCode != REQ_SCAN) return;
    String req = pendingScan; pendingScan = ""; if (resultCode != RESULT_OK || data == null) { if (!req.isEmpty()) nativeResult(req, false, "已取消扫码。也可以把电脑上的配对链接复制到手机后，用“粘贴链接”。"); return; }
    String raw = data.getStringExtra("qr"); if (raw == null) raw = "";
    consumePairText(raw, req);
  }
  private void consumePairText(String raw, String req) {
    try {
      Uri uri = Uri.parse(String.valueOf(raw).trim()); if (!"lumenphone".equalsIgnoreCase(uri.getScheme())) throw new IllegalArgumentException("这不是 Lumen 电脑的配对二维码");
      String u = uri.getQueryParameter("u"), t = uri.getQueryParameter("t"), lan = uri.getQueryParameter("lan");
      if (u == null || t == null) throw new IllegalArgumentException("配对链接缺少服务器或令牌");
      Uri pu = Uri.parse(u); if (!"http".equalsIgnoreCase(pu.getScheme()) && !"https".equalsIgnoreCase(pu.getScheme())) throw new IllegalArgumentException("不支持的连接地址");
      prefs.edit().putString("url", u).putString("token", t).putString("lan", lan == null ? "" : lan).apply();
      if (!req.isEmpty()) nativeResult(req, true, "配对成功，正在连接 " + pu.getHost());
      loadRemote(u, t);
    } catch (Exception e) { if (!req.isEmpty()) nativeResult(req, false, "配对失败：" + e.getMessage()); }
  }
  @Override public void onBackPressed() {
    if (web == null) { super.onBackPressed(); return; }
    web.evaluateJavascript("(window.__lumenBack && window.__lumenBack()) || false", value -> { if (!"true".equals(value)) finish(); });
  }
}
