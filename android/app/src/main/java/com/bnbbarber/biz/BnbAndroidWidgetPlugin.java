package com.bnbbarber.biz;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "BnbAndroidWidget")
public class BnbAndroidWidgetPlugin extends Plugin {
    @PluginMethod
    public void updateUpcomingVisits(PluginCall call) {
        JSArray visits = call.getArray("visits");
        if (visits == null) {
            call.reject("Visits are required.");
            return;
        }

        Context context = getContext();
        SharedPreferences preferences = context.getSharedPreferences("bnb_upcoming_widget", Context.MODE_PRIVATE);
        preferences.edit().putString("visits", visits.toString()).apply();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, UpcomingVisitsWidget.class));
        for (int id : ids) UpcomingVisitsWidget.update(context, manager, id);
        call.resolve();
    }
}
