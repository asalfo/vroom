package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.keyframes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Level
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.Fit
import io.github.asalfo.vroom.draw.PartFx
import io.github.asalfo.vroom.draw.drawVehicle
import kotlin.random.Random

val Ink = Color(0xFF2B2B2B)
val Orange = Color(0xFFFF8A00)
val Green = Color(0xFF4BB543)
val Blue = Color(0xFF2F7FD6)
val Pink = Color(0xFFE0457B)
val Red = Color(0xFFE0241B)
val Purple = Color(0xFF7B4FD6)
val Shadow = Color(0x33000000)

val SkyBrush = Brush.verticalGradient(0f to Color(0xFFBFE8FF), 0.55f to Color(0xFFE8F7FF), 1f to Color(0xFFFFE9A8))

fun big(size: Int, color: Color = Ink) = TextStyle(fontSize = size.sp, fontWeight = FontWeight.Black, color = color)

/** A chunky toy-like button: coloured block with a darker "edge" underneath that sinks when pressed. */
@Composable
fun Chunky(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = Color.White,
    shape: Shape = RoundedCornerShape(22.dp),
    depth: Dp = 6.dp,
    content: @Composable BoxScope.() -> Unit,
) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    val shift by animateDpAsState(if (pressed) depth * 0.7f else 0.dp, label = "press")
    Box(
        modifier
            .padding(bottom = depth)
            .drawBehind {
                val outline = shape.createOutline(size, layoutDirection, this)
                translate(0f, depth.toPx()) { drawOutline(outline, Shadow) }
            }
            .graphicsLayer { translationY = shift.toPx() }
            .clip(shape)
            .background(color)
            .clickable(src, indication = null, onClick = onClick),
        contentAlignment = Alignment.Center,
        content = content,
    )
}

/** Left/right margin of every screen. */
val ScreenPad = Modifier.padding(horizontal = 12.dp)

/** Top bar whose [extra] controls sit in the bar on wide screens, or on their own centred row on phones. */
@Composable
fun Header(onBack: () -> Unit, extra: @Composable () -> Unit) {
    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxWidth()) {
        if (maxWidth >= 600.dp) TopBar(onBack, middle = extra)
        else Column(horizontalAlignment = Alignment.CenterHorizontally) {
            TopBar(onBack)
            Box(Modifier.fillMaxWidth().padding(bottom = 6.dp), contentAlignment = Alignment.Center) { extra() }
        }
    }
}

/** Top bar: back arrow, something in the middle, and the star counter. */
@Composable
fun TopBar(onBack: (() -> Unit)?, backIcon: String = "◀", middle: @Composable () -> Unit = {}) {
    val app = LocalApp.current
    Row(
        Modifier.fillMaxWidth().padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (onBack != null) {
            Chunky(onBack, Modifier.size(64.dp), shape = CircleShape) { Text(backIcon, style = big(26)) }
        }
        Box(Modifier.weight(1f), contentAlignment = Alignment.Center) { middle() }
        val bump = remember { Animatable(1f) }
        LaunchedEffect(app.starBump) {
            if (app.starBump > 0) bump.animateTo(1f, keyframes { durationMillis = 500; 1.4f at 250 })
        }
        Box(
            Modifier.scale(bump.value).padding(bottom = 4.dp)
                .drawBehind { drawRoundRect(Shadow, Offset(0f, 4.dp.toPx()), size, CornerRadius(size.height / 2)) }
                .background(Color.White, RoundedCornerShape(50))
                .padding(horizontal = 16.dp, vertical = 6.dp),
        ) { Text("⭐ ${app.stars}", style = big(24)) }
    }
}

/** A vehicle picture. If [onPart] is given, tapping it reports the part touched (or null for empty space). */
@Composable
fun VehiclePicture(
    v: Vehicle,
    modifier: Modifier = Modifier,
    glow: Set<String> = emptySet(),
    glowColor: Color = Color(0xFFFFD400),
    fx: ((String) -> PartFx?)? = null,
    onPart: ((String?) -> Unit)? = null,
) {
    val tap = if (onPart == null) Modifier else Modifier.pointerInput(v.id) {
        detectTapGestures { p ->
            val q = Fit(Size(size.width.toFloat(), size.height.toFloat())).toPicture(p)
            onPart(v.art.partAt(q.x, q.y))
        }
    }
    // a still picture is drawn once and kept, so that lists scroll smoothly
    val still = if (fx == null && onPart == null && glow.isEmpty()) Modifier.graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen) else Modifier
    Canvas(modifier.then(tap).then(still)) { drawVehicle(v.art, glow, glowColor, fx ?: { null }) }
}

