package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

val PairsSlate = Color(0xFF4A6580)
private val CardShape = RoundedCornerShape(24.dp)

/** "Parejas": turn the cards over and find the two that are the same. */
@Composable
fun PairsScreen() {
    val app = LocalApp.current
    var round by remember { mutableIntStateOf(0) }
    LaunchedEffect(round) { app.say(app.t("pairsGo")) }
    key(round, app.level) { PairsRound(app.level.pairs) { round++ } }
}

@Composable
private fun PairsRound(n: Int, onReplay: () -> Unit) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val chosen = remember {
        val list = mutableListOf<Vehicle>()
        for (v in app.data.vehicles.shuffled()) {
            if (list.size < n && list.none { o -> o.kind == v.kind || app.data.lookalikes.any { v.kind in it && o.kind in it } }) list += v
        }
        list
    }
    val cards = remember { (chosen + chosen).shuffled() }
    val open = remember { mutableStateListOf<Int>() }    // the one or two cards turned over and not yet matched
    val matched = remember { mutableStateListOf<Int>() }
    var turnBack by remember { mutableStateOf<Job?>(null) }
    var won by remember { mutableStateOf(false) }

    fun tap(i: Int) {
        if (i in open || i in matched) return
        if (open.size == 2) { turnBack?.cancel(); open.clear() } // no need to wait for the wrong pair to turn back
        open += i
        app.sounds.play("pop"); app.say(cap(app.vName(cards[i])))
        if (open.size < 2) return
        if (cards[open[0]] != cards[open[1]]) {
            turnBack = scope.launch { delay(1800); open.clear() }
            return
        }
        matched += open.toList()
        open.clear()
        if (matched.size < cards.size) { app.say(app.bravo(), queue = true); return }
        app.addStar()
        scope.launch {
            delay(1200)
            won = true
            app.sounds.play("win"); app.celebrate(); app.say(app.bravo())
        }
    }

    Box(Modifier.fillMaxSize()) {
        BoxWithConstraints(Modifier.fillMaxSize().then(ScreenPad)) {
            val cols = if (maxWidth > maxHeight) n else 2
            Column(Modifier.fillMaxSize()) {
                Header(app::back) { LevelButtons() }
                Column(Modifier.weight(1f).padding(bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    for (row in cards.indices.chunked(cols)) Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        for (i in row) FlipCard(cards[i], i in open || i in matched, i in matched, Modifier.weight(1f).fillMaxHeight()) { tap(i) }
                    }
                }
            }
        }
        if (won) PairsWin(chosen, onReplay)
    }
}

@Composable
private fun FlipCard(v: Vehicle, up: Boolean, match: Boolean, modifier: Modifier, onTap: () -> Unit) {
    val turn by animateFloatAsState(if (up) 180f else 0f, tween(400), label = "flip")
    val face = turn > 90f
    Box(modifier.graphicsLayer { rotationY = turn; cameraDistance = 16 * density }) {
        Chunky(onTap, Modifier.fillMaxSize(), color = if (!face) Orange else if (match) Color(0xFFE6F7E4) else Color.White, shape = CardShape) {
            if (face) Box(
                // undo the mirror effect of the turned card
                Modifier.fillMaxSize().graphicsLayer { rotationY = 180f }
                    .then(if (match) Modifier.border(6.dp, Green, CardShape) else Modifier).padding(10.dp),
            ) { VehiclePicture(v, Modifier.fillMaxSize()) }
            else Box(Modifier.fillMaxSize().border(6.dp, Color.White, CardShape), contentAlignment = Alignment.Center) { Text("⭐", style = big(56)) }
        }
    }
}

@Composable
private fun PairsWin(chosen: List<Vehicle>, onReplay: () -> Unit) {
    val app = LocalApp.current
    BoxWithConstraints(
        Modifier.fillMaxSize().background(Color(0x55000000)).pointerInput(Unit) { awaitEachGesture { awaitFirstDown().consume() } },
        contentAlignment = Alignment.Center,
    ) {
        val short = maxHeight < 500.dp
        Column(
            Modifier.widthIn(max = 460.dp).fillMaxWidth(0.9f).background(Color.White, RoundedCornerShape(30.dp)).padding(if (short) 10.dp else 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            for (row in chosen.chunked(if (short) 4 else 2)) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                for (v in row) VehiclePicture(v, Modifier.weight(1f).height(if (short) 80.dp else 120.dp))
            }
            Text(app.bravo(), style = big(32), textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                Chunky(onReplay, Modifier.size(90.dp, 80.dp)) { Text("🔁", style = big(38)) }
                Chunky({ app.go(Screen.Home) }, Modifier.size(90.dp, 80.dp)) { Text("🏠", style = big(38)) }
            }
        }
    }
}
