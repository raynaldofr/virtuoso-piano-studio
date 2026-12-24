package com.raynaldofr.virtuosopiano;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Shows the PRO icon on the home screen while the subscription is active. */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {

    private Boolean wantPro = null;

    @PluginMethod
    public void setPro(PluginCall call) {
        wantPro = call.getBoolean("pro", false);
        call.resolve();
    }

    /** Launchers refresh when icons change, so switch only once the user has left the app. */
    @Override
    protected void handleOnStop() {
        if (wantPro == null || wantPro == isEnabled(".LauncherPro", false)) return;
        // Enable the new icon first, so the app never disappears from the home screen.
        setEnabled(wantPro ? ".LauncherPro" : ".LauncherFree", true);
        setEnabled(wantPro ? ".LauncherFree" : ".LauncherPro", false);
    }

    private ComponentName component(String alias) {
        return new ComponentName(getContext().getPackageName(), MainActivity.class.getPackage().getName() + alias);
    }

    private boolean isEnabled(String alias, boolean manifestDefault) {
        int state = getContext().getPackageManager().getComponentEnabledSetting(component(alias));
        if (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT) return manifestDefault;
        return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    private void setEnabled(String alias, boolean enabled) {
        getContext()
            .getPackageManager()
            .setComponentEnabledSetting(
                component(alias),
                enabled ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP
            );
    }
}
