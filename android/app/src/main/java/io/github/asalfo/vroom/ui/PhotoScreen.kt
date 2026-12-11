package io.github.asalfo.vroom.ui

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.media.ExifInterface
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asComposePath
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import io.github.asalfo.vroom.LocalApp
import io.github.asalfo.vroom.Screen
import io.github.asalfo.vroom.cap
import io.github.asalfo.vroom.data.Vehicle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.max
import kotlin.math.min

/** "Add a vehicle", for the grown-ups: 1. the photo, 2. a line around the vehicle, 3. what it is. */
@Composable
fun PhotoScreen() {
    val app = LocalApp.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var photo by remember { mutableStateOf<Bitmap?>(null) }
    var points by remember { mutableStateOf<List<Offset>>(emptyList()) }
    var cutout by remember { mutableStateOf<Bitmap?>(null) }
    var bad by remember { mutableStateOf(false) }
    val shot = remember { File(context.cacheDir, "camera/photo.jpg") }

    fun use(uri: Uri) {
        scope.launch {
            val picture = withContext(Dispatchers.IO) { runCatching { load(context, uri) }.getOrNull().also { shot.delete() } }
            bad = picture == null
            points = emptyList()
            cutout = null
            photo = picture
        }
    }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) use(Uri.fromFile(shot)) else shot.delete() }
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) use(uri) }

    /** One step back; from the first one, to the garage. */
    fun back() = when {
        cutout != null -> cutout = null
        photo != null -> photo = null
        else -> app.back()
    }
    BackHandler { back() }

    Column(Modifier.fillMaxSize().then(ScreenPad), horizontalAlignment = Alignment.CenterHorizontally) {
        TopBar(::back) { Text("📷 ${app.t("photoAdd")}", style = big(22), textAlign = TextAlign.Center) }
        val picture = photo
        val piece = cutout
        when {
            picture == null -> Choose(
                bad,
                onCamera = {
                    shot.parentFile?.mkdirs()
                    runCatching { camera.launch(FileProvider.getUriForFile(context, "${context.packageName}.files", shot)) }.onFailure { bad = true }
                },
                onGallery = { runCatching { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }.onFailure { bad = true } },
            )
            piece == null -> Trace(picture, points, { points = it }, onAgain = { photo = null }) { cutout = cut(picture, points) }
            else -> WhatIsIt(piece, onBack = { cutout = null }) { like, name ->
                val v = app.addPhoto(piece, like, name)
                if (v == null) { photo = null; cutout = null; bad = true } else {
                    app.garageShow = v.id
                    app.go(Screen.Garage)
                    app.sounds.play("win"); app.celebrate()
                    app.say(app.t("photoDone")); app.say(cap(app.vName(v)), queue = true)
                }
            }
        }
    }
}

@Composable
private fun Hint(text: String, bad: Boolean = false) = Text(
    text, style = big(19, if (bad) Color.White else Ink), textAlign = TextAlign.Center,
    modifier = Modifier.background(if (bad) Red else Color.Transparent, RoundedCornerShape(18.dp)).padding(horizontal = 16.dp, vertical = 8.dp),
)

