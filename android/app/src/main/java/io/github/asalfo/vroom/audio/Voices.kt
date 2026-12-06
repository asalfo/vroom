package io.github.asalfo.vroom.audio

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import androidx.compose.runtime.mutableStateMapOf
import java.io.File

/**
 * The family's own voices: short recordings kept only on this phone, never sent anywhere.
 * A clip's key is "<lang>.<vehicle id>" or "<lang>.say-<phrase>", e.g. "es.tractor", "fr.say-bravo".
 */
class Voices(private val context: Context) {

    private val dir = File(context.filesDir, "voices").apply { mkdirs() }
    private val draft = File(context.cacheDir, "voice.m4a")
    private val have = mutableStateMapOf<String, Unit>().apply {
        dir.listFiles()?.filter { it.extension == "m4a" }?.forEach { put(it.nameWithoutExtension, Unit) }
    }

    private var recorder: MediaRecorder? = null
    private var since = 0L
    private var loudest = 0

    fun has(key: String) = key in have
    fun file(key: String) = fileOf(key).takeIf { has(key) }
    private fun fileOf(key: String) = File(dir, "$key.m4a")

    fun delete(key: String) {
        fileOf(key).delete()
        have.remove(key)
    }

    /** Turns the microphone on; false if it could not. */
    fun start(): Boolean {
        cancel()
        @Suppress("DEPRECATION")
        val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else MediaRecorder()
        return runCatching {
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioSamplingRate(44100)
            r.setAudioEncodingBitRate(96000)
            r.setOutputFile(draft)
            r.prepare()
            r.start()
            recorder = r
            since = SystemClock.elapsedRealtime()
            loudest = 0
        }.onFailure { r.release() }.isSuccess
    }

    /** How loud it is right now, 0..1; call it often while recording (it also notices recordings with no voice). */
    fun level(): Float {
        val a = recorder?.let { runCatching { it.maxAmplitude }.getOrDefault(0) } ?: 0
        loudest = maxOf(loudest, a)
        return (a / 12000f).coerceAtMost(1f)
    }

    /** Ends the recording and keeps it as [key]; false if nothing was heard (then nothing changes). */
    fun finish(key: String): Boolean {
        val r = recorder ?: return false
        recorder = null
        level()
        val ended = runCatching { r.stop() }.isSuccess // fails when it was too short to contain anything
        r.release()
        val good = ended && loudest > SILENCE && SystemClock.elapsedRealtime() - since > 400
        if (good) {
            draft.copyTo(fileOf(key), overwrite = true)
            have[key] = Unit
        }
        draft.delete()
        return good
    }

    fun cancel() {
        val r = recorder ?: return
        recorder = null
        runCatching { r.stop() }
        r.release()
        draft.delete()
    }

    companion object {
        const val MAX_MS = 8000L
        private const val SILENCE = 150
    }
}
