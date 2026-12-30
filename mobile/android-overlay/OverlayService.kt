package com.carolandmina.deskpets
import android.app.Service
import android.content.Intent
import android.graphics.PixelFormat
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.WindowManager
import android.widget.ImageView
import kotlin.math.abs
// Carol & Mina floating above other apps (SYSTEM_ALERT_WINDOW).
// Walk cycle 8 frames, bounce at screen edges, drag to move, tap = hearts (TODO).
class OverlayService : Service() {
    private lateinit var wm: WindowManager
    private val handler = Handler(Looper.getMainLooper())
    private val cats = mutableListOf<Cat>()
    inner class Cat(val name: String, var x: Int, var vx: Int) {
        lateinit var view: ImageView
        lateinit var params: WindowManager.LayoutParams
        var frame = 0
    }
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onCreate() {
        super.onCreate()
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
        addCat(Cat("carol", 40, 6)); addCat(Cat("mina", 500, -5))
        handler.post(tick)
    }
    private fun addCat(cat: Cat) {
        cat.view = ImageView(this)
        cat.params = WindowManager.LayoutParams(
            300, 240, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT
        ).apply { gravity = Gravity.BOTTOM or Gravity.START; x = cat.x; y = 120 }
        var downX = 0f; var startX = 0
        cat.view.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { downX = e.rawX; startX = cat.params.x; true }
                MotionEvent.ACTION_MOVE -> {
                    cat.params.x = startX + (e.rawX - downX).toInt()
                    wm.updateViewLayout(cat.view, cat.params); true
                }
                else -> false
            }
        }
        wm.addView(cat.view, cat.params); cats += cat
    }
    private val tick = object : Runnable {
        override fun run() {
            val width = resources.displayMetrics.widthPixels
            for (cat in cats) {
                cat.frame = (cat.frame + 1) % 8
                val id = resources.getIdentifier(
                    "${cat.name}_walk_${cat.frame}", "drawable", packageName)
                if (id != 0) cat.view.setImageResource(id)
                cat.params.x += cat.vx
                if (cat.params.x < 0 || cat.params.x > width - 300) cat.vx = -cat.vx
                cat.view.scaleX = if (cat.vx < 0) -1f else 1f
                wm.updateViewLayout(cat.view, cat.params)
            }
            handler.postDelayed(this, 140)
        }
    }
    override fun onDestroy() {
        handler.removeCallbacks(tick)
        cats.forEach { wm.removeView(it.view) }
        super.onDestroy()
    }
}