@Composable
private fun Choose(bad: Boolean, onCamera: () -> Unit, onGallery: () -> Unit) {
    val app = LocalApp.current
    Hint(app.t(if (bad) "photoBad" else "photoTake"), bad)
    FlowRow(
        Modifier.padding(vertical = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        for ((icon, key, action) in listOf(Triple("📷", "photoCamera", onCamera), Triple("🖼️", "photoGallery", onGallery))) {
            Chunky(action, Modifier.width(190.dp)) {
                Column(Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(icon, style = big(64))
                    Text(app.t(key), style = big(22), textAlign = TextAlign.Center)
                }
            }
        }
    }
    Text("🔒 ${app.t("photoPrivate")}", style = big(17, Color(0xAA000000)), textAlign = TextAlign.Center)
}

/** The photo, to draw around the vehicle with a finger. [points] are in the photo's pixels. */
@Composable
private fun ColumnScope.Trace(photo: Bitmap, points: List<Offset>, onPoints: (List<Offset>) -> Unit, onAgain: () -> Unit, onDone: () -> Unit) {
    val app = LocalApp.current
    var drawing by remember { mutableStateOf<List<Offset>?>(null) } // while the finger is down
    val image = remember(photo) { photo.asImageBitmap() }
    LaunchedEffect(Unit) { app.say(app.t("photoTrace")) }
    Hint(app.t("photoTrace"))
    BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
        val k = min(constraints.maxWidth.toFloat() / photo.width, constraints.maxHeight.toFloat() / photo.height)
        val density = androidx.compose.ui.platform.LocalDensity.current
        val shape = RoundedCornerShape(18.dp)
        Canvas(
            with(density) { Modifier.size((photo.width * k).toDp(), (photo.height * k).toDp()) }.clip(shape)
                .pointerInput(photo, k) {
                    fun at(p: Offset) = Offset((p.x / k).coerceIn(0f, photo.width.toFloat()), (p.y / k).coerceIn(0f, photo.height.toFloat()))
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        down.consume()
                        var line = listOf(at(down.position))
                        drawing = line
                        while (true) {
                            val change = awaitPointerEvent().changes.firstOrNull { it.id == down.id } ?: break
                            if (!change.pressed) break
                            change.consume()
                            // every point the finger went through, also between two frames
                            for (p in change.historical.map { it.position } + change.position) {
                                if ((at(p) - line.last()).getDistance() > photo.width / 120f) line = line + at(p)
                            }
                            drawing = line
                        }
                        drawing = null
                        val b = bounds(line)
                        if (line.size > 7 && b.width() > photo.width / 10f && b.height() > photo.height / 20f) {
                            app.sounds.play("pop"); onPoints(line)
                        } else onPoints(emptyList())
                    }
                },
        ) {
            scale(k, k, Offset.Zero) {
                drawImage(image)
                val live = drawing
                val path = if (live != null) Path().apply { live.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) } }.asComposePath()
                else if (points.isNotEmpty()) trace(points).asComposePath() else return@scale
                if (live == null) { // what will be cut away turns dark
                    val outside = trace(points).apply { addRect(0f, 0f, photo.width.toFloat(), photo.height.toFloat(), Path.Direction.CW) }.asComposePath()
                    outside.fillType = PathFillType.EvenOdd
                    drawPath(outside, Color(0xAA000000))
                }
                for ((w, color) in listOf(10.dp to Color.White, 5.dp to Orange)) {
                    drawPath(path, color, style = Stroke(w.toPx() / k, cap = StrokeCap.Round, join = StrokeJoin.Round))
                }
            }
        }
    }
    Row(Modifier.padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Chunky(onAgain, Modifier.size(84.dp, 76.dp)) { Text("📷", style = big(34)) }
        Chunky({ onPoints(emptyList()) }, Modifier.size(84.dp, 76.dp)) { Text("↩️", style = big(34)) }
        Chunky(onDone, Modifier.size(84.dp, 76.dp)) { Text("✅", style = big(34)) }
    }
}

/** Its name, if it has one, and the vehicle it looks like (which gives it the sound, the sentence and the category). */
@Composable
private fun WhatIsIt(piece: Bitmap, onBack: () -> Unit, onDone: (Vehicle, String) -> Unit) {
    val app = LocalApp.current
    val focus = LocalFocusManager.current
    var like by remember { mutableStateOf<Vehicle?>(null) }
    var name by remember { mutableStateOf("") }
    val image = remember(piece) { piece.asImageBitmap() }
    val choices = remember { app.data.vehicles.filter { it.photo == null } }
    val grid = rememberLazyGridState()
    LaunchedEffect(Unit) { app.say(app.t("photoLike")) }
    LaunchedEffect(like) { if (like != null) { delay(500); grid.animateScrollToItem(0) } } // back to the ✔
    LazyVerticalGrid(
        GridCells.Adaptive(150.dp), Modifier.fillMaxSize(), grid,
        contentPadding = PaddingValues(top = 4.dp, bottom = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item(span = { GridItemSpan(maxLineSpan) }) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                FlowRow(
                    Modifier.background(Color.White, RoundedCornerShape(26.dp)).padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Image(image, null, Modifier.size(200.dp, 150.dp).background(Color(0xFFBFE8FF), RoundedCornerShape(16.dp)))
                    Column(Modifier.widthIn(max = 340.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(app.t("photoName"), style = big(20))
                        OutlinedTextField(
                            value = name, onValueChange = { name = it.take(24) }, singleLine = true, textStyle = big(26),
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
                            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
                            shape = RoundedCornerShape(18.dp),
                            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Orange, cursorColor = Orange),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Chunky(onBack, Modifier.size(84.dp, 76.dp)) { Text("✂️", style = big(34)) }
                            Chunky({ like?.let { focus.clearFocus(); onDone(it, name) } }, Modifier.size(84.dp, 76.dp).alpha(if (like == null) 0.35f else 1f), color = Green) {
                                Text("✔", style = big(38, Color.White))
                            }
                        }
                    }
                }
                Hint(app.t("photoLike"))
            }
        }
        items(choices, key = { it.id }) { v ->
            Chunky(
                { focus.clearFocus(); like = v; app.say(cap(app.vName(v))) },
                if (like == v) Modifier.border(8.dp, Green, RoundedCornerShape(24.dp)) else Modifier,
                shape = RoundedCornerShape(24.dp),
            ) {
                Column(Modifier.padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    VehiclePicture(v, Modifier.fillMaxWidth().aspectRatio(4f / 3f))
                    Text(cap(app.vName(v)), style = big(18), textAlign = TextAlign.Center, modifier = Modifier.padding(top = 2.dp, bottom = 4.dp))
                }
            }
        }
    }
}