/** Category chips (All, Work, Rescue, City, Travel). */
@Composable
fun CategoryChips(modifier: Modifier = Modifier) {
    val app = LocalApp.current
    Row(
        modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 2.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for (c in app.data.categories) {
            val on = c.id == app.cat
            Box(
                Modifier
                    .then(if (on) Modifier.background(Orange, RoundedCornerShape(30.dp)).padding(3.dp) else Modifier.padding(3.dp))
                    .clip(RoundedCornerShape(30.dp))
                    .background(if (on) Color.White else Color(0x99FFFFFF))
                    .clickable { app.cat = c.id; app.say(app.tr(c.name)) }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
            ) { Text("${c.icon} ${app.tr(c.name)}", style = big(20)) }
        }
    }
}

/** Grid of vehicle cards for the chosen category. */
@Composable
fun VehicleGrid(modifier: Modifier = Modifier, look: (Vehicle) -> Vehicle = { it }, show: (Vehicle) -> Boolean = { true }, onPick: (Vehicle) -> Unit) {
    val app = LocalApp.current
    LazyVerticalGrid(
        GridCells.Adaptive(150.dp),
        modifier,
        contentPadding = PaddingValues(bottom = 20.dp, top = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items(app.inCat().filter(show), key = { it.id }) { v ->
            Chunky({ onPick(v) }, shape = RoundedCornerShape(24.dp)) {
                Column(Modifier.padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    VehiclePicture(look(v), Modifier.fillMaxWidth().aspectRatio(4f / 3f))
                    Text(cap(app.vName(v)), style = big(18), textAlign = TextAlign.Center, modifier = Modifier.padding(top = 2.dp, bottom = 4.dp))
                }
            }
        }
    }
}

/** Easy / Medium / Hard buttons for the puzzle. */
@Composable
fun LevelButtons() {
    val app = LocalApp.current
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for (l in Level.entries) {
            val on = l == app.level
            val color = when (l) { Level.EASY -> Green; Level.MEDIUM -> Orange; Level.HARD -> Red }
            Column(
                Modifier
                    .scale(if (on) 1.08f else 1f)
                    .then(if (on) Modifier.background(Color.White, RoundedCornerShape(21.dp)).padding(4.dp) else Modifier.padding(4.dp))
                    .clip(RoundedCornerShape(18.dp))
                    .background(if (on) color else color.copy(alpha = 0.55f))
                    .clickable { app.chooseLevel(l); app.say(app.t(l.key)) }
                    .padding(horizontal = 12.dp, vertical = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(l.stars, style = big(12, Color.White))
                Text(app.t(l.key), style = big(18, Color.White))
            }
        }
    }
}

/** Confetti falling over everything when a game is won. */
@Composable
fun ConfettiLayer() {
    val app = LocalApp.current
    val burst = app.confetti
    if (burst == 0) return
    val colors = listOf(0xFFFF595E, 0xFFFFCA3A, 0xFF8AC926, 0xFF1982C4, 0xFF6A4C93, 0xFFFF924C).map { Color(it) }
    val bits = remember(burst) {
        List(app.confettiCount) { Triple(Random.nextFloat(), colors.random(), Random.nextFloat() * 0.4f to Random.nextFloat() * 360f) }
    }
    var elapsed by remember(burst) { mutableLongStateOf(0L) }
    LaunchedEffect(burst) {
        val start = withFrameNanos { it }
        while (elapsed < 2_700_000_000L) withFrameNanos { elapsed = it - start }
    }
    if (elapsed >= 2_700_000_000L) return
    Canvas(Modifier.fillMaxSize()) {
        val t = elapsed / 1e9f
        val w = 12.dp.toPx(); val h = 18.dp.toPx()
        for ((x, color, extra) in bits) {
            val (delay, spin) = extra
            val p = ((t - delay) / 2.2f).coerceIn(0f, 1f)
            if (p <= 0f || p >= 1f) continue
            val y = -h + p * p * (size.height + 2 * h) // ease-in fall
            val centre = Offset(x * size.width, y)
            rotate(spin + p * 720f, centre) {
                drawRoundRect(color, Offset(centre.x - w / 2, centre.y - h / 2), Size(w, h), CornerRadius(3.dp.toPx()))
            }
        }
    }
}
