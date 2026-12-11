package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.AnimationVector1D
import androidx.compose.animation.core.keyframes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import io.github.asalfo.vroom.draw.PartFx
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** The spoken question, as a big button that says it again. */
@Composable
internal fun Question(text: String, ask: (String) -> String) {
    val app = LocalApp.current
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        Chunky({ app.sayQ(ask) }, Modifier.padding(top = 4.dp, bottom = 10.dp), shape = RoundedCornerShape(26.dp)) {
            Text("🔊 $text", style = big(30), textAlign = TextAlign.Center, modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp))
        }
    }
}

/** "¿Dónde está…?": hear a vehicle's name, touch the right one of three. */
@Composable
fun QuizScreen() {
    val app = LocalApp.current
    var round by remember { mutableIntStateOf(0) }
    var last by remember { mutableStateOf<String?>(null) }
    val (target, options) = remember(round) {
        val t = app.data.vehicles.filter { it.id != last }.random()
        last = t.id
        t to (listOf(t) + app.data.vehicles.filter { it.kind != t.kind }.shuffled().take(2)).shuffled()
    }
    val ask = { l: String -> app.vText("where", target, l) }
    val q = ask(app.lang)
    var solved by remember(round) { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val shakes = remember(round) { options.associate { it.id to Animatable(0f) } }
    val bump = remember(round) { Animatable(1f) }

    LaunchedEffect(round) { app.sayQ(ask) }
    LaunchedEffect(solved) {
        if (!solved) return@LaunchedEffect
        bump.animateTo(1f, keyframes { durationMillis = 600; 1.12f at 300 })
        delay(2000)
        round++
    }

    fun tap(v: Vehicle) {
        if (solved) return
        if (v == target) {
            solved = true
            app.sounds.play("win"); app.celebrate(25); app.addStar()
            app.sayBravo(); app.sayName(target, queue = true)
        } else {
            app.sounds.play("oops")
            app.say(app.vText("thatIs", v)); app.say(app.t("again"), queue = true)
            scope.launch { shakes[v.id]?.animateTo(0f, keyframes { durationMillis = 400; -12f at 100; 12f at 300 }) }
        }
    }

    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back)
        Question(q, ask)
        Choices(options, target, solved, shakes, bump, Modifier.weight(1f), ::tap)
    }
}

/** The vehicles to choose from: the right one gets a green frame, a wrong one shakes. */
@Composable
private fun Choices(
    options: List<Vehicle>, target: Vehicle, solved: Boolean,
    shakes: Map<String, Animatable<Float, AnimationVector1D>>, bump: Animatable<Float, AnimationVector1D>,
    modifier: Modifier, onTap: (Vehicle) -> Unit,
) {
    BoxWithConstraints(modifier.fillMaxWidth().padding(bottom = 10.dp)) {
        val wide = maxWidth > maxHeight
        val card: @Composable (Vehicle, Modifier) -> Unit = { v, m ->
            val right = solved && v == target
            Chunky(
                { onTap(v) },
                m.graphicsLayer { translationX = (shakes[v.id]?.value ?: 0f) * density }
                    .scale(if (right) bump.value else 1f)
                    .then(if (right) Modifier.border(8.dp, Green, RoundedCornerShape(24.dp)) else Modifier),
                shape = RoundedCornerShape(24.dp),
            ) { VehiclePicture(v, Modifier.fillMaxSize().padding(10.dp)) }
        }
        if (wide) Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            for (v in options) card(v, Modifier.weight(1f).fillMaxHeight())
        } else Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            for (v in options) card(v, Modifier.weight(1f).fillMaxWidth())
        }
    }
}

val ListenGold = Color(0xFFB8860B)

