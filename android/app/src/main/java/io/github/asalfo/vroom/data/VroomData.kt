package io.github.asalfo.vroom.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.asalfo.vroom.draw.VehicleArt
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** A text in the three languages, keyed by "es", "fr", "en". */
typealias L10n = Map<String, String>

/** One drawing element, exactly as tools/export-android.mjs writes it (coordinates in the 400x300 picture). */
class Shape(
    val kind: String,          // r = rect, c = circle, e = ellipse, p = path, t = text
    val x: Float, val y: Float, val w: Float, val h: Float, val rx: Float,
    val cx: Float, val cy: Float, val r: Float, val ry: Float,
    val d: String?,
    val fill: String?,         // "#rrggbb", "none" or "hit" (invisible but tappable)
    val stroke: String?,
    val sw: Float,
    val part: String?,
    val rot: List<FloatArray>, // rotations [angle, cx, cy], outermost first
    val size: Float, val text: String?, val anchor: String?,
    val gradient: String? = null, // fills it instead of the colour, only in the detailed drawings (see js/fine.js)
) {
    fun filled(color: String) = Shape(kind, x, y, w, h, rx, cx, cy, r, ry, d, color, stroke, sw, part, rot, size, text, anchor)
}

class Vehicle(
    val id: String, val cat: String, val sound: String,
    /** One of the child's own vehicles: it also shows in "My garage". */
    val mine: Boolean,
    val name: L10n, val use: L10n,
    val parts: List<String>, val shapes: List<Shape>,
    /** The wheels you can see: centre x, y and radius. */
    val wheels: List<FloatArray>,
    /** A vehicle made from a photo: its picture, and the id of the drawn vehicle it looks like. */
    val photo: File? = null, val like: String? = null,
    /** A very detailed drawing, shown everywhere but in the colouring game. */
    val fine: List<Shape>? = null,
) {
    val art: VehicleArt by lazy { if (fine != null) VehicleArt(fine, fine = true) else simpleArt }

    /** The drawing made of [shapes], the one that can be coloured. */
    val simpleArt: VehicleArt by lazy { VehicleArt(shapes, photo) }

    /** What kind of vehicle it is: for one from a photo, the one it looks like. */
    val kind get() = like ?: id

    /**
     * Colouring: for every shape, the one whose colour it takes: itself; a bigger one it belongs to
     * (tyre treads); or -1 if it keeps its own colour (lines, or too small to touch).
     */
    val paintRule: IntArray by lazy {
        val rule = IntArray(shapes.size) { -1 }
        for ((i, s) in shapes.withIndex()) {
            if (s.kind == "t" || s.fill?.startsWith("#") != true) continue
            val b = simpleArt.boxes[i]
            rule[i] = if (b.width * b.height >= 300f) i
            else (i - 1 downTo 0).firstOrNull { rule[it] == it && shapes[it].part == s.part && shapes[it].fill == s.fill } ?: -1
        }
        rule
    }

    /** This vehicle in the child's colours (shape number → colour); white where nothing is painted yet. */
    fun painted(colors: Map<Int, String>) = Vehicle(
        PAINTED + id, cat, sound, mine, name, use, parts,
        shapes.mapIndexed { i, s -> if (paintRule[i] < 0) s else s.filled(colors[paintRule[i]] ?: WHITE) },
        wheels,
    )

    companion object {
        /** A coloured vehicle's id is this plus the id of the original. */
        const val PAINTED = "paint:"
        const val WHITE = "#ffffff"
    }
}

/** A job of "Let's work": [x], [h] = where the vehicle and its moving part start; one step after another, three times. */
class JobDef(
    val id: String, val x: Float, val h: Float, val steps: List<JobStep>,
    /** Where the arm of the machine bends (picture coordinates), if the job moves it. */
    val joints: Map<String, Offset> = emptyMap(),
)
class JobStep(val drive: Boolean, val to: Float, val key: String)

class PartInfo(val name: L10n, val plural: Boolean)
class Paint(val hex: String, val name: L10n)
class Category(val id: String, val icon: String, val name: L10n)

