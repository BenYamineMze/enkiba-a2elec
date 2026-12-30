package com.enkiba.app.ui.components

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** Icônes propres à l'app, quand celles de Material ne sont pas assez parlantes. */
object EnkibaIcons {

    private const val TOP = "M12 2 L20.6 6.8 L12 11.6 L3.4 6.8 Z"
    private const val LEFT = "M2.8 8.5 L11.1 13.2 V22 L2.8 17.3 Z"
    private const val RIGHT = "M21.2 8.5 L12.9 13.2 V22 L21.2 17.3 Z"

    /** Carton en volume : les produits. */
    val Box: ImageVector by lazy { filled("Box", TOP, LEFT, RIGHT) }

    /** Le même carton au trait, pour l'onglet non sélectionné. */
    val BoxOutline: ImageVector by lazy {
        icon("BoxOutline") {
            stroke("M12 2.8 L20.2 7.4 V16.6 L12 21.2 L3.8 16.6 V7.4 Z")
            stroke("M3.8 7.4 L12 12 L20.2 7.4 M12 12 V21.2")
        }
    }

    /** Carton avec un point d'exclamation : stock faible. */
    val BoxAlert: ImageVector by lazy {
        icon("BoxAlert") {
            listOf(TOP, LEFT).forEach { fill(it) }
            stroke("M17.2 12.6 V17.4", 2.6f)
            stroke("M17.2 21.2 V21.3", 2.8f)
        }
    }

    private fun filled(name: String, vararg paths: String) = icon(name) { paths.forEach { fill(it) } }

    private fun icon(name: String, content: ImageVector.Builder.() -> Unit): ImageVector =
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply(content).build()

    // Un trait fin de la même couleur arrondit les angles des faces pleines
    private fun ImageVector.Builder.fill(path: String) = addPath(
        addPathNodes(path), fill = SolidColor(Color.Black), stroke = SolidColor(Color.Black),
        strokeLineWidth = 0.8f, strokeLineJoin = StrokeJoin.Round,
    )

    private fun ImageVector.Builder.stroke(path: String, width: Float = 1.9f) = addPath(
        addPathNodes(path), stroke = SolidColor(Color.Black), strokeLineWidth = width,
        strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
    )
}
