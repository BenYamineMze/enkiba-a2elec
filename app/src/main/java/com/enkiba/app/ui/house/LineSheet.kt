package com.enkiba.app.ui.house

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import com.enkiba.app.ui.components.EnkibaTextField
import com.enkiba.app.ui.components.ListRow
import com.enkiba.app.ui.components.PrimaryButton
import com.enkiba.app.ui.components.SearchField
import com.enkiba.app.ui.components.formatKmf
import com.enkiba.app.ui.storefront.cutText
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing

private fun priceOf(p: SiteProduct) = "${formatKmf(p.price)} KMF${if (p.available == false) " · en rupture" else ""}"

/**
 * Un équipement : son nom, les articles possibles et celui proposé en premier. [line] null : nouveau.
 * [onChange] reçoit l'équipement choisi, ou null pour le retirer.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun LineSheet(projectId: String, line: Line?, catalog: List<SiteProduct>, onChange: (Line?) -> Unit, onClose: () -> Unit) {
    val byId = remember(catalog) { catalog.associateBy { it.id } }
    // On part de ce que la liste automatique a trouvé
    val auto = remember { line?.takeIf { it.items == null }?.let { House.needOf(projectId, it, catalog) } }
    var name by rememberSaveable { mutableStateOf(line?.name ?: auto?.name.orEmpty()) }
    var ids by rememberSaveable { mutableStateOf((line?.items ?: auto?.options?.map { it.product.id }).orEmpty().filter { it in byId }) }
    var first by rememberSaveable { mutableStateOf(line?.first) }
    var query by rememberSaveable { mutableStateOf("") }
    var touched by rememberSaveable { mutableStateOf(false) }
    var error by rememberSaveable { mutableStateOf<String?>(null) }

    val colors = EnkibaTheme.colors
    val chosen = ids.mapNotNull { byId[it] }
    val searching = query.isNotBlank()
    val found = remember(query, ids, catalog) { if (searching || ids.isEmpty()) House.search(catalog, query).filter { it.id !in ids } else emptyList() }
    // Dès qu'on cherche, la recherche remonte en haut : sinon les résultats restent sous le clavier
    val scroll = rememberLazyListState()
    LaunchedEffect(query, chosen.size) { if (searching) scroll.animateScrollToItem(if (chosen.isEmpty()) 1 else chosen.size + 2) }
    fun edit(list: List<String>) { ids = list; touched = true; error = null }
    fun done() = when {
        !touched -> onClose()
        ids.isEmpty() -> error = "Choisissez au moins un article"
        ids.size > House.MAX_ITEMS -> error = "${House.MAX_ITEMS} articles au plus par équipement"
        else -> onChange(Line(line?.auto, name.trim().ifEmpty { null }, ids, first?.takeIf { it in ids }))
    }

    ModalBottomSheet(
        onDismissRequest = onClose,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.background,
    ) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().padding(horizontal = Spacing.screen)) {
            LazyColumn(Modifier.weight(1f, fill = false), state = scroll, verticalArrangement = Arrangement.spacedBy(Spacing.sm), contentPadding = PaddingValues(bottom = Spacing.md)) {
                item(key = "nom") {
                    Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                        Text(if (line == null) "Nouvel équipement" else "Équipement", style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
                        EnkibaTextField(
                            value = name, onValueChange = { name = cutText(it, House.MAX_NAME); touched = true }, label = "Nom (exemple : La prise)",
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
                        )
                    }
                }
                if (chosen.isNotEmpty()) {
                    item(key = "choisis") {
                        Column(Modifier.padding(top = Spacing.sm)) {
                            Text("${count(chosen.size, "article")} ${if (chosen.size > 1) "possibles" else "possible"}", style = MaterialTheme.typography.titleMedium)
                            if (chosen.size > 1 && first !in ids) {
                                Text("Sans choix, le moins cher est proposé en premier.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    items(chosen, key = { "c-${it.id}" }) { p ->
                        ChosenRow(
                            p, isFirst = first == p.id, canBeFirst = chosen.size > 1,
                            onFirst = { first = if (first == p.id) null else p.id; touched = true }, onRemove = { edit(ids - p.id) },
                        )
                    }
                }
                item(key = "recherche") { SearchField(query, { query = it }, "Ajouter un article", Modifier.padding(top = Spacing.sm)) }
                if (searching && found.isEmpty()) {
                    item(key = "rien") {
                        Text(
                            "Aucun autre article ne correspond. Un article retiré du site n'apparaît pas ici.",
                            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                if (searching && found.size > 1 && found.size + ids.size <= House.MAX_ITEMS) {
                    item(key = "tous") {
                        TextButton(onClick = { edit(ids + found.map { it.id }); query = "" }) { Text("Ajouter les ${found.size} articles trouvés", color = colors.link) }
                    }
                }
                items(found, key = { "t-${it.id}" }) { p ->
                    ListRow(
                        title = p.name, subtitle = priceOf(p), onClick = { edit(ids + p.id) }, leading = { Art(p.image) },
                        trailing = { Icon(Icons.Rounded.Add, contentDescription = "Ajouter", tint = colors.link) },
                    )
                }
                if (line != null) {
                    item(key = "fin") {
                        Column {
                            if (line.auto != null && line.items != null) {
                                TextButton(onClick = { onChange(Line(auto = line.auto)) }) { Text("Revenir à la liste automatique", color = colors.link) }
                            }
                            TextButton(onClick = { onChange(null) }) { Text("Retirer cet équipement", color = MaterialTheme.colorScheme.error) }
                        }
                    }
                }
            }
            error?.let {
                Text(
                    it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error,
                    modifier = Modifier.padding(vertical = Spacing.xs).semantics { liveRegion = LiveRegionMode.Polite },
                )
            }
            PrimaryButton("Terminé", onClick = ::done, modifier = Modifier.fillMaxWidth().padding(bottom = Spacing.md))
        }
    }
}

@Composable
private fun ChosenRow(p: SiteProduct, isFirst: Boolean, canBeFirst: Boolean, onFirst: () -> Unit, onRemove: () -> Unit) {
    Column {
        ListRow(
            title = p.name, subtitle = priceOf(p), leading = { Art(p.image) },
            trailing = { IconButton(onClick = onRemove) { Icon(Icons.Rounded.Close, contentDescription = "Retirer ${p.name}") } },
        )
        if (canBeFirst) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onFirst) {
                    Text(
                        if (isFirst) "✓ Proposé en premier" else "Proposer en premier", maxLines = 1, overflow = TextOverflow.Ellipsis,
                        color = if (isFirst) EnkibaTheme.colors.link else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}
