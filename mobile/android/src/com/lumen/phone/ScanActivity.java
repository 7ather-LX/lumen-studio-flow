package com.lumen.phone;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.hardware.Camera;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.TextView;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.common.HybridBinarizer;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/** Lightweight QR scanner for pairing. Uses Camera1 + ZXing core only (no Play Services / AndroidX). */
public class ScanActivity extends Activity implements SurfaceHolder.Callback, Camera.PreviewCallback {
  private SurfaceView surface;
  private Camera camera;
  private volatile boolean decoding = false, finished = false;
  private long lastDecode = 0;
  private final MultiFormatReader reader = new MultiFormatReader();
  private final Handler ui = new Handler(Looper.getMainLooper());
  private int previewW = 1280, previewH = 720;
  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
    FrameLayout root = new FrameLayout(this); root.setBackgroundColor(Color.BLACK);
    surface = new SurfaceView(this); root.addView(surface, new FrameLayout.LayoutParams(-1, -1));
    TextView hint = new TextView(this); hint.setText("将电脑上的 Lumen 配对二维码放入框内\n自动识别 · 无需对准按钮"); hint.setTextColor(Color.rgb(230, 247, 214)); hint.setTextSize(15); hint.setGravity(Gravity.CENTER); hint.setBackgroundColor(Color.argb(170, 5, 15, 10)); hint.setPadding(22, 16, 22, 16);
    FrameLayout.LayoutParams hp = new FrameLayout.LayoutParams(-1, -2); hp.gravity = Gravity.TOP; hp.topMargin = 62; root.addView(hint, hp);
    View frame = new View(this); frame.setBackgroundColor(Color.TRANSPARENT); root.addView(frame, new FrameLayout.LayoutParams(-1, -1));
    Button cancel = new Button(this); cancel.setText("取消扫码"); cancel.setTextColor(Color.WHITE); cancel.setTextSize(14); cancel.setBackgroundColor(Color.argb(190, 25, 50, 36));
    FrameLayout.LayoutParams cp = new FrameLayout.LayoutParams(-2, -2); cp.gravity = Gravity.TOP | Gravity.END; cp.topMargin = 20; cp.rightMargin = 18; root.addView(cancel, cp);
    cancel.setOnClickListener(v -> { setResult(RESULT_CANCELED); finish(); });
    setContentView(root); surface.getHolder().addCallback(this);
  }
  @Override protected void onResume() { super.onResume(); if (surface != null && surface.getHolder().getSurface() != null) openCamera(); }
  private void openCamera() {
    if (camera != null) return;
    try {
      camera = Camera.open(Camera.CameraInfo.CAMERA_FACING_BACK);
      Camera.Parameters p = camera.getParameters(); List<Camera.Size> sizes = p.getSupportedPreviewSizes(); Camera.Size best = null;
      for (Camera.Size z : sizes) { int area = z.width * z.height; if (best == null || (Math.abs(z.width * 9 - z.height * 16) < Math.abs(best.width * 9 - best.height * 16) && area <= 1920 * 1080 && area > best.width * best.height) || (best.width * best.height > 1920 * 1080 && area < best.width * best.height && area >= 1280 * 720)) best = z; }
      if (best != null) { previewW = best.width; previewH = best.height; p.setPreviewSize(previewW, previewH); }
      List<String> focus = p.getSupportedFocusModes(); if (focus != null) { if (focus.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE); else if (focus.contains(Camera.Parameters.FOCUS_MODE_AUTO)) p.setFocusMode(Camera.Parameters.FOCUS_MODE_AUTO); }
      try { Camera.CameraInfo info = new Camera.CameraInfo(); Camera.getCameraInfo(Camera.CameraInfo.CAMERA_FACING_BACK, info); p.setRotation(info.orientation); } catch (Exception ignored) {}
      camera.setParameters(p); camera.setDisplayOrientation(90); camera.setPreviewDisplay(surface.getHolder()); camera.setPreviewCallback(this); camera.startPreview();
    } catch (Exception e) { camera = null; setResult(RESULT_CANCELED); finish(); }
  }
  private void releaseCamera() { if (camera != null) { try { camera.setPreviewCallback(null); camera.stopPreview(); camera.release(); } catch (Exception ignored) {} camera = null; } }
  @Override protected void onPause() { decoding = false; releaseCamera(); super.onPause(); }
  @Override protected void onDestroy() { finished = true; releaseCamera(); super.onDestroy(); }
  @Override public void surfaceCreated(SurfaceHolder holder) { openCamera(); }
  @Override public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) { if (camera != null) { try { camera.stopPreview(); camera.setPreviewDisplay(holder); camera.startPreview(); } catch (Exception ignored) {} } }
  @Override public void surfaceDestroyed(SurfaceHolder holder) { releaseCamera(); }
  @Override public void onPreviewFrame(byte[] data, Camera cam) {
    long now = System.currentTimeMillis(); if (decoding || finished || data == null || now - lastDecode < 140) return; lastDecode = now; decoding = true;
    try {
      Camera.Size size = cam.getParameters().getPreviewSize(); PlanarYUVLuminanceSource source = new PlanarYUVLuminanceSource(data, size.width, size.height, 0, 0, size.width, size.height, false);
      Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class); hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE); reader.setHints(hints);
      String text = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source))).getText(); finished = true; runOnUiThread(() -> { setResult(RESULT_OK, new Intent().putExtra("qr", text)); finish(); });
    } catch (Throwable ignored) { try { reader.reset(); } catch (Exception noop) {} } finally { decoding = false; }
  }
}
