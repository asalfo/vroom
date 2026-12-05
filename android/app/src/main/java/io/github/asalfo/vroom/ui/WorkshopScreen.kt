package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.AppState
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.PartFx
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.random.Random

/* "El taller": a vehicle drives onto the lift with one to three problems; the child drags the right
   tool onto it to fix each one, then it drives away happy and the next customer arrives. */

enum class Tool(val key: String, val icon: String?, val sound: String) {
    PUMP("tPump", null, "pump"),     // drawn by hand: there's no good air-pump emoji
    SPONGE("tSponge", "🧽", "scrub"),
    WRENCH("tWrench", "🔧", "clank"),
    FUEL("tFuel", "⛽", "glug"),
}

enum class Problem(val key: String, val tool: Tool) {
    FLAT("pFlat", Tool.PUMP),
    DIRTY("pDirty", Tool.SPONGE),
    SMOKE("pSmoke", Tool.WRENCH),
    FUEL("pFuel", Tool.FUEL),
}

private class Mud(val x: Float, val y: Float, val r: Float, val blobs: List<Triple<Float, Float, Float>>) {
    var left by mutableFloatStateOf(1f) // 1 = all mud, 0 = clean
}

private class Job(val v: Vehicle, val problems: List<Problem>) {
    val fixed = mutableStateListOf<Problem>()
    val pending get() = problems.filter { it !in fixed }
    val mud: List<Mud>
    val smoke: Offset // where the smoke comes out, in picture coordinates

    init {
        val art = v.art
        // mud splashes on the body (anything but the wheels)
        val body = art.partBounds.filterKeys { it != "wheel" }.values.ifEmpty { listOf(art.bounds) }
        mud = List(5) {
            val b = body.random()
            val x = b.left + b.width * (0.2f + Random.nextFloat() * 0.6f)
            val y = b.top + b.height * (0.2f + Random.nextFloat() * 0.6f)
            val r = 14f + Random.nextFloat() * 10f
            Mud(x, y, r, List(3) { Triple((Random.nextFloat() - 0.5f) * r * 1.4f, (Random.nextFloat() - 0.5f) * r * 1.2f, r * (0.45f + Random.nextFloat() * 0.3f)) })
        }
        val engine = art.partBounds["engine"] ?: art.partBounds["exhaust"]
        smoke = engine?.let { Offset(it.center.x, it.top) }
            ?: Offset(art.bounds.left + art.bounds.width * 0.7f, art.bounds.top + art.bounds.height * 0.3f)
    }
}

private val NO_ENGINE = setOf("bicycle", "kickscooter")
private val NOT_IN_GARAGE = setOf("train", "tram", "snowplow") // rails, or a snowy scene drawn behind it

private fun newJob(app: AppState, number: Int, last: String?): Job {
    val v = app.data.vehicles.filter { "wheel" in it.parts && it.id !in NOT_IN_GARAGE && it.id != last }.random()
    val possible = Problem.entries.filter { it == Problem.FLAT || it == Problem.DIRTY || v.id !in NO_ENGINE }
    val count = if (number < 2) 1 else Random.nextInt(1, 4)
    return Job(v, possible.shuffled().take(count))
}

/** Places the vehicle as big as possible with its wheels standing on the bottom edge (the lift). */
private class StageFit(size: Size, art: io.github.asalfo.vroom.draw.VehicleArt) {
    private val b = art.bounds
    val scale = minOf(size.width * 0.92f / b.width, size.height * 0.9f / b.height)
    val dx = size.width / 2 - b.center.x * scale
    val dy = size.height - b.bottom * scale
    fun toPicture(p: Offset) = Offset((p.x - dx) / scale, (p.y - dy) / scale)
}

/** Lets a gesture read a layout's position when the gesture happens. */
private class Ref { var c: LayoutCoordinates? = null }

