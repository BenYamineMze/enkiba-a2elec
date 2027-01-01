package com.enkiba.app.ui.storefront

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import com.enkiba.app.data.local.Trade
import com.enkiba.app.models.Announcement
import com.enkiba.app.ui.components.EnkibaCard
import com.enkiba.app.ui.components.EnkibaTextField
import com.enkiba.app.ui.components.SecondaryButton
import com.enkiba.app.ui.components.localDateString
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// Sections de « Site vitrine » : annonces, réseaux sociaux et position

@Composable
private fun Section(title: String, help: String, content: @Composable () -> Unit) {
    EnkibaCard(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
            Column {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(help, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            content()
        }
    }
}

/** Jour choisi dans le calendrier (minuit UTC) ↔ « AAAA-MM-JJ ». */
private fun utcDay(pattern: String) = SimpleDateFormat(pattern, Locale.FRENCH).apply { timeZone = TimeZone.getTimeZone("UTC") }
private fun dayMillis(iso: String?): Long? = iso?.let { runCatching { utcDay("yyyy-MM-dd").parse(it)?.time }.getOrNull() }
private fun dayLabel(iso: String): String = dayMillis(iso)?.let { utcDay("d MMMM yyyy").format(Date(it)) } ?: iso

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun NewsSection(news: List<Announcement>, trade: Trade, enabled: Boolean, onChange: (List<Announcement>) -> Unit) {
    val colors = EnkibaTheme.colors
    val today = localDateString()
    var dated by rememberSaveable { mutableStateOf<Int?>(null) }
    fun change(i: Int, a: Announcement) = onChange(news.mapIndexed { n, old -> if (n == i) a else old })

    Section("Annonces", "Affichées une par une en haut du site, pour tous les visiteurs. Par exemple « ${trade.newsExample} ».") {
        news.forEachIndexed { i, a ->
            Column {
                EnkibaTextField(
                    value = a.text.orEmpty(), onValueChange = { change(i, a.copy(text = News.limit(it))) },
                    label = "Annonce ${i + 1}", enabled = enabled,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                    TextButton(onClick = { dated = i }, enabled = enabled) {
                        Text(a.until?.let { "Jusqu'au ${dayLabel(it)}" } ?: "Choisir un dernier jour", color = colors.link)
                    }
                    if (a.until != null) TextButton(onClick = { change(i, a.copy(until = null)) }, enabled = enabled) { Text("Sans date de fin", color = colors.link) }
                    TextButton(onClick = { onChange(news.filterIndexed { n, _ -> n != i }) }, enabled = enabled) {
                        Text("Retirer l'annonce ${i + 1}", color = MaterialTheme.colorScheme.error)
                    }
                }
                if (News.isOver(a, today)) {
                    Text("Terminée : elle n'est plus affichée.", style = MaterialTheme.typography.bodySmall, color = colors.peach.content)
                }
                if (i < news.lastIndex) HorizontalDivider(color = MaterialTheme.colorScheme.outline)
            }
        }
        if (news.size < News.MAX) {
            SecondaryButton("Ajouter une annonce", onClick = { onChange(news + Announcement("", null)) }, enabled = enabled, modifier = Modifier.fillMaxWidth())
        }
    }

    dated?.let { i ->
        val a = news.getOrNull(i) ?: return@let
        DayDialog(a.until, today, onDismiss = { dated = null }, onPick = { change(i, a.copy(until = it)); dated = null })
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DayDialog(initial: String?, today: String, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    val first = remember(today) { dayMillis(today) ?: 0L }
    val picker = rememberDatePickerState(
        initialSelectedDateMillis = dayMillis(initial)?.takeIf { it >= first },
        selectableDates = object : SelectableDates {
            override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis >= first
        },
    )
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = { picker.selectedDateMillis?.let { onPick(utcDay("yyyy-MM-dd").format(Date(it))) } },
                enabled = picker.selectedDateMillis != null,
            ) { Text("Choisir") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Annuler") } },
    ) { DatePicker(state = picker) }
}

@Composable
internal fun SocialsSection(socials: Map<Network, String>, enabled: Boolean, onChange: (Map<Network, String>) -> Unit) {
    Section(
        "Réseaux sociaux",
        "Affichés en bas du site. Collez le lien de votre page, ou écrivez le nom du compte. Un champ vide n'affiche rien. " +
            "WhatsApp utilise le téléphone de la boutique.",
    ) {
        Network.entries.forEach { n ->
            EnkibaTextField(
                value = socials[n].orEmpty(), onValueChange = { onChange(socials + (n to it.take(300))) },
                label = "${n.label} (${n.example})", enabled = enabled,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Uri, imeAction = ImeAction.Next,
                ),
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PlaceSection(state: StorefrontUiState, enabled: Boolean, onChange: (String) -> Unit, onLocate: () -> Unit, onMap: (String) -> Unit) {
    val colors = EnkibaTheme.colors
    Section(
        "Position du magasin",
        "Pour l'itinéraire des clients. Prenez-la sur place, ou copiez-la depuis Google Maps. Vide : l'adresse écrite est utilisée.",
    ) {
        EnkibaTextField(
            value = state.form.place, onValueChange = { onChange(it.take(60)) },
            label = "Position (-11.70216, 43.25506)", enabled = enabled,
            keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Done),
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
            TextButton(onClick = onLocate, enabled = enabled && !state.locating) {
                Text(if (state.locating) "Recherche…" else "Utiliser ma position", color = colors.link)
            }
            state.form.readablePlace?.let { p ->
                TextButton(onClick = { onMap(p.mapUrl) }) { Text("Vérifier sur la carte", color = colors.link) }
            }
        }
        (state.placeError ?: state.placeNote)?.let {
            Text(
                it, style = MaterialTheme.typography.bodyMedium,
                color = if (state.placeError != null) MaterialTheme.colorScheme.error else colors.link,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
    }
}
