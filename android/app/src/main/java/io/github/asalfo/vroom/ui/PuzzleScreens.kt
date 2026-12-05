package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import io.github.asalfo.vroom.Ghost
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.Fit
import io.github.asalfo.vroom.draw.VIEW_H
import io.github.asalfo.vroom.draw.VIEW_W
import io.github.asalfo.vroom.draw.VehicleArt
import kotlinx.coroutines.delay
import kotlin.math.ceil
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.roundToInt

/** Choose the level and the vehicle to build. */
@Composable
fun PuzzlePickScreen() {
    val app = LocalApp.current
    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        Header(app::back) { LevelButtons() }
        CategoryChips()
        VehicleGrid(Modifier.weight(1f)) { app.go(Screen.Puzzle(it.id)) }
    }
}

private class Piece(val index: Int, val col: Int, val row: Int, start: Offset, val startScale: Float) {
    var pos by mutableStateOf(start)
    var scale by mutableFloatStateOf(startScale)
    var placed by mutableStateOf(false)
    var dragging by mutableStateOf(false)
    var z by mutableFloatStateOf(1f)
}

@Composable
fun PuzzleScreen(id: String) {
    val app = LocalApp.current
    val v = app.data.vehicle(id)
    var won by remember(id, app.level) { mutableStateOf(false) }
    var round by remember(id) { mutableIntStateOf(0) }
    Box(Modifier.fillMaxSize()) {
    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        Header(app::back) { LevelButtons() }
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth().padding(bottom = 8.dp)) {
            val w = constraints.maxWidth.toFloat()
            val h = constraints.maxHeight.toFloat()
            // a new game whenever the vehicle, the level or the screen size (rotation) changes
            key(id, app.level, w, h, round) {
                PuzzleBoard(v, w, h) { won = true }
            }
        }
    }
    if (won) PuzzleWin(v) { won = false; round++ }
    }
}

