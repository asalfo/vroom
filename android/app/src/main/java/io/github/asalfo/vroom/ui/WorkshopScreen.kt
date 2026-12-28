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
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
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
import io.github.asalfo.vroom.draw.VehicleArt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.random.Random

/* "El taller": vehicles come in one after another.
   - Quick fixes: flat tyres, mud, engine smoke, empty tank; drag the right tool onto the vehicle.
   - Big repair (every other customer): a part is broken. Find it with the magnifying glass, pick the right
     spare part, take the broken one off, fit the new one in its place and tighten the bolts. */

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

/** Steps of the big repair. */
private enum class Stage { DIAGNOSE, FOUND, SPARES, PICKED, REMOVE, REMOVED, MOUNT, MOUNTED, BOLTS, DONE }

/** What is being dragged from the toolbox. */
private sealed interface Carry {
    data class WithTool(val tool: Tool) : Carry
    data object Lens : Carry
    data object Spare : Carry
}

private class Mud(val x: Float, val y: Float, val r: Float, val blobs: List<Triple<Float, Float, Float>>) {
    var left by mutableFloatStateOf(1f) // 1 = all mud, 0 = clean
}

private class Job(val v: Vehicle, val problems: List<Problem>, val part: String?) {
    val fixed = mutableStateListOf<Problem>()
    val pending get() = problems.filter { it !in fixed }
    val mud: List<Mud>
    val smoke: Offset // where the smoke comes out, in picture coordinates
    val spares: List<String>   // the three spare parts offered (big repair)
    val bolts: List<Offset>    // where the bolts go on the new part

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

        if (part != null) {
            spares = (listOf(part) + v.parts.filter { it != part }.shuffled().take(2)).shuffled()
            // a bolt on each big piece of the part (each wheel...), at least two
            val spots = mutableListOf<Offset>()
            for (r in art.pieces(part)) {
                if (spots.all { (it - r.center).getDistance() > 30f }) spots += r.center
                if (spots.size == 3) break
            }
            if (spots.size < 2) {
                val b = art.partBounds.getValue(part)
                spots.clear()
                spots += Offset(b.left + b.width * 0.25f, b.center.y)
                spots += Offset(b.left + b.width * 0.75f, b.center.y)
            }
            bolts = spots
        } else {
            spares = emptyList()
            bolts = emptyList()
        }
    }
}

private val NO_ENGINE = setOf("bicycle", "kickscooter")
private val NOT_IN_GARAGE = setOf("train", "tram", "metro", "snowplow") // rails, or a snowy scene drawn behind it
// parts that can break and be swapped in the big repair (not the whole body)
private val BREAKABLE = setOf(
    "wheel", "engine", "exhaust", "bucket", "hook", "ladder", "hose", "siren", "window", "door", "headlight", "bin",
    "sign", "seat", "handlebar", "pedals", "reel", "pipe", "forks", "roller", "blade", "loader", "suspension", "drum", "breaker", "legs",
)

private fun newJob(app: AppState, number: Int, last: String?): Job {
    val v = app.data.vehicles.filter { "wheel" in it.parts && it.id !in NOT_IN_GARAGE && it.id != last }.random()
    // every other customer (after the first) needs a big repair
    if (number % 2 == 1) {
        val part = v.parts.filter { it in BREAKABLE && it in v.art.partBounds }.ifEmpty { listOf("wheel") }.random()
        return Job(v, emptyList(), part)
    }
    val possible = Problem.entries.filter { it == Problem.FLAT || it == Problem.DIRTY || v.id !in NO_ENGINE }
    val count = if (number < 2) 1 else Random.nextInt(1, 4)
    return Job(v, possible.shuffled().take(count), null)
}

/** Places the vehicle as big as possible with its wheels standing on the bottom edge (the lift). */
private class StageFit(size: Size, art: VehicleArt) {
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
    var hint by remember(job) { mutableStateOf(false) }

    // big repair
    var stage by remember(job) { mutableStateOf(Stage.DIAGNOSE) }
    var oldAt by remember(job) { mutableStateOf(Offset.Zero) }  // how far the broken part has been pulled (picture units)
    val oldShrink = remember(job) { Animatable(1f) }
    val shine = remember(job) { Animatable(1f) }
    val tight = remember(job) { mutableStateListOf<Int>() }
    val boltSpin = remember(job) { List(3) { Animatable(0f) } }
    var picked by remember(job) { mutableStateOf<String?>(null) }

