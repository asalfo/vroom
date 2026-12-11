package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.keyframes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.coerceAtLeast
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.VIEW_H
import io.github.asalfo.vroom.draw.VIEW_W
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.random.Random

val CountGreen = Color(0xFF6F7F14)
private val Glow = Color(0xFFFFE066)

/** What to count: [n] copies of [v], or the [n] wheels of one. */
private data class Sum(val wheels: Boolean, val n: Int, val v: Vehicle, val answers: List<Int>)

/** "Contar": touch the vehicles (or the wheels) one by one, then the right number. */
@Composable
fun CountScreen() {
    val app = LocalApp.current
    var round by remember { mutableIntStateOf(0) }
    var last by remember { mutableStateOf<Sum?>(null) }
    val sum = remember(round) {
        var s: Sum
        do {
            val wheels = Random.nextFloat() < 0.4f
            // wheels: choose the number first, because most vehicles show two
            val n = if (wheels) (2..4).filter { it <= app.countTop }.random() else (1..app.countTop).random()
            val v = app.data.vehicles.filter { !wheels || it.wheels.size == n }.random()
            val near = listOf(n - 2, n - 1, n + 1, n + 2).filter { it in 1..10 }.shuffled().take(2)
            s = Sum(wheels, n, v, (near + n).sorted())
        } while (s.wheels == last?.wheels && s.n == last?.n)
        last = s
        s
    }
    val counted = remember(round) { mutableStateListOf<Int>() } // in the order they were touched
    var solved by remember(round) { mutableStateOf(false) }
    val shakes = remember(round) { sum.answers.associateWith { Animatable(0f) } }
    val scope = rememberCoroutineScope()
    val ask = { l: String -> app.t(if (sum.wheels) "howManyWheels" else "howMany", l) }
    val q = ask(app.lang)
    fun word(k: Int) = cap(app.tr(app.data.numbers[k - 1]))

    LaunchedEffect(round) { app.sayQ(ask) }
    LaunchedEffect(solved) {
        if (!solved) return@LaunchedEffect
        delay(2800)
        round++
    }

    fun touch(i: Int) {
        if (solved || i in counted) return
        counted += i
        app.sounds.play("pop"); app.say(word(counted.size))
    }

    fun answer(k: Int) {
        if (solved) return
        if (k == sum.n) {
            solved = true
            app.countTop = minOf(10, app.countTop + 1)
            app.sounds.play("win"); app.celebrate(25); app.addStar()
            app.say(word(k)); app.sayBravo(queue = true)
        } else {
            app.sounds.play("oops")
            counted.clear()
            app.say(word(k)); app.say(app.t("countAgain"), queue = true)
            scope.launch { shakes[k]?.animateTo(0f, keyframes { durationMillis = 400; -12f at 100; 12f at 300 }) }
        }
    }

    BoxWithConstraints(Modifier.fillMaxSize().then(ScreenPad)) {
        val short = maxHeight < 500.dp
        Column(Modifier.fillMaxSize()) {
            if (short) TopBar(app::back) { Text("🔊 $q", style = big(22), modifier = Modifier.clickable { app.sayQ(ask) }) }
            else { TopBar(app::back); Question(q, ask) }
            val number = { i: Int -> counted.indexOf(i) + 1 } // 0 = not counted yet
            if (sum.wheels) Wheels(sum.v, number, Modifier.weight(1f), ::touch)
            else Many(sum.v, sum.n, number, Modifier.weight(1f), ::touch)
            Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(18.dp, Alignment.CenterHorizontally)) {
                for (k in sum.answers) {
                    val right = k == sum.n
                    Chunky(
                        { answer(k) },
                        Modifier.size(96.dp, if (short) 64.dp else 92.dp).graphicsLayer { translationX = (shakes[k]?.value ?: 0f) * density },
                        color = if (right && solved) Green else if (right && counted.size == sum.n) Glow else Color.White,
                    ) { Text("$k", style = big(if (short) 36 else 50, if (right && solved) Color.White else Ink)) }
                }
            }
        }
    }
}

/** [n] pictures of the same vehicle, as big as fits. */
@Composable
private fun Many(v: Vehicle, n: Int, number: (Int) -> Int, modifier: Modifier, onTouch: (Int) -> Unit) {
    BoxWithConstraints(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        val cols = (1..n).maxByOrNull { c -> min(maxWidth / c, maxHeight / ((n + c - 1) / c) * (4 / 3f)).value } ?: 1
        val w = min(maxWidth / cols, maxHeight / ((n + cols - 1) / cols) * (4 / 3f)) - 10.dp
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            for (row in (0 until n).chunked(cols)) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                for (i in row) Box(
                    Modifier.size(w, w * 0.75f).clip(RoundedCornerShape(16.dp))
                        .background(if (number(i) > 0) Color(0xFFFFF3C4) else Color.White).clickable { onTouch(i) },
                    contentAlignment = Alignment.Center,
                ) {
                    VehiclePicture(v, Modifier.fillMaxSize())
                    Badge(number(i))
                }
            }
        }
    }
}

/** One big vehicle whose wheels can be touched. */
@Composable
private fun Wheels(v: Vehicle, number: (Int) -> Int, modifier: Modifier, onTouch: (Int) -> Unit) {
    BoxWithConstraints(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        val w = min(maxWidth, maxHeight * (VIEW_W / VIEW_H))
        val unit = w / VIEW_W
        Box(Modifier.size(w, w * (VIEW_H / VIEW_W))) {
            VehiclePicture(v, Modifier.fillMaxSize())
            v.wheels.forEachIndexed { i, (cx, cy, r) ->
                val d = (unit * r * 2).coerceAtLeast(48.dp)
                Box(
                    Modifier.offset(unit * cx - d / 2, unit * cy - d / 2).size(d).clip(CircleShape)
                        .clickable(remember { MutableInteractionSource() }, indication = null) { onTouch(i) },
                    contentAlignment = Alignment.Center,
                ) { Badge(number(i)) }
            }
        }
    }
}

@Composable
private fun Badge(number: Int) {
    if (number == 0) return
    Box(Modifier.size(46.dp).background(Orange, CircleShape), contentAlignment = Alignment.Center) { Text("$number", style = big(26, Color.White)) }
}
