package com.enkiba.app.ui.house

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.enkiba.app.ui.components.EnkibaCard
import com.enkiba.app.ui.components.EnkibaIcons
import com.enkiba.app.ui.components.EnkibaTextField
import com.enkiba.app.ui.components.FilterPill
import com.enkiba.app.ui.components.IconBadge
import com.enkiba.app.ui.components.ListRow
import com.enkiba.app.ui.components.PrimaryButton
import com.enkiba.app.ui.components.ProductPhoto
import com.enkiba.app.ui.components.ScreenHeader
import com.enkiba.app.ui.components.SecondaryButton
import com.enkiba.app.ui.storefront.SwitchRow
import com.enkiba.app.ui.storefront.cutText
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing

/** Un projet : ses textes, son emplacement s'il est créé par la boutique, et ses équipements. */
@Composable
internal fun ProjectEditor(state: HouseUiState, draft: SavedProject, model: HouseViewModel) {
    val origin = House.ORIGINS[draft.id]
    val others = remember(state.projects, draft.id) { state.projects.filter { it.id != draft.id } }
    val full = remember(others, state.catalog) { House.shown(others, state.catalog).size >= House.MAX_SHOWN }
    val lines = draft.lines ?: House.autoLines(draft.id)
    val enabled = !state.busy
    var opened by rememberSaveable { mutableStateOf<Int?>(null) }
    var leaving by rememberSaveable { mutableStateOf(false) }
    var deleting by rememberSaveable { mutableStateOf(false) }
    val back = { if (state.busy) Unit else if (draft != state.start) leaving = true else model.close() }
    BackHandler(onBack = back)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        ScreenHeader(
            title = if (state.isNew) "Nouveau projet" else "Modifier le projet",
            subtitle = (origin?.place ?: House.PLACES[draft.place])?.name, onBack = back,
        )
        Column(Modifier.padding(horizontal = Spacing.screen), verticalArrangement = Arrangement.spacedBy(Spacing.lg)) {
            // Le projet ouvert en premier : au-delà de dix, c'est lui qu'il faut montrer
            HousePreview(remember(others, draft) { listOf(draft) + others }, state.catalog, focus = draft.id)
            EnkibaCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
                    ProjectField("Titre", draft.title ?: origin?.title, House.MAX_TITLE, enabled) { v -> model.change { it.copy(title = v) } }
                    ProjectField("Nom du bouton", draft.chip ?: origin?.chip, House.MAX_CHIP, enabled) { v -> model.change { it.copy(chip = v) } }
                    ProjectField("Petit texte", draft.text ?: origin?.text, House.MAX_TEXT, enabled, ImeAction.Done) { v -> model.change { it.copy(text = v) } }
                }
            }
            if (origin == null) PlaceAndIcon(draft, HouseViewModel.freePlaces(state.projects, draft.id), enabled, model)
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                Text("Équipements", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Touchez un équipement pour choisir les articles possibles.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                lines.forEachIndexed { i, line -> LineRow(draft.id, line, state.catalog) { if (enabled) opened = i } }
                if (lines.size < House.MAX_LINES) {
                    SecondaryButton("Ajouter un équipement", onClick = { opened = lines.size }, enabled = enabled, modifier = Modifier.fillMaxWidth())
                }
            }
            EnkibaCard(Modifier.fillMaxWidth()) {
                val blocked = full && !draft.on
                SwitchRow(
                    title = "Afficher dans la maison", detail = if (blocked) "${HouseViewModel.FULL}." else "Visible par vos clients sur le site.",
                    checked = draft.on, enabled = enabled && !blocked, onChange = { on -> model.change { it.copy(on = on) } },
                )
            }
            Feedback(state)
            if (state.busy) Loader(Modifier.height(52.dp))
            else PrimaryButton("Enregistrer", onClick = model::saveDraft, modifier = Modifier.fillMaxWidth())
            if (origin == null) {
                if (!state.isNew) {
                    SecondaryButton("Supprimer le projet", onClick = { deleting = true }, enabled = enabled, contentColor = MaterialTheme.colorScheme.error, modifier = Modifier.fillMaxWidth())
                }
            } else if (draft != SavedProject(draft.id, draft.on)) {
                SecondaryButton("Revenir au projet d'origine", onClick = { model.change { SavedProject(it.id, it.on) } }, enabled = enabled, modifier = Modifier.fillMaxWidth())
            }
            Box(Modifier.padding(bottom = Spacing.xl))
        }
    }

    opened?.let { i ->
        LineSheet(
            draft.id, lines.getOrNull(i), state.catalog, onClose = { opened = null },
            onChange = { line ->
                opened = null
                model.change {
                    it.copy(lines = when {
                        line == null -> lines.filterIndexed { n, _ -> n != i }
                        i < lines.size -> lines.mapIndexed { n, old -> if (n == i) line else old }
                        else -> lines + line
                    })
                }
            },
        )
    }
    if (leaving) {
        Confirm("Quitter sans enregistrer ?", "Vos changements sur ce projet seront perdus.", action = "Quitter", onDismiss = { leaving = false }, onConfirm = model::close)
    }
    if (deleting) {
        Confirm(
            "Supprimer ce projet ?", "Il disparaîtra de la maison. Vos articles ne changent pas.", action = "Supprimer",
            onDismiss = { deleting = false }, onConfirm = { deleting = false; model.deleteDraft() },
        )
    }
}

