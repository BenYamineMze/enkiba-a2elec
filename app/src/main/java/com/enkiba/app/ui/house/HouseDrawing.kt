package com.enkiba.app.ui.house

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

// Maison en coupe, la nuit : le même dessin que le site (web/src/HouseDrawing.tsx), dans un repère de
// 760 × 540. La pièce du projet choisi s'allume ; certains objets n'apparaissent qu'avec leur projet.

private const val WIDTH = 760f
private const val HEIGHT = 540f
private val NIGHT = Color(0xFF0F4630)
private val UNLIT_LINE = Color(0xFF1B5C41)
private val GREEN = Color(0xFF0E7A4F)
private val PALE = Color(0xFFEAF4EF)

private fun rgb(c: Int) = Color(0xFF000000L or c.toLong())

/** Dessine une pièce ; [lit] va de 0 (pénombre) à 1 (allumée). */
private class Pen(private val scope: DrawScope, private val lit: Float) {
    private fun tone(c: Int) = rgb(c).let { lerp(lerp(NIGHT, it, .15f), it, lit) }

    fun box(x: Int, y: Int, w: Int, h: Int, c: Int, r: Float) =
        scope.drawRoundRect(tone(c), Offset(x.toFloat(), y.toFloat()), Size(w.toFloat(), h.toFloat()), CornerRadius(r))

    fun dot(x: Float, y: Float, c: Int, r: Float) = scope.drawCircle(tone(c), r, Offset(x, y))
    fun shape(d: String, c: Int) = scope.drawPath(svgPath(d), tone(c))
    fun ray(d: String) = scope.drawPath(svgPath(d), Color(0xFFFFE48A), alpha = .55f * lit)
    fun wire(d: String) = line(d, 3f, GREEN, floatArrayOf(5f, 5f))
    fun cord(d: String) = line(d, 3f, Color(0xFF5E6E68))
    fun duct(d: String) = line(d, 9f, Color(0xFF6D7279), floatArrayOf(4f, 2f))
    fun lampCord() = scope.drawLine(Color(0xFF07251A), Offset(187f, 336f), Offset(187f, 372f), 4f)
    fun bulb() = scope.drawOval(lerp(Color(0xFF2C6A4E), Color(0xFFFFFBE6), lit), Offset(162f, 399f), Size(50f, 10f))

    private fun line(d: String, width: Float, color: Color, dashes: FloatArray? = null) = scope.drawPath(
        svgPath(d), lerp(UNLIT_LINE, color, lit),
        style = Stroke(width, pathEffect = if (dashes != null && lit > .5f) PathEffect.dashPathEffect(dashes) else null),
    )
}

private class Piece(val id: String, val x: Int, val y: Int, val w: Int, val h: Int, val wall: Int, val floor: Int, val draw: Pen.(project: String, shown: Set<String>) -> Unit) {
    val rect = Rect(x.toFloat(), y.toFloat(), (x + w).toFloat(), (y + h).toFloat())
    val outline = Path().apply { addRoundRect(RoundRect(rect, CornerRadius(8f))) }
}

private val PIECES = listOf(
    Piece("chambre", 74, 186, 300, 140, 0xECE7FB, 0xD9A566, Pen::chambre),
    Piece("bureau", 386, 186, 300, 140, 0xE2EEFB, 0xD9A566, Pen::bureau),
    Piece("salon", 74, 338, 226, 152, 0xFFF1C9, 0xE9C493, Pen::salon),
    Piece("cuisine", 312, 338, 218, 152, 0xDDF5EA, 0xC9D5CF) { _, _ -> cuisine() },
    Piece("entree", 542, 338, 144, 152, 0xFDE9D9, 0xD9A566, Pen::entree),
)

@Suppress("UNUSED_PARAMETER")
private fun Pen.chambre(project: String, shown: Set<String>) {
    box(150, 204, 58, 38, 0xFFFFFF, 4f)
    shape("M154 238l16-18 12 11 8-7 14 14z", 0x34C98B)
    if ("moulure" in shown) {
        box(74, 192, 262, 8, 0xFFFFFF, 2f)
        box(74, 198, 262, 2, 0xB9BCC9, 0f)
        box(226, 192, 8, 40, 0xFFFFFF, 1f)
        box(232, 200, 2, 32, 0xB9BCC9, 0f)
        box(218, 230, 24, 24, 0xFFFFFF, 5f)
        dot(226f, 242f, 0x17241F, 2.4f)
        dot(234f, 242f, 0x17241F, 2.4f)
    }
    box(98, 238, 12, 76, 0xD9A566, 4f)
    box(106, 276, 142, 26, 0xFFFFFF, 8f)
    box(114, 262, 42, 20, 0xFDE9D9, 8f)
    box(166, 270, 84, 32, 0xF0904A, 9f)
    box(110, 302, 6, 12, 0xD9A566, 1f)
    box(238, 302, 6, 12, 0xD9A566, 1f)
    box(262, 282, 42, 32, 0xD9A566, 4f)
    box(278, 294, 10, 4, 0x17241F, 2f)
    box(280, 262, 6, 20, 0x17241F, 2f)
    shape("M270 262l6-22h14l6 22z", 0xFFD25E)
    ray("M270 262h26l22 54h-70z")
    box(322, 272, 22, 22, 0xFFFFFF, 6f)
    dot(329f, 283f, 0x17241F, 2.4f)
    dot(337f, 283f, 0x17241F, 2.4f)
}

