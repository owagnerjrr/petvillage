package com.owagnerjrr.petvillage;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

import java.util.List;

/**
 * Abre o jogo como o LauncherActivity padrão, com uma diferença: se o navegador padrão do celular
 * for o Brave, prefere outro navegador compatível que esteja instalado (Chrome, Edge, Samsung).
 * O escudo do Brave bloqueia a corrida ao vivo entre amigos. Sem outro navegador, continua no Brave
 * e o jogo mostra como liberar.
 */
public class PetLauncherActivity extends LauncherActivity {
    private static final String CUSTOM_TABS_SERVICE = "android.support.customtabs.action.CustomTabsService";
    private static final String[] PREFERRED = {
            "com.android.chrome", "com.chrome.beta", "com.microsoft.emmx", "com.sec.android.app.sbrowser", "com.chrome.dev"
    };

    @Override
    protected TwaLauncher createTwaLauncher() {
        String pkg = null;
        try { pkg = providerInsteadOfBrave(); } catch (RuntimeException ignored) { }
        return pkg != null ? new TwaLauncher(this, pkg) : new TwaLauncher(this);
    }

    private String providerInsteadOfBrave() {
        PackageManager pm = getPackageManager();
        ResolveInfo def = pm.resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://petvillage.vercel.app")), PackageManager.MATCH_DEFAULT_ONLY);
        String defPkg = def != null && def.activityInfo != null ? def.activityInfo.packageName : null;
        if (defPkg == null || !defPkg.startsWith("com.brave.browser")) return null;   // só muda quem usa o Brave
        for (String p : PREFERRED) if (supportsCustomTabs(pm, p)) return p;
        return null;
    }

    private static boolean supportsCustomTabs(PackageManager pm, String pkg) {
        Intent i = new Intent(CUSTOM_TABS_SERVICE).setPackage(pkg);
        List<ResolveInfo> l = pm.queryIntentServices(i, 0);
        return l != null && !l.isEmpty();
    }
}
