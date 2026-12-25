package io.github.asalfo.vroom.draw

import android.graphics.BitmapFactory
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Region
import android.graphics.Typeface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.IntSize
import io.github.asalfo.vroom.data.Shape
import java.io.File
import kotlin.math.min

/** Size of the picture every vehicle is drawn in (same as the website's SVG viewBox). */
const val VIEW_W = 400f
const val VIEW_H = 300f

/**
 * Per-part animation: grow (pulse), tilt (wobble) or squash ([scaleY], e.g. a flat tyre).
 * Scaling happens around the part's centre, or around its bottom edge with [fromBottom].
 * [roll] turns each piece (each wheel) around its own centre.
 * Also: [hidden], drawn [grey] (broken), moved by [dx]/[dy], or only a dashed [outline] (an empty spot).
 */
data class PartFx(
    val scale: Float = 1f, val degrees: Float = 0f, val scaleY: Float = 1f, val fromBottom: Boolean = false,
    val hidden: Boolean = false, val grey: Boolean = false, val dx: Float = 0f, val dy: Float = 0f, val outline: Boolean = false,
    val roll: Float = 0f,
    /** What [degrees] turns around; null = the part's centre. */
    val pivot: Offset? = null,
)

/**
 * A vehicle ready to draw: every shape turned once into a Path, plus what's needed to find
 * which part a finger touched. Built lazily per vehicle and kept for the whole run.
 */
