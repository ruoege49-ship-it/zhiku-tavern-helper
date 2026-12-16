package com.iflove.zhiku;

import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name="ZhikuBackground")
public class ZhikuBackground extends Plugin {
    private static volatile WeakReference<ZhikuBackground> current=new WeakReference<>(null);
    private final Handler handler=new Handler(Looper.getMainLooper());
    @Override public void load(){current=new WeakReference<>(this);}
    static void emit(String action){
        ZhikuBackground plugin=current.get();
        if(plugin!=null){
            JSObject data=new JSObject();
            data.put("action",action);
            plugin.notifyListeners("control",data);
        }
    }
    @PluginMethod public void update(PluginCall call){
        try{
            Intent intent=new Intent(getContext(),GenerationService.class)
                .putExtra("done",call.getInt("done",0).intValue())
                .putExtra("total",call.getInt("total",0).intValue());
            getContext().startForegroundService(intent);
            call.resolve();
        }catch(Exception e){call.reject("未能启动后台生图，请保持应用在前台",e);}
    }
    @PluginMethod public void delay(PluginCall call){
        handler.postDelayed(()->call.resolve(),Math.max(0,Math.min(600000,call.getInt("ms",0))));
    }
    @PluginMethod public void end(PluginCall call){
        getContext().stopService(new Intent(getContext(),GenerationService.class));
        call.resolve();
    }
    @Override protected void handleOnDestroy(){
        if(current.get()==this){
            current.clear();
            getContext().stopService(new Intent(getContext(),GenerationService.class));
        }
        handler.removeCallbacksAndMessages(null);
    }
}