@Composable
fun WorkshopScreen() {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val density = LocalDensity.current

    var number by remember { mutableIntStateOf(0) }
    var job by remember { mutableStateOf(newJob(app, 0, null)) }
    val drive = remember(job) { Animatable(-1.3f) }      // -1.3 = off screen left, 0 = on the lift, 1.3 = gone right
    val inflate = remember(job) { Animatable(if (Problem.FLAT in job.problems) 0.6f else 1f) }
    val fuel = remember(job) { Animatable(if (Problem.FUEL in job.problems) 0f else 1f) }
    val smokeFade = remember(job) { Animatable(1f) }
    var wrenching by remember(job) { mutableStateOf(false) }
    var arrived by remember(job) { mutableStateOf(false) }
    var touches by remember { mutableIntStateOf(0) }     // any action resets the "help" timer
    var hint by remember(job) { mutableStateOf<Tool?>(null) }

    var dragTool by remember { mutableStateOf<Tool?>(null) }
    var dragAt by remember { mutableStateOf(Offset.Zero) } // window coordinates
    var lastScrub by remember { mutableStateOf(0L) }
    val root = remember { Ref() }
    val car = remember { Ref() }

    fun say(key: String, queue: Boolean = false) = app.say(app.t(key), queue = queue)

    // a customer arrives: drive in with its own sound, then tell what's wrong
    LaunchedEffect(job) {
        app.sounds.play(job.v.sound)
        drive.animateTo(0f, tween(1600, easing = FastOutSlowInEasing))
        arrived = true
        app.say(app.t("arrives").replace("{n}", app.vName(job.v)))
        job.problems.forEach { say(it.key, queue = true) }
    }
    // stuck for a while? the right tool bounces and the problem is said again
    LaunchedEffect(job, touches, job.fixed.size, arrived) {
        hint = null
        if (!arrived || job.pending.isEmpty()) return@LaunchedEffect
        delay(9000)
        val p = job.pending.first()
        hint = p.tool
        say(p.key)
    }
    // everything fixed: celebrate and wave goodbye
    LaunchedEffect(job, job.fixed.size) {
        if (job.fixed.size < job.problems.size) return@LaunchedEffect
        delay(500)
        app.sounds.play("win"); app.celebrate(); app.addStar()
        app.say(app.bravo())
        app.say(app.t("fixed").replace("{n}", app.vName(job.v)), queue = true)
        delay(2600)
        app.sounds.play(job.v.sound)
        drive.animateTo(1.3f, tween(1500, easing = FastOutSlowInEasing))
        number++
        job = newJob(app, number, job.v.id)
    }

    fun fix(p: Problem) {
        if (p in job.fixed) return
        val j = job
        scope.launch {
            when (p) {
                Problem.FLAT -> inflate.animateTo(1f, tween(1300))
                Problem.FUEL -> fuel.animateTo(1f, tween(1400))
                Problem.SMOKE -> { wrenching = true; delay(900); smokeFade.animateTo(0f, tween(500)); wrenching = false }
                Problem.DIRTY -> {}
            }
            if (j !== job) return@launch
            j.fixed.add(p)
            if (j.pending.isNotEmpty()) app.say(app.bravo()) // the last fix gets the big goodbye instead
        }
    }

    /** Where a window position falls on the vehicle picture (null if off the vehicle). */
    fun onCar(window: Offset): Offset? {
        val c = car.c ?: return null
        val local = c.windowToLocal(window)
        val size = Size(c.size.width.toFloat(), c.size.height.toFloat())
        val q = StageFit(size, job.v.art).toPicture(local)
        val b = job.v.art.bounds
        val m = 30f
        return if (q.x in b.left - m..b.right + m && q.y in b.top - m..b.bottom + m) q else null
    }

    fun scrub(window: Offset) {
        if (Problem.DIRTY !in job.pending) return
        val q = onCar(window) ?: return
        var touched = false
        for (m in job.mud) if (m.left > 0f && hypot(q.x - m.x, q.y - m.y) < m.r + 30f) {
            m.left = (m.left - 0.07f).coerceAtLeast(0f); touched = true
        }
        if (touched && System.currentTimeMillis() - lastScrub > 900) {
            lastScrub = System.currentTimeMillis(); app.sounds.play("scrub")
        }
        if (job.mud.all { it.left <= 0f }) { app.sounds.play("pop"); fix(Problem.DIRTY) }
    }

    fun drop(tool: Tool, window: Offset) {
        touches++
        if (!arrived || onCar(window) == null) return
        if (tool == Tool.SPONGE) { scrub(window); if (Problem.DIRTY in job.pending) return }
        val p = job.pending.firstOrNull { it.tool == tool }
        if (p != null) {
            if (tool != Tool.SPONGE) app.sounds.play(tool.sound)
            fix(p)
        } else if (job.pending.isNotEmpty()) {
            app.sounds.play("oops")
            app.say(app.t("useTool").replace("{n}", app.t(job.pending.first().tool.key)))
        }
    }

    BoxWithConstraints(Modifier.fillMaxSize().onGloballyPositioned { root.c = it }) {
        val wide = maxWidth > maxHeight
        val stage: @Composable (Modifier) -> Unit = { m ->
            Garage(m) {
                // the vehicle with its problems, sliding in and out
                BoxWithConstraints(Modifier.fillMaxSize().padding(top = 24.dp, bottom = 44.dp)) {
                    val w = constraints.maxWidth.toFloat()
                    val smokeT by rememberInfiniteTransition(label = "smoke").animateFloat(
                        0f, 1f, infiniteRepeatable(tween(1800, easing = LinearEasing), RepeatMode.Restart), label = "t",
                    )
                    Canvas(
                        Modifier.fillMaxSize().graphicsLayer { translationX = drive.value * w }
                            .onGloballyPositioned { car.c = it }
                    ) {
                        val fit = StageFit(size, job.v.art)
                        withTransform({ translate(fit.dx, fit.dy); scale(fit.scale, fit.scale, Offset.Zero) }) {
                            job.v.art.drawRaw(this, fx = { part ->
                                if (part == "wheel" && inflate.value < 1f) PartFx(scaleY = inflate.value, fromBottom = true) else null
                            })
                            if (Problem.DIRTY in job.problems) for (m in job.mud) if (m.left > 0f) drawMud(m)
                            if (Problem.SMOKE in job.problems && Problem.SMOKE !in job.fixed) drawSmoke(job.smoke, smokeT, smokeFade.value)
                        }
                    }
                    if (wrenching) {
                        val fit = StageFit(Size(w, constraints.maxHeight.toFloat()), job.v.art)
                        val spin = remember { Animatable(0f) }
                        LaunchedEffect(Unit) { spin.animateTo(720f, tween(900)) }
                        val px = fit.dx + job.smoke.x * fit.scale
                        val py = fit.dy + job.smoke.y * fit.scale
                        val half = with(density) { 30.dp.toPx() }
                        Text(
                            "🔧", style = big(48),
                            modifier = Modifier.offset { IntOffset((px - half).roundToInt(), (py - half).roundToInt()) }
                                .graphicsLayer { rotationZ = spin.value },
                        )
                    }
                }
                if (Problem.FUEL in job.problems) FuelGauge(fuel.value, Modifier.align(Alignment.TopEnd).padding(10.dp))
            }
        }
        val toolbox: @Composable (Boolean) -> Unit = { vertical ->
            val items: @Composable () -> Unit = {
                for (tool in Tool.entries) {
                    ToolButton(
                        tool, dimmed = dragTool == tool, bounce = hint == tool,
                        onTap = { touches++; say(tool.key) },
                        onStart = { dragTool = tool; touches++ },
                        onMove = { dragAt = it; if (tool == Tool.SPONGE) scrub(it) },
                        onDrop = { dragTool = null; drop(tool, it) },
                    )
                }
            }
            if (vertical) Column(Modifier.fillMaxHeight().padding(start = 10.dp), verticalArrangement = Arrangement.SpaceEvenly) { items() }
            else Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.SpaceEvenly) { items() }
        }

        Column(Modifier.fillMaxSize().then(ScreenPad)) {
            TopBar(app::back) { Text("🔧 ${app.t("workshop")}", style = big(26)) }
            if (wide) Row(Modifier.weight(1f).padding(bottom = 10.dp)) {
                stage(Modifier.weight(1f).fillMaxHeight())
                toolbox(true)
            } else {
                stage(Modifier.weight(1f).fillMaxWidth())
                toolbox(false)
            }
        }

        // the tool being dragged follows the finger
        dragTool?.let { tool ->
            val r = root.c
            if (r != null) {
                val p = r.windowToLocal(dragAt)
                val half = with(density) { 48.dp.toPx() }
                Box(Modifier.offset { IntOffset((p.x - half).roundToInt(), (p.y - half * 1.4f).roundToInt()) }.size(96.dp), contentAlignment = Alignment.Center) {
                    ToolIcon(tool, 84)
                }
            }
        }
    }
}

