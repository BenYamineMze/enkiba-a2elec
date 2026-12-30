package com.enkiba.app.ui.storefront

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.enkiba.app.data.repository.StorefrontRepository
import com.enkiba.app.data.repository.StorefrontResult
import com.enkiba.app.models.StorefrontRow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class StorefrontUiState(
    val loading: Boolean = true,
    /** Le chargement a échoué : rien à modifier tant qu'on ne connaît pas les réglages actuels. */
    val loadError: String? = null,
    val form: StorefrontForm = StorefrontForm(),
    val slug: String = "",
    val phone: String? = null,
    val saving: Boolean = false,
    val error: String? = null,
    val saved: Boolean = false,
)

class StorefrontViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = StorefrontRepository(application)
    private val _state = MutableStateFlow(StorefrontUiState())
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

    private fun StorefrontUiState.with(row: StorefrontRow) =
        copy(loading = false, form = StorefrontForm.of(row), slug = row.slug.orEmpty(), phone = row.phone)
}
