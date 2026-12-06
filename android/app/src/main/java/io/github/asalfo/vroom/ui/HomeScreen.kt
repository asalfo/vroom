package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.LANGS
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import kotlinx.coroutines.delay
import androidx.compose.runtime.LaunchedEffect

@Composable
fun HomeScreen() {
    val app = LocalApp.current
    val context = LocalContext.current
    BoxWithConstraints(Modifier.fillMaxSize().then(ScreenPad)) {
        val landscape = maxWidth > maxHeight
        val short = maxHeight < 500.dp
        LaunchedEffect(Unit) {
            // greet the child by name once, when the app opens
            if (!app.greeted) { app.greeted = true; delay(600); app.say(app.hello()) }
        }
        Column(Modifier.fillMaxSize()) {
            TopBar({ app.go(Screen.Settings) }, backIcon = "⚙️") {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    for (l in LANGS) {
                        val on = l.id == app.lang
                        Box(
                            Modifier.size(70.dp, 62.dp)
                                .then(if (on) Modifier.background(Orange, RoundedCornerShape(20.dp)).padding(4.dp) else Modifier.padding(4.dp))
                                .clip(RoundedCornerShape(16.dp))
                                .background(if (on) Color.White else Color(0x88FFFFFF))
                                .alpha(if (on) 1f else 0.55f)
                                .clickable { app.setLanguage(l.id); app.say(app.hello()) },
                            contentAlignment = Alignment.Center,
                        ) { Text(l.flag, style = big(34)) }
                    }
                    if (app.lang in app.speaker.missing.value) {
                        // this phone has no voice for the chosen language: offer to download it
                        Box(
                            Modifier.size(62.dp).clip(RoundedCornerShape(16.dp)).background(Color.White)
                                .clickable { runCatching { context.startActivity(app.speaker.installVoicesIntent()) } },
                            contentAlignment = Alignment.Center,
                        ) { Text("🔇", style = big(30)) }
                    }
                }
            }
            Logo(if (short) 52 else 96)
            if (!short) Road(110.dp, 150.dp)
            val games = listOf(
                Triple("🔍", "discover", Green) to Screen.Explore,
                Triple("🧩", "puzzle", Orange) to Screen.PuzzlePick,
                Triple("❓", "quiz", Blue) to Screen.Quiz,
                Triple("👆", "findPart", Pink) to Screen.Parts,
                Triple("🔧", "workshop", Purple) to Screen.Workshop,
                Triple("🏠", "garage", GarageRed) to Screen.Garage,
                Triple("📦", "job", JobGreen) to Screen.JobPick,
                Triple("👂", "listen", ListenGold) to Screen.Listen,
                Triple("🎨", "paint", PaintBlue) to Screen.PaintPick,
                Triple("🔢", "count", CountGreen) to Screen.Count,
                Triple("🃏", "pairs", PairsSlate) to Screen.Pairs,
            )
            val rows = games.chunked(if (landscape) 6 else 3)
            Column(
                Modifier.weight(1f).fillMaxWidth().padding(vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                for (row in rows) {
                    Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        for ((g, to) in row) {
                            val (icon, key, color) = g
                            Chunky(
                                { app.say(app.t(key)); app.go(to) },
                                Modifier.weight(1f).fillMaxHeight(),
                                color = color, shape = RoundedCornerShape(30.dp), depth = 8.dp,
                            ) {
                                // small screens: smaller icon and text, so that nothing is cut
                                BoxWithConstraints(contentAlignment = Alignment.Center) {
                                    val small = short || maxHeight < 104.dp
                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Text(icon, style = big(if (small) 32 else 52))
                                        Text(app.t(key), style = big(if (short) 16 else if (small) 17 else 19, Color.White), textAlign = TextAlign.Center)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Logo(size: Int) {
    Box(Modifier.fillMaxWidth().padding(vertical = 2.dp), contentAlignment = Alignment.Center) {
        Text("Vroom!", style = big(size, Color(0x22000000)), modifier = Modifier.offset(7.dp, 7.dp))
        Text("Vroom!", style = big(size, Color.White), modifier = Modifier.offset(4.dp, 4.dp))
        Text("Vroom!", style = big(size, Orange))
    }
}

/** A random vehicle driving along a road, again and again. */
@Composable
private fun Road(height: Dp, carWidth: Dp) {
    val app = LocalApp.current
    val v = remember { app.data.vehicles.random() }
    val drive by rememberInfiniteTransition(label = "road").animateFloat(
        0f, 1f, infiniteRepeatable(tween(7000, easing = LinearEasing), RepeatMode.Restart), label = "drive",
    )
    BoxWithConstraints(Modifier.fillMaxWidth().height(height).clipToBounds()) {
        Box(
            Modifier.fillMaxWidth().height(height * 0.12f).align(Alignment.BottomCenter)
                .offset(y = -height * 0.08f).background(Color(0xFF666666))
        )
        val x = -carWidth - 10.dp + (maxWidth + carWidth + 10.dp) * drive
        VehiclePicture(v, Modifier.width(carWidth).height(carWidth * 0.75f).align(Alignment.BottomStart).offset(x = x, y = -4.dp))
    }
}
