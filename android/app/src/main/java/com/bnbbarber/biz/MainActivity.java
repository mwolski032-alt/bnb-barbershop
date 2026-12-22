package com.bnbbarber.biz;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BnbAndroidWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
