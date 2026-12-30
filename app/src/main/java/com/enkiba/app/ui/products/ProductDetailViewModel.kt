package com.enkiba.app.ui.products

import android.app.Application
import android.graphics.Bitmap
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.enkiba.app.data.repository.ProductFormRepository
import com.enkiba.app.data.repository.StorefrontRepository
import com.enkiba.app.data.repository.StorefrontResult
import com.enkiba.app.models.Product
import com.enkiba.app.utils.QrUtils
import com.enkiba.app.utils.SessionManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class ProductDetailUiState(
    val loading: Boolean = true,
    val product: Product? = null,
    val qr: Bitmap? = null,
    val isAdmin: Boolean = false,
    val notFound: Boolean = false,
    /** Prix d'achat (admins seulement ; null = non renseigné). */
    val cost: Double? = null,
    /** Présence sur le site vitrine ; null si la boutique n'est pas en ligne, ou sans connexion. */
    val site: SiteVisibility? = null,
)

data class SiteVisibility(val visible: Boolean, val saving: Boolean = false, val error: String? = null)

class ProductDetailViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = ProductFormRepository(application)
    private val storefront = StorefrontRepository(application)

    private val _state = MutableStateFlow(ProductDetailUiState(isAdmin = SessionManager(application).isAdmin))
    val state: StateFlow<ProductDetailUiState> = _state.asStateFlow()

    /** (Re)charge l'article : rappelé au retour d'une modification ou d'une vente. */
    fun load(productId: String) {
        viewModelScope.launch {
            val p = repository.load(productId)
            val cost = if (_state.value.isAdmin) repository.cost(productId) else null
            val qr = p?.qr_code?.takeIf { it.isNotBlank() }?.let { code ->
                withContext(Dispatchers.Default) {
                    runCatching { QrUtils.generateQrBitmap(code) }.onFailure { Log.e("ProductDetail", "QR : ${it.message}") }.getOrNull()
                }
            }
            _state.update { it.copy(loading = false, product = p, cost = cost, qr = qr ?: it.qr, notFound = p == null || p.deletedAt != null) }
        }
        if (_state.value.isAdmin) viewModelScope.launch {
            val row = (storefront.productVisibility(productId) as? StorefrontResult.Success)?.value ?: return@launch
            _state.update { it.copy(site = if (row.shop?.online == true) SiteVisibility(row.visible) else null) }
        }
    }

    /** Affiche ou retire l'article du site ; l'interrupteur revient en arrière si le serveur refuse. */
    fun setVisible(visible: Boolean) {
        val id = _state.value.product?.id ?: return
        val before = _state.value.site ?: return
        if (before.saving) return
        _state.update { it.copy(site = SiteVisibility(visible, saving = true)) }
        viewModelScope.launch {
            val after = when (val r = storefront.setProductVisible(id, visible)) {
                is StorefrontResult.Success -> SiteVisibility(r.value.visible)
                is StorefrontResult.Failure -> before.copy(error = r.message)
            }
            _state.update { it.copy(site = after) }
        }
    }
}