    var carry by remember { mutableStateOf<Carry?>(null) }
    var carryAt by remember { mutableStateOf(Offset.Zero) } // window coordinates
    var lastScrub by remember { mutableStateOf(0L) }
    val root = remember { Ref() }
    val car = remember { Ref() }

    fun say(key: String, queue: Boolean = false) = app.sayQ({ app.t(key, it) }, queue)
    fun partName() = app.pName(job.part!!)
    val complete = if (job.part != null) stage == Stage.DONE else job.fixed.size >= job.problems.size

    // a customer arrives: drive in with its own sound, then tell what's wrong
    LaunchedEffect(job) {
        app.sounds.play(job.v.sound)
        drive.animateTo(0f, tween(1600, easing = FastOutSlowInEasing))
        arrived = true
        app.sayQ({ app.t("arrives", it).replace("{n}", app.vName(job.v, it)) })
        if (job.part != null) say("broken", queue = true)
        else job.problems.forEach { say(it.key, queue = true) }
    }
    // stuck for a while? the right thing bounces and the instruction is said again
    LaunchedEffect(job, touches, job.fixed.size, arrived, stage) {
        hint = false
        if (!arrived || complete) return@LaunchedEffect
        delay(9000)
        hint = true
        if (job.part == null) job.pending.firstOrNull()?.let { say(it.key) }
        else when (stage) {
            Stage.DIAGNOSE -> say("broken")
            Stage.SPARES -> say("pickSpare")
            Stage.REMOVE -> say("removeOld")
            Stage.MOUNT -> say("mountNew")
            Stage.BOLTS -> say("tighten")
            else -> hint = false
        }
    }
    // everything fixed: celebrate and wave goodbye
    LaunchedEffect(job, complete) {
        if (!complete) return@LaunchedEffect
        delay(500)
        app.sounds.play("win"); app.celebrate(); app.addStar()
        app.sayBravo()
        app.sayQ({ app.t("fixed", it).replace("{N}", cap(app.vName(job.v, it))).replace("{n}", app.vName(job.v, it)) }, queue = true)
        delay(2600)
        app.sounds.play(job.v.sound)
        drive.animateTo(1.3f, tween(1500, easing = FastOutSlowInEasing))
        number++
        job = newJob(app, number, job.v.id)
    }
    // big repair: from one step to the next
    LaunchedEffect(job, stage) {
        if (job.part == null) return@LaunchedEffect
        when (stage) {
            Stage.FOUND -> {
                app.sounds.play("beep")
                app.sayQ({ app.t("found", it).replace("{n}", app.pName(job.part!!, it)) })
                app.sayQ({ app.t("mustChange", it).replace("{n}", app.pName(job.part!!, it)) }, queue = true)
                delay(3000); stage = Stage.SPARES
            }
            Stage.SPARES -> say("pickSpare")
            Stage.PICKED -> {
                app.sounds.play("pop")
                say("thatsIt"); app.sayPart(job.part!!, queue = true)
                delay(2200); stage = Stage.REMOVE
            }
            Stage.REMOVE -> say("removeOld")
            Stage.REMOVED -> {
                app.sounds.play("clank")
                oldShrink.animateTo(0f, tween(500))
                delay(200); stage = Stage.MOUNT
            }
            Stage.MOUNT -> say("mountNew")
            Stage.MOUNTED -> {
                app.sounds.play("pop")
                shine.snapTo(1.25f); shine.animateTo(1f, tween(900))
                stage = Stage.BOLTS
            }
            Stage.BOLTS -> say("tighten")
            else -> {}
        }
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
            if (j.pending.isNotEmpty()) app.sayBravo() // the last fix gets the big goodbye instead
        }
    }

    /** Where a window position falls in the vehicle picture. */
    fun toPicture(window: Offset): Offset? {
        val c = car.c ?: return null
        val local = c.windowToLocal(window)
        return StageFit(Size(c.size.width.toFloat(), c.size.height.toFloat()), job.v.art).toPicture(local)
    }

    /** Where a window position falls on the vehicle picture (null if off the vehicle). */
    fun onCar(window: Offset): Offset? {
        val q = toPicture(window) ?: return null
        val b = job.v.art.bounds
        val m = 30f
        return if (q.x in b.left - m..b.right + m && q.y in b.top - m..b.bottom + m) q else null
    }

    /** Is this picture point on the broken part? */
    fun onPart(q: Offset, slack: Float): Boolean {
        val part = job.part ?: return false
        return job.v.art.partAt(q.x, q.y) == part ||
            job.v.art.pieces(part).ifEmpty { listOfNotNull(job.v.art.partBounds[part]) }.any { it.inflate(slack).contains(q) }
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
            app.sayQ({ l -> app.t("useTool", l).replace("{n}", app.t(job.pending.first().tool.key, l)) })
        }
    }

    /** The magnifying glass passes over the vehicle: did it find the broken part? (the glass is above the finger) */
    fun look(window: Offset) {
        if (!arrived || stage != Stage.DIAGNOSE) return
        val lift = with(density) { 40.dp.toPx() }
        val found = listOf(window, window - Offset(0f, lift)).any { w -> toPicture(w)?.let { onPart(it, 12f) } == true }
        if (found) { stage = Stage.FOUND; carry = null }
    }

    fun pickSpare(p: String) {
        touches++
        if (stage != Stage.SPARES) return
        if (p == job.part) { picked = p; stage = Stage.PICKED }
        else {
            app.sounds.play("oops")
            app.sayQ({ app.t("thatIs", it).replace("{n}", app.pName(p, it)) })
            app.sayQ({ app.t("needN", it).replace("{n}", app.pName(job.part!!, it)) }, queue = true)
        }
    }

    fun mount(window: Offset) {
        touches++
        if (stage != Stage.MOUNT) return
        val q = toPicture(window) ?: return
        val b = job.v.art.partBounds[job.part] ?: return
        val near = Rect(b.left - 50f, b.top - 70f, b.right + 50f, b.bottom + 50f)
        if (near.contains(q)) stage = Stage.MOUNTED
    }

    fun tighten(i: Int) {
        if (stage != Stage.BOLTS || i in tight) return
        touches++
        tight += i
        app.sounds.play("clank")
        scope.launch { boltSpin[i].animateTo(270f, tween(600)) }
        if (tight.size == job.bolts.size) scope.launch { delay(600); stage = Stage.DONE }
    }

    BoxWithConstraints(Modifier.fillMaxSize().onGloballyPositioned { root.c = it }) {
        val wide = maxWidth > maxHeight
        val part = job.part
        val stageView: @Composable (Modifier) -> Unit = { m ->
            Garage(m) {
                // the vehicle with its problems, sliding in and out
                BoxWithConstraints(Modifier.fillMaxSize().padding(top = 24.dp, bottom = 44.dp)) {
                    val w = constraints.maxWidth.toFloat()
                    val loop = rememberInfiniteTransition(label = "loop")
                    val smokeT by loop.animateFloat(0f, 1f, infiniteRepeatable(tween(1800, easing = LinearEasing), RepeatMode.Restart), label = "t")
                    val blink by loop.animateFloat(0f, 1f, infiniteRepeatable(tween(500), RepeatMode.Reverse), label = "b")
                    Canvas(
                        Modifier.fillMaxSize().graphicsLayer { translationX = drive.value * w }
                            .onGloballyPositioned { car.c = it }
                            .pointerInput(job, stage) {
                                if (part == null) return@pointerInput
                                awaitEachGesture {
                                    val down = awaitFirstDown()
                                    val fit = StageFit(Size(size.width.toFloat(), size.height.toFloat()), job.v.art)
                                    val start = fit.toPicture(down.position)
                                    when (stage) {
                                        Stage.BOLTS -> {
                                            val r = boltRadius(job.v.art, part) * 2.4f
                                            job.bolts.indexOfFirst { (it - start).getDistance() < r }.takeIf { it >= 0 }?.let { tighten(it) }
                                        }
                                        Stage.REMOVE -> if (onPart(start, 20f)) {
                                            // pull the broken part off the vehicle
                                            touches++
                                            down.consume()
                                            var at = start
                                            while (true) {
                                                val ev = awaitPointerEvent()
                                                val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                                                if (!ch.pressed) break
                                                ch.consume()
                                                at = fit.toPicture(ch.position)
                                                oldAt = at - start
                                            }
                                            if ((at - start).getDistance() > 90f) stage = Stage.REMOVED else oldAt = Offset.Zero
                                        }
                                        else -> {}
                                    }
                                }
                            }
                    ) {
                        val fit = StageFit(size, job.v.art)
                        val art = job.v.art
                        withTransform({ translate(fit.dx, fit.dy); scale(fit.scale, fit.scale, Offset.Zero) }) {
                            val pulling = part != null && stage in setOf(Stage.REMOVE, Stage.REMOVED)
                            val glow = if (part != null && (stage == Stage.FOUND || (hint && stage == Stage.REMOVE))) setOf(part) else emptySet()
                            art.drawRaw(this, glow = glow, glowColor = Color(0xFFFF3B30).copy(alpha = 0.4f + 0.6f * blink), fx = { p ->
                                when {
                                    p == part -> when (stage) {
                                        Stage.DIAGNOSE, Stage.FOUND, Stage.SPARES, Stage.PICKED -> PartFx(grey = true)
                                        Stage.REMOVE, Stage.REMOVED -> PartFx(hidden = true)
                                        Stage.MOUNT -> PartFx(outline = true)
                                        else -> PartFx(scale = shine.value)
                                    }
                                    p == "wheel" && inflate.value < 1f -> PartFx(scaleY = inflate.value, fromBottom = true)
                                    else -> null
                                }
                            })
                            if (part != null && stage <= Stage.REMOVED) {
                                // the broken part, cracked; pulled on top of everything while it's being taken off
                                withTransform({
                                    translate(oldAt.x, oldAt.y)
                                    val c = art.partBounds.getValue(part).center
                                    scale(oldShrink.value, oldShrink.value, c)
                                }) {
                                    if (pulling) art.drawPiece(this, part, one = false, grey = true)
                                    for (r in art.pieces(part).ifEmpty { listOf(art.partBounds.getValue(part)) }) drawCrack(r)
                                }
                            }
                            if (part != null && stage >= Stage.BOLTS) {
                                val r = boltRadius(art, part)
                                job.bolts.forEachIndexed { i, b ->
                                    val pulse = if (hint && i !in tight) 1f + 0.3f * blink else 1f
                                    drawBolt(b, r * pulse, boltSpin[i].value, i in tight)
                                }
                            }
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
                if (part != null && stage == Stage.REMOVE) {
                    Text(
                        "🗑️", style = big(56),
                        modifier = Modifier.align(Alignment.TopStart).padding(10.dp)
                            .background(Color.White.copy(alpha = 0.55f), RoundedCornerShape(20.dp)).padding(8.dp),
                    )
                }
            }
        }
        val toolbox: @Composable (Boolean) -> Unit = { vertical ->
            val items: @Composable () -> Unit = {
                if (part == null) {
                    for (tool in Tool.entries) {
                        DragButton(
                            dimmed = carry == Carry.WithTool(tool), bounce = hint && job.pending.firstOrNull()?.tool == tool,
                            onTap = { touches++; say(tool.key) },
                            onStart = { carry = Carry.WithTool(tool); touches++ },
                            onMove = { carryAt = it; if (tool == Tool.SPONGE) scrub(it) },
                            onDrop = { carry = null; drop(tool, it) },
                        ) { ToolIcon(tool, 56) }
                    }
                } else when (stage) {
                    Stage.DIAGNOSE, Stage.FOUND -> DragButton(
                        dimmed = carry == Carry.Lens, bounce = hint,
                        onTap = { touches++; say("tLens") },
                        onStart = { carry = Carry.Lens; touches++ },
                        onMove = { carryAt = it; look(it) },
                        onDrop = { carry = null; look(it) },
                    ) { Text("🔍", style = big(44)) }
                    Stage.SPARES, Stage.PICKED -> for (p in job.spares) {
                        SpareCard(job.v.art, p, chosen = picked == p, bounce = hint && p == part) { pickSpare(p) }
                    }
                    Stage.REMOVE, Stage.REMOVED -> Box(Modifier.alpha(0.45f)) { SpareCard(job.v.art, part, chosen = false, bounce = false) {} }
                    Stage.MOUNT -> DragButton(
                        dimmed = carry == Carry.Spare, bounce = hint,
                        onTap = { touches++; app.sayPart(job.part!!) },
                        onStart = { carry = Carry.Spare; touches++ },
                        onMove = { carryAt = it },
                        onDrop = { carry = null; mount(it) },
                    ) { PartPicture(job.v.art, part, Modifier.fillMaxSize().padding(8.dp)) }
                    else -> Box(Modifier.size(84.dp).background(Color.White, RoundedCornerShape(22.dp)), contentAlignment = Alignment.Center) {
                        Text("🔧", style = big(44))
                    }
                }
            }
            if (vertical) Column(Modifier.fillMaxHeight().padding(start = 10.dp), verticalArrangement = Arrangement.SpaceEvenly) { items() }
            else Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), horizontalArrangement = Arrangement.SpaceEvenly) { items() }
        }

        Column(Modifier.fillMaxSize().then(ScreenPad)) {
            TopBar(app::back) { Text("🔧 ${app.t("workshop")}", style = big(26)) }
            if (wide) Row(Modifier.weight(1f).padding(bottom = 10.dp)) {
                stageView(Modifier.weight(1f).fillMaxHeight())
                toolbox(true)
            } else {
                stageView(Modifier.weight(1f).fillMaxWidth())
                toolbox(false)
            }
        }

        // what's being dragged follows the finger
        carry?.let { c ->
            val r = root.c
            if (r != null) {
                val p = r.windowToLocal(carryAt)
                val half = with(density) { 48.dp.toPx() }
                Box(Modifier.offset { IntOffset((p.x - half).roundToInt(), (p.y - half * 1.4f).roundToInt()) }.size(96.dp), contentAlignment = Alignment.Center) {
                    when (c) {
                        is Carry.WithTool -> ToolIcon(c.tool, 84)
                        Carry.Lens -> Text("🔍", style = big(68))
                        Carry.Spare -> job.part?.let { PartPicture(job.v.art, it, Modifier.fillMaxSize()) }
                    }
                }
            }
        }
    }
}

