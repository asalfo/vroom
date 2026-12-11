package io.github.asalfo.vroom.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.PlayTime
import kotlinx.coroutines.delay
import kotlin.random.Random

/** Play time is over: by night the vehicles sleep under the moon, by day they rest in the sun. The padlock is for the grown-ups. */
@Composable
fun NightScreen() {
    val app = LocalApp.current
    val dark = remember { PlayTime.isNight() }
    var open by remember { mutableStateOf(false) }
    val dusk = remember { Animatable(0f) }
    val stars = remember { List(40) { Triple(Random.nextFloat(), Random.nextFloat() * 0.65f, 1f + Random.nextFloat() * 2f) } }
    val pulse by rememberInfiniteTransition(label = "sleep").animateFloat(
        0.85f, 1.15f, infiniteRepeatable(tween(1600), RepeatMode.Reverse), label = "z",
    )
    LaunchedEffect(Unit) { dusk.animateTo(1f, tween(1500)) }
    LaunchedEffect(Unit) { delay(800); app.sayPlayOver(dark) }
    BoxWithConstraints(
        Modifier.fillMaxSize().alpha(dusk.value)
            .background(
                if (dark) Brush.verticalGradient(listOf(Color(0xFF0B1035), Color(0xFF26306B), Color(0xFF3B3F7A)))
                else Brush.verticalGradient(0f to Color(0xFF8FD3FF), 0.62f to Color(0xFFDFF4FF), 0.62f to Color(0xFF8ED06C), 1f to Color(0xFF6DBB4F)),
            )
            .pointerInput(Unit) { detectTapGestures { app.sayPlayOver(dark) } }, // and nothing underneath can be touched
    ) {
        val wide = maxWidth > maxHeight
        val side = if (wide) maxHeight * 0.42f else maxWidth * 0.29f
        Canvas(Modifier.fillMaxSize()) {
            if (dark) for ((x, y, r) in stars) drawCircle(Color(0xFFFFF8D0), r.dp.toPx(), Offset(x * size.width, y * size.height), alpha = 0.8f)
        }
        if (!dark) {
            Text("☁️", style = big(52), modifier = Modifier.align(Alignment.TopStart).padding(start = 24.dp, top = maxHeight * 0.12f))
            Text("☁️", style = big(52), modifier = Modifier.align(Alignment.TopEnd).padding(end = 30.dp, top = maxHeight * 0.22f))
        }
        Column(
            Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(if (wide) 10.dp else 40.dp, Alignment.CenterVertically),
        ) {
            Text(if (dark) "🌙" else "☀️", style = big(if (wide) 64 else 110))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                for (v in app.data.vehicles.filter { it.mine }.take(3)) Column(Modifier.width(side), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(if (dark) "💤" else "😌", style = big(28), modifier = Modifier.scale(pulse))
                    VehiclePicture(v, Modifier.width(side).aspectRatio(4f / 3f).alpha(if (dark) 0.8f else 1f))
                }
            }
            if (!open) Chunky({ app.gate = { open = true } }, Modifier.size(64.dp, 70.dp), color = if (dark) Color(0x44FFFFFF) else Color(0x99FFFFFF)) { Text("🔒", style = big(26)) }
            else Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                for (m in listOf(5, 15)) Chunky({ app.speaker.stop(); app.play.more(m) }) {
                    Text("+$m min", style = big(22), modifier = Modifier.padding(horizontal = 22.dp, vertical = 14.dp))
                }
            }
        }
    }
}

/** A sum that a small child cannot do; [onOk] runs when it is right. */
@Composable
fun GateScreen(onOk: () -> Unit) {
    val app = LocalApp.current
    var sum by remember { mutableStateOf(Random.nextInt(4, 10) to Random.nextInt(4, 10)) }
    var typed by remember { mutableStateOf("") }
    BackHandler { app.gate = null }
    fun press(k: String) {
        when (k) {
            "✖" -> app.gate = null
            "⌫" -> typed = typed.dropLast(1)
            else -> {
                typed += k
                if (typed.length < 2) return
                if (typed.toInt() == sum.first * sum.second) { app.gate = null; onOk() }
                else {
                    app.sounds.play("oops")
                    sum = Random.nextInt(4, 10) to Random.nextInt(4, 10)
                    typed = ""
                }
            }
        }
    }
    DisposableEffect(Unit) { onDispose { app.gateTitle = null } }
    Keypad(app.gateTitle ?: "🔒 ${app.t("grownUps")}", "${sum.first} × ${sum.second} = ${typed.padEnd(2, '_')}", "✖", "⌫", ::press)
}

/** Any number of minutes for the play time. */
@Composable
fun MinutesScreen() {
    val app = LocalApp.current
    var typed by remember { mutableStateOf("") }
    BackHandler { app.askMinutes = false }
    Keypad("⏰ ${app.t("playTime")}", "${typed.ifEmpty { "__" }} min", "⌫", "✔") { k ->
        when (k) {
            "⌫" -> typed = typed.dropLast(1)
            "✔" -> typed.toIntOrNull()?.takeIf { it > 0 }?.let { app.askMinutes = false; app.play.updateLimit(it.coerceAtMost(PlayTime.MAX)) }
            else -> typed = (typed + k).take(3)
        }
    }
}

/** Big number keys over the screen. */
@Composable
private fun Keypad(title: String, line: String, left: String, right: String, press: (String) -> Unit) {
    Box(
        Modifier.fillMaxSize().background(Color(0xAA000000)).pointerInput(Unit) { detectTapGestures { } },
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier.background(Color.White, RoundedCornerShape(26.dp)).padding(18.dp).verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(title, style = big(22))
            Text(line, style = big(34))
            for (row in listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", left, "0", right).chunked(3)) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    for (k in row) Chunky({ press(k) }, Modifier.size(80.dp, 60.dp), color = Color(0xFFF1F1F1)) { Text(k, style = big(26)) }
                }
            }
        }
    }
}
