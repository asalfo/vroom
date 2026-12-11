package io.github.asalfo.vroom

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.lifecycleScope
import io.github.asalfo.vroom.ui.ConfettiLayer
import io.github.asalfo.vroom.ui.DetailScreen
import io.github.asalfo.vroom.ui.ExploreScreen
import io.github.asalfo.vroom.ui.CountScreen
import io.github.asalfo.vroom.ui.GarageScreen
import io.github.asalfo.vroom.ui.GateScreen
import io.github.asalfo.vroom.ui.HomeScreen
import io.github.asalfo.vroom.ui.JobPickScreen
import io.github.asalfo.vroom.ui.JobScreen
import io.github.asalfo.vroom.ui.MinutesScreen
import io.github.asalfo.vroom.ui.WorkScreen
import io.github.asalfo.vroom.ui.ListenScreen
import io.github.asalfo.vroom.ui.NightScreen
import io.github.asalfo.vroom.ui.PaintPickScreen
import io.github.asalfo.vroom.ui.PaintScreen
import io.github.asalfo.vroom.ui.PairsScreen
import io.github.asalfo.vroom.ui.PartsScreen
import io.github.asalfo.vroom.ui.PhotoScreen
import io.github.asalfo.vroom.ui.PuzzlePickScreen
import io.github.asalfo.vroom.ui.PuzzleScreen
import io.github.asalfo.vroom.ui.QuizScreen
import io.github.asalfo.vroom.ui.SettingsScreen
import io.github.asalfo.vroom.ui.SkyBrush
import io.github.asalfo.vroom.ui.VoicesScreen
import io.github.asalfo.vroom.ui.WorkshopScreen
import io.github.asalfo.vroom.ui.big
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    private lateinit var app: AppState

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        hideSystemBars()
        app = AppState(this)
        setContent {
            // on a tablet everything is drawn bigger
            val d = LocalDensity.current
            val zoom = (LocalConfiguration.current.smallestScreenWidthDp / 600f).coerceIn(1f, 1.4f)
            CompositionLocalProvider(
                LocalApp provides app, LocalTextStyle provides big(20), LocalDensity provides Density(d.density * zoom, d.fontScale),
            ) {
                BackHandler(enabled = app.screen != Screen.Home) { app.back() }
                Box(Modifier.fillMaxSize().background(SkyBrush)) {
                    Crossfade(app.screen, Modifier.windowInsetsPadding(WindowInsets.displayCutout), tween(200), label = "screen") { s ->
                        when (s) {
                            Screen.Home -> HomeScreen()
                            Screen.Explore -> ExploreScreen()
                            Screen.Garage -> GarageScreen()
                            Screen.Job -> JobScreen()
                            Screen.JobPick -> JobPickScreen()
                            is Screen.Work -> WorkScreen(s.id)
                            Screen.Listen -> ListenScreen()
                            Screen.Count -> CountScreen()
                            Screen.Pairs -> PairsScreen()
                            Screen.PaintPick -> PaintPickScreen()
                            is Screen.Paint -> PaintScreen(s.id)
                            is Screen.Detail -> DetailScreen(s.id, s.garage)
                            Screen.PuzzlePick -> PuzzlePickScreen()
                            is Screen.Puzzle -> PuzzleScreen(s.id)
                            Screen.Quiz -> QuizScreen()
                            Screen.Parts -> PartsScreen()
                            Screen.Workshop -> WorkshopScreen()
                            Screen.Settings -> SettingsScreen()
                            Screen.Voices -> VoicesScreen()
                            Screen.Photo -> PhotoScreen()
                        }
                    }
                    ConfettiLayer()
                    if (app.play.asleep) NightScreen()
                    app.gate?.let { GateScreen(it) }
                    if (app.askMinutes) MinutesScreen()
                    LifecycleResumeEffect(Unit) {
                        val clock = lifecycleScope.launch { while (true) { app.second(); delay(1000) } }
                        onPauseOrDispose { clock.cancel() }
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        app.speaker.recheck() // a voice may have been installed meanwhile
    }

    override fun onStop() {
        super.onStop()
        app.speaker.stop()
    }

    override fun onDestroy() {
        super.onDestroy()
        app.speaker.shutdown()
        app.sounds.release()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars() // bars come back after dialogs or switching apps
    }

    /** Full-screen game: hide status and navigation bars; a swipe from the edge shows them briefly. */
    private fun hideSystemBars() {
        WindowCompat.getInsetsController(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }
}
