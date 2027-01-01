package com.enkiba.app.ui.storefront

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.enkiba.app.data.local.ShopStore
import com.enkiba.app.data.local.Trade
import com.enkiba.app.data.repository.StorefrontRepository
import com.enkiba.app.data.repository.StorefrontResult
import com.enkiba.app.models.StorefrontRow
import com.enkiba.app.utils.ShopLocator
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

data class StorefrontUiState(
    val loading: Boolean = true,
    /** Le chargement a échoué : rien à modifier tant qu'on ne connaît pas les réglages actuels. */
    val loadError: String? = null,
    val form: StorefrontForm = StorefrontForm(),
    val slug: String = "",
    /** Pour donner des exemples de saisie parlants. */
    val trade: Trade = Trade.ELECTRICAL,
    val phone: String? = null,
    val saving: Boolean = false,
    val error: String? = null,
    val saved: Boolean = false,
    /** Le site est en ligne sur le serveur (l'interrupteur, lui, n'est peut-être pas encore enregistré). */
    val published: Boolean = false,
    val locating: Boolean = false,
    /** Résultat de « Utiliser ma position ». */
    val placeNote: String? = null,
    val placeError: String? = null,
)

class StorefrontViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = StorefrontRepository(application)
    private val _state = MutableStateFlow(StorefrontUiState(trade = ShopStore.current(application).trade))
    val state: StateFlow<StorefrontUiState> = _state.asStateFlow()

    init { load() }

    fun load() {
        _state.update { it.copy(loading = true, loadError = null) }
        viewModelScope.launch {
            when (val r = repository.load()) {
                is StorefrontResult.Success -> _state.update { it.with(r.value) }
                is StorefrontResult.Failure -> _state.update { it.copy(loading = false, loadError = r.message) }
            }
        }
    }

    fun update(transform: (StorefrontForm) -> StorefrontForm) =
        _state.update { it.copy(form = transform(it.form), error = null, saved = false) }

    fun save() {
        val s = _state.value
        if (s.saving || s.loading) return
        _state.update { it.copy(saving = true, error = null, saved = false) }
        viewModelScope.launch {
            when (val r = repository.save(s.form)) {
                is StorefrontResult.Success -> _state.update { it.with(r.value).copy(saving = false, saved = true) }
                is StorefrontResult.Failure -> _state.update { it.copy(saving = false, error = r.message) }
            }
        }
    }

    fun changePlace(text: String) {
        update { it.copy(place = text) }
        _state.update { it.copy(placeNote = null, placeError = null) }
    }

    fun placeProblem(message: String) = _state.update { it.copy(placeNote = null, placeError = message) }

    /** Autorisation déjà accordée par l'écran. */
    fun locate() {
        if (_state.value.locating) return
        if (!ShopLocator.isOn(getApplication())) return placeProblem("Activez la localisation du téléphone, puis réessayez.")
        _state.update { it.copy(locating = true, placeNote = null, placeError = null) }
        viewModelScope.launch {
            val found = ShopLocator.find(getApplication())
            if (found == null) {
                _state.update { it.copy(locating = false, placeError = "Position introuvable. Réessayez près d'une fenêtre ou dehors.") }
                return@launch
            }
            val meters = found.accuracy.roundToInt()
            val advice = if (meters > 50) " C'est peu précis : réessayez dehors." else ""
            update { it.copy(place = Place.of(found.latitude, found.longitude).toString()) }
            _state.update { it.copy(locating = false, placeNote = "Position prise, à $meters m près.$advice Touchez « Enregistrer » pour la publier.") }
        }
    }

    private fun StorefrontUiState.with(row: StorefrontRow) =
        copy(loading = false, form = StorefrontForm.of(row), slug = row.slug.orEmpty(), phone = row.phone, published = row.online,
            placeNote = null, placeError = null)
}
