package com.gaiaport;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String a = String.valueOf(i.getAction());
        if (a.equals("com.gaiaport.FIRE")) Alarms.fired(c, i.getIntExtra("id", -1));
        else if (a.equals("com.gaiaport.DISMISS")) Alarms.dismissed(c);
        else if (a.equals(Intent.ACTION_TIMEZONE_CHANGED)) Alarms.zoneChanged(c);
        else if (a.equals(Intent.ACTION_BOOT_COMPLETED) || a.equals(Intent.ACTION_MY_PACKAGE_REPLACED)
                || a.equals("android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED")
                || a.equals(Intent.ACTION_TIME_CHANGED)) Alarms.rearm(c);
    }
}
