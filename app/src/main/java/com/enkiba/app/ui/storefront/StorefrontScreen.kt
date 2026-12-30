package com.enkiba.app.ui.storefront

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.enkiba.app.ui.components.EmptyState
import com.enkiba.app.ui.components.EnkibaCard
import com.enkiba.app.ui.components.EnkibaTextField
import com.enkiba.app.ui.components.PrimaryButton
import com.enkiba.app.ui.components.ScreenHeader
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing

/** « Site vitrine » (admin) : mise en ligne et contenu de la page publique de la boutique. */
@Composable
fun StorefrontScreen(
    state: StorefrontUiState,
    onChange: ((StorefrontForm) -> StorefrontForm) -> Unit,
    onSave: () -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit,
) {
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding().imePadding()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            ScreenHeader(title = "Site vitrine", subtitle = "Page publique de la boutique", onBack = onBack)
            when {
                state.loading -> Loader(Modifier.padding(48.dp))
                state.loadError != null -> EmptyState(state.loadError, actionLabel = "Réessayer", onAction = onRetry)
                else -> Settings(state, onChange, onSave)
            }
        }
    }
}

@Composable
private fun Settings(state: StorefrontUiState, onChange: ((StorefrontForm) -> StorefrontForm) -> Unit, onSave: () -> Unit) {
    val f = state.form
    val colors = EnkibaTheme.colors
    val enabled = !state.saving
    Column(Modifier.padding(horizontal = Spacing.screen), verticalArrangement = Arrangement.spacedBy(Spacing.lg)) {
        EnkibaCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
                SwitchRow(
                    title = "Boutique en ligne",
                    detail = "Tout le monde peut voir vos articles et vos prix.",
                    checked = f.online, enabled = enabled, onChange = { on -> onChange { it.copy(online = on) } },
                )
                if (state.slug.isNotEmpty()) {
                    Text("Adresse de la page : /${state.slug}", style = MaterialTheme.typography.titleSmall, color = colors.link)
                }
                Text(
                    "Les quantités en stock, les prix d'achat, les ventes et les clients ne sont jamais publiés.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        val advice = if (f.online) StorefrontForm.phoneAdvice(state.phone) else null
        if (advice != null) {
            EnkibaCard(Modifier.fillMaxWidth(), color = colors.sand.container) {
                Text(advice, style = MaterialTheme.typography.bodyMedium, color = colors.sand.content)
            }
        }
        EnkibaCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
                EnkibaTextField(
                    value = f.title, onValueChange = { v -> onChange { it.copy(title = v.take(StorefrontForm.MAX_TITLE)) } },
                    label = "Grand titre", enabled = enabled,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Next),
                )
                Text(
                    "Par exemple « Tout pour l'électricité ». Vide : « Bienvenue chez » et le nom de la boutique.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                EnkibaTextField(
                    value = f.hours, onValueChange = { v -> onChange { it.copy(hours = v.take(StorefrontForm.MAX_HOURS)) } },
                    label = "Horaires", enabled = enabled, minLines = 3,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                )
                SwitchRow(
                    title = "Afficher la disponibilité",
                    detail = "« Disponible » ou « En rupture », sans la quantité.",
                    checked = f.showStock, enabled = enabled, onChange = { on -> onChange { it.copy(showStock = on) } },
                )
            }
        }
        val feedback = state.error ?: if (state.saved) "Réglages enregistrés" else null
        if (feedback != null) {
            Text(
                feedback,
                style = MaterialTheme.typography.bodyMedium,
                color = if (state.error != null) MaterialTheme.colorScheme.error else colors.link,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
        if (state.saving) Loader(Modifier.height(52.dp))
        else PrimaryButton("Enregistrer", onClick = onSave, modifier = Modifier.fillMaxWidth())
        Text(
            "L'adresse et le téléphone du site viennent de « Ma boutique ». Pour retirer un article du site, ouvrez sa fiche.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(bottom = Spacing.xl),
        )
    }
}

/** Interrupteur : toute la ligne est touchable et lue d'un bloc par TalkBack. */
@Composable
fun SwitchRow(title: String, detail: String, checked: Boolean, enabled: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().toggleable(value = checked, enabled = enabled, role = Role.Switch, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Spacing.md),
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(detail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(
            checked = checked, onCheckedChange = null, enabled = enabled,
            // Éteint : la pastille par défaut se voit à peine sur le fond clair
            colors = SwitchDefaults.colors(
                uncheckedThumbColor = MaterialTheme.colorScheme.onSurfaceVariant,
                uncheckedBorderColor = MaterialTheme.colorScheme.onSurfaceVariant,
            ),
        )
    }
}

@Composable
private fun Loader(modifier: Modifier) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
    }
}

@Preview(showBackground = true)
@Composable
private fun StorefrontPreview() {
    EnkibaTheme {
        StorefrontScreen(StorefrontUiState(loading = false, slug = "a2elec", form = StorefrontForm(online = true)), {}, {}, {}, {})
    }
}