/** "¿Qué suena?": hear a sound, touch the vehicle that makes it. */
@Composable
fun ListenScreen() {
    val app = LocalApp.current
    var round by remember { mutableIntStateOf(0) }
    var last by remember { mutableStateOf<String?>(null) }
    val (target, options) = remember(round) {
        // choose the sound first, so the many "engine" vehicles don't come up all the time;
        // then two more that don't sound alike
        val all = app.data.vehicles
        val chosen = all.map { it.sound }.distinct().filter { it != last }.shuffled().distinctBy { app.data.soundFamilies[it] }.take(3)
        val picked = chosen.map { s -> all.filter { it.sound == s }.random() }
        last = chosen[0]
        picked[0] to picked.shuffled()
    }
    var solved by remember(round) { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val shakes = remember(round) { options.associate { it.id to Animatable(0f) } }
    val bump = remember(round) { Animatable(1f) }
    val ear = remember { Animatable(0f) }
    var pending by remember { mutableStateOf<Job?>(null) }

    /** Play the mystery sound, now or in a moment; only the latest request counts. */
    fun playIt(after: Long = 0, then: suspend () -> Unit = {}) {
        pending?.cancel()
        pending = scope.launch {
            delay(after)
            app.sounds.play(target.sound)
            ear.snapTo(0f)
            ear.animateTo(0f, keyframes { durationMillis = 2000; for (i in 1..9) (if (i % 2 == 0) 14f else -14f) at i * 200 })
            then()
        }
    }

    LaunchedEffect(round) {
        app.sayQ({ app.t("listen", it) })
        playIt(after = if (app.second) 3400 else 1400) // after both questions
    }

    fun tap(v: Vehicle) {
        if (solved) return
        if (v == target) {
            solved = true
            app.sounds.play("win"); app.celebrate(25); app.addStar()
            app.sayBravo(); app.sayName(target, queue = true)
            scope.launch { bump.animateTo(1f, keyframes { durationMillis = 600; 1.12f at 300 }) }
            playIt(after = 2000) { delay(800); round++ }
        } else {
            app.sounds.play("oops")
            app.say(app.vText("thatIs", v)); app.say(app.t("again"), queue = true)
            scope.launch { shakes[v.id]?.animateTo(0f, keyframes { durationMillis = 400; -12f at 100; 12f at 300 }) }
            playIt(after = 3600) // hear it once more
        }
    }

    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back)
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Chunky({ if (!solved) playIt() }, Modifier.padding(top = 4.dp, bottom = 10.dp), shape = RoundedCornerShape(26.dp)) {
                Row(Modifier.padding(horizontal = 20.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("👂", style = big(40), modifier = Modifier.graphicsLayer { rotationZ = ear.value })
                    Text(app.t("listen"), style = big(28))
                }
            }
        }
        Choices(options, target, solved, shakes, bump, Modifier.weight(1f), ::tap)
    }
}

/** "Las partes": hear a part's name, touch it on the vehicle. */
@Composable
fun PartsScreen() {
    val app = LocalApp.current
    var round by remember { mutableIntStateOf(0) }
    var last by remember { mutableStateOf<String?>(null) }
    val (v, part) = remember(round) {
        var pick: Pair<Vehicle, String>
        do {
            val veh = app.data.vehicles.filter { it.parts.size >= 2 }.random()
            pick = veh to veh.parts.random()
        } while (pick.first.id + pick.second == last)
        last = pick.first.id + pick.second
        pick
    }
    val ask = { l: String -> app.where(app.pName(part, l), app.data.parts[part]?.plural == true, l) }
    val q = ask(app.lang)
    var solved by remember(round) { mutableStateOf(false) }
    var wrong by remember(round) { mutableStateOf<String?>(null) }
    val wobble = remember(round) { Animatable(0f) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(round) { app.sayQ(ask) }
    LaunchedEffect(solved) {
        if (!solved) return@LaunchedEffect
        delay(2600)
        round++
    }

    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back)
        Question(q, ask)
        Box(Modifier.weight(1f).fillMaxWidth().padding(bottom = 10.dp).background(Color.Transparent)) {
            VehiclePicture(
                v, Modifier.fillMaxSize(),
                glow = if (solved) setOf(part) else emptySet(),
                glowColor = Green,
                fx = { p -> if (p == wrong && wobble.value != 0f) PartFx(degrees = wobble.value) else null },
            ) { p ->
                if (solved || p == null) return@VehiclePicture
                if (p == part) {
                    solved = true
                    app.sounds.play("win"); app.celebrate(25); app.addStar()
                    app.sayBravo(); app.sayPart(p, queue = true)
                } else {
                    wrong = p
                    app.sounds.play("oops")
                    app.say(app.t("thatIs").replace("{n}", app.pName(p))); app.say(app.t("again"), queue = true)
                    scope.launch { wobble.snapTo(0f); wobble.animateTo(0f, keyframes { durationMillis = 400; -4f at 100; 4f at 300 }) }
                }
            }
        }
    }
}
