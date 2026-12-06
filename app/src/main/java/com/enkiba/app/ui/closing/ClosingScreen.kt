package com.enkiba.app.ui.closing

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.enkiba.app.models.ClosingRow
import com.enkiba.app.ui.components.EmptyState
import com.enkiba.app.ui.components.EnkibaCard
import com.enkiba.app.ui.components.PrimaryButton
import com.enkiba.app.ui.components.ScreenHeader
import com.enkiba.app.ui.components.StatusChip
import com.enkiba.app.ui.components.formatKmf
import com.enkiba.app.ui.components.parseIsoDate
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing
import java.util.Date
import java.util.TimeZone

data class ClosingActions(
    val onBack: () -> Unit = {},
    val onChoose: () -> Unit = {},
    val onPick: (Date) -> Unit = {},
    val onDismiss: () -> Unit = {},
    val onConfirmClose: () -> Unit = {},
    val onAskReopen: (ClosingRow) -> Unit = {},
    val onConfirmReopen: () -> Unit = {},
    val onDownload: (ClosingRow, String) -> Unit = { _, _ -> },
    val onMessageShown: () -> Unit = {},
)

@Composable
fun ClosingScreen(state: ClosingUiState, actions: ClosingActions) {
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(state.message) { state.message?.let { snackbar.showSnackbar(it); actions.onMessageShown() } }
    val zone = TimeZone.getDefault()
    if (state.choosing) ChooseDayDialog(actions)
    state.pendingDay?.let { day -> ConfirmDialog(day, state, actions) }
    state.confirmReopen?.let { c ->
        AlertDialog(
            onDismissRequest = actions.onDismiss,
            title = { Text("Rouvrir cette clôture ?") },
            text = { Text("Les ${c.salesCount} ventes archivées reviendront dans l'historique et les statistiques de tous les téléphones. Les fichiers de la clôture restent sur le serveur.") },
            confirmButton = { TextButton(onClick = actions.onConfirmReopen) { Text("Rouvrir") } },
            dismissButton = { TextButton(onClick = actions.onDismiss) { Text("Annuler") } },
        )
    }

    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding()) {
        Column(Modifier.fillMaxSize()) {
            ScreenHeader(title = "Clôture de période", onBack = actions.onBack)
            LazyColumn(
                Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(start = Spacing.screen, end = Spacing.screen, bottom = Spacing.xl),
                verticalArrangement = Arrangement.spacedBy(Spacing.md),
            ) {
                item {
                    EnkibaCard(Modifier.fillMaxWidth()) {
                        Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                            Text("Repartir de zéro sans rien perdre", style = MaterialTheme.typography.titleMedium)
                            Text(
                                "Les ventes, retours et devis clos d'avant la date choisie sont archivés : ils quittent l'historique, " +
                                    "les statistiques et les téléphones, mais restent sur le serveur. Un classeur Excel complet et un PDF " +
                                    "récapitulatif sont créés et gardés ici. Le catalogue et le stock ne changent pas.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
                item {
                    if (state.busy) {
                        Box(Modifier.fillMaxWidth().padding(Spacing.md), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                        }
                    } else {
                        PrimaryButton("Clôturer une période", onClick = actions.onChoose, modifier = Modifier.fillMaxWidth())
                    }
                }
                when {
                    state.loading -> item {
                        Box(Modifier.fillMaxWidth().padding(Spacing.xl), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    }
                    state.error != null -> item { EmptyState(state.error) }
                    state.closings.isEmpty() -> item { EmptyState("Aucune clôture pour l'instant.") }
                    else -> {
                        // La plus récente clôture active est la seule qui se rouvre
                        val lastActive = state.closings.firstOrNull { it.reopenedAt == null }
                        items(state.closings, key = { it.id }) { c -> ClosingCard(c, canReopen = c == lastActive && !state.busy, busy = state.busy, zone = zone, actions = actions) }
                    }
                }
            }
        }
        SnackbarHost(snackbar, Modifier.align(Alignment.BottomCenter).padding(bottom = 16.dp))
    }
}

@Composable
private fun ClosingCard(c: ClosingRow, canReopen: Boolean, busy: Boolean, zone: TimeZone, actions: ClosingActions) {
    val colors = EnkibaTheme.colors
    // closed_until est exclu : le dernier jour inclus est la veille
    val lastDay = parseIsoDate(c.closedUntil)?.let { Date(it.time - 1) }
    EnkibaCard(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                Text(
                    lastDay?.let { "Jusqu'au ${ClosingRules.dayLabel(it, zone)}" } ?: c.closedUntil,
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.weight(1f),
                )
                if (c.reopenedAt != null) StatusChip("Rouverte", colors.neutral) else StatusChip("Archivée", colors.mint)
            }
            Text(
                "${c.salesCount} vente${if (c.salesCount > 1) "s" else ""} archivée${if (c.salesCount > 1) "s" else ""}" +
                    (parseIsoDate(c.createdAt)?.let { " · clôturée le ${ClosingRules.dayLabel(it, zone)}" } ?: ""),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                TextButton(onClick = { actions.onDownload(c, "xlsx") }, enabled = !busy) { Text("Classeur Excel") }
                TextButton(onClick = { actions.onDownload(c, "pdf") }, enabled = !busy) { Text("PDF") }
                if (canReopen) TextButton(onClick = { actions.onAskReopen(c) }) { Text("Rouvrir", color = colors.danger.content) }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ChooseDayDialog(actions: ClosingActions) {
    val zone = TimeZone.getDefault()
    val now = Date()
    var calendar by remember { mutableStateOf(false) }
    if (calendar) {
        val picker = rememberDatePickerState(selectableDates = object : androidx.compose.material3.SelectableDates {
            override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis <= System.currentTimeMillis()
        })
        DatePickerDialog(
            onDismissRequest = actions.onDismiss,
            confirmButton = {
                TextButton(onClick = {
                    // Le sélecteur renvoie minuit UTC : on garde le même jour calendaire en heure locale
                    picker.selectedDateMillis?.let { actions.onPick(ClosingRules.localDayFromUtcMidnight(it, zone)) }
                }, enabled = picker.selectedDateMillis != null) { Text("Choisir") }
            },
            dismissButton = { TextButton(onClick = actions.onDismiss) { Text("Annuler") } },
        ) { DatePicker(state = picker) }
        return
    }
    val lastMonth = ClosingRules.lastDayOfPreviousMonth(now, zone)
    val lastYear = ClosingRules.lastDayOfPreviousYear(now, zone)
    AlertDialog(
        onDismissRequest = actions.onDismiss,
        title = { Text("Clôturer jusqu'au…") },
        text = {
            Column {
                TextButton(onClick = { actions.onPick(lastMonth) }) { Text("Fin du mois dernier (${ClosingRules.dayLabel(lastMonth, zone)})") }
                TextButton(onClick = { actions.onPick(lastYear) }) { Text("Fin de l'année dernière (${ClosingRules.dayLabel(lastYear, zone)})") }
                TextButton(onClick = { calendar = true }) { Text("Autre date…") }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = actions.onDismiss) { Text("Annuler") } },
    )
}

@Composable
private fun ConfirmDialog(day: Date, state: ClosingUiState, actions: ClosingActions) {
    val zone = TimeZone.getDefault()
    val p = state.preview
    AlertDialog(
        onDismissRequest = actions.onDismiss,
        title = { Text("Clôturer jusqu'au ${ClosingRules.dayLabel(day, zone)} inclus ?") },
        text = {
            Text(
                if (p == null) "Calcul…"
                else if (p.salesCount == 0) "Aucune vente avant cette date sur ce téléphone. La clôture marquera seulement la période comme close."
                else "${p.salesCount} vente${if (p.salesCount > 1) "s" else ""} (${formatKmf(p.net)} KMF net) seront archivées avec leurs retours, " +
                    "ainsi que les devis clos. Un classeur Excel et un PDF seront créés et gardés sur le serveur. " +
                    "Vous pourrez rouvrir cette clôture si besoin. Connexion internet nécessaire.",
            )
        },
        confirmButton = { TextButton(onClick = actions.onConfirmClose, enabled = p != null) { Text("Clôturer") } },
        dismissButton = { TextButton(onClick = actions.onDismiss) { Text("Annuler") } },
    )
}