private fun Pen.bureau(project: String, shown: Set<String>) {
    box(624, 206, 48, 108, 0xD9A566, 4f)
    box(630, 212, 7, 26, 0x1F4E86, 1f)
    box(639, 216, 7, 22, 0xF0904A, 1f)
    box(648, 212, 7, 26, 0x34C98B, 1f)
    box(657, 216, 7, 22, 0x4A3393, 1f)
    box(630, 246, 7, 26, 0x1F4E86, 1f)
    box(639, 250, 7, 22, 0xF0904A, 1f)
    box(648, 246, 7, 26, 0x34C98B, 1f)
    box(657, 250, 7, 22, 0x4A3393, 1f)
    box(628, 240, 40, 4, 0xFFFFFF, 1f)
    box(628, 274, 40, 4, 0xFFFFFF, 1f)
    box(632, 284, 32, 22, 0xE2EEFB, 3f)
    box(470, 266, 138, 9, 0xD9A566, 3f)
    box(478, 275, 6, 40, 0xD9A566, 1f)
    box(594, 275, 6, 40, 0xD9A566, 1f)
    box(504, 212, 78, 46, 0x17241F, 6f)
    box(509, 217, 68, 36, 0x7CC4FF, 3f)
    box(539, 258, 8, 8, 0x17241F, 1f)
    shape("M518 243l14-12 11 8 16-15 9 9v11h-50z", 0xFFFFFF)
    shape("M426 262h34a7 7 0 0 1 7 7v24h-34a7 7 0 0 1-7-7z", 0x4A3393)
    box(443, 293, 6, 22, 0x17241F, 1f)
    box(430, 310, 32, 5, 0x17241F, 2f)
    wire("M419 306v6h120v-46")
    if ("rallonge" in shown) {
        cord("M590 306c14 0 12-10 26-10")
        box(540, 299, 50, 13, 0xFFFFFF, 4f)
        for (x in listOf(551f, 565f, 579f)) dot(x, 305.5f, 0x17241F, 2.6f)
    }
    box(408, 284, 22, 22, 0xFFFFFF, 6f)
    box(414, 291, 10, 8, 0x17241F, 1.5f)
}

private fun Pen.salon(project: String, shown: Set<String>) {
    box(98, 366, 46, 34, 0xFFFFFF, 4f)
    dot(121f, 383f, 0xF0904A, 9f)
    box(262, 392, 14, 18, 0xFFFFFF, 4f)
    box(266, 396, 6, 10, 0xF0904A, 2f)
    if ("lumiere" in shown) for (x in listOf(106, 146, 230, 272)) {
        if (project == "lumiere") ray("M${x - 8} 344h16l22 144h-60z")
        box(x - 11, 338, 22, 6, 0xFFFFFF, 2f)
    }
    if (project != "lumiere") ray("M160 404h54l44 84H116z")
    lampCord()
    box(180, 368, 14, 10, 0xD9A566, 3f)
    shape("M160 404c0-16 9-27 20-27h14c11 0 20 11 20 27z", 0x34C98B)
    bulb()
    box(100, 424, 160, 34, 0x1F4E86, 14f)
    box(92, 438, 22, 36, 0x2D66AA, 9f)
    box(246, 438, 22, 36, 0x2D66AA, 9f)
    box(108, 446, 144, 24, 0x3F7CC4, 8f)
    box(126, 428, 30, 22, 0xFFD25E, 7f)
    box(104, 472, 6, 8, 0x17241F, 1f)
    box(250, 472, 6, 8, 0x17241F, 1f)
}

