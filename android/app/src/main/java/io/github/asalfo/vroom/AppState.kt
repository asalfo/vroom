package io.github.asalfo.vroom

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.core.content.edit
import io.github.asalfo.vroom.audio.Sounds
import io.github.asalfo.vroom.audio.Speaker
import io.github.asalfo.vroom.audio.Voices
import io.github.asalfo.vroom.data.L10n
import io.github.asalfo.vroom.data.Photos
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.data.VroomData
import io.github.asalfo.vroom.draw.VehicleArt
import org.json.JSONObject

/** The screens of the game. */
sealed interface Screen {
    data object Home : Screen
    data object Explore : Screen
    data object Garage : Screen
    data object JobPick : Screen
    data object Job : Screen
    data class Work(val id: String) : Screen
    data object Listen : Screen
    data object PaintPick : Screen
    data object Count : Screen
    data object Pairs : Screen
    data class Paint(val id: String) : Screen
    /** [garage]: opened from "My garage" (arrows and back stay there) rather than from Discover. */
    data class Detail(val id: String, val garage: Boolean = false) : Screen
    data object PuzzlePick : Screen
    data class Puzzle(val id: String) : Screen
    data object Quiz : Screen
    data object Parts : Screen
    data object Workshop : Screen
    data object Settings : Screen
    data object Voices : Screen
    data object Photo : Screen
}

/** Where the back arrow (and the phone's back gesture) goes from each screen. */
fun Screen.parent(): Screen = when (this) {
    is Screen.Detail -> if (garage) Screen.Garage else Screen.Explore
    is Screen.Puzzle -> Screen.PuzzlePick
    is Screen.Paint -> Screen.PaintPick
    Screen.Job, is Screen.Work -> Screen.JobPick
    Screen.Voices -> Screen.Settings
    Screen.Photo -> Screen.Garage
    else -> Screen.Home
}

enum class Level(val key: String, val cols: Int, val rows: Int, val stars: String, val ghost: Ghost, val snap: Float, val pairs: Int) {
    EASY("easy", 2, 2, "⭐", Ghost.COLOR, 0.45f, 2),
    MEDIUM("medium", 3, 2, "⭐⭐", Ghost.GREY, 0.35f, 3),
    HARD("hard", 4, 3, "⭐⭐⭐", Ghost.NONE, 0.3f, 4),
}
enum class Ghost { COLOR, GREY, NONE }

class Lang(val id: String, val flag: String)
val LANGS = listOf(Lang("es", "🇪🇸"), Lang("fr", "🇫🇷"), Lang("en", "🇬🇧"))

/** A coloured vehicle: shape number → colour; [done] = the child finished it, so it is in the garage. */
class Painting(val colors: Map<Int, String>, val done: Boolean)

/** Everything the screens share: data, settings saved on the phone, voice and sounds. */
class AppState(context: Context) {
    private val prefs = context.getSharedPreferences("vroom", Context.MODE_PRIVATE)

    val data = VroomData.load(context)
    val play = PlayTime(prefs)
    private val photos = Photos(context.applicationContext, data)
    val voices = Voices(context.applicationContext)
    val speaker = Speaker(context, ::clipFor)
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

    /** Settings: names are also said in [secondLang]. */
    var second by mutableStateOf(prefs.getBoolean("second", true))
        private set

    fun updateSecond(on: Boolean) {
        second = on
        prefs.edit { putBoolean("second", on) }
    }

    /** Spanish → French, French and English → Spanish. */
    fun secondLang(l: String = lang) = if (l == "es") "fr" else "es"

    /** A name, then the same name in the second language (unless it is the same word, like a photo's own name). */
    private fun sayBoth(name: (String) -> String, queue: Boolean) {
        say(cap(name(lang)), queue = queue)
        val l = secondLang()
        if (second && name(l) != name(lang)) say(cap(name(l)), l, queue = true)
    }
    fun sayName(v: Vehicle, queue: Boolean = false) = sayBoth({ vName(v, it) }, queue)
    fun sayPart(part: String, queue: Boolean = false) = sayBoth({ pName(part, it) }, queue)
    /** A question: in the chosen language, then in the second one. */
    fun sayQ(q: (String) -> String, queue: Boolean = false) = sayBoth(q, queue)
    fun sayBravo(queue: Boolean = false) = sayBoth({ bravo(it) }, queue)
    fun sayColour(name: Map<String, String>) = sayBoth({ name[it] ?: name.getValue("en") }, false)

    /** Settings: vehicles drawn with volume and shine. */
    var realistic by mutableStateOf(prefs.getBoolean("realistic", false).also { VehicleArt.realistic = it })
        private set

    /** Bumped every time a star is won (the star counter jumps) and confetti should fall. */
    var starBump by mutableIntStateOf(0)
        private set
    /** What to do once a grown-up has solved the sum; null = no sum on screen. */
    var gate by mutableStateOf<(() -> Unit)?>(null)
    /** What the sum is for, when it is not just "For grown-ups". */
    var gateTitle by mutableStateOf<String?>(null)

    /** The number keys to type the play time are on screen. */
    var askMinutes by mutableStateOf(false)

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

