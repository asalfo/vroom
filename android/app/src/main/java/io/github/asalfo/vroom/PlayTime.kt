package io.github.asalfo.vroom

import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit

/**
 * Play time. It only counts while a game is on screen. When it is over the vehicles sleep;
 * 30 minutes without playing, or a grown-up, wakes them up. Closing the app does not start it again.
 */
class PlayTime(private val prefs: SharedPreferences) {

    /** Minutes; 0 = no limit. */
    var limit by mutableIntStateOf(prefs.getInt("minutes", 60).takeIf { it in 0..MAX } ?: 60)
        private set
    var asleep by mutableStateOf(false)
        private set
    private var used = prefs.getInt("used", 0) // seconds
    private var last = prefs.getLong("lastPlayed", 0L)

    init { check() }

    fun updateLimit(min: Int) {
        limit = min
        used = 0
        save()
    }

    /** A grown-up gives some more minutes. */
    fun more(min: Int) {
        used = (limit - min) * 60
        last = System.currentTimeMillis()
        save()
        asleep = false
    }

    /** Rested enough? Or is it time to sleep? */
    fun check() {
        val now = System.currentTimeMillis()
        if (last > now) last = now // the clock was changed
        if (now - last >= REST_MS) used = 0
        asleep = limit > 0 && used >= limit * 60
    }

    /** One more second of play; true when there is one minute left. */
    fun tick(): Boolean {
        if (asleep || limit == 0) return false
        used++
        last = System.currentTimeMillis()
        save()
        return used == (limit - 1) * 60
    }

    private fun save() = prefs.edit { putInt("minutes", limit); putInt("used", used); putLong("lastPlayed", last) }

    companion object {
        fun isNight() = java.time.LocalTime.now().hour.let { it >= 20 || it < 7 }

        val CHOICES = listOf(0, 15, 30, 60) // any other number can be typed in
        const val MAX = 600
        private const val REST_MS = 30 * 60_000L
    }
}
