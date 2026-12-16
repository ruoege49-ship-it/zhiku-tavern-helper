package com.iflove.zhiku;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(ZhikuAlbum.class);
        registerPlugin(ZhikuUpdate.class);
        registerPlugin(ZhikuBackground.class);
        super.onCreate(state);
    }
}
