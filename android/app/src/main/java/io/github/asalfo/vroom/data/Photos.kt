package io.github.asalfo.vroom.data

import android.content.Context
import android.graphics.Bitmap
import org.json.JSONObject
import java.io.File

/**
 * Vehicles made from a photo. They stay on this phone and are never sent anywhere:
 * photos/<id>.png is the cut-out picture, photos/<id>.json says what it looks like and its name.
 */
class Photos(context: Context, private val data: VroomData) {

    private val dir = File(context.filesDir, "photos").apply { mkdirs() }

    init {
        dir.listFiles { f -> f.extension == "json" }?.sortedBy { it.name }?.forEach { f ->
            runCatching {
                val o = JSONObject(f.readText())
                data.vehicles += build(f.nameWithoutExtension, o.getString("like"), o.optString("name"))
            }
        }
    }

    /** Everything but the picture and the name comes from the vehicle it looks like. */
    private fun build(id: String, like: String, name: String): Vehicle {
        val model = data.vehicles.firstOrNull { it.id == like } ?: data.vehicle("car")
        val names = model.name.mapValues { (l, n) ->
            val base = name.ifEmpty { my(n, l) }
            generateSequence(1) { it + 1 }.map { if (it == 1) base else "$base $it" }
                .first { text -> data.vehicles.none { it.name[l].equals(text, ignoreCase = true) } }
        }
        return Vehicle(
            id, model.cat, model.sound, mine = true, names, model.use, parts = emptyList(), shapes = emptyList(), wheels = emptyList(),
            photo = File(dir, "$id.png"), like = model.id,
        )
    }

    fun add(picture: Bitmap, like: Vehicle, name: String): Vehicle? {
        val id = "photo${System.currentTimeMillis()}"
        val png = File(dir, "$id.png")
        val json = File(dir, "$id.json")
        return runCatching {
            check(png.outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) })
            json.writeText(JSONObject().put("like", like.id).put("name", name.trim()).toString())
            build(id, like.id, name.trim()).also { data.vehicles += it }
        }.onFailure { png.delete(); json.delete() }.getOrNull()
    }

    fun remove(v: Vehicle) {
        data.vehicles -= v
        File(dir, "${v.id}.json").delete()
        File(dir, "${v.id}.png").delete()
    }

    private companion object {
        /** "el coche" → "mi coche", "la voiture" → "ma voiture", "car" → "my car" */
        fun my(n: String, lang: String) = when (lang) {
            "es" -> n.replace(Regex("^(el|la) "), "mi ").replace(Regex("^(los|las) "), "mis ")
            "fr" -> n.replace(Regex("^(le |l['’])"), "mon ").replace(Regex("^la "), "ma ").replace(Regex("^les "), "mes ")
            else -> "my $n"
        }
    }
}
