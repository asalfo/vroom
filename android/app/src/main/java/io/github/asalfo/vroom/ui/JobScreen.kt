package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.AppState
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.PartFx
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

val JobGreen = Color(0xFF16907A)

// Scene units: 600 x 460, floor at y = 410. Same numbers and rules as the website (JOB in js/app.js).
private const val SCENE_W = 600f
private const val SCENE_H = 460f
private const val K = 0.6f            // size of the forklift picture
private const val FLOOR = 410f
private const val HMAX = 290f
private const val SPEED = 130f
private const val TIP = 62f           // x where the fork tips reach the box on the floor
private const val GRAB = 97f          // x where it is picked up
private const val EDGE = 160f         // x where the carried box reaches the shelves
private const val DROP = 277f         // x where it is put down
private const val BOX_X = 300f        // left side of the box on the floor
private const val CARRY = 203f        // left side of the carried box, from x
private const val SPOT_X = 480f       // left side of a box on its shelf
private const val TOL = 24f
private val EdgeInk = Color(0xFF2B2B2B)

private enum class BoxColor(val key: String, val color: Color) {
    RED("jobRed", Color(0xFFE53935)), BLUE("jobBlue", Color(0xFF2F7FD6)), YELLOW("jobYellow", Color(0xFFFFC400)),
}

private enum class Move(val label: String, val dx: Int, val dh: Int) {
    BACK("◀", -1, 0), AHEAD("▶", 1, 0), UP("▲", 0, 1), DOWN("▼", 0, -1),
}

/** One game: three boxes, three shelves. [x] = how far the forklift has driven, [h] = how high the forks are. */
private class JobGame(val app: AppState, val scope: CoroutineScope) {
    val shelf: Map<BoxColor, Float> = BoxColor.entries.zip(listOf(30f, 145f, 260f).shuffled()).toMap()
    private val todo = BoxColor.entries.shuffled().toMutableList()
    val stored = mutableStateListOf<BoxColor>()

    var x by mutableFloatStateOf(0f)
    var h by mutableFloatStateOf(0f)
    var box by mutableStateOf(todo.removeAt(0))
    var carrying by mutableStateOf(false)
    /** The forklift is going back by itself. */
    var auto by mutableStateOf(false)
    var won by mutableStateOf(false)
    var heldX = 0
    var heldH = 0

    private var lastHint = 0L
    private val lastSound = mutableMapOf<String, Long>()

    val goal get() = shelf.getValue(box)
    private val aligned get() = abs(h - goal) <= TOL

    /** The button to press next (it glows). */
    val next: Move?
        get() = when {
            auto -> null
            !carrying -> if (h >= 14f) Move.DOWN else Move.AHEAD
            x > EDGE || aligned -> Move.AHEAD
            h < goal -> Move.UP
            else -> Move.DOWN
        }

    fun sayJob(queue: Boolean = false) = app.say(app.t(box.key), queue = queue)

    private fun now() = System.nanoTime() / 1_000_000

    private fun sound(name: String, every: Long) {
        val last = lastSound[name]
        if (last == null || now() - last > every) { lastSound[name] = now(); app.sounds.play(name) }
    }

    private fun hint(key: String) {
        if (now() - lastHint < 2500) return
        lastHint = now()
        app.sounds.play("oops"); app.say(app.t(key))
    }

    fun frame(dt: Float) {
        if (!auto && (heldX != 0 || heldH != 0)) {
            if (heldX > 0) sound("engine", 2500) else if (heldX < 0) sound("beep", 1500)
            if (heldH != 0) sound("hum", 2500)
            move(heldX * SPEED * dt, heldH * SPEED * dt)
        }
        if (carrying && x > EDGE) h += (goal - h) * min(1f, dt * 8)
    }

    fun move(dx: Float, dh: Float) {
        if (auto) return
        // forks are free to move, except under the box or inside the shelves
        if (!(if (carrying) x > EDGE else x > TIP)) h = (h + dh).coerceIn(0f, HMAX)
        var nx = max(0f, x + dx)
        if (!carrying) {
            if (nx > TIP && x <= TIP) {
                if (h >= 14f) { nx = TIP; hint("jobLower") } else h = 0f
            }
            if (nx >= GRAB) { nx = GRAB; carrying = true; app.sounds.play("clank") }
        } else if (nx > EDGE && x <= EDGE && !aligned) {
            nx = EDGE; hint(if (h < goal) "jobHigher" else "jobLower")
        }
        x = min(nx, DROP)
        if (carrying && x >= DROP) putDown()
    }

