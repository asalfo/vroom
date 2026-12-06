package io.github.asalfo.vroom.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleStartEffect
import io.github.asalfo.vroom.AppState
import io.github.asalfo.vroom.LANGS
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.audio.Voices
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import kotlinx.coroutines.delay

private class VoiceItem(val id: String, val text: String, val icon: String?, val vehicle: Vehicle?)

/** "Vuestras voces": the grown-ups record the names; the child hears mum, dad or the grandparents. */
@Composable
fun VoicesScreen() {
    val app = LocalApp.current
    val context = LocalContext.current
    val voices = app.voices
    var lang by remember { mutableStateOf(app.lang) }
    var note by remember { mutableStateOf("voicesHint") }
    var live by remember { mutableStateOf<String?>(null) } // key being recorded
    var asking by remember { mutableStateOf<String?>(null) } // key waiting for the microphone permission
    var sure by remember { mutableStateOf<String?>(null) } // key whose bin was touched once
    var level by remember { mutableFloatStateOf(0f) }
    val items = remember(lang) {
        AppState.PHRASES.map { (k, icon) -> VoiceItem("say-$k", app.phrase(k, lang), icon, null) } +
            app.data.vehicles.map { VoiceItem(it.id, cap(app.vName(it, lang)), null, it) }
    }

    fun begin(key: String) {
        app.speaker.stop()
        if (voices.start()) { note = "voicesHint"; live = key } else note = "micQuiet"
    }
    fun finish() {
        val key = live ?: return
        live = null
        if (voices.finish(key)) app.speaker.play(voices.file(key)!!) else note = "micQuiet"
    }
    val askMic = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        val key = asking
        asking = null
        if (!ok) note = "micDenied" else if (key != null) begin(key)
    }
    fun record(key: String) {
        if (live != null || asking != null) return // one at a time
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) begin(key)
        else { asking = key; askMic.launch(Manifest.permission.RECORD_AUDIO) }
    }

    // leaving the screen or the app turns the microphone off
    LifecycleStartEffect(Unit) { onStopOrDispose { voices.cancel(); live = null } }
    LaunchedEffect(live) {
        if (live == null) return@LaunchedEffect
        repeat((Voices.MAX_MS / 80).toInt()) { level = voices.level(); delay(80) }
        finish()
    }
    LaunchedEffect(sure) { if (sure != null) { delay(2500); sure = null } }

    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back) { Text("🎙️ ${app.t("voices")}", style = big(22), textAlign = TextAlign.Center) }
        LazyVerticalGrid(
            GridCells.Adaptive(330.dp),
            Modifier.weight(1f),
            contentPadding = PaddingValues(top = 4.dp, bottom = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (l in LANGS) Box(
                            Modifier.clip(RoundedCornerShape(16.dp))
                                .background(if (l.id == lang) Color.White else Color(0x88FFFFFF))
                                .then(if (l.id == lang) Modifier.border(4.dp, Orange, RoundedCornerShape(16.dp)) else Modifier)
                                .clickable { if (live == null) lang = l.id }
                                .padding(horizontal = 12.dp, vertical = 6.dp),
                        ) { Text(l.flag, style = big(32)) }
                        Text("${items.count { voices.has("$lang.${it.id}") }} / ${items.size}", style = big(22))
                    }
                    val bad = note != "voicesHint"
                    Text(
                        app.t(note), style = big(19, if (bad) Color.White else Ink), textAlign = TextAlign.Center,
                        modifier = Modifier.background(if (bad) Red else Color.Transparent, RoundedCornerShape(18.dp)).padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
            }
            items(items, key = { "$lang.${it.id}" }) { item ->
                val key = "$lang.${item.id}"
                val on = live == key
                val shape = RoundedCornerShape(22.dp)
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 88.dp).background(Color.White, shape)
                        .then(if (on) Modifier.border(5.dp, Red, shape) else Modifier)
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Box(Modifier.size(76.dp, 57.dp), contentAlignment = Alignment.Center) {
                        if (item.vehicle != null) VehiclePicture(item.vehicle, Modifier.fillMaxSize()) else Text(item.icon ?: "", style = big(38))
                    }
                    Text(item.text, style = big(18), modifier = Modifier.weight(1f))
                    val cream = Color(0xFFFFF6DD)
                    if (on) {
                        val s by animateFloatAsState(1f + level * 0.2f, label = "level")
                        Chunky(::finish, Modifier.size(60.dp, 66.dp).scale(s), color = Red) { Text("⏹️", style = big(26)) }
                    } else if (voices.has(key)) {
                        Chunky({ if (live == null) voices.file(key)?.let(app.speaker::play) }, Modifier.size(56.dp, 62.dp), color = cream) { Text("▶️", style = big(24)) }
                        // touch twice, so that small fingers do not delete a voice
                        Chunky(
                            { if (sure == key) { sure = null; app.speaker.stop(); voices.delete(key) } else sure = key },
                            Modifier.size(56.dp, 62.dp), color = if (sure == key) Red else cream,
                        ) { Text(if (sure == key) "🗑️?" else "🗑️", style = big(if (sure == key) 18 else 24, if (sure == key) Color.White else Ink)) }
                    } else {
                        Chunky({ record(key) }, Modifier.size(60.dp, 66.dp), color = cream) { Text("🎙️", style = big(26)) }
                    }
                }
            }
        }
    }
}
