package io.github.asalfo.vroom.audio

import android.content.Context
import android.content.Intent
import android.speech.tts.TextToSpeech
import androidx.compose.runtime.mutableStateOf
import java.util.Locale

/**
 * Speaks texts aloud with the phone's text-to-speech engine, in Spanish, French or English.
 * Same voice settings as the website: a bit slower and a bit higher than normal.
 */
class Speaker(context: Context) : TextToSpeech.OnInitListener {

    private val tts = TextToSpeech(context.applicationContext, this)
    private var ready = false
    private var pending: Triple<String, String, Boolean>? = null
    private var counter = 0

    /** Languages ("es", "fr", "en") whose voice is not installed on this phone. */
    val missing = mutableStateOf<Set<String>>(emptySet())

    override fun onInit(status: Int) {
        if (status != TextToSpeech.SUCCESS) {
            missing.value = LOCALES.keys
            return
        }
        ready = true
        tts.setSpeechRate(0.85f)
        tts.setPitch(1.15f)
        missing.value = LOCALES.filter { (_, loc) -> tts.isLanguageAvailable(loc) < TextToSpeech.LANG_AVAILABLE }.keys
        pending?.let { (text, lang, queue) -> say(text, lang, queue) }
        pending = null
    }

    /** Say [text] in [lang]. With [queue] it waits for what is being said; otherwise it interrupts it. */
    fun say(text: String, lang: String, queue: Boolean = false) {
        if (!ready) { if (!queue) pending = Triple(text, lang, false); return }
        val locale = LOCALES[lang] ?: return
        // best installed (offline) voice for that language, if the engine lists them
        val voice = runCatching {
            tts.voices?.filter {
                it.locale.language == locale.language && !it.isNetworkConnectionRequired &&
                    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features
            }?.sortedWith(compareByDescending<android.speech.tts.Voice> { it.locale.country == locale.country }.thenByDescending { it.quality })
                ?.firstOrNull()
        }.getOrNull()
        if (voice != null) tts.voice = voice else tts.language = locale
        tts.speak(text, if (queue) TextToSpeech.QUEUE_ADD else TextToSpeech.QUEUE_FLUSH, null, "vroom${counter++}")
    }

    fun stop() {
        pending = null
        if (ready) tts.stop()
    }

    /** Opens the phone's screen for downloading text-to-speech voices. */
    fun installVoicesIntent() = Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun recheck() {
        if (ready) missing.value = LOCALES.filter { (_, loc) -> tts.isLanguageAvailable(loc) < TextToSpeech.LANG_AVAILABLE }.keys
    }

    fun shutdown() = tts.shutdown()

    companion object {
        val LOCALES = mapOf(
            "es" to Locale.forLanguageTag("es-ES"),
            "fr" to Locale.forLanguageTag("fr-FR"),
            "en" to Locale.forLanguageTag("en-GB"),
        )
    }
}
