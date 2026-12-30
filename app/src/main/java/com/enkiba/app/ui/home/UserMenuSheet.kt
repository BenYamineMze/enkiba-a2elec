package com.enkiba.app.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Contrast
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.LocationCity
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.enkiba.app.ui.components.EnkibaCard
import com.enkiba.app.ui.components.IconBadge
import com.enkiba.app.ui.components.StatusChip
import com.enkiba.app.ui.components.displayFirstName
import com.enkiba.app.ui.components.userInitials
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing
import com.enkiba.app.ui.theme.Tile

/** Une ligne du menu ; `value` rappelle le réglage actuel (« Activé », « Sombre »…). */
private class MenuEntry(val icon: ImageVector, val tile: Tile, val label: String, val value: String? = null, val onClick: () -> Unit)

/** Menu de l'avatar : panneau qui monte du bas, réglages regroupés par sujet. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun UserMenuSheet(state: HomeUiState, themeLabel: String, actions: HomeActions, onTheme: () -> Unit, onDismiss: () -> Unit) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.background,
    ) {
        UserMenuContent(state, themeLabel, actions, onTheme, onDismiss)
    }
}

@Composable
private fun UserMenuContent(state: HomeUiState, themeLabel: String, actions: HomeActions, onTheme: () -> Unit, onDismiss: () -> Unit) {
    val colors = EnkibaTheme.colors
    // Chaque choix referme le menu avant d'agir
    fun then(action: () -> Unit): () -> Unit = { onDismiss(); action() }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = Spacing.screen)
            .navigationBarsPadding()
            .padding(bottom = Spacing.lg),
        verticalArrangement = Arrangement.spacedBy(Spacing.lg),
    ) {
        Identity(state)
        MenuGroup(
            "Mon compte",
            listOf(
                MenuEntry(Icons.Rounded.Person, colors.mint, "Mon profil", onClick = then(actions.onProfile)),
                MenuEntry(Icons.Rounded.Lock, colors.sky, "Code PIN", if (state.pinEnabled) "Activé" else "Désactivé", then(actions.onPinSettings)),
                MenuEntry(Icons.Rounded.Contrast, colors.lavender, "Apparence", themeLabel, then(onTheme)),
            ),
        )
        MenuGroup(
            "Boutique",
            buildList {
                if (state.isAdmin) {
                    add(MenuEntry(Icons.Rounded.Storefront, colors.peach, "Ma boutique", onClick = then(actions.onShop)))
                    add(MenuEntry(Icons.Rounded.Groups, colors.sky, "Équipe", onClick = then(actions.onManageUsers)))
                }
                if (state.shopCount > 1) {
                    add(MenuEntry(Icons.Rounded.SwapHoriz, colors.sand, "Changer de boutique", onClick = then(actions.onSwitchShop)))
                }
                // Super-administrateur : toutes les boutiques de la plateforme
                if (state.isSuperAdmin) {
                    add(MenuEntry(Icons.Rounded.LocationCity, colors.lavender, "Toutes les boutiques", onClick = then(actions.onShops)))
                }
            },
        )
        MenuGroup(
            null,
            buildList {
                actions.onOpenDesignCatalog?.let { open ->
                    add(MenuEntry(Icons.Rounded.Palette, colors.neutral, "Catalogue design (dev)", onClick = then(open)))
                }
                add(MenuEntry(Icons.AutoMirrored.Rounded.Logout, colors.danger, "Se déconnecter", onClick = then(actions.onLogout)))
            },
        )
    }
}

@Composable
private fun Identity(state: HomeUiState) {
    val colors = EnkibaTheme.colors
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.lg)) {
        Box(
            modifier = Modifier.size(60.dp).clip(MaterialTheme.shapes.medium).background(MaterialTheme.colorScheme.primary),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                userInitials(state.firstName, state.lastName, state.email),
                style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onPrimary,
            )
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            val name = "${state.firstName} ${state.lastName}".trim()
                .ifEmpty { displayFirstName(state.firstName, state.email) ?: "Mon compte" }
            Text(name, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (state.email.isNotBlank()) {
                Text(
                    state.email, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
        }
        StatusChip(if (state.isAdmin) "Admin" else "Vendeur", colors.mint)
    }
}

@Composable
private fun MenuGroup(title: String?, entries: List<MenuEntry>) {
    if (entries.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        if (title != null) {
            Text(
                title, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(start = Spacing.xs),
            )
        }
        EnkibaCard(modifier = Modifier.fillMaxWidth(), contentPadding = 0.dp) {
            entries.forEachIndexed { index, entry ->
                if (index > 0) HorizontalDivider(Modifier.padding(start = 68.dp), color = MaterialTheme.colorScheme.outlineVariant)
                MenuRow(entry)
            }
        }
    }
}

@Composable
private fun MenuRow(entry: MenuEntry) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = entry.onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        IconBadge(entry.icon, entry.tile.container, entry.tile.content)
        Text(entry.label, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
        if (entry.value != null) {
            Text(entry.value, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Icon(
            Icons.AutoMirrored.Rounded.KeyboardArrowRight, contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(20.dp),
        )
    }
}

@Preview(showBackground = true)
@Composable
private fun UserMenuPreview() {
    EnkibaTheme {
        UserMenuContent(
            HomeUiState(firstName = "Mze", lastName = "Ben", email = "mze@exemple.km", isAdmin = true, shopCount = 2, isSuperAdmin = true),
            "Système", HomeActions(), onTheme = {}, onDismiss = {},
        )
    }
}
