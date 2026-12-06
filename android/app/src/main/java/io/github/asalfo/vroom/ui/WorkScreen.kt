package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.AppState
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.JobDef
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.PartFx
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sign
import kotlin.math.sin

// The jobs of "Let's work" besides the forklift's. Same scene and numbers as the website (work() in js/app.js).
private const val F = 410f
private const val Z = 0.6f
private const val TIMES = 3
private val Dark = Color(0xFF2B2B2B)
private val Sand = Color(0xFFC8A165)
private val SandEdge = Color(0xFF8A6A3A)
private val Straw = Color(0xFFF2C84B)
private val StrawEdge = Color(0xFFB98A1C)

/** Which machine do we work with today? */
@Composable
fun JobPickScreen() {
    val app = LocalApp.current
    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back) { Text(app.t("job"), style = big(28)) }
        LazyVerticalGrid(
            GridCells.Adaptive(160.dp), Modifier.weight(1f),
            contentPadding = PaddingValues(top = 4.dp, bottom = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(listOf("forkliftk5") + app.data.jobs.map { it.id }) { id ->
                val v = app.data.vehicle(id)
                Chunky({ app.go(if (id == "forkliftk5") Screen.Job else Screen.Work(id)) }, shape = RoundedCornerShape(24.dp)) {
                    Column(Modifier.padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        VehiclePicture(v, Modifier.fillMaxWidth().aspectRatio(4f / 3f))
                        Text(cap(app.vName(v)), style = big(19), textAlign = TextAlign.Center, modifier = Modifier.padding(bottom = 4.dp))
                    }
                }
            }
        }
    }
}

private enum class Phase { PLAY, POUR, BACK, WON }

private class WorkGame(val app: AppState, val scope: CoroutineScope, val def: JobDef) {
    var x by mutableFloatStateOf(def.x)
    var h by mutableFloatStateOf(def.h)
    var step by mutableIntStateOf(0)
    var count by mutableIntStateOf(0)
    var phase by mutableStateOf(Phase.PLAY)
    /** While pouring, 0..1. */
    var p by mutableFloatStateOf(0f)
    var showWin by mutableStateOf(false)
    var heldX = 0
    var heldH = 0
    private var from by mutableFloatStateOf(def.x)
    private val lastSound = mutableMapOf<String, Long>()

    val cur get() = def.steps[min(step, def.steps.lastIndex)]
    val text get() = app.t(cur.key)

    /** Is this the button to press now? */
    fun glows(drive: Boolean, dir: Int) = phase == Phase.PLAY && cur.drive == drive && sign(cur.to - from).toInt() == dir

    fun begin(queue: Boolean) {
        from = if (cur.drive) x else h
        app.say(text, queue = queue)
    }

    private fun sound(name: String, every: Long) {
        val now = System.nanoTime() / 1_000_000
        val last = lastSound[name]
        if (last == null || now - last > every) { lastSound[name] = now; app.sounds.play(name) }
    }

    fun frame(dt: Float) {
        if (phase != Phase.PLAY || (heldX == 0 && heldH == 0)) return
        if (heldX > 0) sound("engine", 2500) else if (heldX < 0) sound("beep", 1500)
        if (heldH != 0) sound("hum", 2500)
        move(heldX * 130f * dt, heldH * 0.6f * dt)
    }

    fun move(dx: Float, dh: Float) {
        if (phase != Phase.PLAY) return
        val s = cur
        val value = ((if (s.drive) x + dx else h + dh)).coerceIn(min(from, s.to), max(from, s.to))
        val there = abs(value - s.to) <= if (s.drive) 1f else 0.02f
        if (s.drive) x = if (there) s.to else value else h = if (there) s.to else value
        if (!there) return
        app.sounds.play("clank")
        if (step < def.steps.lastIndex) { step++; begin(queue = true) } else finish()
    }

    private fun finish() {
        phase = Phase.POUR
        p = 0f
        scope.launch {
            Animatable(0f).animateTo(1f, tween(if (def.id == "combine") 300 else 1300, easing = LinearEasing)) { p = value }
            count++
            app.sounds.play("pop"); app.addStar(); app.say(app.bravo())
            p = 0f
            if (count < TIMES) {
                phase = Phase.BACK
                val x0 = x
                val h0 = h
                Animatable(0f).animateTo(1f, tween(1600, easing = LinearEasing)) { x = x0 + (def.x - x0) * value; h = h0 + (def.h - h0) * value }
                step = 0
                phase = Phase.PLAY
                begin(queue = true)
            } else {
                phase = Phase.WON
                app.sounds.play("win"); app.celebrate()
                app.say(app.t("workDone"), queue = true)
                delay(900)
                showWin = true
            }
        }
    }
}

