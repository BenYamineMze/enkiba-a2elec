package com.enkiba.app.ui.house

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.enkiba.app.ui.components.EmptyState
import com.enkiba.app.ui.components.EnkibaCard
import com.enkiba.app.ui.components.ListRow
import com.enkiba.app.ui.components.PrimaryButton
import com.enkiba.app.ui.components.ScreenHeader
import com.enkiba.app.ui.components.SecondaryButton
import com.enkiba.app.ui.components.SectionHeader
import com.enkiba.app.ui.components.enkibaSwitchColors
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing

internal fun count(n: Int, word: String) = "$n $word${if (n > 1) "s" else ""}"

/** « Ma maison » (admin) : ce que les clients peuvent installer, dans la maison du site vitrine. */
@Composable
fun HouseScreen(state: HouseUiState, model: HouseViewModel, onBack: () -> Unit) {
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding().imePadding()) {
        when {
            state.loading || state.loadError != null -> Column {
                ScreenHeader(title = "Ma maison", subtitle = SUBTITLE, onBack = onBack)
                if (state.loadError != null) EmptyState(state.loadError, actionLabel = "Réessayer", onAction = model::load)
                else Loader(Modifier.padding(48.dp))
            }
            state.draft != null -> key(state.draft.id) { ProjectEditor(state, state.draft, model) }
            else -> ProjectList(state, model, onBack)
        }
    }
}

private const val SUBTITLE = "Ce que vos clients peuvent installer"

@Composable
private fun ProjectList(state: HouseUiState, model: HouseViewModel, onBack: () -> Unit) {
    val colors = EnkibaTheme.colors
    val ordering = state.order != null
    val list = state.order ?: state.projects
    val projects = remember(list, state.catalog) { list.mapNotNull { s -> House.project(s, state.catalog)?.let { s to it } } }
    val shown = remember(list, state.catalog) { House.shown(list, state.catalog).size }
    var asking by rememberSaveable { mutableStateOf(false) }
    BackHandler(enabled = ordering, onBack = model::cancelOrder)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        ScreenHeader(title = "Ma maison", subtitle = SUBTITLE, onBack = if (ordering) model::cancelOrder else onBack)
        Column(Modifier.padding(horizontal = Spacing.screen), verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
            if (!state.online) {
                EnkibaCard(Modifier.fillMaxWidth(), color = colors.sand.container) {
                    Text(
                        "Votre site est hors ligne : la maison sera visible quand vous le remettrez en ligne.",
                        style = MaterialTheme.typography.bodyMedium, color = colors.sand.content,
                    )
                }
            }
            HousePreview(list, state.catalog)
            SectionHeader(
                "${count(shown, "projet")} dans la maison",
                actionLabel = if (ordering) "Enregistrer l'ordre" else "Changer l'ordre",
                onAction = { if (!state.busy) { if (ordering) model.saveOrder() else model.startOrder() } },
            )
            Feedback(state)
            projects.forEachIndexed { i, (saved, project) ->
                key(saved.id) {
                    val useful = House.isUseful(saved, project)
                    val lit = saved.on && useful
                    ListRow(
                        title = project.title,
                        subtitle = "${project.place.name} · ${if (useful) count(project.needs.size, "équipement") else "pas assez d'articles"}",
                        onClick = if (ordering) null else ({ if (!state.busy) model.open(saved) }),
                        leading = { ProjectBadge(project.icon, if (lit) colors.mint.container else colors.neutral.container, if (lit) colors.mint.content else colors.neutral.content) },
                        trailing = {
                            if (ordering) {
                                // La position dans la liste complète : un projet illisible ne doit pas décaler les autres
                                val at = list.indexOf(saved)
                                IconButton(onClick = { model.move(at, -1) }, enabled = i > 0) { Icon(Icons.Rounded.KeyboardArrowUp, "Monter ${project.title}") }
                                IconButton(onClick = { model.move(at, 1) }, enabled = i < projects.lastIndex) { Icon(Icons.Rounded.KeyboardArrowDown, "Descendre ${project.title}") }
                            } else {
                                Switch(
                                    checked = lit, onCheckedChange = { model.toggle(saved) }, enabled = useful && !state.busy, colors = enkibaSwitchColors(),
                                    modifier = Modifier.semantics { contentDescription = "Afficher ${project.title}" },
                                )
                            }
                        },
                    )
                }
            }
            if (!ordering) {
                PrimaryButton("Créer un projet", onClick = model::create, enabled = !state.busy, modifier = Modifier.fillMaxWidth().padding(top = Spacing.sm))
                if (!state.original) {
                    SecondaryButton("Remettre la maison d'origine", onClick = { asking = true }, enabled = !state.busy, modifier = Modifier.fillMaxWidth())
                }
            }
            Box(Modifier.padding(bottom = Spacing.xl))
        }
    }
    if (asking) {
        Confirm(
            "Remettre la maison d'origine ?", "Vos textes, vos choix d'articles et les projets que vous avez créés seront supprimés.",
            action = "Remettre", onDismiss = { asking = false }, onConfirm = { asking = false; model.reset() },
        )
    }
}

/** La maison telle que le client la verra ; [focus] : projet allumé au départ. */
@Composable
internal fun HousePreview(projects: List<SavedProject>, catalog: List<SiteProduct>, focus: String? = null) {
    var picked by rememberSaveable { mutableStateOf(focus) }
    val list = remember(projects, catalog) { House.shown(projects, catalog) }
    val project = list.firstOrNull { it.id == picked } ?: list.firstOrNull() ?: return
    Column(
        Modifier.fillMaxWidth().clip(MaterialTheme.shapes.extraLarge).background(Color(0xFF0B3B27)).padding(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        HousePlan(list, project, onPick = { picked = it })
        Text(
            project.title, style = MaterialTheme.typography.titleSmall, color = Color.White, textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = Spacing.sm),
        )
    }
}

@Composable
internal fun ProjectBadge(icon: String, background: Color, tint: Color) {
    Box(Modifier.size(40.dp).clip(MaterialTheme.shapes.small).background(background), contentAlignment = Alignment.Center) {
        HouseIcon(icon, Modifier.size(20.dp), tint)
    }
}

@Composable
internal fun Feedback(state: HouseUiState) {
    val text = state.error ?: state.message ?: return
    Text(
        text, style = MaterialTheme.typography.bodyMedium,
        color = if (state.error != null) MaterialTheme.colorScheme.error else EnkibaTheme.colors.link,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}

@Composable
internal fun Loader(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = MaterialTheme.colorScheme.primary) }
}

@Composable
internal fun Confirm(title: String, text: String, action: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(text) },
        confirmButton = { TextButton(onClick = onConfirm) { Text(action, color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Annuler") } },
    )
}
