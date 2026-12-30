package com.enkiba.app.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing

/** Une destination de la barre : icône au trait, pleine quand l'onglet est sélectionné. */
data class NavDestination(val label: String, val icon: ImageVector, val selectedIcon: ImageVector)

/**
 * Barre de navigation flottante. L'onglet actif a son icône pleine dans une pastille ;
 * le bouton « Vendre », surélevé, reste au centre même avec un nombre impair d'onglets.
 */
@Composable
fun FloatingBottomBar(
    destinations: List<NavDestination>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    centerActionLabel: String,
    centerActionDescription: String,
    centerActionIcon: ImageVector,
    onCenterAction: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val shape = MaterialTheme.shapes.extraLarge
    val half = (destinations.size + 1) / 2
    Box(modifier = modifier.fillMaxWidth().padding(horizontal = Spacing.lg).height(BAR_HEIGHT + RAISE)) {
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .height(BAR_HEIGHT)
                .softShadow(shape, 14.dp)
                .clip(shape)
                .background(MaterialTheme.colorScheme.surface)
                .padding(horizontal = 6.dp)
                .selectableGroup(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            destinations.forEachIndexed { index, d ->
                if (index == half) Spacer(Modifier.width(CENTER_WIDTH))
                // Chaque côté occupe la même largeur, quel que soit son nombre d'onglets
                val side = if (index < half) half else destinations.size - half
                NavItem(d, selected = index == selectedIndex, onClick = { onSelect(index) }, modifier = Modifier.weight(1f / side))
            }
        }
        CenterAction(
            centerActionLabel, centerActionDescription, centerActionIcon, onCenterAction,
            Modifier.align(Alignment.BottomCenter),
        )
    }
}

private val BAR_HEIGHT = 72.dp
private val RAISE = 16.dp
private val CENTER_WIDTH = 72.dp

@Composable
private fun CenterAction(label: String, description: String, icon: ImageVector, onClick: () -> Unit, modifier: Modifier) {
    val shape = MaterialTheme.shapes.medium
    Column(
        modifier = modifier
            .width(CENTER_WIDTH)
            .height(BAR_HEIGHT + RAISE)
            .clickable(interactionSource = null, indication = null, role = Role.Button, onClick = onClick)
            .clearAndSetSemantics {
                contentDescription = description
                role = Role.Button
                onClick(label = null) { onClick(); true }
            },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(
            modifier = Modifier
                .size(56.dp)
                .softShadow(shape, 10.dp)
                .clip(shape)
                .background(MaterialTheme.colorScheme.primary),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(27.dp))
        }
        NavLabel(label, bold = true, color = MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
private fun NavItem(destination: NavDestination, selected: Boolean, onClick: () -> Unit, modifier: Modifier) {
    val color by animateColorAsState(
        if (selected) EnkibaTheme.colors.link else MaterialTheme.colorScheme.onSurfaceVariant, label = "onglet",
    )
    Column(
        modifier = modifier
            .clip(MaterialTheme.shapes.medium)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick)
            .padding(vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        Box(
            modifier = Modifier
                .size(width = 48.dp, height = 30.dp)
                .clip(CircleShape)
                .background(if (selected) MaterialTheme.colorScheme.primaryContainer else Color.Transparent),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                if (selected) destination.selectedIcon else destination.icon,
                contentDescription = null, tint = color, modifier = Modifier.size(22.dp),
            )
        }
        NavLabel(destination.label, bold = selected, color = color)
    }
}

@Composable
private fun NavLabel(text: String, bold: Boolean, color: Color) = Text(
    text,
    style = MaterialTheme.typography.labelSmall.copy(
        fontWeight = if (bold) FontWeight.Bold else FontWeight.SemiBold,
        letterSpacing = MaterialTheme.typography.bodySmall.letterSpacing,
    ),
    color = color,
    maxLines = 1,
    overflow = TextOverflow.Ellipsis,
)

/** En-tête d'écran : retour facultatif, titre, sous-titre, actions à droite. */
@Composable
fun ScreenHeader(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    onBack: (() -> Unit)? = null,
    actions: @Composable () -> Unit = {},
) {
    Row(
        modifier = modifier.fillMaxWidth().padding(horizontal = Spacing.screen, vertical = Spacing.md),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Spacing.md),
    ) {
        if (onBack != null) {
            SquareIconButton(
                icon = Icons.AutoMirrored.Rounded.ArrowBack,
                contentDescription = "Retour",
                onClick = onBack,
            )
        }
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            if (subtitle != null && onBack == null) {
                Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text(title, style = if (onBack == null) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.titleLarge)
            if (subtitle != null && onBack != null) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        actions()
    }
}