@Composable
fun WorkScreen(id: String) {
    var round by remember { mutableIntStateOf(0) }
    key(round) { WorkRound(id) { round++ } }
}

@Composable
private fun WorkRound(id: String, onReplay: () -> Unit) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val v = app.data.vehicle(id)
    val other = app.data.vehicle("dumptruck")
    val game = remember { WorkGame(app, scope, app.data.jobs.first { it.id == id }) }
    LaunchedEffect(Unit) {
        game.begin(queue = false)
        var last = withFrameNanos { it }
        while (true) withFrameNanos { now ->
            game.frame(min(0.05f, (now - last) / 1e9f))
            last = now
        }
    }
    val drive: @Composable (Int) -> Unit = { d ->
        HoldButton(if (d < 0) "◀" else "▶", game.glows(true, d)) { if (it) game.heldX = d else if (game.heldX == d) game.heldX = 0 }
    }
    val lift: @Composable (Int) -> Unit = { d ->
        HoldButton(if (d > 0) "▲" else "▼", game.glows(false, d)) { if (it) game.heldH = d else if (game.heldH == d) game.heldH = 0 }
    }
    Box(Modifier.fillMaxSize()) {
        BoxWithConstraints(Modifier.fillMaxSize().then(ScreenPad)) {
            val wide = maxWidth > maxHeight
            Column(Modifier.fillMaxSize()) {
                Header(app::back) {
                    Text(
                        "🔊 ${game.text}", style = big(22), textAlign = TextAlign.Center,
                        modifier = Modifier.clip(RoundedCornerShape(26.dp)).background(Color.White)
                            .clickable { if (game.phase == Phase.PLAY) app.say(game.text) }.padding(horizontal = 18.dp, vertical = 10.dp),
                    )
                }
                if (wide) Row(Modifier.weight(1f).padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { drive(-1); drive(1) }
                    WorkSite(game, v, other, Modifier.weight(1f).fillMaxHeight())
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { lift(1); lift(-1) }
                } else {
                    WorkSite(game, v, other, Modifier.weight(1f).fillMaxWidth())
                    Row(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 16.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        drive(-1); drive(1); lift(1); lift(-1)
                    }
                }
            }
        }
        if (game.showWin) JobWin(v, onReplay)
    }
}

@Composable
private fun WorkSite(game: WorkGame, v: Vehicle, other: Vehicle, modifier: Modifier) {
    Canvas(
        modifier.clip(RoundedCornerShape(24.dp)).background(Brush.verticalGradient(listOf(Color(0xFF9FDCFF), Color(0xFFE4F6FF))))
            .pointerInput(game) {
                detectDragGestures { change, d ->
                    change.consume()
                    val k = min(size.width / 600f, size.height / 460f)
                    game.move(d.x / k, -d.y / k / 150f)
                }
            },
    ) {
        val k = min(size.width / 600f, size.height / 460f)
        withTransform({
            translate((size.width - 600f * k) / 2, size.height - 460f * k)
            scale(k, k, Offset.Zero)
        }) { drawWork(game, v, other) }
    }
}

private fun poly(vararg xy: Float) = Path().apply {
    moveTo(xy[0], xy[1])
    for (i in 2 until xy.size step 2) lineTo(xy[i], xy[i + 1])
    close()
}

private fun DrawScope.vehicle(v: Vehicle, x: Float, fx: (String) -> PartFx?) =
    withTransform({ translate(x, F - 162f); scale(Z, Z, Offset.Zero) }) { v.art.drawRaw(this, fx = fx) }

private fun DrawScope.bale(x: Float, bottom: Float) {
    drawRoundRect(Straw, Offset(x - 32, bottom - 44), Size(64f, 44f), CornerRadius(8f))
    for (d in listOf(-12f, 12f)) drawLine(StrawEdge, Offset(x + d, bottom - 44), Offset(x + d, bottom), 3f)
    drawRoundRect(Dark, Offset(x - 32, bottom - 44), Size(64f, 44f), CornerRadius(8f), style = Stroke(3f))
}

private fun DrawScope.lump(x: Float, y: Float, r: Float) {
    val at = Offset(x - r, y - r * 0.7f)
    val s = Size(r * 2, r * 1.4f)
    drawOval(Sand, at, s)
    drawOval(SandEdge, at, s, style = Stroke(3f))
}

private fun DrawScope.pouring(p: Float, ax: Float, ay: Float, bx: Float, by: Float) {
    for (o in listOf(0f, 0.25f, 0.5f, 0.75f)) {
        val f = (p * 4 + o) % 1f
        lump(ax + (bx - ax) * f, ay + (by - ay) * f * f, 9f)
    }
}

