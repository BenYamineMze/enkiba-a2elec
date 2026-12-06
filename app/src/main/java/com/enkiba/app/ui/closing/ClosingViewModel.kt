package com.enkiba.app.ui.closing

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.enkiba.app.data.repository.ClosingFiles
import com.enkiba.app.data.repository.ClosingPreview
import com.enkiba.app.data.repository.ClosingRepository
import com.enkiba.app.data.repository.TeamResult
import com.enkiba.app.models.ClosingRow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.util.Date
import java.util.TimeZone

data class ClosingUiState(
    val loading: Boolean = true,
    val closings: List<ClosingRow> = emptyList(),
    val error: String? = null,
    /** Choix de la date (fenêtre ouverte). */
    val choosing: Boolean = false,
    /** Date choisie (jour inclus) et ce qu'elle archiverait, en attente de confirmation. */
    val pendingDay: Date? = null,
    val preview: ClosingPreview? = null,
    val confirmReopen: ClosingRow? = null,
    val busy: Boolean = false,
    val message: String? = null,
    /** Fichier prêt à partager. */
    val share: File? = null,
)

class ClosingViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = ClosingRepository(application)
    private val _state = MutableStateFlow(ClosingUiState())
    val state: StateFlow<ClosingUiState> = _state.asStateFlow()

    fun load() {
        viewModelScope.launch {
            when (val r = repository.closings()) {
                is TeamResult.Ok -> _state.update { it.copy(loading = false, closings = r.value, error = null) }
                is TeamResult.Failure -> _state.update { it.copy(loading = false, error = r.message) }
            }
        }
    }

    fun choose() = _state.update { it.copy(choosing = true) }
    fun dismiss() = _state.update { it.copy(choosing = false, pendingDay = null, preview = null, confirmReopen = null) }

    /** Jour choisi : aperçu de ce qui sera archivé. */
    fun pick(day: Date) {
        _state.update { it.copy(choosing = false, pendingDay = day) }
        viewModelScope.launch {
            val until = ClosingRules.toLocalQuery(ClosingRules.endExclusive(day, TimeZone.getDefault()))
            val p = repository.preview(until)
            _state.update { if (it.pendingDay == day) it.copy(preview = p) else it }
        }
    }

    fun confirmClose() {
        val day = _state.value.pendingDay ?: return
        _state.update { it.copy(pendingDay = null, preview = null, busy = true) }
        viewModelScope.launch {
            when (val r = repository.close(day)) {
                is TeamResult.Ok<ClosingFiles> -> _state.update {
                    it.copy(busy = false, share = r.value.excel, message = "Période clôturée : classeur et PDF gardés sur le serveur")
                }
                is TeamResult.Failure -> _state.update { it.copy(busy = false, message = r.message) }
            }
            load()
        }
    }

    fun askReopen(c: ClosingRow) = _state.update { it.copy(confirmReopen = c) }

    fun confirmReopen() {
        val c = _state.value.confirmReopen ?: return
        _state.update { it.copy(confirmReopen = null, busy = true) }
        viewModelScope.launch {
            val r = repository.reopen(c.id)
            _state.update { it.copy(busy = false, message = if (r is TeamResult.Failure) r.message else "Clôture rouverte : les ventes reviennent dans l'app") }
            load()
        }
    }

    fun download(c: ClosingRow, extension: String) {
        _state.update { it.copy(busy = true) }
        viewModelScope.launch {
            when (val r = repository.download(c, extension)) {
                is TeamResult.Ok -> _state.update { it.copy(busy = false, share = r.value) }
                is TeamResult.Failure -> _state.update { it.copy(busy = false, message = r.message) }
            }
        }
    }

    fun shareHandled() = _state.update { it.copy(share = null) }
    fun messageShown() = _state.update { it.copy(message = null) }
}