    private fun putDown() {
        auto = true
        carrying = false
        stored += box
        app.sounds.play("pop"); app.addStar(); app.say(app.bravo())
        val fromX = x
        val fromH = h
        scope.launch {
            Animatable(0f).animateTo(1f, tween(1800, easing = LinearEasing)) { // back to the start by itself
                x = fromX * (1 - value)
                h = fromH * (1 - ((value - 0.6f) / 0.4f).coerceIn(0f, 1f)) // forks only come down once clear of the shelves
            }
            if (todo.isNotEmpty()) {
                box = todo.removeAt(0)
                auto = false
                sayJob(queue = true)
            } else {
                won = true
                app.sounds.play("win"); app.celebrate()
                app.say(app.t("jobDone"), queue = true)
            }
        }
    }
}

/** "A trabajar": drive the K5 forklift and put each box on the shelf of its colour. */
@Composable
fun JobScreen() {
    var round by remember { mutableIntStateOf(0) }
    key(round) { JobRound { round++ } }
}

@Composable
private fun JobRound(onReplay: () -> Unit) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val v = app.data.vehicle("forkliftk5")
    val game = remember { JobGame(app, scope) }
    val next by remember { derivedStateOf { game.next } }
    LaunchedEffect(Unit) {
        game.sayJob()
        var last = withFrameNanos { it }
        while (true) withFrameNanos { now ->
            game.frame(min(0.05f, (now - last) / 1e9f))
            last = now
        }
    }
    Box(Modifier.fillMaxSize()) {
        BoxWithConstraints(Modifier.fillMaxSize().then(ScreenPad)) {
            val wide = maxWidth > maxHeight
            Column(Modifier.fillMaxSize()) {
                Header(app::back) {
                    Text(
                        "🔊 ${app.t(game.box.key)}", style = big(22), textAlign = TextAlign.Center,
                        modifier = Modifier.clip(RoundedCornerShape(26.dp)).background(Color.White)
                            .clickable { game.sayJob() }.padding(horizontal = 18.dp, vertical = 10.dp),
                    )
                }
                if (wide) Row(Modifier.weight(1f).padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { Hold(game, Move.BACK, next); Hold(game, Move.AHEAD, next) }
                    Site(game, v, Modifier.weight(1f).fillMaxHeight())
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { Hold(game, Move.UP, next); Hold(game, Move.DOWN, next) }
                } else {
                    Site(game, v, Modifier.weight(1f).fillMaxWidth())
                    Row(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 16.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        for (m in Move.entries) Hold(game, m, next)
                    }
                }
            }
        }
        if (game.won) JobWin(v, onReplay)
    }
}

@Composable
private fun Hold(game: JobGame, m: Move, next: Move?) = HoldButton(m.label, m == next) { down ->
    if (m.dx != 0) { if (down) game.heldX = m.dx else if (game.heldX == m.dx) game.heldX = 0 }
    else if (down) game.heldH = m.dh else if (game.heldH == m.dh) game.heldH = 0
}

/** A big button that works while it is held down; it glows when it is the one to press. */
@Composable
fun HoldButton(label: String, glow: Boolean, onHold: (Boolean) -> Unit) {
    var down by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(24.dp)
    Box(
        Modifier.size(78.dp).padding(2.dp)
            .background(if (glow) Color(0xFFFFE066) else Color.White, shape)
            .border(if (down || glow) 5.dp else 3.dp, if (down || glow) Orange else Shadow, shape)
            .pointerInput(Unit) {
                awaitEachGesture {
                    val d = awaitFirstDown()
                    d.consume()
                    down = true
                    onHold(true)
                    try {
                        while (true) {
                            val c = awaitPointerEvent().changes.firstOrNull { it.id == d.id } ?: break
                            c.consume()
                            if (!c.pressed) break
                        }
                    } finally {
                        down = false
                        onHold(false)
                    }
                }
            },
        contentAlignment = Alignment.Center,
    ) { Text(label, style = big(32)) }
}

/** The warehouse. Dragging a finger on it also works: sideways drives, up and down moves the forks. */
@Composable
private fun Site(game: JobGame, v: Vehicle, modifier: Modifier) {
    Canvas(
        modifier.clip(RoundedCornerShape(24.dp)).background(Color(0xFFF3EAD8)).pointerInput(game) {
            detectDragGestures { change, d ->
                change.consume()
                val k = min(size.width / SCENE_W, size.height / SCENE_H)
                game.move(d.x / k, -d.y / k)
            }
        },
    ) {
        val k = min(size.width / SCENE_W, size.height / SCENE_H)
        withTransform({
            translate((size.width - SCENE_W * k) / 2, size.height - SCENE_H * k)
            scale(k, k, Offset.Zero)
        }) { drawSite(game, v) }
    }
}