private fun Pen.cuisine() {
    box(326, 352, 56, 40, 0xFFFFFF, 4f)
    box(352, 358, 2, 28, 0xC9D5CF, 1f)
    box(460, 352, 56, 40, 0xFFFFFF, 4f)
    box(486, 358, 2, 28, 0xC9D5CF, 1f)
    shape("M396 338h48v22l14 22h-76l14-22z", 0xC9D5CF)
    shape("M402 406h36v12a5 5 0 0 1-5 5h-26a5 5 0 0 1-5-5z", 0xF0904A)
    box(398, 402, 44, 5, 0x17241F, 2f)
    box(416, 397, 8, 5, 0x17241F, 2f)
    box(384, 423, 72, 5, 0x17241F, 2f)
    box(320, 428, 202, 8, 0xD9A566, 3f)
    box(326, 436, 190, 46, 0xFFFFFF, 4f)
    box(386, 442, 68, 34, 0x17241F, 5f)
    box(393, 452, 54, 18, 0xFFD25E, 3f)
    box(394, 445, 54, 3, 0xFFFFFF, 1f)
    box(354, 442, 2, 34, 0xC9D5CF, 1f)
    box(486, 442, 2, 34, 0xC9D5CF, 1f)
    box(334, 406, 10, 18, 0x34C98B, 3f)
    box(348, 410, 10, 14, 0xFFD25E, 3f)
    box(476, 400, 26, 24, 0xE2EEFB, 4f)
}

private fun Pen.entree(project: String, shown: Set<String>) {
    box(632, 384, 44, 100, 0xF0904A, 5f)
    box(638, 392, 32, 34, 0xF8B27F, 3f)
    dot(668f, 438f, 0x17241F, 3f)
    box(560, 372, 56, 70, 0xFFFFFF, 6f)
    box(566, 380, 7, 18, 0x0E7A4F, 1.5f)
    box(568, 386, 3, 6, 0xFFFFFF, 1f)
    box(575, 380, 7, 18, 0xE2EEFB, 1.5f)
    box(577, 386, 3, 6, 0x17241F, 1f)
    box(584, 380, 7, 18, 0xE2EEFB, 1.5f)
    box(586, 386, 3, 6, 0x17241F, 1f)
    box(593, 380, 7, 18, 0xE2EEFB, 1.5f)
    box(595, 386, 3, 6, 0x17241F, 1f)
    box(602, 380, 7, 18, 0xE2EEFB, 1.5f)
    box(604, 386, 3, 6, 0x17241F, 1f)
    box(566, 404, 7, 18, 0x0E7A4F, 1.5f)
    box(568, 410, 3, 6, 0xFFFFFF, 1f)
    box(575, 404, 7, 18, 0xE2EEFB, 1.5f)
    box(577, 410, 3, 6, 0x17241F, 1f)
    box(584, 404, 7, 18, 0xE2EEFB, 1.5f)
    box(586, 410, 3, 6, 0x17241F, 1f)
    box(593, 404, 7, 18, 0xE2EEFB, 1.5f)
    box(595, 410, 3, 6, 0x17241F, 1f)
    box(602, 404, 7, 18, 0xE2EEFB, 1.5f)
    box(604, 410, 3, 6, 0x17241F, 1f)
    box(566, 428, 44, 6, 0xC9D5CF, 2f)
    if ("allumer" in shown) {
        if (project == "allumer") ray("M644 366h20l30 120h-80z")
        shape("M642 366a12 12 0 0 1 24 0z", 0x34C98B)
        box(652, 338, 4, 17, 0x17241F, 0f)
        box(618, 448, 10, 16, 0xFFFFFF, 2f)
        dot(623f, 456f, 0xF0904A, 2.6f)
    }
    box(554, 470, 70, 12, 0xA8744A, 3f)
}

private fun Pen.outside(project: String, shown: Set<String>) {
    dot(26f, 440f, 0x34C98B, 26f)
    dot(734f, 446f, 0x34C98B, 26f)
    if ("dehors" in shown) {
        if (project == "dehors") ray("M704 330h20l34 172h-54z")
        box(698, 306, 14, 6, 0xC9D5CF, 2f)
        shape("M702 330l5-20h14l5 20z", 0xFFD25E)
    }
}

/** Combles : la gaine et les boîtes qu'on ne voit plus une fois le mur refermé. */
private const val ATTIC = "M186 162L372 78q8-3 16 0L574 162z"
private fun Pen.attic() {
    box(180, 60, 400, 110, 0xFDE9D9, 0f)
    for (x in listOf(262, 498)) box(x - 5, 60, 10, 100, 0xD9A566, 0f)
    duct("M196 146H330q14 0 14-14v-4q0-14 14-14h44q14 0 14 14v4q0 14 14 14H566")
    box(362, 98, 36, 32, 0xFFFFFF, 4f)
    box(367, 103, 26, 22, 0xE6E7E9, 2f)
    for (x in listOf(300, 460)) box(x - 11, 135, 22, 22, 0xA9301F, 5f)
    box(180, 156, 400, 8, 0xD9A566, 0f)
}

