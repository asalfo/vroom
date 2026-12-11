package io.github.asalfo.vroom.audio

import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.media.audiofx.LoudnessEnhancer
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.compose.runtime.mutableStateOf
import java.io.File
import java.util.Locale

/**
 * Speaks texts aloud with the phone's text-to-speech engine, in Spanish, French or English,
 * or with the family's own recording of that text if [clipFor] has one.
 * Same voice settings as the website: a bit slower and a bit higher than normal.
 */
class Speaker(context: Context, private val clipFor: (text: String, lang: String) -> File?) : TextToSpeech.OnInitListener {

    private class Phrase(val text: String, val lang: String, val clip: File?)

    private val tts = TextToSpeech(context.applicationContext, this)
    private val main = Handler(Looper.getMainLooper())
    private var ready = false
    private var failed = false
    private var counter = 0

    // what waits to be said, and the id of what is being said now (null = silence)
    private val waiting = ArrayDeque<Phrase>()
    private var current: String? = null
    private var player: MediaPlayer? = null
    private var louder: LoudnessEnhancer? = null

    /** Languages ("es", "fr", "en") whose voice is not installed on this phone. */
    val missing = mutableStateOf<Set<String>>(emptySet())

    override fun onInit(status: Int) {
        if (status != TextToSpeech.SUCCESS) {
            failed = true
            missing.value = LOCALES.keys
            next()
            return
        }
        ready = true
        tts.setSpeechRate(0.85f)
        tts.setPitch(1.15f)
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String) {}
            override fun onDone(id: String) = over(id)
            override fun onStop(id: String, interrupted: Boolean) = over(id)
            override fun onError(id: String, code: Int) = over(id)
            @Deprecated("Deprecated in Java")
            override fun onError(id: String) = over(id)
        })
        recheck()
        if (current == null) next()
    }

    /** Say [text] in [lang]. With [queue] it waits for what is being said; otherwise it interrupts it. */
    fun say(text: String, lang: String, queue: Boolean = false) {
        if (!queue) stop()
        waiting.add(Phrase(text, lang, clipFor(text, lang)))
        if (current == null) next()
    }

    /** Play one recording now. */
    fun play(clip: File) {
        stop()
        waiting.add(Phrase("", "", clip))
        next()
    }

    private fun over(id: String) {
        main.post { if (id == current) next() } // anything else was interrupted long ago
    }

    private fun next() {
        current = null
        releasePlayer()
        while (waiting.isNotEmpty()) {
            val p = waiting.first()
            if (p.clip == null && !ready && !failed) return // the engine is still starting; onInit goes on
            waiting.removeFirst()
            val id = "vroom${counter++}"
            current = id
            if ((p.clip != null && playClip(p.clip, id)) || (p.text.isNotEmpty() && speak(p, id))) return
            current = null
        }
    }

    private fun speak(p: Phrase, id: String): Boolean {
        if (!ready) return false
        val locale = LOCALES[p.lang] ?: return false
        // best installed (offline) voice for that language, if the engine lists them
        // looked up once per language: listing the voices is slow, and made a pause between the two languages
        val voice = voices.getOrPut(p.lang) { runCatching {
            tts.voices?.filter {
                it.locale.language == locale.language && !it.isNetworkConnectionRequired &&
                    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features
            }?.sortedWith(compareByDescending<android.speech.tts.Voice> { it.locale.country == locale.country }.thenByDescending { it.quality })
                ?.firstOrNull()
        }.getOrNull() }
        if (voice != null) { if (tts.voice != voice) tts.voice = voice } else tts.language = locale
        return tts.speak(p.text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS
    }

    private fun playClip(file: File, id: String): Boolean {
        val mp = MediaPlayer()
        player = mp
        return runCatching {
            mp.setDataSource(file.path)
            mp.setOnCompletionListener { over(id) }
            mp.setOnErrorListener { _, _, _ -> over(id); true }
            mp.prepare()
            louder = runCatching { LoudnessEnhancer(mp.audioSessionId).apply { setTargetGain(600); enabled = true } }.getOrNull()
            mp.start()
        }.onFailure { releasePlayer() }.isSuccess
    }

    private fun releasePlayer() {
        louder?.let { runCatching { it.release() } }
        louder = null
        player?.release()
        player = null
    }

    fun stop() {
        waiting.clear()
        current = null
        releasePlayer()
        if (ready) tts.stop()
    }

    /** Opens the phone's screen for downloading text-to-speech voices. */
    fun installVoicesIntent() = Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    private val voices = mutableMapOf<String, android.speech.tts.Voice?>()

    fun recheck() {
        voices.clear()
        if (ready) missing.value = LOCALES.filter { (_, loc) -> tts.isLanguageAvailable(loc) < TextToSpeech.LANG_AVAILABLE }.keys
    }

    fun shutdown() {
        stop()
        tts.shutdown()
    }

    companion object {
        val LOCALES = mapOf(
            "es" to Locale.forLanguageTag("es-ES"),
            "fr" to Locale.forLanguageTag("fr-FR"),
            "en" to Locale.forLanguageTag("en-GB"),
        )
    }
}
