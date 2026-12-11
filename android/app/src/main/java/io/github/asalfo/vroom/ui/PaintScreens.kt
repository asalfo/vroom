package io.github.asalfo.vroom.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Paint
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.Fit
import kotlin.math.ceil

val PaintBlue = Color(0xFF0E8FAE)

/** "Colorear": choose a vehicle (those already started show their colours). */
@Composable
fun PaintPickScreen() {
    val app = LocalApp.current
    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back) { Text(app.t("paint"), style = big(28)) }
        CategoryChips()
        VehicleGrid(Modifier.weight(1f), look = { app.painted(it.id) ?: it }, show = { it.photo == null }) { app.go(Screen.Paint(it.id)) }
    }
}

/** A blank vehicle: choose a colour, touch (or slide over) its shapes. */
@Composable
fun PaintScreen(id: String) {
    val app = LocalApp.current
    val v = app.data.vehicle(id)
    var brush by remember { mutableStateOf(app.data.paints.first().hex) }
    var colors by remember { mutableStateOf(app.painting(id)?.colors ?: emptyMap()) }
    val undo = remember { mutableStateListOf<Map<Int, String>>() }
    val picture = remember(colors) { v.painted(colors) }
    val intro = app.t("paintGo").replace("{n}", app.vName(v))
    LaunchedEffect(Unit) { app.say(intro) }

    fun change(to: Map<Int, String>) {
        colors = to
        app.savePainting(id, to, app.painting(id)?.done == true)
    }

    fun touch(p: Offset) {
        val i = v.art.shapeAt(p.x, p.y) { v.paintRule[it] >= 0 } ?: return
        val shape = v.paintRule[i]
        if ((colors[shape] ?: Vehicle.WHITE) == brush) return
        app.sounds.play("pop")
        change(colors + (shape to brush))
    }

    fun done() {
        if (colors.isEmpty()) { app.say(intro); return }
        val news = undo.isNotEmpty() || app.painting(id)?.done != true
        app.savePainting(id, colors, true)
        app.garageShow = Vehicle.PAINTED + id
        app.go(Screen.Garage)
        app.sounds.play("win"); app.celebrate()
        if (news) app.addStar()
        app.say(app.t("paintDone"))
    }

    val sheet: @Composable (Modifier) -> Unit = { m ->
        Canvas(
            m.clip(RoundedCornerShape(24.dp)).background(Color(0xFFFFFDF5)).border(4.dp, Shadow, RoundedCornerShape(24.dp)).padding(12.dp)
                .pointerInput(id) {
                    val fit = Fit(Size(size.width.toFloat(), size.height.toFloat()))
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        down.consume()
                        val before = colors
                        var at = fit.toPicture(down.position)
                        touch(at)
                        while (true) {
                            val c = awaitPointerEvent().changes.firstOrNull { it.id == down.id } ?: break
                            c.consume()
                            if (!c.pressed) break
                            val to = fit.toPicture(c.position)
                            val steps = ceil((to - at).getDistance() / 5f).toInt()
                            for (k in 1..steps) touch(at + (to - at) * (k / steps.toFloat()))
                            at = to
                        }
                        if (colors != before) undo += before
                    }
                },
        ) {
            val fit = Fit(size)
            withTransform({ translate(fit.dx, fit.dy); scale(fit.scale, fit.scale, Offset.Zero) }) { picture.art.drawRaw(this, flat = true) }
        }
    }
    val pots: @Composable (Int) -> Unit = { perRow ->
        for (row in app.data.paints.chunked(perRow)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (p in row) Pot(p, p.hex == brush) { brush = p.hex; app.say(cap(app.tr(p.name))) }
            }
        }
    }
    val tools: @Composable () -> Unit = {
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            for ((icon, action) in listOf<Pair<String, () -> Unit>>(
                "↩️" to { if (undo.isNotEmpty()) { app.sounds.play("pop"); change(undo.removeAt(undo.lastIndex)) } },
                "🧽" to { if (colors.isNotEmpty()) { app.sounds.play("scrub"); undo += colors; change(emptyMap()) } },
                "✅" to { done() },
            )) Chunky(action, Modifier.size(84.dp, 68.dp)) { Text(icon, style = big(30)) }
        }
    }

    BoxWithConstraints(Modifier.fillMaxSize().then(ScreenPad)) {
        val wide = maxWidth > maxHeight
        Column(Modifier.fillMaxSize()) {
            TopBar(app::back) { Text(app.t("paint"), style = big(28)) }
            if (wide) Row(Modifier.weight(1f).padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                sheet(Modifier.weight(1f).fillMaxHeight())
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) { pots(4); tools() }
            } else {
                sheet(Modifier.weight(1f).fillMaxWidth())
                Column(
                    Modifier.fillMaxWidth().padding(vertical = 12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
                ) { pots(6); tools() }
            }
        }
    }
}

/** One colour of the palette. */
@Composable
private fun Pot(p: Paint, on: Boolean, onClick: () -> Unit) {
    val color = Color(android.graphics.Color.parseColor(p.hex))
    Box(
        Modifier.size(54.dp).clip(CircleShape).background(if (on) Orange else Color.Transparent).clickable(onClick = onClick)
            .padding(5.dp).background(color, CircleShape).border(3.dp, if (on) Color.White else Shadow, CircleShape),
    )
}