class VehicleArt(
    shapes: List<Shape>, photo: File? = null,
    /** A very detailed drawing, with its own gradients: drawn as it is, whatever the setting says. */
    private val fine: Boolean = false,
) {

    /** A vehicle made from a photo is just this picture, with no parts. */
    private val picture: ImageBitmap? by lazy { photo?.let { BitmapFactory.decodeFile(it.path)?.asImageBitmap() } }

    private class Item(
        val path: Path,
        val fill: Color?,           // null = not filled
        val tappableFill: Boolean,  // filled area counts for taps (painted or "hit")
        val stroke: Color?,
        val sw: Float,
        val part: String?,
        val text: Shape?,           // text shapes are drawn with the platform canvas
        val rot: List<FloatArray>,
        val round: Boolean,         // circle or ellipse (wheels, lights)
        gradient: String?,
    ) {
        val gradient: Brush? = gradient?.let { Gradient(it, path) }
        val box: Rect by lazy { path.getBounds() }
        /** Realistic mode: shaded fill, and the glossy reflection drawn on top (cached). */
        var shade: Brush? = null
        var gloss: Brush? = null
        val glass: Boolean by lazy { fill != null && isGlass(fill) }
        val streak: Path by lazy {
            val b = box
            Path().apply {
                moveTo(b.left + b.width * 0.18f, b.bottom); lineTo(b.left + b.width * 0.42f, b.bottom)
                lineTo(b.left + b.width * 0.78f, b.top); lineTo(b.left + b.width * 0.54f, b.top); close()
            }
        }
    }

    private val items: List<Item> = shapes.map { s ->
        val path = when (s.kind) {
            "r" -> Path().apply { addRoundRect(RoundRect(s.x, s.y, s.x + s.w, s.y + s.h, CornerRadius(s.rx, s.rx))) }
            "c" -> Path().apply { addOval(Rect(s.cx - s.r, s.cy - s.r, s.cx + s.r, s.cy + s.r)) }
            "e" -> Path().apply { addOval(Rect(s.cx - s.rx, s.cy - s.ry, s.cx + s.rx, s.cy + s.ry)) }
            "p" -> PathParser().parsePathString(s.d ?: "").toPath()
            else -> Path() // text: an approximate box is added below for taps
        }
        if (s.kind == "t") {
            val width = (s.text?.length ?: 0) * s.size * 0.62f
            val left = when (s.anchor) { "middle" -> s.x - width / 2; "end" -> s.x - width; else -> s.x }
            path.addRect(Rect(left, s.y - s.size, left + width, s.y + s.size * 0.25f))
        }
        // apply rotations innermost first, so the outer group's rotation ends up on top
        for (r in s.rot.asReversed()) {
            path.asAndroidPath().transform(android.graphics.Matrix().apply { setRotate(r[0], r[1], r[2]) })
        }
        Item(
            path = path,
            fill = if (s.kind == "t") null else color(s.fill),
            tappableFill = s.kind == "t" || (s.fill != null && s.fill != "none"),
            stroke = if (s.kind == "t") null else color(s.stroke),
            sw = s.sw,
            part = s.part,
            text = if (s.kind == "t") s else null,
            rot = s.rot,
            round = s.kind == "c" || s.kind == "e",
            gradient = s.gradient,
        )
    }

    /** Box around every shape, in the same order as the data. */
    val boxes: List<Rect> get() = items.map { it.box }

    /** Box around each tappable part (picture coordinates); its centre is the pivot for animations. */
    val partBounds: Map<String, Rect> = items.filter { it.part != null }.groupBy { it.part!! }.mapValues { (_, list) ->
        list.map { it.path.getBounds() }.reduce(::union)
    }

    /** Box around the whole drawing. */
    val bounds: Rect = if (items.isEmpty()) Rect(10f, 20f, 390f, 285f) else items.filter { it.text == null }.map { it.path.getBounds() }.reduce(::union)

    /** Every separate shape of a part, e.g. each wheel on its own. */
    fun shapeBounds(part: String): List<Rect> = items.filter { it.part == part && it.text == null }.map { it.path.getBounds() }

    /** The separate pieces of a part (each wheel, each window): its big shapes that aren't inside another one. */
    fun pieces(part: String): List<Rect> {
        val total = partBounds[part] ?: return emptyList()
        val kept = mutableListOf<Rect>()
        for (r in shapeBounds(part).sortedByDescending { it.width * it.height }) {
            if (r.width * r.height < total.width * total.height * 0.02f) break
            if (kept.none { it.contains(r.center) }) kept += r
        }
        return kept
    }

    private val hubs = mutableMapOf<String, List<Offset>>()

    /** The centre of the wheel this shape belongs to. */
    private fun hubOf(item: Item): Offset {
        val c = item.box.center
        return hubs.getOrPut(item.part!!) { pieces(item.part).map { it.center } }.minByOrNull { (it - c).getDistanceSquared() } ?: c
    }

    /** The shapes of a part; with [one], only its biggest piece and what's drawn on it (one wheel, one window). */
    private fun pieceItems(part: String, one: Boolean): List<Item> {
        val list = items.filter { it.part == part }
        if (!one) return list
        val big = list.filter { it.text == null }.maxByOrNull { val b = it.path.getBounds(); b.width * b.height } ?: return list
        val area = big.path.getBounds().inflate(5f)
        return list.filter { area.contains(it.path.getBounds().center) }
    }

    fun pieceBounds(part: String, one: Boolean): Rect =
        pieceItems(part, one).filter { it.text == null }.map { it.path.getBounds() }.reduce(::union)

    /** Draw just one part (picture coordinates), e.g. a spare part on a card. */
    fun drawPiece(scope: DrawScope, part: String, one: Boolean, grey: Boolean = false) = with(scope) {
        for (item in pieceItems(part, one)) drawItem(item, grey, outline = false)
    }

    private fun union(a: Rect, c: Rect) = Rect(min(a.left, c.left), min(a.top, c.top), maxOf(a.right, c.right), maxOf(a.bottom, c.bottom))

    // ---------- hit testing ----------
    private val regions: List<Pair<String, Region>> by lazy {
        items.filter { it.part != null }.map { item ->
            val src = android.graphics.Path(item.path.asAndroidPath())
            val area = android.graphics.Path()
            if (item.tappableFill) area.addPath(src)
            if (item.stroke != null || !item.tappableFill) {
                // thin lines are hard to hit with a small finger: make them at least 14 units wide
                val p = Paint().apply {
                    style = Paint.Style.STROKE; strokeWidth = if (fine) item.sw else maxOf(item.sw, 14f)
                    strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND
                }
                val outline = android.graphics.Path()
                p.getFillPath(src, outline)
                area.addPath(outline)
            }
            val b = RectF(); area.computeBounds(b, true)
            val clip = Region(b.left.toInt() - 2, b.top.toInt() - 2, b.right.toInt() + 2, b.bottom.toInt() + 2)
            item.part!! to Region().apply { setPath(area, clip) }
        }
    }

    /** The part under a point (in picture coordinates), topmost first; null if none. */
    fun partAt(x: Float, y: Float): String? =
        regions.lastOrNull { it.second.contains(x.toInt(), y.toInt()) }?.first

    private val fillRegions = mutableMapOf<Int, Region>()

    /** The number of the topmost shape filled at a point (picture coordinates), among those [wanted]. */
    fun shapeAt(x: Float, y: Float, wanted: (Int) -> Boolean): Int? = items.indices.reversed().firstOrNull { i ->
        wanted(i) && items[i].box.contains(Offset(x, y)) && fillRegions.getOrPut(i) {
            val b = items[i].box
            Region().apply { setPath(items[i].path.asAndroidPath(), Region(b.left.toInt() - 2, b.top.toInt() - 2, b.right.toInt() + 2, b.bottom.toInt() + 2)) }
        }.contains(x.toInt(), y.toInt())
    }

    // ---------- drawing ----------

    /**
     * Draw the vehicle in picture coordinates (0..400 x 0..300); the caller sets up scaling.
     * [glow]: parts to surround with a coloured halo. [fx]: per-part pulse/wobble. [flat]: never realistic.
     */
    fun drawRaw(
        scope: DrawScope,
        glow: Set<String> = emptySet(),
        glowColor: Color = Color(0xFFFFD400),
        fx: (String) -> PartFx? = { null },
        flat: Boolean = false,
    ) = with(scope) {
        val real = realistic && !flat
        if (real && picture == null && !fine) drawShadow()
        picture?.let { drawImage(it, dstSize = IntSize(VIEW_W.toInt(), VIEW_H.toInt()), filterQuality = FilterQuality.Medium) }
        if (glow.isNotEmpty()) {
            for (item in items) {
                if (item.part !in glow) continue
                val f = item.part?.let(fx)
                if (f?.hidden == true || f?.outline == true) continue
                withPartFx(item, f) {
                    drawPath(item.path, glowColor.copy(alpha = 0.55f), style = Stroke(item.sw + 22f, join = StrokeJoin.Round, cap = StrokeCap.Round))
                    drawPath(item.path, Color.White.copy(alpha = 0.9f), style = Stroke(item.sw + 9f, join = StrokeJoin.Round, cap = StrokeCap.Round))
                }
            }
        }
        for (item in items) {
            val f = item.part?.let(fx)
            if (f?.hidden == true) continue
            withPartFx(item, f) { drawItem(item, grey = f?.grey == true, outline = f?.outline == true, real = real) }
        }
    }

    private fun DrawScope.drawItem(item: Item, grey: Boolean, outline: Boolean, real: Boolean = realistic) {
        if (outline) {
            if (item.text == null) drawPath(item.path, OUTLINE, style = Stroke(3f, pathEffect = DASH))
            return
        }
        if (item.text != null) { drawText(item.text); return }
        val filter = if (grey) BROKEN else null
        if (item.gradient != null) { drawPath(item.path, item.gradient, colorFilter = filter); return }
        // scenery (sky, snow, ground) is not part of the vehicle: it stays flat
        if (real && !fine && !(item.part == null && item.box.width > bounds.width * 0.8f)) { drawReal(item, filter); return }
        item.fill?.let { drawPath(item.path, it, colorFilter = filter) }
        item.stroke?.let { if (item.sw > 0) drawPath(item.path, it, style = Stroke(item.sw, join = StrokeJoin.Round, cap = StrokeCap.Round), colorFilter = filter) }
    }

    // ---------- realistic mode ----------

    /** Soft shadow on the ground under the vehicle. */
    private fun DrawScope.drawShadow() {
        val w = bounds.width * 0.56f
        val c = Offset(bounds.center.x, bounds.bottom - 2f)
        withTransform({ scale(1f, 0.11f, c) }) {
            drawCircle(Brush.radialGradient(listOf(Color.Black.copy(alpha = 0.38f), Color.Black.copy(alpha = 0.18f), Color.Transparent), c, w), w, c)
        }
    }

    /** Volume instead of flat colour: shading, shine, glass reflections and finer outlines. */
    private fun DrawScope.drawReal(item: Item, filter: ColorFilter?) {
        val fill = item.fill
        val b = item.box
        if (fill != null) {
            val shade = item.shade ?: shadeFor(item, fill).also { item.shade = it }
            drawPath(item.path, shade, colorFilter = filter)
            if (b.width > 10f && b.height > 6f) {
                clipPath(item.path) {
                    if (item.glass) {
                        drawPath(item.streak, Color.White.copy(alpha = 0.45f))
                    } else if (!item.round) {
                        val gloss = item.gloss ?: Brush.verticalGradient(
                            listOf(Color.White.copy(alpha = 0.42f), Color.White.copy(alpha = 0.08f), Color.Transparent),
                            startY = b.top, endY = b.top + b.height * 0.5f,
                        ).also { item.gloss = it }
                        drawRect(gloss, Offset(b.left + 2f, b.top + 1.5f), Size(b.width - 4f, b.height * 0.5f))
                    }
                }
            }
        }
        val stroke = item.stroke ?: return
        if (item.sw <= 0f) return
        // a filled shape keeps a thin, soft edge; lines drawn on their own stay as they are
        val (color, width) = if (fill != null) lerp(stroke, fill, 0.35f).copy(alpha = 0.8f) to maxOf(item.sw * 0.55f, 1.2f) else stroke to item.sw
        drawPath(item.path, color, style = Stroke(width, join = StrokeJoin.Round, cap = StrokeCap.Round), colorFilter = filter)
    }

    private fun shadeFor(item: Item, c: Color): Brush {
        val b = item.box
        return when {
            item.glass -> Brush.linearGradient(
                listOf(lerp(c, Color.White, 0.55f), c, lerp(c, Color(0xFF1B3A5C), 0.45f)),
                start = b.topLeft, end = b.bottomRight,
            )
            item.round && c.luminance() < 0.12f -> Brush.radialGradient( // tyre: rubber with a lighter sidewall
                0f to lerp(c, Color.White, 0.10f), 0.62f to c, 0.85f to lerp(c, Color.White, 0.16f), 1f to lerp(c, Color.Black, 0.5f),
                center = b.center, radius = maxOf(b.width, b.height) / 2,
            )
            item.round -> Brush.radialGradient( // hubcap, light, button: a shiny dome lit from the top left
                listOf(lerp(c, Color.White, 0.65f), c, lerp(c, Color.Black, 0.35f)),
                center = Offset(b.left + b.width * 0.36f, b.top + b.height * 0.32f), radius = maxOf(b.width, b.height) * 0.75f,
            )
            else -> Brush.verticalGradient(
                0f to lerp(c, Color.White, 0.22f), 0.45f to c, 1f to lerp(c, Color.Black, 0.32f),
                startY = b.top, endY = b.bottom,
            )
        }
    }

    private inline fun DrawScope.withPartFx(item: Item, f: PartFx?, block: DrawScope.() -> Unit) {
        if (f == null || (f.scale == 1f && f.degrees == 0f && f.scaleY == 1f && f.dx == 0f && f.dy == 0f && f.roll == 0f)) { block(); return }
        val b = partBounds[item.part] ?: return block()
        val c = if (f.fromBottom) Offset(b.center.x, b.bottom) else b.center
        withTransform({ translate(f.dx, f.dy); scale(f.scale, f.scale * f.scaleY, c); rotate(f.degrees, f.pivot ?: c); if (f.roll != 0f) rotate(f.roll, hubOf(item)) }) { block() }
    }

    private fun DrawScope.drawText(s: Shape) = drawIntoCanvas { canvas ->
        val nc = canvas.nativeCanvas
        nc.save()
        for (r in s.rot) nc.rotate(r[0], r[1], r[2])
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = s.size
            typeface = Typeface.DEFAULT_BOLD
            color = (color(s.fill) ?: Color(0xFF2B2B2B)).toArgb()
            textAlign = when (s.anchor) { "middle" -> Paint.Align.CENTER; "end" -> Paint.Align.RIGHT; else -> Paint.Align.LEFT }
        }
        nc.drawText(s.text ?: "", s.x, s.y, paint)
        nc.restore()
    }

    companion object {
        /** Settings: draw the vehicles with volume and shine instead of flat colours. */
        var realistic by mutableStateOf(false)

        /** Light blue-ish colours are windows. */
        private fun isGlass(c: Color) = c.blue > 0.6f && c.blue > c.red + 0.12f && c.luminance() > 0.35f

        private fun color(c: String?): Color? = when {
            c == null || c == "none" || c == "hit" -> null
            c.length == 9 -> Color(android.graphics.Color.parseColor("#" + c.substring(7) + c.substring(1, 7))) // #rrggbbaa
            else -> Color(android.graphics.Color.parseColor(c))
        }

        val GREY: ColorFilter = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) })
        /** A broken part: grey and a little darker. */
        private val BROKEN: ColorFilter = ColorFilter.colorMatrix(ColorMatrix().apply {
            setToSaturation(0f)
            timesAssign(ColorMatrix().apply { setToScale(0.85f, 0.85f, 0.85f, 1f) })
        })
        private val OUTLINE = Color(0xFF5D6B78)
        private val DASH = PathEffect.dashPathEffect(floatArrayOf(7f, 6f))
    }
}

