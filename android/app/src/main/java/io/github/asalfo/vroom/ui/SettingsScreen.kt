package io.github.asalfo.vroom.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import io.github.asalfo.vroom.LANGS
import androidx.compose.foundation.layout.width
import androidx.compose.ui.text.style.TextAlign
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.PlayTime
import io.github.asalfo.vroom.Screen

/** Settings for the grown-ups: the child's name (used to greet and congratulate him) and realistic vehicles. */
@Composable
fun SettingsScreen() {
    val app = LocalApp.current
    val context = LocalContext.current
    val focus = LocalFocusManager.current

    fun done() {
        focus.clearFocus()
        app.go(Screen.Home)
        app.say(app.hello())
    }

    Column(Modifier.fillMaxSize().then(ScreenPad)) {
        TopBar(app::back) { Text("⚙️ ${app.t("settings")}", style = big(26)) }
        Column(
            Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            Column(
                Modifier.widthIn(max = 520.dp).fillMaxWidth()
                    .background(Color.White, RoundedCornerShape(26.dp)).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("👦 ${app.t("playerName")}", style = big(24))
                OutlinedTextField(
                    value = app.childName,
                    onValueChange = app::updateChildName,
                    singleLine = true,
                    textStyle = big(30),
                    placeholder = { Text("Mateo", style = big(30, Color(0x55000000))) },
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { done() }),
                    shape = RoundedCornerShape(18.dp),
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Orange, cursorColor = Orange),
                    modifier = Modifier.fillMaxWidth(),
                )
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterEnd) {
                    Chunky({ app.say(app.hello()) }, Modifier.size(76.dp)) { Text("🔊", style = big(34)) }
                }
            }

            // realistic vehicles: a switch with a small picture that shows the difference at once
            Row(
                Modifier.widthIn(max = 520.dp).fillMaxWidth()
                    .background(Color.White, RoundedCornerShape(26.dp))
                    .clickable { app.updateRealistic(!app.realistic) }.padding(20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                val sample = remember { app.data.vehicles.firstOrNull { it.id == "car" } ?: app.data.vehicles.first() }
                VehiclePicture(sample, Modifier.size(110.dp, 82.dp))
                Text("✨ ${app.t("realistic")}", style = big(24), modifier = Modifier.weight(1f))
                Switch(
                    checked = app.realistic,
                    onCheckedChange = app::updateRealistic,
                    colors = SwitchDefaults.colors(checkedTrackColor = Green),
                )
            }

            // the names also in a second language
            Row(
                Modifier.widthIn(max = 520.dp).fillMaxWidth()
                    .background(Color.White, RoundedCornerShape(26.dp))
                    .clickable { app.updateSecond(!app.second); if (app.second) app.sayName(app.data.vehicle("car")) }.padding(20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                val flag = { id: String -> LANGS.first { it.id == id }.flag }
                Text("${flag(app.lang)} ➜ ${flag(app.secondLang())}", style = big(30), modifier = Modifier.width(110.dp), textAlign = TextAlign.Center)
                Text("🗣️ ${app.t("second")}", style = big(22), modifier = Modifier.weight(1f))
                Switch(
                    checked = app.second,
                    onCheckedChange = { app.updateSecond(it); if (it) app.sayName(app.data.vehicle("car")) },
                    colors = SwitchDefaults.colors(checkedTrackColor = Green),
                )
            }

            // play time: minutes until the vehicles go to sleep (a grown-up's sum first)
            Column(
                Modifier.widthIn(max = 520.dp).fillMaxWidth()
                    .background(Color.White, RoundedCornerShape(26.dp)).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("⏰ ${app.t("playTime")}", style = big(24))
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (m in PlayTime.CHOICES) {
                        val on = m == app.play.limit
                        Chunky(
                            { focus.clearFocus(); app.gate = { app.play.updateLimit(m) } }, Modifier.weight(1f).height(60.dp),
                            color = if (on) Orange else Color(0xFFF1F1F1), shape = RoundedCornerShape(16.dp),
                        ) { Text(if (m == 0) "∞" else if (m == 60) "1 h" else "$m", style = big(22, if (on) Color.White else Ink)) }
                    }
                    // any number of minutes
                    val custom = app.play.limit !in PlayTime.CHOICES
                    Chunky(
                        { focus.clearFocus(); app.gate = { app.askMinutes = true } }, Modifier.weight(1.5f).height(60.dp),
                        color = if (custom) Orange else Color(0xFFE3E3E3), shape = RoundedCornerShape(16.dp),
                    ) { Text(if (custom) "✏️ ${app.play.limit}" else "✏️ __", style = big(20, if (custom) Color.White else Ink), maxLines = 1) }
                }
                Text(app.t("playRest"), style = big(16, Color(0xAA000000)))
            }

            Chunky({ app.go(Screen.Voices) }, Modifier.widthIn(max = 520.dp).fillMaxWidth(), shape = RoundedCornerShape(26.dp)) {
                Row(Modifier.fillMaxWidth().padding(20.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("🎙️ ${app.t("voices")}", style = big(24))
                    Text("▶", style = big(24))
                }
            }

            if (app.speaker.missing.value.isNotEmpty()) {
                // this phone lacks a voice for one of the languages: link to the download screen
                Chunky(
                    { runCatching { context.startActivity(app.speaker.installVoicesIntent()) } },
                    Modifier.widthIn(max = 520.dp).fillMaxWidth(),
                ) { Text("🔇 ➜ 🔊", style = big(30), modifier = Modifier.padding(16.dp)) }
            }

            Chunky(::done, Modifier.size(140.dp, 90.dp), color = Green, shape = RoundedCornerShape(30.dp), depth = 8.dp) {
                Text("✔", style = big(48, Color.White))
            }
        }
    }
}