// ---------- the picture ----------

/** The photo, not too big and the right way up. */
private fun load(context: Context, uri: Uri): Bitmap {
    val bytes = context.contentResolver.openInputStream(uri)!!.use { it.readBytes() }
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
    val big = max(o.outWidth, o.outHeight)
    check(big > 0)
    var sample = 1
    while (big / (sample * 2) >= MAX_SIDE) sample *= 2
    val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })!!
    val turn = runCatching {
        when (ExifInterface(bytes.inputStream()).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90f
            ExifInterface.ORIENTATION_ROTATE_180 -> 180f
            ExifInterface.ORIENTATION_ROTATE_270 -> 270f
            else -> 0f
        }
    }.getOrDefault(0f)
    val k = min(1f, MAX_SIDE.toFloat() / max(raw.width, raw.height))
    return Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postScale(k, k); postRotate(turn) }, true)
}

private fun bounds(points: List<Offset>) =
    RectF(points.minOf { it.x }, points.minOf { it.y }, points.maxOf { it.x }, points.maxOf { it.y })

/** A closed line through the middle of every two points, so that a shaky finger looks smooth. */
private fun trace(points: List<Offset>) = Path().apply {
    val start = (points.last() + points.first()) / 2f
    moveTo(start.x, start.y)
    points.forEachIndexed { i, p ->
        val mid = (p + points[(i + 1) % points.size]) / 2f
        quadTo(p.x, p.y, mid.x, mid.y)
    }
    close()
}

/** The piece of the photo inside the line (the middle of it, if there is no line), like a sticker with a white edge. */
private fun cut(photo: Bitmap, points: List<Offset>): Bitmap {
    val b = if (points.isNotEmpty()) bounds(points) else {
        val w = min(photo.width.toFloat(), photo.height * 4f / 3f)
        val h = w * 3f / 4f
        RectF((photo.width - w) / 2, (photo.height - h) / 2, (photo.width + w) / 2, (photo.height + h) / 2)
    }
    val line = if (points.isNotEmpty()) trace(points) else Path().apply { addRect(b, Path.Direction.CW) }
    val k = min((CUT_W - 40) / b.width(), (CUT_H - 40) / b.height())
    val out = Bitmap.createBitmap(CUT_W, CUT_H, Bitmap.Config.ARGB_8888)
    android.graphics.Canvas(out).apply {
        // near the ground, and no empty row in the puzzle
        translate((CUT_W - b.width() * k) / 2, 20 + (CUT_H - 40 - b.height() * k) * 0.6f)
        scale(k, k)
        translate(-b.left, -b.top)
        drawPath(line, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 20 / k; strokeJoin = Paint.Join.ROUND; color = android.graphics.Color.WHITE
        })
        clipPath(line)
        drawBitmap(photo, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG))
    }
    return out
}

private const val MAX_SIDE = 1600
private const val CUT_W = 800 // twice the size of the drawings
private const val CUT_H = 600
