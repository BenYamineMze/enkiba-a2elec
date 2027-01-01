package com.enkiba.app.ui.house

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.enkiba.app.data.repository.ProductsRepository
import com.enkiba.app.data.repository.StorefrontRepository
import com.enkiba.app.data.repository.StorefrontResult
import com.enkiba.app.ui.storefront.InvalidInput
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class HouseUiState(
    val loading: Boolean = true,
    /** Le chargement a échoué : rien à modifier, on écraserait le réglage actuel. */
    val loadError: String? = null,
    val online: Boolean = true,
    /** La boutique n'a rien réglé. */
    val original: Boolean = true,
    val projects: List<SavedProject> = emptyList(),
    val catalog: List<SiteProduct> = emptyList(),
    /** Ordre en cours de changement, pas encore enregistré. */
    val order: List<SavedProject>? = null,
    /** Projet ouvert ; [start] : tel qu'il était à l'ouverture. */
    val draft: SavedProject? = null,
    val start: SavedProject? = null,
    val busy: Boolean = false,
    val error: String? = null,
    val message: String? = null,
) {
    val isNew get() = draft != null && projects.none { it.id == draft.id }
}

class HouseViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = StorefrontRepository(application)
    private val products = ProductsRepository(application)
    private val _state = MutableStateFlow(HouseUiState())
    val state: StateFlow<HouseUiState> = _state.asStateFlow()

    init { load() }

    fun load() {
        _state.update { it.copy(loading = true, loadError = null) }
        viewModelScope.launch {
            when (val r = repository.loadHouse()) {
                is StorefrontResult.Success -> {
                    val (row, hidden) = r.value
                    val catalog = House.siteProducts(products.load(), hidden, row.showStock)
                    val saved = House.read(row.house)
                    _state.update { it.copy(loading = false, online = row.online, original = saved == null, projects = House.all(saved), catalog = catalog) }
                }
                is StorefrontResult.Failure -> _state.update { it.copy(loading = false, loadError = r.message) }
            }
        }
    }

    /** Toute la maison est écrite d'un coup ; [then] s'applique seulement si le serveur a accepté. */
    private fun save(house: List<SavedProject>?, message: String, then: (HouseUiState) -> HouseUiState = { it }) {
        if (_state.value.busy) return
        _state.update { it.copy(busy = true, error = null, message = null) }
        viewModelScope.launch {
            when (val r = repository.saveHouse(house?.let(House::write))) {
                is StorefrontResult.Success -> {
                    val saved = House.read(r.value.house)
                    _state.update { then(it).copy(busy = false, message = message, online = r.value.online, original = saved == null, projects = House.all(saved)) }
                }
                is StorefrontResult.Failure -> fail(r.message)
            }
        }
    }

    private fun fail(message: String) = _state.update { it.copy(busy = false, error = message, message = null) }

    // --- Liste

    fun toggle(p: SavedProject) {
        val s = _state.value
        if (!p.on && House.shown(s.projects, s.catalog).size >= House.MAX_SHOWN) return fail(FULL)
        save(s.projects.map { if (it.id == p.id) it.copy(on = !it.on) else it }, if (p.on) "Projet retiré de la maison" else "Projet affiché dans la maison")
    }

    fun startOrder() = _state.update { it.copy(order = it.projects, error = null, message = null) }

    fun move(from: Int, by: Int) = _state.update { s ->
        val list = s.order?.toMutableList() ?: return@update s
        if (from + by !in list.indices) return@update s
        list.add(from + by, list.removeAt(from))
        s.copy(order = list)
    }

    fun saveOrder() {
        val order = _state.value.order ?: return
        if (order == _state.value.projects) return cancelOrder()
        save(order, "Ordre enregistré") { it.copy(order = null) }
    }

    fun cancelOrder() = _state.update { it.copy(order = null, error = null) }

    fun reset() = save(null, "La maison d'origine est revenue")

    // --- Projet ouvert

    fun open(p: SavedProject) = _state.update { it.copy(draft = p, start = p, error = null, message = null) }

    fun create() {
        val s = _state.value
        val place = freePlaces(s.projects, null).firstOrNull()
            ?: return fail("Tous les emplacements libres sont pris. Supprimez d'abord un projet que vous avez créé.")
        open(
            SavedProject(
                id = "perso-" + System.currentTimeMillis().toString(36), on = House.shown(s.projects, s.catalog).size < House.MAX_SHOWN,
                title = "", chip = "", text = "", place = place, icon = "tool", lines = emptyList(),
            ),
        )
    }

    fun change(transform: (SavedProject) -> SavedProject) = _state.update { s -> s.copy(draft = s.draft?.let(transform), error = null) }

    fun close() = _state.update { it.copy(draft = null, start = null, error = null) }

    fun saveDraft() {
        val s = _state.value
        val draft = s.draft ?: return
        val clean = try {
            House.clean(draft, s.catalog)
        } catch (e: InvalidInput) {
            return fail(e.message)
        }
        save(if (s.isNew) s.projects + clean else s.projects.map { if (it.id == clean.id) clean else it }, "Enregistré : la maison est à jour") {
            it.copy(draft = null, start = null)
        }
    }

    fun deleteDraft() {
        val s = _state.value
        val id = s.draft?.id ?: return
        save(s.projects.filter { it.id != id }, "Projet supprimé") { it.copy(draft = null, start = null) }
    }

    companion object {
        const val FULL = "${House.MAX_SHOWN} projets au plus : éteignez-en un d'abord"

        /** Emplacements qu'aucun autre projet créé n'occupe. */
        fun freePlaces(projects: List<SavedProject>, id: String?): List<String> {
            val taken = projects.filter { it.id != id }.mapNotNull { it.place }
            return House.PLACES.keys.filter { it !in taken }
        }
    }
}