@Composable
private fun PuzzleBoard(v: Vehicle, W: Float, H: Float, onWin: () -> Unit) {
    val app = LocalApp.current
    val level = app.level
    val cols = level.cols
    val rows = level.rows
    val density = LocalDensity.current
    val pad = with(density) { 10.dp.toPx() }

    // board on the left (landscape) or on top (portrait); the tray with the pieces takes the rest
    val landscape = W > H * 1.1f
    val bw: Float; val bx: Float; val by: Float
    if (landscape) { bw = min(W * 0.58f, (H - 2 * pad) * 4 / 3); bx = pad; by = (H - bw * 0.75f) / 2 }
    else { bw = min(W - 2 * pad, H * 0.5f * 4 / 3); bx = (W - bw) / 2; by = pad }
    val bh = bw * 0.75f
    val pw = bw / cols
    val ph = bh / rows
    val tray = if (landscape) floatArrayOf(bx + bw + 1.5f * pad, pad, W - bx - bw - 2.5f * pad, H - 2 * pad)
    else floatArrayOf(pad, by + bh + 1.5f * pad, W - 2 * pad, H - by - bh - 2.5f * pad)

    val pieces = remember {
        val total = cols * rows
        // lay the pieces side by side in the tray, shrunk just enough so none overlap
        val gap = pad
        var best = Triple(0f, 1, total)
        for (tc in 1..total) {
            val tr = ceil(total / tc.toFloat()).toInt()
            val s = minOf(1f, (tray[2] - gap * (tc - 1)) / (tc * pw), (tray[3] - gap * (tr - 1)) / (tr * ph))
            if (s > best.first) best = Triple(s, tc, tr)
        }
        val (s, tc, tr) = best
        val cellW = tray[2] / tc
        val cellH = tray[3] / tr
        (0 until total).shuffled().mapIndexed { slot, i ->
            val x = tray[0] + (slot % tc) * cellW + (cellW - pw * s) / 2
            val y = tray[1] + (slot / tc) * cellH + (cellH - ph * s) / 2
            Piece(i, i % cols, i / cols, Offset(x, y), s)
        }
    }
    var zTop by remember { mutableFloatStateOf(10f) }
    var placed by remember { mutableIntStateOf(0) }

    Box(Modifier.fillMaxSize()) {
        // the board with the guide picture and dashed slots
        val px = { f: Float -> with(density) { f.toDp() } }
        Canvas(
            Modifier.offset(px(bx), px(by)).size(px(bw), px(bh))
                .clip(RoundedCornerShape(10.dp)).background(Color(0xFFFFFBE8))
                .border(4.dp, Color(0x22000000), RoundedCornerShape(10.dp))
        ) {
            if (level.ghost != Ghost.NONE) {
                drawIntoCanvas { canvas ->
                    val paint = Paint().apply {
                        alpha = if (level.ghost == Ghost.COLOR) 0.5f else 0.15f
                        if (level.ghost == Ghost.GREY) colorFilter = VehicleArt.GREY
                    }
                    canvas.saveLayer(androidx.compose.ui.geometry.Rect(0f, 0f, size.width, size.height), paint)
                    val fit = Fit(size)
                    withTransform({ translate(fit.dx, fit.dy); scale(fit.scale, fit.scale, Offset.Zero) }) { v.art.drawRaw(this) }
                    canvas.restore()
                }
            }
            val dash = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))
            for (i in 0 until cols * rows) {
                drawRect(
                    Color(0x22000000), Offset((i % cols) * pw, (i / cols) * ph), androidx.compose.ui.geometry.Size(pw, ph),
                    style = Stroke(2.dp.toPx(), pathEffect = dash),
                )
            }
        }

        for (p in pieces) {
            val target = Offset(bx + p.col * pw, by + p.row * ph)
            val k = if (p.dragging || p.placed) 1f else p.scale
            Box(
                Modifier
                    .offset { IntOffset(p.pos.x.roundToInt(), p.pos.y.roundToInt()) }
                    .size(px(pw * k), px(ph * k))
                    .zIndex(if (p.placed) 1f else p.z)
                    .graphicsLayer { val s = if (p.dragging) 1.08f else 1f; scaleX = s; scaleY = s }
                    .then(if (p.placed) Modifier else Modifier.shadow(if (p.dragging) 16.dp else 6.dp, RoundedCornerShape(6.dp)))
                    .clip(RoundedCornerShape(if (p.placed) 0.dp else 6.dp))
                    .background(Color(0xFFFFFBE8))
                    .pointerInput(p) {
                        awaitEachGesture {
                            val down = awaitFirstDown()
                            if (p.placed) return@awaitEachGesture
                            down.consume()
                            // grow to full size, keeping the same spot of the piece under the finger
                            val fx = down.position.x / (pw * p.scale)
                            val fy = down.position.y / (ph * p.scale)
                            val finger = p.pos + down.position
                            val grab = Offset(fx * pw, fy * ph)
                            p.dragging = true
                            p.z = ++zTop
                            p.pos = finger - grab
                            var fingerNow = finger
                            while (true) {
                                val ev = awaitPointerEvent()
                                val change = ev.changes.firstOrNull { it.id == down.id } ?: break
                                if (!change.pressed) break
                                fingerNow += change.positionChange() * 1.08f // undo the 8% "lifted" zoom
                                change.consume()
                                p.pos = Offset(
                                    (fingerNow.x - grab.x).coerceIn(-pw / 2, W - pw / 2),
                                    (fingerNow.y - grab.y).coerceIn(-ph / 2, H - ph / 2),
                                )
                            }
                            p.dragging = false
                            if (hypot(p.pos.x - target.x, p.pos.y - target.y) < maxOf(pw, ph) * level.snap) {
                                p.pos = target
                                p.placed = true
                                app.sounds.play("pop")
                                if (++placed == pieces.size) onWin()
                            }
                        }
                    }
            ) {
                Canvas(Modifier.fillMaxSize()) {
                    val sx = size.width / (VIEW_W / cols)
                    val sy = size.height / (VIEW_H / rows)
                    withTransform({ scale(sx, sy, Offset.Zero); translate(-p.col * VIEW_W / cols, -p.row * VIEW_H / rows) }) {
                        v.art.drawRaw(this)
                    }
                }
            }
        }
    }
}

/** "Well done!" card with the finished vehicle: play again or go to the next one. */
@Composable
private fun PuzzleWin(v: Vehicle, onReplay: () -> Unit) {
    val app = LocalApp.current
    val pop = remember { Animatable(0.5f) }
    LaunchedEffect(v.id) {
        delay(250)
        app.sounds.play("win"); app.celebrate(); app.addStar()
        app.say(app.t("bravo")); app.say(cap(app.vName(v)), queue = true)
        pop.animateTo(1f, tween(400))
        delay(1350)
        app.sounds.play(v.sound)
    }
    val next = app.data.vehicles.let { it[(it.indexOf(v) + 1) % it.size] }
    Box(Modifier.fillMaxSize().background(Color(0x55000000)).pointerInput(Unit) { awaitEachGesture { awaitFirstDown().consume() } }, contentAlignment = Alignment.Center) {
        Column(
            Modifier.widthIn(max = 460.dp).fillMaxWidth(0.9f).graphicsLayer { scaleX = pop.value; scaleY = pop.value }
                .background(Color.White, RoundedCornerShape(30.dp)).padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            VehiclePicture(v, Modifier.fillMaxWidth(0.8f).aspectRatio(4f / 3f))
            Text(cap(app.vName(v)), style = big(32))
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                Chunky(onReplay, Modifier.size(90.dp, 80.dp)) { Text("🔁", style = big(38)) }
                Chunky({ app.go(Screen.Puzzle(next.id)) }, Modifier.size(90.dp, 80.dp)) { Text("▶", style = big(38)) }
            }
        }
    }
}