private fun DrawScope.drawSite(g: JobGame, v: Vehicle) {
    // a window and a lamp on the wall (seen on tall screens)
    val wood = Color(0xFF8A6D4B)
    drawRoundRect(Color(0xFFBFE9FF), Offset(60f, -250f), Size(300f, 180f), CornerRadius(8f))
    drawOval(Color.White, Offset(97f, -201f), Size(76f, 32f))
    drawOval(Color.White, Offset(256f, -154f), Size(68f, 28f))
    drawRoundRect(wood, Offset(60f, -250f), Size(300f, 180f), CornerRadius(8f), style = Stroke(10f))
    drawLine(wood, Offset(210f, -250f), Offset(210f, -70f), 10f)
    drawLine(wood, Offset(60f, -160f), Offset(360f, -160f), 10f)
    drawLine(Color(0xFF5D6B78), Offset(520f, -3000f), Offset(520f, -190f), 5f)
    drawArc(JobGreen, 180f, 180f, true, Offset(470f, -190f), Size(100f, 90f))
    drawOval(Color(0xFFFFE066), Offset(470f, -154f), Size(100f, 18f))

    drawRect(Color(0xFF9AA3AB), Offset(-3000f, FLOOR), Size(6600f, 60f))
    drawRect(Color(0xFFFFC400), Offset(-3000f, 432f), Size(6600f, 6f))
    for (px in listOf(452f, 588f)) drawLine(Color(0xFF5D6B78), Offset(px, 40f), Offset(px, FLOOR), 10f)
    for ((c, height) in g.shelf) block(444f, FLOOR - height, 152f, 13f, c.color)
    for (c in g.stored) drawBox(SPOT_X, FLOOR - g.shelf.getValue(c), c.color)
    if (!g.auto) {
        val at = Offset(SPOT_X, FLOOR - g.goal - 91f)
        drawRoundRect(Color(0x88FFFFFF), at, Size(76f, 91f), CornerRadius(6f))
        drawRoundRect(EdgeInk, at, Size(76f, 91f), CornerRadius(6f), style = Stroke(3f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 7f))))
    }
    withTransform({ translate(g.x, FLOOR - 162f); scale(K, K, Offset.Zero) }) {
        // the mast stretches: two copies of it slide up behind
        for (f in listOf(1f, 0.5f)) {
            withTransform({ translate(0f, -max(0f, g.h - 55f) / K * f) }) { v.art.drawPiece(this, "mast", one = false) }
        }
        v.art.drawRaw(this, fx = { part ->
            when (part) {
                "forks" -> PartFx(dy = -g.h / K)
                "wheel" -> PartFx(roll = g.x / 22.8f * 57.3f)
                else -> null
            }
        })
    }
    if (g.carrying) drawBox(g.x + CARRY, FLOOR - g.h, g.box.color)
    else if (!g.auto) drawBox(BOX_X, FLOOR, g.box.color)
}

/** A box on its pallet; [left], [bottom] is its bottom left corner. */
private fun DrawScope.drawBox(left: Float, bottom: Float, color: Color) {
    block(left + 2f, bottom - 20f, 12f, 20f, Color(0xFFA9763F))
    block(left + 62f, bottom - 20f, 12f, 20f, Color(0xFFA9763F))
    block(left, bottom - 27f, 76f, 8f, Color(0xFFC8935A))
    block(left + 3f, bottom - 91f, 70f, 64f, color)
    drawLine(Color(0x44000000), Offset(left + 3f, bottom - 59f), Offset(left + 73f, bottom - 59f), 5f)
    drawLine(Color(0x44000000), Offset(left + 38f, bottom - 91f), Offset(left + 38f, bottom - 27f), 5f)
}

private fun DrawScope.block(x: Float, y: Float, w: Float, h: Float, color: Color) {
    drawRoundRect(color, Offset(x, y), Size(w, h), CornerRadius(3f))
    drawRoundRect(EdgeInk, Offset(x, y), Size(w, h), CornerRadius(3f), style = Stroke(3f))
}

@Composable
fun JobWin(v: Vehicle, onReplay: () -> Unit) {
    val app = LocalApp.current
    Box(
        Modifier.fillMaxSize().background(Color(0x55000000)).pointerInput(Unit) { awaitEachGesture { awaitFirstDown().consume() } },
        contentAlignment = Alignment.Center,
    ) {
        BoxWithConstraints {
            val short = maxHeight < 500.dp
            Column(
                Modifier.widthIn(max = 460.dp).fillMaxWidth(0.9f).background(Color.White, RoundedCornerShape(30.dp)).padding(if (short) 10.dp else 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                VehiclePicture(v, Modifier.fillMaxWidth(if (short) 0.4f else 0.8f).aspectRatio(4f / 3f))
                Text(app.t("jobDone").substringBefore("!") + "!", style = big(32), textAlign = TextAlign.Center)
                Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                    Chunky(onReplay, Modifier.size(90.dp, 80.dp)) { Text("🔁", style = big(38)) }
                    Chunky({ app.go(Screen.JobPick) }, Modifier.size(90.dp, 80.dp)) { Text("📦", style = big(38)) }
                    Chunky({ app.go(Screen.Home) }, Modifier.size(90.dp, 80.dp)) { Text("🏠", style = big(38)) }
                }
            }
        }
    }
}
