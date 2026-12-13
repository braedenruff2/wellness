package app.faithcompanion;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** 744: a Quick Settings tile "Tell Wellness": one tap opens Cooking's capture screen, listening. */
public class TellTile extends TileService {
    @Override public void onStartListening() {
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(Tile.STATE_INACTIVE);
        t.updateTile();
    }

    @Override public void onClick() {
        Intent i = new Intent(this, MainActivity.class)
            .putExtra("openHash", Heard.HASH_LISTEN)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 744, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        } else {
            startActivityAndCollapseOld(i);
        }
    }

    @SuppressWarnings("deprecation")
    private void startActivityAndCollapseOld(Intent i) { startActivityAndCollapse(i); }
}