    /** Called every second while the app is on screen. */
    fun second() {
        val slept = play.asleep
        play.check()
        if (play.asleep) {
            if (!slept) { gate = null; askMinutes = false; go(Screen.Home) }
            return
        }
        if (slept) speaker.stop()
        if (screen != Screen.Settings && screen != Screen.Voices && screen != Screen.Photo && play.tick()) say(t(if (PlayTime.isNight()) "sleepSoon" else "restSoon"), queue = true)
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
    fun hello(l: String = lang) = named("hello", l)

    /** "¡Muy bien, Mateo!" */
    fun bravo(l: String = lang) = named("bravo", l)

    private fun named(key: String, l: String): String {
        val n = childName.trim()
        return if (n.isEmpty()) t(key, l) else t(key + "Name", l).replace("{name}", n)
    }

    /** The text of one of [PHRASES]. */
    fun phrase(key: String, l: String) = when (key) {
        "hello" -> hello(l)
        "bravo" -> bravo(l)
        else -> t(key, l)
    }

    /** The family's recording of this exact text, if there is one (Settings → Your voices). */
    private fun clipFor(text: String, l: String): java.io.File? {
        val id = data.vehicles.firstOrNull { cap(vName(it, l)) == text }?.id
            ?: PHRASES.keys.firstOrNull { phrase(it, l) == text }?.let { "say-$it" }
            ?: return null
        return voices.file("$l.$id")
    }

    /** A question or sentence with a vehicle in it; one from a photo has its own name ("my car"), so no English "the". */
    fun vText(key: String, v: Vehicle, l: String = lang) =
        t(key, l).let { if (v.photo != null) it.replace("the {n}", "{n}") else it }.replace("{n}", vName(v, l))

    fun where(name: String, plural: Boolean, l: String = lang) = t(if (plural) "wherePl" else "where", l).replace("{n}", name)
    fun say(text: String, l: String = lang, queue: Boolean = false) {
        if (!play.asleep) speaker.say(text, l, queue)
    }

    /** "The vehicles go to sleep" (by night) or "want to rest" (by day): the only thing said meanwhile. */
    fun sayPlayOver(dark: Boolean) = speaker.say(named(if (dark) "sleep" else "rest", lang), lang)

    /** Vehicles in the chosen category (all of them for "all"). */
    fun inCat() = data.vehicles.filter { cat == "all" || it.cat == cat }

    // ---------- colouring and the garage ----------
    private val paintings = mutableStateMapOf<String, Painting>().apply { runCatching {
        val all = JSONObject(prefs.getString("paint", null) ?: "{}")
        for (id in all.keys()) {
            val p = all.getJSONObject(id)
            val c = p.getJSONObject("c")
            put(id, Painting(c.keys().asSequence().associate { it.toInt() to c.getString(it) }, p.optBoolean("done")))
        }
    } }
    private val paintedCache = mutableMapOf<String, Pair<Painting, Vehicle>>()

    /** Counting: the biggest number so far; it grows with every right answer, up to 10. */
    var countTop = 3

    /** The coloured bay to show first when the garage opens (just finished). */
    var garageShow: String? = null

    fun painting(id: String) = paintings[id]

    fun savePainting(id: String, colors: Map<Int, String>, done: Boolean) {
        if (colors.isEmpty()) paintings.remove(id) else paintings[id] = Painting(colors, done)
        val all = JSONObject()
        for ((k, p) in paintings) {
            val c = JSONObject()
            for ((i, hex) in p.colors) c.put(i.toString(), hex)
            all.put(k, JSONObject().put("c", c).put("done", p.done))
        }
        prefs.edit { putString("paint", all.toString()) }
    }

    /** The coloured version of a vehicle; null if it has none. */
    fun painted(id: String): Vehicle? {
        val p = paintings[id] ?: return null
        paintedCache[id]?.let { (made, v) -> if (made === p) return v }
        return data.vehicle(id).painted(p.colors).also { paintedCache[id] = p to it }
    }

    fun vehicleOrNull(id: String) = if (data.vehicles.any { it.id == id.removePrefix(Vehicle.PAINTED) }) vehicle(id) else null

    /** Any vehicle by id, coloured ones included. */
    fun vehicle(id: String): Vehicle {
        val original = id.removePrefix(Vehicle.PAINTED)
        return (if (id != original) painted(original) else null) ?: data.vehicle(original)
    }

    /** Puts a vehicle made from a photo in the garage; null if it could not be saved. */
    fun addPhoto(picture: android.graphics.Bitmap, like: Vehicle, name: String): Vehicle? = photos.add(picture, like, name)

    fun removePhoto(v: Vehicle) {
        photos.remove(v)
        for (l in LANGS) voices.delete("${l.id}.${v.id}")
    }

    /** "My garage": the vehicles made from photos (newest first), the child's other ones, then the ones they coloured. */
    fun garage() = data.vehicles.filter { it.photo != null }.reversed() + data.vehicles.filter { it.mine && it.photo == null } + data.vehicles.filter { paintings[it.id]?.done == true }.mapNotNull { painted(it.id) }

    companion object {
        /** The phrases the family can record, besides the vehicles' names. */
        val PHRASES = mapOf("hello" to "👋", "bravo" to "👏", "again" to "💪")
    }
}

fun cap(s: String) = s.replaceFirstChar { it.uppercase() }

val LocalApp = staticCompositionLocalOf<AppState> { error("AppState not provided") }