/** Workshop background: wall, floor and the yellow-and-black lift the vehicle stands on. */
@Composable
private fun Garage(modifier: Modifier, content: @Composable androidx.compose.foundation.layout.BoxScope.() -> Unit) {
    Box(
        modifier.clip(RoundedCornerShape(24.dp)).drawBehind {
            drawRect(Color(0xFFDDE6EE))
            // wall planks
            val plank = 46.dp.toPx()
            var y = plank
            while (y < size.height * 0.8f) { drawLine(Color(0xFFC9D4DE), Offset(0f, y), Offset(size.width, y), 3f); y += plank }
            // floor
            val floor = size.height - 30.dp.toPx()
            drawRect(Color(0xFF8D99A6), Offset(0f, floor), Size(size.width, size.height - floor))
            // lift: striped bar
            val liftH = 14.dp.toPx()
            val left = size.width * 0.12f
            val right = size.width * 0.88f
            clipRect(left, floor - liftH, right, floor) {
                drawRect(Color(0xFFFFC400), Offset(left, floor - liftH), Size(right - left, liftH))
                var x = left - liftH
                while (x < right) {
                    val p = Path().apply {
                        moveTo(x, floor); lineTo(x + liftH, floor - liftH); lineTo(x + liftH * 1.8f, floor - liftH); lineTo(x + liftH * 0.8f, floor); close()
                    }
                    drawPath(p, Ink)
                    x += liftH * 2f
                }
            }
            drawRect(Ink, Offset(left, floor - liftH), Size(right - left, liftH), style = Stroke(3f))
        },
        content = content,
    )
}