@Composable
private fun ProjectField(label: String, value: String?, max: Int, enabled: Boolean, action: ImeAction = ImeAction.Next, onChange: (String) -> Unit) =
    EnkibaTextField(
        value = value.orEmpty(), onValueChange = { onChange(cutText(it, max)) }, label = label, enabled = enabled,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = action),
    )

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PlaceAndIcon(draft: SavedProject, free: List<String>, enabled: Boolean, model: HouseViewModel) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        Text("Emplacement", style = MaterialTheme.typography.titleMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            free.forEach { k ->
                FilterPill(House.PLACES.getValue(k).name, selected = draft.place == k, onClick = { if (enabled) model.change { it.copy(place = k) } })
            }
        }
        Text("Icône", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = Spacing.sm))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            OWN_ICONS.forEach { (k, label) ->
                val on = draft.icon == k
                Box(
                    Modifier.size(Spacing.touch).clip(MaterialTheme.shapes.small)
                        .background(if (on) MaterialTheme.colorScheme.inverseSurface else MaterialTheme.colorScheme.surface)
                        .selectable(selected = on, enabled = enabled, role = Role.RadioButton) { model.change { it.copy(icon = k) } }
                        .semantics { contentDescription = label },
                    contentAlignment = Alignment.Center,
                ) {
                    HouseIcon(k, Modifier.size(22.dp), if (on) MaterialTheme.colorScheme.inverseOnSurface else MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
private fun LineRow(projectId: String, line: Line, catalog: List<SiteProduct>, onOpen: () -> Unit) {
    val need = remember(projectId, line, catalog) { House.needOf(projectId, line, catalog) }
    val what = when {
        need == null -> "Aucun article trouvé"
        need.options.size > 1 -> "${need.options.size} articles possibles"
        else -> need.proposed.name
    }
    ListRow(
        title = need?.name ?: line.name ?: line.auto?.replaceFirstChar { it.uppercase() } ?: "Équipement",
        subtitle = if (line.items != null) what else "Automatique · $what",
        onClick = onOpen,
        leading = { Art(need?.proposed?.image) },
    )
}

/** Photo de l'article, ou un carton. */
@Composable
internal fun Art(image: String?) {
    val tile = EnkibaTheme.colors.neutral
    ProductPhoto(image, Modifier.size(40.dp).clip(MaterialTheme.shapes.small)) { IconBadge(EnkibaIcons.Box, tile.container, tile.content) }
}
