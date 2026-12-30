package com.carolandmina.deskpets
import android.app.Service
import android.content.Intent
import android.graphics.PixelFormat
import android.os.IBinder
import android.view.Gravity
import android.view.WindowManager
import android.widget.ImageView
// Cats floating above other apps (requires SYSTEM_ALERT_WINDOW permission,
// granted by the user in Settings > Display over other apps).
class OverlayService : Service() {
    private lateinit var wm: WindowManager
    private var cat: ImageView? = null
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onCreate() {
        super.onCreate()
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
        val view = ImageView(this).apply { setImageResource(R.drawable.carol_idle_0) }
        val params = WindowManager.LayoutParams(
            300, 240,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply { gravity = Gravity.BOTTOM or Gravity.START; x = 40; y = 120 }
        wm.addView(view, params)
        cat = view
        // TODO v5: animate walk/idle/sleep frames, drag, tap hearts, second cat.
    }
    override fun onDestroy() { cat?.let { wm.removeView(it) }; super.onDestroy() }
}