private fun DrawScope.drawMud(m: Mud) {
    val c = Color(0xFF7A4F24).copy(alpha = 0.9f * m.left)
    drawCircle(c, m.r * (0.6f + 0.4f * m.left), Offset(m.x, m.y))
    for ((dx, dy, r) in m.blobs) drawCircle(c, r * (0.6f + 0.4f * m.left), Offset(m.x + dx, m.y + dy))
}

private fun DrawScope.drawSmoke(from: Offset, t: Float, fade: Float) {
    for (i in 0 until 3) {
        val p = (t + i / 3f) % 1f
        val centre = Offset(from.x + (if (i % 2 == 0) -1 else 1) * 12f * p, from.y - 10f - 80f * p)
        drawCircle(Color(0xFF7D7D7D).copy(alpha = (1f - p) * 0.75f * fade), 10f + 24f * p, centre)
    }
}

/** A draggable tool in the toolbox. A tap says its name. */
@Composable
private fun ToolButton(
    tool: Tool, dimmed: Boolean, bounce: Boolean,
    onTap: () -> Unit, onStart: () -> Unit, onMove: (Offset) -> Unit, onDrop: (Offset) -> Unit,
) {
    val ref = remember { Ref() }
    val jump = remember { Animatable(0f) }
    // the gesture below lives across customers: always call the latest callbacks, not the first ones
    val tap by rememberUpdatedState(onTap)
    val start by rememberUpdatedState(onStart)
    val move by rememberUpdatedState(onMove)
    val dropIt by rememberUpdatedState(onDrop)
    LaunchedEffect(bounce) {
        if (!bounce) { jump.snapTo(0f); return@LaunchedEffect }
        repeat(4) { jump.animateTo(0f, keyframes { durationMillis = 600; -24f at 300 }) }
    }
    Box(
        Modifier.size(84.dp)
            .graphicsLayer { translationY = jump.value * density }
            .alpha(if (dimmed) 0.3f else 1f)
            .shadow(6.dp, RoundedCornerShape(22.dp))
            .background(if (bounce) Color(0xFFFFF3C4) else Color.White, RoundedCornerShape(22.dp))
            .onGloballyPositioned { ref.c = it }
            .pointerInput(tool) {
                awaitEachGesture {
                    val down = awaitFirstDown()
                    down.consume()
                    var dragging = false
                    var pos = down.position
                    while (true) {
                        val ev = awaitPointerEvent()
                        val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                        if (!ch.pressed) break
                        pos = ch.position
                        if (!dragging && (pos - down.position).getDistance() > viewConfiguration.touchSlop) {
                            dragging = true; start()
                        }
                        if (dragging) { ch.consume(); ref.c?.let { move(it.localToWindow(pos)) } }
                    }
                    if (dragging) ref.c?.let { dropIt(it.localToWindow(pos)) } else tap()
                }
            },
        contentAlignment = Alignment.Center,
    ) { ToolIcon(tool, 56) }
}

