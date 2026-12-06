package io.github.asalfo.vroom.draw

import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Region
import android.graphics.Typeface
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.graphics.toArgb
import io.github.asalfo.vroom.data.Shape
import kotlin.math.min

/** Size of the picture every vehicle is drawn in (same as the website's SVG viewBox). */
const val VIEW_W = 400f
const val VIEW_H = 300f

/**
 * Per-part animation: grow (pulse), tilt (wobble) or squash ([scaleY], e.g. a flat tyre).
 * Scaling happens around the part's centre, or around its bottom edge with [fromBottom].
 * Also: [hidden], drawn [grey] (broken), moved by [dx]/[dy], or only a dashed [outline] (an empty spot).
 */
data class PartFx(
    val scale: Float = 1f, val degrees: Float = 0f, val scaleY: Float = 1f, val fromBottom: Boolean = false,
    val hidden: Boolean = false, val grey: Boolean = false, val dx: Float = 0f, val dy: Float = 0f, val outline: Boolean = false,
)

/**
 * A vehicle ready to draw: every shape turned once into a Path, plus what's needed to find
 * which part a finger touched. Built lazily per vehicle and kept for the whole run.
 */
class VehicleArt(shapes: List<Shape>) {

    private class Item(
        val path: Path,
        val fill: Color?,           // null = not filled
        val tappableFill: Boolean,  // filled area counts for taps (painted or "hit")
        val stroke: Color?,
        val sw: Float,
        val part: String?,
        val text: Shape?,           // text shapes are drawn with the platform canvas
        val rot: List<FloatArray>,
    )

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
        )
    }

    /** Box around each tappable part (picture coordinates); its centre is the pivot for animations. */
    val partBounds: Map<String, Rect> = items.filter { it.part != null }.groupBy { it.part!! }.mapValues { (_, list) ->
        list.map { it.path.getBounds() }.reduce(::union)
    }

    /** Box around the whole drawing. */
    val bounds: Rect = items.filter { it.text == null }.map { it.path.getBounds() }.reduce(::union)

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
                    style = Paint.Style.STROKE; strokeWidth = maxOf(item.sw, 14f)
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

    // ---------- drawing ----------

    /**
     * Draw the vehicle in picture coordinates (0..400 x 0..300); the caller sets up scaling.
     * [glow]: parts to surround with a coloured halo. [fx]: per-part pulse/wobble.
     */
    fun drawRaw(
        scope: DrawScope,
        glow: Set<String> = emptySet(),
        glowColor: Color = Color(0xFFFFD400),
        fx: (String) -> PartFx? = { null },
    ) = with(scope) {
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
            withPartFx(item, f) { drawItem(item, grey = f?.grey == true, outline = f?.outline == true) }
        }
    }

    private fun DrawScope.drawItem(item: Item, grey: Boolean, outline: Boolean) {
        if (outline) {
            if (item.text == null) drawPath(item.path, OUTLINE, style = Stroke(3f, pathEffect = DASH))
            return
        }
        if (item.text != null) { drawText(item.text); return }
        val filter = if (grey) BROKEN else null
        item.fill?.let { drawPath(item.path, it, colorFilter = filter) }
        item.stroke?.let { if (item.sw > 0) drawPath(item.path, it, style = Stroke(item.sw, join = StrokeJoin.Round, cap = StrokeCap.Round), colorFilter = filter) }
    }

    private inline fun DrawScope.withPartFx(item: Item, f: PartFx?, block: DrawScope.() -> Unit) {
        if (f == null || (f.scale == 1f && f.degrees == 0f && f.scaleY == 1f && f.dx == 0f && f.dy == 0f)) { block(); return }
        val b = partBounds[item.part] ?: return block()
        val c = if (f.fromBottom) Offset(b.center.x, b.bottom) else b.center
        withTransform({ translate(f.dx, f.dy); scale(f.scale, f.scale * f.scaleY, c); rotate(f.degrees, c) }) { block() }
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
        private fun color(c: String?): Color? = when {
            c == null || c == "none" || c == "hit" -> null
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
