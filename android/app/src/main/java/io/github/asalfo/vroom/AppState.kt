package io.github.asalfo.vroom

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.core.content.edit
import io.github.asalfo.vroom.audio.Sounds
import io.github.asalfo.vroom.audio.Speaker
import io.github.asalfo.vroom.data.L10n
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.data.VroomData
import io.github.asalfo.vroom.draw.VehicleArt

/** The screens of the game. */
sealed interface Screen {
    data object Home : Screen
    data object Explore : Screen
    data object Garage : Screen
    data object Job : Screen
    data object Listen : Screen
    /** [garage]: opened from "My garage" (arrows and back stay there) rather than from Discover. */
    data class Detail(val id: String, val garage: Boolean = false) : Screen
    data object PuzzlePick : Screen
    data class Puzzle(val id: String) : Screen
    data object Quiz : Screen
    data object Parts : Screen
    data object Workshop : Screen
    data object Settings : Screen
}

/** Where the back arrow (and the phone's back gesture) goes from each screen. */
fun Screen.parent(): Screen = when (this) {
    is Screen.Detail -> if (garage) Screen.Garage else Screen.Explore
    is Screen.Puzzle -> Screen.PuzzlePick
    else -> Screen.Home
}

enum class Level(val key: String, val cols: Int, val rows: Int, val stars: String, val ghost: Ghost, val snap: Float) {
    EASY("easy", 2, 2, "⭐", Ghost.COLOR, 0.45f),
    MEDIUM("medium", 3, 2, "⭐⭐", Ghost.GREY, 0.35f),
    HARD("hard", 4, 3, "⭐⭐⭐", Ghost.NONE, 0.3f),
}
enum class Ghost { COLOR, GREY, NONE }

class Lang(val id: String, val flag: String)
val LANGS = listOf(Lang("es", "🇪🇸"), Lang("fr", "🇫🇷"), Lang("en", "🇬🇧"))

/** Everything the screens share: data, settings saved on the phone, voice and sounds. */
class AppState(context: Context) {
    private val prefs = context.getSharedPreferences("vroom", Context.MODE_PRIVATE)

    val data = VroomData.load(context)
    val speaker = Speaker(context)
    val sounds = Sounds(context)

    var screen by mutableStateOf<Screen>(Screen.Home)
        private set
    var lang by mutableStateOf(prefs.getString("lang", "es")!!.takeIf { l -> LANGS.any { it.id == l } } ?: "es")
        private set
    var stars by mutableIntStateOf(prefs.getInt("stars", 0))
        private set
    var level by mutableStateOf(Level.entries.firstOrNull { it.key == prefs.getString("level", "easy") } ?: Level.EASY)
        private set
    var cat by mutableStateOf("all")

    /** The child's name (Settings); the voice uses it to greet and congratulate. Empty = no name. */
    var childName by mutableStateOf(prefs.getString("name", "") ?: "")
        private set

    /** Settings: vehicles drawn with volume and shine. */
    var realistic by mutableStateOf(prefs.getBoolean("realistic", false).also { VehicleArt.realistic = it })
        private set

    /** Bumped every time a star is won (the star counter jumps) and confetti should fall. */
    var starBump by mutableIntStateOf(0)
        private set
    /** Said "hello" since the app was opened? (greet the child once per launch) */
    var greeted = false

    var confetti by mutableIntStateOf(0)
        private set
    var confettiCount = 40
        private set

    fun go(to: Screen) {
        speaker.stop()
        screen = to
    }

    fun back() = go(screen.parent())

    fun setLanguage(id: String) {
        lang = id
        prefs.edit { putString("lang", id) }
    }

    fun updateChildName(name: String) {
        childName = name.take(30)
        prefs.edit { putString("name", childName.trim()) }
    }

    fun updateRealistic(on: Boolean) {
        realistic = on
        VehicleArt.realistic = on
        prefs.edit { putBoolean("realistic", on) }
    }

    fun chooseLevel(l: Level) {
        level = l
        prefs.edit { putString("level", l.key) }
    }

    fun addStar() {
        stars++
        starBump++
        prefs.edit { putInt("stars", stars) }
    }

    fun celebrate(count: Int = 40) {
        confettiCount = count
        confetti++
    }

    // ---------- texts ----------
    fun t(key: String, l: String = lang) = data.texts[key]?.get(l) ?: key
    fun tr(text: L10n, l: String = lang) = text[l] ?: ""
    fun vName(v: Vehicle, l: String = lang) = v.name[l] ?: v.id
    fun pName(part: String, l: String = lang) = data.parts[part]?.name?.get(l) ?: part
    /** "¡Hola, Mateo! ¿A qué jugamos?" — or without a name if none was entered. */
    fun hello() = named("hello")

    /** "¡Muy bien, Mateo!" */
    fun bravo() = named("bravo")

    private fun named(key: String): String {
        val n = childName.trim()
        return if (n.isEmpty()) t(key) else t(key + "Name").replace("{name}", n)
    }

    fun where(name: String, plural: Boolean, l: String = lang) = t(if (plural) "wherePl" else "where", l).replace("{n}", name)
    fun say(text: String, l: String = lang, queue: Boolean = false) = speaker.say(text, l, queue)

    /** Vehicles in the chosen category (all of them for "all"). */
    fun inCat() = data.vehicles.filter { cat == "all" || it.cat == cat }

    /** The child's own vehicles ("My garage"). */
    fun mine() = data.vehicles.filter { it.mine }
}

fun cap(s: String) = s.replaceFirstChar { it.uppercase() }

val LocalApp = staticCompositionLocalOf<AppState> { error("AppState not provided") }
