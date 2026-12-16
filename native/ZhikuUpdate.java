package com.iflove.zhiku;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.*;

@CapacitorPlugin(name="ZhikuUpdate")
public class ZhikuUpdate extends Plugin {
    private static final String REPO="ruoege49-ship-it/zhiku-tavern-helper";
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private String link,version,digest;
    private long size;

    private HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);
        c.setRequestProperty("User-Agent","Zhiku-Android");
        if(c.getResponseCode()!=200)throw new IOException("HTTP "+c.getResponseCode());
        return c;
    }
    private int compare(String a,String b){
        String[] x=a.split("\\."),y=b.split("\\.");
        for(int i=0;i<3;i++){
            int d=Integer.compare(Integer.parseInt(x[i]),Integer.parseInt(y[i]));
            if(d!=0)return d;
        }
        return 0;
    }
    @PluginMethod public void openDownload(PluginCall call){
        getActivity().runOnUiThread(()->{
            try{
                Uri uri=Uri.parse("https://github.com/"+REPO+"/releases/latest/download/zhiku-app.apk");
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW,uri));
                call.resolve();
            }catch(Exception e){call.reject("无法打开浏览器",e);}
        });
    }
    @PluginMethod public void check(PluginCall call){
        worker.execute(()->{
            try{
                String latest=getContext().getPackageManager().getPackageInfo(getContext().getPackageName(),0).versionName;
                link=null;
                HttpURLConnection c=open("https://api.github.com/repos/"+REPO+"/releases?per_page=100");
                StringBuilder json=new StringBuilder();
                try(BufferedReader reader=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){
                    String line;while((line=reader.readLine())!=null)json.append(line);
                }finally{c.disconnect();}
                JSONArray releases=new JSONArray(json.toString());
                boolean found=false;
                for(int i=0;i<releases.length();i++){
                    JSONObject rel=releases.getJSONObject(i);
                    String tag=rel.optString("tag_name");
                    if(rel.optBoolean("draft")||rel.optBoolean("prerelease")||!tag.matches("app-v[0-9]+\\.[0-9]+\\.[0-9]+"))continue;
                    String v=tag.substring(5);
                    JSONArray assets=rel.getJSONArray("assets");
                    for(int k=0;k<assets.length();k++){
                        JSONObject a=assets.getJSONObject(k);
                        String expected="https://github.com/"+REPO+"/releases/download/"+tag+"/zhiku-app-"+v+".apk";
                        if(!expected.equals(a.optString("browser_download_url")))continue;
                        found=true;
                        if(compare(v,latest)<=0)continue;
                        latest=version=v;link=expected;size=a.getLong("size");digest=a.optString("digest");
                    }
                }
                if(!found){call.reject("未找到公开的安卓安装包");return;}
                JSObject out=new JSObject();
                if(link!=null){out.put("version",version);out.put("size",size);}
                call.resolve(out);
            }catch(Exception e){call.reject("无法检查更新，请检查 GitHub 连接后重试",e);}
        });
    }
    private boolean valid(File apk) throws Exception {
        if(apk.length()!=size)return false;
        if(digest.startsWith("sha256:")){
            MessageDigest sha=MessageDigest.getInstance("SHA-256");
            try(InputStream in=new FileInputStream(apk)){
                byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)sha.update(b,0,n);
            }
            StringBuilder hex=new StringBuilder("sha256:");
            for(byte b:sha.digest())hex.append(String.format("%02x",b&255));
            if(!digest.equals(hex.toString()))return false;
        }
        PackageManager pm=getContext().getPackageManager();
        PackageInfo self=pm.getPackageInfo(getContext().getPackageName(),PackageManager.GET_SIGNATURES);
        PackageInfo next=pm.getPackageArchiveInfo(apk.getAbsolutePath(),PackageManager.GET_SIGNATURES);
        return next!=null&&self.packageName.equals(next.packageName)&&next.versionCode>self.versionCode
            &&version.equals(next.versionName)&&self.signatures!=null&&Arrays.equals(self.signatures,next.signatures);
    }
    @PluginMethod public void install(PluginCall call){
        worker.execute(()->{
            try{
                if(link==null||!version.equals(call.getString("version"))){call.reject("请重新检查更新");return;}
                File apk=new File(getContext().getCacheDir(),"zhiku-update.apk");
                if(!apk.isFile()||!valid(apk)){
                    HttpURLConnection c=open(link);
                    try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(apk)){
                        int n,prev=-1;long count=0;byte[] buf=new byte[65536];
                        while((n=in.read(buf))!=-1){
                            count+=n;if(count>size)throw new IOException("Size");
                            out.write(buf,0,n);
                            int percent=(int)(count*100/size);
                            if(percent!=prev){prev=percent;JSObject data=new JSObject();data.put("percent",percent);notifyListeners("progress",data);}
                        }
                    }finally{c.disconnect();}
                }
                if(!valid(apk)){apk.delete();call.reject("安装包校验失败，请重新下载");return;}
                boolean permission=!getContext().getPackageManager().canRequestPackageInstalls();
                Intent intent=permission?new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getContext().getPackageName())):
                    new Intent(Intent.ACTION_VIEW).setDataAndType(FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",apk),"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().runOnUiThread(()->{
                    try{getActivity().startActivity(intent);JSObject result=new JSObject();result.put("permission",permission);call.resolve(result);}
                    catch(Exception e){call.reject("无法打开系统安装界面",e);}
                });
            }catch(Exception e){call.reject("下载或安装失败，请重试",e);}
        });
    }
}