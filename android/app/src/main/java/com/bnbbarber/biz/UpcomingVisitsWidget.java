package com.bnbbarber.biz;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class UpcomingVisitsWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) update(context, manager, id);
    }

    public static void update(Context context, AppWidgetManager manager, int id) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.bnb_upcoming_widget);
        SharedPreferences preferences = context.getSharedPreferences("bnb_upcoming_widget", Context.MODE_PRIVATE);
        String rawVisits = preferences.getString("visits", "[]");
        try {
            JSONArray visits = new JSONArray(rawVisits);
            int visible = Math.min(visits.length(), 3);
            int[] timeIds = { R.id.visit_time_1, R.id.visit_time_2, R.id.visit_time_3 };
            int[] dateIds = { R.id.visit_date_1, R.id.visit_date_2, R.id.visit_date_3 };
            int[] clientIds = { R.id.visit_client_1, R.id.visit_client_2, R.id.visit_client_3 };
            int[] serviceIds = { R.id.visit_service_1, R.id.visit_service_2, R.id.visit_service_3 };
            int[] rowIds = { R.id.visit_row_1, R.id.visit_row_2, R.id.visit_row_3 };

            for (int i = 0; i < 3; i++) {
                boolean show = i < visible;
                views.setViewVisibility(rowIds[i], show ? android.view.View.VISIBLE : android.view.View.GONE);
                if (!show) continue;
                JSONObject visit = visits.optJSONObject(i);
                views.setTextViewText(timeIds[i], visit.optString("time", "--:--"));
                views.setTextViewText(dateIds[i], visit.optString("date", ""));
                views.setTextViewText(clientIds[i], visit.optString("client", "Wizyta"));
                String service = visit.optString("service", "");
                String barber = visit.optString("barber", "");
                views.setTextViewText(serviceIds[i], barber.isEmpty() ? service : service + " · " + barber);
            }
            views.setTextViewText(R.id.widget_empty, visible == 0 ? "Brak nadchodzących wizyt" : "");
        } catch (Exception ignored) {
            views.setTextViewText(R.id.widget_empty, "Otwórz BNB Biz, aby odświeżyć wizyty");
        }

        Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launchIntent != null) {
            PendingIntent pending = PendingIntent.getActivity(
                context,
                0,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.widget_root, pending);
        }
        manager.updateAppWidget(id, views);
    }
}