class VroomData(
    val texts: Map<String, L10n>,
    val categories: List<Category>,
    val parts: Map<String, PartInfo>,
    /** Sound → family of sounds that are alike (for "What's that sound?"). */
    val soundFamilies: Map<String, String>,
    val paints: List<Paint>,
    /** The names of the numbers, from 1. */
    val numbers: List<L10n>,
    /** Groups of vehicles that look alike (for the pairs game). */
    val lookalikes: List<List<String>>,
    val jobs: List<JobDef>,
    /** Things in the scenes of the jobs (a rock, a boat…), drawn around their own (0, 0). */
    val props: Map<String, VehicleArt>,
    vehicles: List<Vehicle>,
) {
    /** The drawn vehicles, then the ones made from photos. */
    var vehicles by mutableStateOf(vehicles)

    fun vehicle(id: String) = vehicles.first { it.id == id }

    companion object {
        /** Reads assets/vroom.json (generated from js/data.js with `npm run android:data`). */
        fun load(context: Context): VroomData {
            val json = JSONObject(context.assets.open("vroom.json").bufferedReader().use { it.readText() })
            val texts = json.getJSONObject("texts").let { o -> o.keys().asSequence().associateWith { l10n(o.getJSONObject(it)) } }
            val categories = json.getJSONArray("categories").objects().map {
                Category(it.getString("id"), it.getString("icon"), l10n(it.getJSONObject("name")))
            }
            val parts = json.getJSONObject("parts").let { o ->
                o.keys().asSequence().associateWith { k ->
                    val p = o.getJSONObject(k)
                    PartInfo(l10n(p), p.optBoolean("pl", false))
                }
            }
            val vehicles = json.getJSONArray("vehicles").objects().map { v ->
                Vehicle(
                    id = v.getString("id"), cat = v.getString("cat"), sound = v.getString("sound"),
                    mine = v.optBoolean("mine", false),
                    name = l10n(v.getJSONObject("name")), use = l10n(v.getJSONObject("use")),
                    parts = v.getJSONArray("parts").let { a -> List(a.length()) { a.getString(it) } },
                    shapes = v.getJSONArray("shapes").objects().map(::shape),
                    fine = v.optJSONArray("fine")?.objects()?.map(::shape),
                    wheels = v.getJSONArray("wheels").let { a -> List(a.length()) { i -> a.getJSONArray(i).let { w -> FloatArray(3) { w.getDouble(it).toFloat() } } } },
                )
            }
            val families = json.getJSONObject("soundFamilies").let { o -> o.keys().asSequence().associateWith { o.getString(it) } }
            val paints = json.getJSONArray("paints").objects().map { Paint(it.getString("hex"), l10n(it.getJSONObject("name"))) }
            return VroomData(texts, categories, parts, families, paints, json.getJSONArray("numbers").objects().map(::l10n),
                json.getJSONArray("lookalikes").let { a -> List(a.length()) { i -> a.getJSONArray(i).let { g -> List(g.length()) { g.getString(it) } } } },
                json.getJSONArray("jobs").objects().map { j ->
                    JobDef(j.getString("id"), j.f("x"), j.f("h"), j.getJSONArray("steps").let { a ->
                        List(a.length()) { i -> a.getJSONArray(i).let { s -> JobStep(s.getString(0) == "x", s.getDouble(1).toFloat(), s.getString(2)) } }
                    }, j.optJSONObject("joints")?.let { o ->
                        o.keys().asSequence().associateWith { k -> o.getJSONArray(k).let { Offset(it.getDouble(0).toFloat(), it.getDouble(1).toFloat()) } }
                    } ?: emptyMap())
                },
                json.getJSONObject("props").let { o -> o.keys().asSequence().associateWith { VehicleArt(o.getJSONArray(it).objects().map(::shape), fine = true) } },
                vehicles,
            )
        }

        private fun l10n(o: JSONObject): L10n = listOf("es", "fr", "en").associateWith { o.optString(it) }

        private fun JSONArray.objects() = List(length()) { getJSONObject(it) }

        private fun JSONObject.f(key: String) = optDouble(key, 0.0).toFloat()
        private fun JSONObject.s(key: String) = if (has(key)) getString(key) else null

        private fun shape(o: JSONObject) = Shape(
            kind = o.getString("k"),
            x = o.f("x"), y = o.f("y"), w = o.f("w"), h = o.f("h"), rx = o.f("rx"),
            cx = o.f("cx"), cy = o.f("cy"), r = o.f("r"), ry = o.f("ry"),
            d = o.s("d"), fill = o.s("fill"), stroke = o.s("stroke"), sw = o.f("sw"),
            part = o.s("part"),
            rot = o.optJSONArray("rot")?.let { a ->
                List(a.length()) { i -> a.getJSONArray(i).let { r -> FloatArray(3) { r.getDouble(it).toFloat() } } }
            } ?: emptyList(),
            size = o.f("size"), text = o.s("text"), anchor = o.s("anchor"), gradient = o.s("g"),
        )
    }
}
