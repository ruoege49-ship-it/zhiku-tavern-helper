package com.iflove.zhiku;

import android.Manifest;
import android.content.*;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.io.*;
import java.util.UUID;

@CapacitorPlugin(name="ZhikuAlbum", permissions={
    @Permission(alias="legacy", strings={Manifest.permission.WRITE_EXTERNAL_STORAGE})
})
public class ZhikuAlbum extends Plugin {
    @PluginMethod public void savePhoto(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29 && getPermissionState("legacy") != PermissionState.GRANTED) {
            requestPermissionForAlias("legacy", call, "permissionResult");
            return;
        }
        try {
            String src = call.getString("path", "");
            byte[] data = Base64.decode(src.substring(src.indexOf(',') + 1), Base64.DEFAULT);
            BitmapFactory.Options info = new BitmapFactory.Options();
            info.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, info);
            if (info.outWidth <= 0 || info.outHeight <= 0) throw new IOException("Invalid image");
            String ext = android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(info.outMimeType);
            if (ext == null) throw new IOException("Invalid format");
            String prefix = call.getString("fileName", "智库").replaceAll("[^一-龥a-zA-Z0-9_-]", "_");
            String name = prefix.substring(0, Math.min(40, prefix.length())) + "_" + UUID.randomUUID() + "." + ext;
            Uri uri = publish(data, name, info.outMimeType);
            JSObject out = new JSObject();
            out.put("uri", uri.toString());
            out.put("bytes", data.length);
            out.put("name", name);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("图片未存入相册，请检查可用空间后重试", e);
        }
    }

    @PermissionCallback private void permissionResult(PluginCall call) {
        if (getPermissionState("legacy") == PermissionState.GRANTED) savePhoto(call);
        else call.reject("请允许智库写入存储后重试");
    }

    private Uri publish(byte[] data, String name, String mime) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        v.put(MediaStore.Images.Media.MIME_TYPE, mime);
        v.put(MediaStore.Images.Media.DATE_TAKEN, System.currentTimeMillis());
        if (Build.VERSION.SDK_INT >= 29) {
            v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/智库/");
            v.put(MediaStore.Images.Media.IS_PENDING, 1);
        } else {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "智库");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Pictures unavailable");
            v.put(MediaStore.Images.Media.DATA, new File(dir, name).getAbsolutePath());
        }
        Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        if (uri == null) throw new IOException("MediaStore insert failed");
        boolean ok = false;
        try {
            try (OutputStream out = resolver.openOutputStream(uri, "w")) {
                if (out == null) throw new IOException("Cannot write");
                out.write(data);
            }
            try (InputStream in = resolver.openInputStream(uri)) {
                if (in == null) throw new IOException("Cannot verify");
                byte[] buf = new byte[32768];
                int at = 0, n;
                while ((n = in.read(buf)) != -1) {
                    for (int i = 0; i < n; i++)
                        if (at >= data.length || data[at++] != buf[i]) throw new IOException("Invalid data");
                }
                if (at != data.length) throw new IOException("Incomplete image");
            }
            if (Build.VERSION.SDK_INT >= 29) {
                v.clear();
                v.put(MediaStore.Images.Media.IS_PENDING, 0);
                if (resolver.update(uri, v, null, null) != 1) throw new IOException("Publish failed");
            }
            ok = true;
            return uri;
        } finally {
            if (!ok) resolver.delete(uri, null, null);
        }
    }
}