/** Ciel, toit et murs : ce qui ne s'allume pas. */
private fun DrawScope.shell(attic: Boolean) {
    for ((x, y) in listOf(70f to 60f, 160f to 28f, 560f to 46f, 726f to 120f, 28f to 136f, 640f to 22f)) {
        drawCircle(Color.White, 1.8f, Offset(x, y), alpha = .55f)
    }
    drawPath(svgPath("M690 40a26 26 0 1 0 22 40 22 22 0 1 1-22-40z"), Color(0xFFFFF4D6))
    drawOval(Color(0xFF124D34), Offset(8f, 486f), Size(744f, 40f))
    for ((x, y) in listOf(26f to 440f, 734f to 446f)) drawLine(Color(0xFF07301F), Offset(x, y), Offset(x, 504f), 5f)
    drawRect(Color(0xFFD9743A), Offset(556f, 60f), Size(40f, 72f))
    val roof = svgPath("M42 170L380 40l338 130z")
    drawPath(roof, Color(0xFFF0904A))
    drawPath(roof, Color(0xFFF0904A), style = Stroke(16f, join = StrokeJoin.Round))
    if (!attic) {
        drawCircle(PALE, 25f, Offset(380f, 116f))
        drawCircle(NIGHT, 18f, Offset(380f, 116f))
        drawLine(PALE, Offset(380f, 98f), Offset(380f, 134f), 4f)
        drawLine(PALE, Offset(362f, 116f), Offset(398f, 116f), 4f)
    }
    drawRoundRect(PALE, Offset(60f, 172f), Size(640f, 332f), CornerRadius(14f))
}

/** Pièce touchée, d'après la position dans le repère du dessin. */
private fun pieceAt(p: Offset): String? = PIECES.firstOrNull { it.rect.contains(p) }?.id ?: when {
    p.y in 78f..162f && p.x in 186f..574f -> "combles"
    p.y in 300f..504f && (p.x < 60f || p.x > 700f) -> "dehors"
    else -> null
}

/**
 * Maison et ses points à toucher. Un point choisit son projet ; toucher une pièce passe d'un de ses
 * projets à l'autre.
 */
@Composable
fun HousePlan(list: List<Project>, picked: Project, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val shown = list.mapTo(HashSet()) { it.id }
    val lit = (PIECES.map { it.id } + listOf("combles", "dehors")).associateWith { id ->
        animateFloatAsState(if (picked.place.piece == id) 1f else 0f, tween(500), label = id)
    }
    val current by rememberUpdatedState(Triple(list, picked, onPick))
    Canvas(
        modifier.fillMaxWidth().aspectRatio(WIDTH / HEIGHT)
            .semantics { contentDescription = "Aperçu de la maison : ${picked.title}" }
            .pointerInput(Unit) {
                detectTapGestures { tap ->
                    val (projects, now, pick) = current
                    val k = size.width / WIDTH
                    val near = projects.minByOrNull { (tap - it.point(k)).getDistance() }?.takeIf { (tap - it.point(k)).getDistance() <= 22.dp.toPx() }
                    if (near != null) return@detectTapGestures pick(near.id)
                    val here = projects.filter { it.place.piece == pieceAt(tap / k) }
                    if (here.isNotEmpty()) pick(here[(here.indexOfFirst { it.id == now.id } + 1) % here.size].id)
                }
            },
    ) {
        val k = size.width / WIDTH
        scale(k, pivot = Offset.Zero) {
            shell(attic = "gaine" in shown)
            Pen(this, lit.getValue("dehors").value).outside(picked.id, shown)
            if ("gaine" in shown) clipPath(svgPath(ATTIC)) { Pen(this, lit.getValue("combles").value).attic() }
            for (p in PIECES) clipPath(p.outline) {
                val pen = Pen(this, lit.getValue(p.id).value)
                pen.box(p.x, p.y, p.w, p.h, p.wall, 0f)
                p.draw(pen, picked.id, shown)
                pen.box(p.x, p.y + p.h - 12, p.w, 12, p.floor, 0f)
            }
        }
        // Le point choisi en dernier : il reste au-dessus de ses voisins
        for (p in list.sortedBy { it.id == picked.id }) spot(p, p.point(k), p.id == picked.id)
    }
}

private fun Project.point(k: Float) = Offset(place.x * k, place.y * k)

private fun DrawScope.spot(p: Project, at: Offset, on: Boolean) {
    val radius = (if (on) 16.dp else if (p.own) 13.dp else 10.dp).toPx()
    if (on) {
        drawCircle(Color.White, radius + 2.dp.toPx(), at, style = Stroke(2.dp.toPx()))
        if (p.own) drawCircle(Color.White, radius, at)
        drawCircle(Color(0xFFF0904A), radius - 1.5.dp.toPx(), at, style = Stroke(3.dp.toPx()))
    } else {
        drawCircle(Color.White, radius, at)
        if (!p.own) drawCircle(GREEN, 5.dp.toPx(), at)
    }
    if (p.own) {
        val side = 15.dp.toPx()
        houseIcon(p.icon, at - Offset(side / 2, side / 2), side, GREEN)
    }
}