private fun DrawScope.drawWork(g: WorkGame, v: Vehicle, other: Vehicle) {
    val play = g.phase == Phase.PLAY
    val pour = g.phase == Phase.POUR
    val full = (g.count + if (pour) g.p else 0f) / TIMES
    drawCircle(Color(0xFFFFD94A), 34f, Offset(60f, 60f))
    val hills = Path().apply {
        moveTo(-3000f, F); lineTo(3600f, F); lineTo(3600f, 360f)
        quadraticTo(2000f, 300f, 600f, 350f); quadraticTo(430f, 300f, 300f, 345f)
        quadraticTo(120f, 290f, -100f, 350f); quadraticTo(-1500f, 300f, -3000f, 360f); close()
    }
    drawPath(hills, Color(0xFFB9DD8C))
    val earth = if (g.def.id == "dumptruck" || g.def.id == "excavator") Color(0xFFB98D5A) else Color(0xFFA9B85A)
    drawRect(earth, Offset(-3000f, F), Size(6600f, 60f))
    when (g.def.id) {
        "tractortrailer" -> {
            val barn = poly(430f, 410f, 430f, 280f, 515f, 215f, 600f, 280f, 600f, 410f)
            drawPath(barn, Color(0xFFC0392B)); drawPath(barn, Dark, style = Stroke(4f))
            drawLine(Color.White, Offset(420f, 286f), Offset(515f, 210f), 9f)
            drawLine(Color.White, Offset(515f, 210f), Offset(610f, 286f), 9f)
            drawRect(Color(0xFF5A2A20), Offset(468f, 318f), Size(94f, 92f))
            if (play && g.step < 2) {
                val y = 322f - g.h * 110f
                drawLine(Color(0xFF555555), Offset(120f, -3000f), Offset(120f, y - 44f), 5f)
                bale(120f, y)
            } else if (play) bale(g.x + 60f, 322f)
            else if (pour) bale(g.x + 60f + (455f - g.x) * g.p, 322f + 84f * g.p - sin(g.p * PI.toFloat()) * 90f)
            vehicle(v, g.x) { if (it == "hay") PartFx(hidden = true) else null }
        }
        "dumptruck" -> {
            drawPath(poly(20f, 408f, 140f, 408f, 128f, 452f, 32f, 452f), Color(0xFF5F3F22))
            if (full > 0f) {
                val y = 452f - 44f * full
                val w = 48f + 12f * full
                drawPath(poly(80f - w, y, 80f + w, y, 128f, 452f, 32f, 452f), Sand)
            }
            val bed = PartFx(degrees = -42f * g.h, pivot = Offset(52f, 212f))
            vehicle(v, g.x) {
                when (it) {
                    "bed" -> bed
                    "sand" -> bed.copy(hidden = !(play || (pour && g.p < 0.6f)))
                    else -> null
                }
            }
            if (pour) pouring(g.p, g.x + 18f, 345f, 85f, 440f)
        }
        "excavator" -> {
            vehicle(other, 372f) { if (it == "sand") PartFx(scaleY = full, fromBottom = true, hidden = full < 0.02f) else null }
            if (play && g.step == 0) {
                val heap = Path().apply { moveTo(168f, F); quadraticTo(214f, F - 78f, 262f, F); close() }
                drawPath(heap, Sand); drawPath(heap, SandEdge, style = Stroke(3f))
            }
            val a = 15f - 70f * g.h
            val arm = PartFx(degrees = a, pivot = Offset(214f, 174f))
            vehicle(v, g.x) { if (it == "arm" || it == "bucket") arm else null }
            val r = a * PI.toFloat() / 180f
            val bx = g.x + (214f + 136f * cos(r) + 24f * sin(r)) * Z
            val by = F - 162f + (174f + 136f * sin(r) - 24f * cos(r)) * Z
            if (play && g.step > 0) lump(bx, by, 17f)
            else if (pour) pouring(g.p, bx, by + 20f, 450f, 310f)
        }
        "combine" -> {
            var wx = 262f
            while (wx < 600f) {
                if (!play || g.x + 228f > wx) drawLine(Color(0xFFC99A2E), Offset(wx, F), Offset(wx, F - 12f), 4f)
                else {
                    drawLine(Color(0xFFC99A2E), Offset(wx, F), Offset(wx, F - 62f), 4f)
                    drawOval(Straw, Offset(wx - 5f, F - 83f), Size(10f, 30f))
                    drawOval(StrawEdge, Offset(wx - 5f, F - 83f), Size(10f, 30f), style = Stroke(2f))
                }
                wx += 13f
            }
            vehicle(v, g.x) { if (it == "reel") PartFx(dy = -34f * g.h) else null }
        }
    }
    for (k in 0 until TIMES) {
        val at = Offset(260f + k * 40f, 30f)
        drawCircle(if (k < g.count) Green else Color.White, 13f, at)
        drawCircle(Dark, 13f, at, style = Stroke(3f))
    }
}
