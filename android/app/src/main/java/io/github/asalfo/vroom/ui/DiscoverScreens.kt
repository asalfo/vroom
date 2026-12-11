package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.LANGS
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.PartFx

/** "Descubrir": all vehicles by category. */
@Composable
fun ExploreScreen() {
    val app = LocalApp.current
    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back)
        CategoryChips()
        VehicleGrid(Modifier.weight(1f)) { app.go(Screen.Detail(it.id)) }
    }
}

/** One vehicle: names in 3 languages, its parts, its sound, what it does. */
@Composable
fun DetailScreen(id: String, garage: Boolean = false) {
    val app = LocalApp.current
    // (just deleted: the screen is on its way out)
    val v = app.vehicleOrNull(id) ?: return
    val list = if (garage) app.garage() else app.inCat().ifEmpty { app.data.vehicles }
    val idx = list.indexOf(v).coerceAtLeast(0)
    var selected by remember(id) { mutableStateOf<String?>(null) }

    // the parts gently pulse twice when the vehicle appears, to show they can be touched
    val pulse = remember(id) { Animatable(1f) }
    LaunchedEffect(id) {
        app.say(cap(app.vName(v)))
        repeat(2) {
            pulse.animateTo(1.06f, tween(500))
            pulse.animateTo(1f, tween(500))
        }
    }

    BoxWithConstraints(Modifier.fillMaxSize().then(ScreenPad)) {
        val wide = maxWidth > maxHeight * 1.3f
        Column(Modifier.fillMaxSize()) {
            TopBar(app::back) { if (wide) NameButtons(v) }
            if (!wide) NameButtons(v)
            val prev = { app.go(Screen.Detail(list[(idx - 1 + list.size) % list.size].id, garage)) }
            val next = { app.go(Screen.Detail(list[(idx + 1) % list.size].id, garage)) }
            Row(Modifier.weight(1f).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                if (wide) Arrow("◀", prev)
                Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = Alignment.TopCenter) {
                    VehiclePicture(
                        v, Modifier.fillMaxSize().padding(6.dp),
                        glow = setOfNotNull(selected),
                        fx = { if (pulse.value != 1f) PartFx(scale = pulse.value) else null },
                    ) { part ->
                        selected = part
                        if (part != null) app.say(cap(app.pName(part)))
                    }
                    selected?.let { PartBubble(it) }
                }
                if (wide) {
                    Arrow("▶", next)
                    Column(Modifier.padding(start = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { Actions(v.id) }
                }
            }
            if (!wide) Row(
                Modifier.fillMaxWidth().padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Arrow("◀", prev)
                Actions(v.id)
                Arrow("▶", next)
            }
        }
    }
}

@Composable
private fun Arrow(label: String, onClick: () -> Unit) =
    Chunky(onClick, Modifier.size(64.dp), shape = CircleShape) { Text(label, style = big(26)) }

@Composable
private fun NameButtons(v: io.github.asalfo.vroom.data.Vehicle) {
    val app = LocalApp.current
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        for (l in LANGS) {
            val on = l.id == app.lang
            Box(
                Modifier
                    .then(if (on) Modifier.background(Orange, RoundedCornerShape(23.dp)).padding(4.dp) else Modifier.padding(4.dp))
                    .clip(RoundedCornerShape(20.dp))
                    .background(if (on) Color.White else Color(0x99FFFFFF))
                    .clickable { app.say(cap(app.vName(v, l.id)), l.id) }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
            ) { Text("${l.flag} ${cap(app.vName(v, l.id))} 🔊", style = big(if (on) 28 else 19)) }
        }
    }
}

/** The name of the touched part in the three languages; tap a line to hear it. */
@Composable
private fun PartBubble(part: String) {
    val app = LocalApp.current
    Column(
        Modifier.padding(top = 4.dp).shadow(10.dp, RoundedCornerShape(22.dp)).background(Color.White, RoundedCornerShape(22.dp)).padding(8.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        for (l in LANGS) {
            val on = l.id == app.lang
            Text(
                "${l.flag}  ${cap(app.pName(part, l.id))}",
                style = big(if (on) 26 else 19),
                modifier = Modifier.clip(RoundedCornerShape(14.dp))
                    .background(if (on) Color(0xFFFFF3C4) else Color.Transparent)
                    .clickable { app.say(cap(app.pName(part, l.id)), l.id) }
                    .padding(horizontal = 12.dp, vertical = 5.dp),
            )
        }
    }
}

@Composable
private fun Actions(id: String) {
    val app = LocalApp.current
    val v = app.vehicle(id)
    for ((icon, action) in listOfNotNull(
        "📢" to { app.sounds.play(v.sound) },
        "💬" to { app.say(app.tr(v.use)) },
        if (id.startsWith(Vehicle.PAINTED)) "🎨" to { app.go(Screen.Paint(id.removePrefix(Vehicle.PAINTED))) }
        else "🧩" to { app.go(Screen.Puzzle(v.id)) },
        if (v.photo == null) null else "🗑️" to {
            app.gateTitle = "🗑️ ${cap(app.vName(v))}"
            app.gate = { app.go(Screen.Garage); app.removePhoto(v) }
        },
    )) {
        // four buttons and two arrows must fit on a phone
        if (v.photo != null) Chunky(action, Modifier.size(58.dp, 70.dp)) { Text(icon, style = big(28)) }
        else Chunky(action, Modifier.size(76.dp, 76.dp)) { Text(icon, style = big(36)) }
    }
}