@Composable
fun ToolIcon(tool: Tool, sizeDp: Int) {
    if (tool.icon != null) Text(tool.icon, style = big((sizeDp * 0.8f).toInt()))
    else PumpIcon(Modifier.size(sizeDp.dp))
}

/** A red bicycle pump with its hose. */
@Composable
private fun PumpIcon(modifier: Modifier) = Canvas(modifier) {
    val w = size.width
    val h = size.height
    drawRoundRect(Color(0xFF555555), Offset(w * 0.18f, h * 0.86f), Size(w * 0.5f, h * 0.1f), CornerRadius(w * 0.04f))
    drawRect(Color(0xFF9E9E9E), Offset(w * 0.4f, h * 0.12f), Size(w * 0.06f, h * 0.25f))
    drawRoundRect(Ink, Offset(w * 0.18f, h * 0.06f), Size(w * 0.5f, h * 0.1f), CornerRadius(w * 0.05f))
    drawRoundRect(Color(0xFFE53935), Offset(w * 0.3f, h * 0.3f), Size(w * 0.26f, h * 0.58f), CornerRadius(w * 0.07f))
    drawRoundRect(Ink, Offset(w * 0.3f, h * 0.3f), Size(w * 0.26f, h * 0.58f), CornerRadius(w * 0.07f), style = Stroke(w * 0.035f))
    val hose = Path().apply { moveTo(w * 0.56f, h * 0.78f); cubicTo(w * 0.85f, h * 0.8f, w * 0.95f, h * 0.55f, w * 0.82f, h * 0.35f) }
    drawPath(hose, Ink, style = Stroke(w * 0.06f, cap = StrokeCap.Round))
}

/** Fuel gauge on the wall: needle from empty (red) to full (green). */
@Composable
private fun FuelGauge(level: Float, modifier: Modifier) {
    Box(modifier.size(120.dp, 86.dp).shadow(4.dp, RoundedCornerShape(18.dp)).background(Color.White, RoundedCornerShape(18.dp))) {
        Canvas(Modifier.fillMaxSize().padding(10.dp)) {
            val r = minOf(size.width / 2, size.height) * 0.95f
            val c = Offset(size.width / 2, size.height)
            val colors = listOf(Red, Color(0xFFFFC400), Green)
            colors.forEachIndexed { i, col ->
                drawArc(col, 180f + i * 60f, 60f, false, Offset(c.x - r, c.y - r), Size(2 * r, 2 * r), style = Stroke(r * 0.22f))
            }
            rotate(-90f + 180f * level, c) { drawLine(Ink, c, Offset(c.x, c.y - r * 0.85f), r * 0.09f, StrokeCap.Round) }
            drawCircle(Ink, r * 0.1f, c)
        }
        Text("⛽", style = big(18), modifier = Modifier.align(Alignment.TopCenter).padding(top = 30.dp))
    }
}
