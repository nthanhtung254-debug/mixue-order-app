
package vn.mixue.order;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.*;
import java.io.*;
import java.net.*;
import java.util.*;
import org.json.*;

final class AppUpdater {
    final MainActivity a;
    volatile boolean busy;
    File apk;

    static final String BASE =
        "https://github.com/nthanhtung254-debug/mixue-order-app/releases/download/";

    AppUpdater(MainActivity a) {
        this.a = a;
        apk = new File(a.getCacheDir(), "update.apk");
    }

    void ui(Runnable r) {
        a.runOnUiThread(() -> {
            if (!a.isFinishing() && !a.isDestroyed()) {
                r.run();
            }
        });
    }

    void msg(String s) {
        new AlertDialog.Builder(a)
            .setMessage(s)
            .setPositiveButton("OK", null)
            .show();
    }

    HttpURLConnection connect(String url) throws Exception {
        HttpURLConnection c =
            (HttpURLConnection) new URL(url).openConnection();

        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        c.setRequestProperty("User-Agent", "MIXUE-POS-ORDER");

        int status = c.getResponseCode();

        if (status != 200) {
            c.disconnect();
            throw new IOException("HTTP " + status);
        }

        return c;
    }

    int code(String tag) {
        if (!tag.matches("v[0-9]+\\.[0-9]")) {
            throw new IllegalArgumentException("Tag version");
        }

        return Integer.parseInt(
            tag.substring(1).replace(".", "")
        );
    }

    void check(boolean manual) {
        if (busy) return;
        busy = true;

        new Thread(() -> {
            try {
                HttpURLConnection c = connect(
                    "https://api.github.com/repos/nthanhtung254-debug/mixue-order-app/releases/latest"
                );

                JSONObject o;

                try (
                    InputStream in = c.getInputStream();
                    ByteArrayOutputStream b = new ByteArrayOutputStream()
                ) {
                    byte[] buf = new byte[4096];
                    int n;

                    while ((n = in.read(buf)) != -1) {
                        b.write(buf, 0, n);

                        if (b.size() > 1000000) {
                            throw new IOException("Response too large");
                        }
                    }

                    o = new JSONObject(b.toString("UTF-8"));

                } finally {
                    c.disconnect();
                }

                String tag = o.getString("tag_name");
                int v = code(tag);

                int current = a.getPackageManager()
                    .getPackageInfo(a.getPackageName(), 0)
                    .versionCode;

                boolean found = false;

                JSONArray assets = o.getJSONArray("assets");

                for (int i = 0; i < assets.length(); i++) {
                    if ("MIXUE-POS-ORDER.apk".equals(
                        assets.getJSONObject(i).getString("name")
                    )) {
                        found = true;
                        break;
                    }
                }

                final boolean hasApk = found;
                final boolean available = hasApk && v > current;

                ui(() -> {
                    busy = false;

                    if (available) {
                        new AlertDialog.Builder(a)
                            .setTitle("Có bản cập nhật " + tag)
                            .setMessage(
                                o.optString("body", "") +
                                "\n\nChỉ cập nhật khi đã hoàn tất đơn hàng và đồng bộ dữ liệu."
                            )
                            .setNegativeButton("Để sau", null)
                            .setPositiveButton(
                                "Cập nhật ngay",
                                (d, w) -> download(tag, v)
                            )
                            .show();

                    } else if (manual) {
                        msg(
                            "Phiên bản đang cài: " + current +
                            "; GitHub: " + tag +
                            (hasApk
                                ? ". Không có bản mới hơn."
                                : ". Release thiếu MIXUE-POS-ORDER.apk.")
                        );
                    }
                });

            } catch (Exception e) {
                ui(() -> {
                    busy = false;

                    if (manual) {
                        msg(
                            "Không kiểm tra được cập nhật: " +
                            e.getMessage()
                        );
                    }
                });
            }
        }).start();
    }

    void download(String tag, int version) {
        if (busy) return;
        busy = true;

        ProgressDialog p = new ProgressDialog(a);

        p.setTitle("Đang tải bản cập nhật");
        p.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
        p.setMax(100);
        p.setCancelable(false);
        p.show();

        new Thread(() -> {
            try {
                HttpURLConnection c = connect(
                    BASE + tag + "/MIXUE-POS-ORDER.apk"
                );

                long size = c.getContentLengthLong();
                long total = 0;

                try (
                    InputStream in = c.getInputStream();
                    FileOutputStream out = new FileOutputStream(apk)
                ) {
                    byte[] buf = new byte[16384];
                    int n;

                    while ((n = in.read(buf)) != -1) {
                        total += n;

                        if (total > 100L * 1024 * 1024) {
                            throw new IOException("APK too large");
                        }

                        out.write(buf, 0, n);

                        if (size > 0) {
                            int percent = (int) (100 * total / size);
                            ui(() -> p.setProgress(percent));
                        }
                    }

                } finally {
                    c.disconnect();
                }

                PackageManager pm = a.getPackageManager();

                PackageInfo old = pm.getPackageInfo(
                    a.getPackageName(),
                    PackageManager.GET_SIGNATURES
                );

                PackageInfo next = pm.getPackageArchiveInfo(
                    apk.getAbsolutePath(),
                    PackageManager.GET_SIGNATURES
                );

                if (
                    next == null ||
                    !a.getPackageName().equals(next.packageName) ||
                    next.versionCode != version ||
                    next.versionCode <= old.versionCode ||
                    old.signatures == null ||
                    next.signatures == null ||
                    !new HashSet<>(Arrays.asList(old.signatures))
                        .equals(
                            new HashSet<>(Arrays.asList(next.signatures))
                        )
                ) {
                    throw new IOException(
                        "APK version or signature mismatch"
                    );
                }

                ui(() -> {
                    busy = false;
                    p.dismiss();
                    install();
                });

            } catch (Exception e) {
                apk.delete();

                ui(() -> {
                    busy = false;
                    p.dismiss();
                    msg("Không thể cập nhật: " + e.getMessage());
                });
            }
        }).start();
    }

    void install() {
        if (!apk.isFile()) return;

        try {
            if (
                Build.VERSION.SDK_INT >= 26 &&
                !a.getPackageManager().canRequestPackageInstalls()
            ) {
                new AlertDialog.Builder(a)
                    .setMessage(
                        "Cho phép MIXUE POS ORDER cài ứng dụng từ nguồn này, sau đó quay lại."
                    )
                    .setNegativeButton("Để sau", null)
                    .setPositiveButton("Cài đặt", (d, w) ->
                        a.startActivityForResult(
                            new Intent(
                                android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + a.getPackageName())
                            ),
                            84
                        )
                    )
                    .show();

                return;
            }

            Intent i = new Intent(Intent.ACTION_VIEW);

            i.setDataAndType(
                Uri.parse("content://vn.mixue.order.updates/update.apk"),
                "application/vnd.android.package-archive"
            );

            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            a.startActivity(i);

        } catch (Exception e) {
            msg("Không mở được trình cài đặt.");
        }
    }
}