/** Size of the bolts, in picture units, for this part. */
private fun boltRadius(art: VehicleArt, part: String): Float {
    val b = art.partBounds.getValue(part)
    return (maxOf(b.width, b.height) * 0.14f).coerceIn(11f, 18f)
}

/** Workshop background: wall, floor and the yellow-and-black lift the vehicle stands on. */
@Composable
private fun Garage(modifier: Modifier, content: @Composable BoxScope.() -> Unit) {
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

/** A zigzag crack across a broken piece. */
private fun DrawScope.drawCrack(r: Rect) {
    val x0 = r.left + r.width * 0.25f
    val y0 = r.top + r.height * 0.2f
    val w = r.width * 0.5f
    val h = r.height * 0.6f
    val p = Path().apply {
        moveTo(x0, y0)
        relativeLineTo(w * 0.35f, h * 0.3f); relativeLineTo(-w * 0.2f, h * 0.15f); relativeLineTo(w * 0.6f, h * 0.55f)
    }
    drawPath(p, Ink, style = Stroke(3f, join = StrokeJoin.Round, cap = StrokeCap.Round))
}

/** A bolt: orange until it's tightened, then grey. */
private fun DrawScope.drawBolt(at: Offset, r: Float, spin: Float, done: Boolean) {
    drawCircle(Color.White, r + 4f, at)
    rotate(spin, at) {
        drawCircle(if (done) Color(0xFFB8C2CC) else Color(0xFFFF6B1A), r * if (done) 0.8f else 1f, at)
        drawCircle(Ink, r * if (done) 0.8f else 1f, at, style = Stroke(3f))
        val k = r * 0.55f
        drawLine(Ink, at - Offset(k, 0f), at + Offset(k, 0f), 3f, StrokeCap.Round)
        drawLine(Ink, at - Offset(0f, k), at + Offset(0f, k), 3f, StrokeCap.Round)
    }
}

/** One piece of a part (one wheel, one window), as big as fits. */
@Composable
private fun PartPicture(art: VehicleArt, part: String, modifier: Modifier) = Canvas(modifier) {
    val b = art.pieceBounds(part, one = true)
    val m = 6f
    val k = minOf(size.width / (b.width + 2 * m), size.height / (b.height + 2 * m))
    withTransform({
        translate(size.width / 2 - b.center.x * k, size.height / 2 - b.center.y * k)
        scale(k, k, Offset.Zero)
    }) { art.drawPiece(this, part, one = true) }
}

/** A spare part on the shelf. */
@Composable
private fun SpareCard(art: VehicleArt, part: String, chosen: Boolean, bounce: Boolean, onTap: () -> Unit) {
    val jump = remember { Animatable(0f) }
    LaunchedEffect(bounce) {
        if (!bounce) { jump.snapTo(0f); return@LaunchedEffect }
        repeat(4) { jump.animateTo(0f, keyframes { durationMillis = 600; -24f at 300 }) }
    }
    Chunky(
        onTap,
        Modifier.size(84.dp).graphicsLayer { translationY = jump.value * density }
            .then(if (chosen) Modifier.border(5.dp, Green, RoundedCornerShape(22.dp)) else Modifier),
        color = if (bounce) Color(0xFFFFF3C4) else Color.White,
    ) { PartPicture(art, part, Modifier.fillMaxSize().padding(8.dp)) }
}

/** A toolbox item that can be dragged out. A tap says what it is. */
@Composable
private fun DragButton(
    dimmed: Boolean, bounce: Boolean,
    onTap: () -> Unit, onStart: () -> Unit, onMove: (Offset) -> Unit, onDrop: (Offset) -> Unit,
    icon: @Composable () -> Unit,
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
            .pointerInput(Unit) {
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
    ) { icon() }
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
