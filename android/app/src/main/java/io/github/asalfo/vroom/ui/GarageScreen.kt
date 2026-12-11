package io.github.asalfo.vroom.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import kotlinx.coroutines.delay

val GarageRed = Color(0xFFC0392B)

/** "Mi garaje": the child's own vehicles and the ones they coloured, each behind a door that rolls up. */
@Composable
fun GarageScreen() {
    val app = LocalApp.current
    val bays = app.garage()
    // a vehicle just coloured: start the list at its bay
    val start = remember { bays.indexOfFirst { it.id == app.garageShow }.coerceAtLeast(0) }
    val grid = rememberLazyGridState(if (app.garageShow == null) 0 else start + 1) // the first bay is for adding one
    LaunchedEffect(Unit) { app.garageShow = null }
    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back) { Text(app.t("garage"), style = big(28)) }
        LazyVerticalGrid(
            GridCells.Adaptive(260.dp),
            Modifier.weight(1f),
            state = grid,
            contentPadding = PaddingValues(top = 4.dp, bottom = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(key = "add") { AddBay() }
            itemsIndexed(bays, key = { _, v -> v.id }) { i, v -> Bay(v, (i - start).coerceIn(0, 4)) }
        }
    }
}

/** An empty bay: a grown-up can fill it with a photo of a toy. */
@Composable
private fun AddBay() {
    val app = LocalApp.current
    val shape = RoundedCornerShape(26.dp, 26.dp, 14.dp, 14.dp)
    Column(
        Modifier.fillMaxWidth().heightIn(min = 150.dp).clip(shape).background(Color(0x88FFFFFF))
            .border(5.dp, GarageRed, shape)
            .clickable { app.gate = { app.go(Screen.Photo) } }.padding(14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text("📷", style = big(56))
        Text(app.t("photoAdd"), style = big(24, GarageRed), textAlign = TextAlign.Center)
    }
}

@Composable
private fun Bay(v: Vehicle, index: Int) {
    val app = LocalApp.current
    val open = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        delay(300L + index * 350L)
        open.animateTo(1f, tween(1100))
    }
    Chunky(
        { app.go(Screen.Detail(v.id, garage = true)) },
        color = GarageRed, shape = RoundedCornerShape(26.dp, 26.dp, 14.dp, 14.dp),
    ) {
        Column(Modifier.padding(14.dp, 14.dp, 14.dp, 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(
                Modifier.fillMaxWidth().aspectRatio(4f / 3f).clip(RoundedCornerShape(12.dp)).drawBehind {
                    drawRect(Color(0xFFF3EAD8))
                    drawRect(Color(0xFF9A9A9A), Offset(0f, size.height * 0.78f), Size(size.width, size.height * 0.22f))
                },
            ) {
                VehiclePicture(v, Modifier.fillMaxSize())
                Canvas(Modifier.fillMaxSize().graphicsLayer { translationY = -size.height * 1.01f * open.value }) {
                    drawRect(Color(0xFFD5DBE1))
                    var y = 22.dp.toPx()
                    while (y < size.height) {
                        drawRect(Color(0xFFA9B2BB), Offset(0f, y), Size(size.width, 4.dp.toPx()))
                        y += 26.dp.toPx()
                    }
                }
            }
            Text(cap(app.vName(v)) + if (v.id.startsWith(Vehicle.PAINTED)) " 🎨" else "", style = big(24, Color.White), textAlign = TextAlign.Center, modifier = Modifier.padding(vertical = 6.dp))
        }
    }
}