/**
 * A gradient written as in js/fine.js: "l:x1,y1,x2,y2;0 #rrggbb;1 #rrggbbaa" or "r:cx,cy,r;…",
 * with positions from 0 to 1 inside the box of [path], like SVG does.
 */
private class Gradient(spec: String, path: Path) : ShaderBrush() {
    private val shader by lazy {
        val list = spec.split(';')
        val n = list[0].substring(2).split(',').map { it.toFloat() }
        val stops = list.drop(1).map { it.split(' ') }
        val at = FloatArray(stops.size) { stops[it][0].toFloat() }
        val colors = IntArray(stops.size) {
            val c = stops[it][1]
            android.graphics.Color.parseColor(if (c.length == 9) "#" + c.substring(7) + c.substring(1, 7) else c)
        }
        // the exact box: getBounds() also counts the control points of the curves
        val points = path.asAndroidPath().approximate(0.25f)
        val xs = points.indices.filter { it % 3 == 1 }.map { points[it] }
        val ys = points.indices.filter { it % 3 == 2 }.map { points[it] }
        val clamp = android.graphics.Shader.TileMode.CLAMP
        (if (list[0][0] == 'l') android.graphics.LinearGradient(n[0], n[1], n[2], n[3], colors, at, clamp)
        else android.graphics.RadialGradient(n[0], n[1], n[2], colors, at, clamp)).apply {
            setLocalMatrix(android.graphics.Matrix().apply {
                setScale(maxOf(xs.max() - xs.min(), 0.1f), maxOf(ys.max() - ys.min(), 0.1f))
                postTranslate(xs.min(), ys.min())
            })
        }
    }
    override fun createShader(size: Size): Shader = shader
}

/** How the 400x300 picture fits (centred, keeping its shape) into a box of [size]. */
class Fit(size: Size) {
    val scale = min(size.width / VIEW_W, size.height / VIEW_H)
    val dx = (size.width - VIEW_W * scale) / 2
    val dy = (size.height - VIEW_H * scale) / 2
    fun toPicture(p: Offset) = Offset((p.x - dx) / scale, (p.y - dy) / scale)
}

/** Draw [art] fitted into the whole DrawScope. */
fun DrawScope.drawVehicle(
    art: VehicleArt,
    glow: Set<String> = emptySet(),
    glowColor: Color = Color(0xFFFFD400),
    fx: (String) -> PartFx? = { null },
) {
    val fit = Fit(size)
    withTransform({ translate(fit.dx, fit.dy); scale(fit.scale, fit.scale, Offset.Zero) }) {
        art.drawRaw(this, glow, glowColor, fx)
    }
}
