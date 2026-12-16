package com.iflove.zhiku;

import android.app.*;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.*;

public final class GenerationService extends Service {
    static final String CHANNEL="zhiku_generation";
    private static final int ID=481;
    private PowerManager.WakeLock lock;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable expire=()->{ZhikuBackground.emit("timeout");stopSelf();};

    @Override public void onCreate(){
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL,"生图进度",NotificationManager.IMPORTANCE_LOW));
        lock=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"zhiku:generating");
        lock.setReferenceCounted(false);
    }
    private PendingIntent control(String action,int code){
        return PendingIntent.getService(this,code,new Intent(this,GenerationService.class).setAction(action),
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(intent==null){stopSelf();return START_NOT_STICKY;}
        String action=intent.getAction();
        if("stop".equals(action)||"pause".equals(action)){
            ZhikuBackground.emit(action);
            if(!lock.isHeld())stopSelf();
            return START_NOT_STICKY;
        }
        int total=intent.getIntExtra("total",0),done=intent.getIntExtra("done",0);
        Intent open=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification.Builder n=new Notification.Builder(this,CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(total>0?"智库  批量生成":"智库  正在生成")
            .setContentText(total>0?"已处理 "+done+" / "+total+" 张":"生成后自动保存到历史")
            .setOnlyAlertOnce(true).setOngoing(true).setCategory(Notification.CATEGORY_PROGRESS)
            .setProgress(total,done,total==0)
            .setContentIntent(PendingIntent.getActivity(this,0,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
        if(total>0){
            n.addAction(new Notification.Action.Builder(null,"暂停",control("pause",1)).build());
            n.addAction(new Notification.Action.Builder(null,"停止",control("stop",2)).build());
        }
        if(Build.VERSION.SDK_INT>=31)n.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        if(Build.VERSION.SDK_INT>=29)startForeground(ID,n.build(),ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(ID,n.build());
        // Renew only while jobs are making progress.
        int timeout=15*60*1000;
        lock.acquire(timeout);
        handler.removeCallbacks(expire);
        handler.postDelayed(expire,timeout);
        return START_NOT_STICKY;
    }
    @Override public void onDestroy(){
        handler.removeCallbacks(expire);
        if(lock!=null&&lock.isHeld())lock.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent){return null;}
}
