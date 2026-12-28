package io.github.asalfo.vroom.audio

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool

/**
 * Plays the game's short sounds (res/raw/snd_*.wav, recorded from the website's sound code
 * with `npm run android:sounds`).
 */
class Sounds(context: Context) {

    private val pool = SoundPool.Builder()
        .setMaxStreams(4)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        ).build()

    @SuppressLint("DiscouragedApi") // names come from the data file; res/raw/keep.xml keeps them all
    private val ids: Map<String, Int> = NAMES.mapNotNull { name ->
        val res = context.resources.getIdentifier("snd_$name", "raw", context.packageName)
        if (res == 0) null else name to pool.load(context, res, 1)
    }.toMap()

    fun play(name: String) {
        ids[name]?.let { pool.play(it, 1f, 1f, 1, 0, 1f) }
    }

    fun release() = pool.release()

    companion object {
        val NAMES = listOf(
            "engine", "siren", "police", "horn", "moto", "train", "plane", "heli", "boat", "beep", "rocket", "clank", "pump", "scrub", "glug",
            "bell", "music", "sonar", "hum", "burner", "ring", "whoosh", "monster", "pop", "win", "oops", "breaker", "splash",
        )
    }
}
