package com.enkiba.app.ui.storefront

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import com.enkiba.app.BuildConfig
import com.enkiba.app.ui.components.EmptyState
import com.enkiba.app.ui.components.EnkibaCard
import com.enkiba.app.ui.components.EnkibaTextField
import com.enkiba.app.ui.components.PrimaryButton
import com.enkiba.app.ui.components.ScreenHeader
import com.enkiba.app.ui.components.enkibaSwitchColors
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing

class StorefrontActions(
    val onChange: ((StorefrontForm) -> StorefrontForm) -> Unit = {},
    val onSave: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onBack: () -> Unit = {},
    val onPlaceChange: (String) -> Unit = {},
    val onLocate: () -> Unit = {},
    val onOpenLink: (String) -> Unit = {},
    val onShareLink: (String) -> Unit = {},
)

/** « Site vitrine » (admin) : mise en ligne et contenu de la page publique de la boutique. */
@Composable
fun StorefrontScreen(
    state: StorefrontUiState,
    actions: StorefrontActions,
) {
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding().imePadding()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            ScreenHeader(title = "Site vitrine", subtitle = "Page publique de la boutique", onBack = actions.onBack)
            when {
                state.loading -> Loader(Modifier.padding(48.dp))
                state.loadError != null -> EmptyState(state.loadError, actionLabel = "Réessayer", onAction = actions.onRetry)
                else -> Settings(state, actions)
            }
        }
    }
}

@Composable
private fun Settings(state: StorefrontUiState, actions: StorefrontActions) {
    val onChange = actions.onChange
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
                // Liens seulement quand le site est vraiment en ligne, pas dès que l'interrupteur bouge
                if (state.published && state.slug.isNotEmpty()) {
                    val url = BuildConfig.SITE_URL + state.slug
                    Column {
                        Text(url.removePrefix("https://"), style = MaterialTheme.typography.titleSmall)
                        Row {
                            TextButton(onClick = { actions.onOpenLink(url) }, contentPadding = PaddingValues(end = Spacing.lg)) { Text("Voir la page", color = colors.link) }
                            TextButton(onClick = { actions.onShareLink(url) }) { Text("Partager l'adresse", color = colors.link) }
                        }
                    }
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
                    "Par exemple « ${state.trade.titleExample} ». Vide : « Bienvenue chez » et le nom de la boutique.",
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
        NewsSection(f.news, state.trade, enabled) { news -> onChange { it.copy(news = news) } }
        SocialsSection(f.socials, enabled) { socials -> onChange { it.copy(socials = socials) } }
        PlaceSection(state, enabled, actions.onPlaceChange, actions.onLocate, actions.onOpenLink)
        val feedback = state.error ?: if (!state.saved) null else if (state.published) "Enregistré : le site est en ligne" else "Enregistré : le site est hors ligne"
        if (feedback != null) {
            Text(
                feedback,
                style = MaterialTheme.typography.bodyMedium,
                color = if (state.error != null) MaterialTheme.colorScheme.error else colors.link,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
        if (state.saving) Loader(Modifier.height(52.dp))
        else PrimaryButton("Enregistrer", onClick = actions.onSave, modifier = Modifier.fillMaxWidth())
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
            colors = enkibaSwitchColors(),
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
        StorefrontScreen(StorefrontUiState(loading = false, slug = "a2elec", published = true, form = StorefrontForm(online = true)), StorefrontActions())
    }
}
