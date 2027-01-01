package com.enkiba.app.ui.products

import android.app.Application
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.enkiba.app.data.repository.ProductFormRepository
import com.enkiba.app.data.repository.ProductPhotoRepository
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
    /** Photo en cours de changement (admin) ; null si la feuille est fermée. */
    val photo: PhotoEditor? = null,
)

data class PhotoEditor(val preview: Bitmap? = null, val busy: String? = null, val error: String? = null)

data class SiteVisibility(val visible: Boolean, val saving: Boolean = false, val error: String? = null)

class ProductDetailViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = ProductFormRepository(application)
    private val storefront = StorefrontRepository(application)

    private val photos = ProductPhotoRepository(application)

    /** Nouvelle photo déjà réduite, envoyée seulement quand l'admin l'enregistre. */
    private var nextPhoto: ByteArray? = null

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

    fun openPhoto() {
        nextPhoto = null
        _state.update { it.copy(photo = PhotoEditor()) }
    }

    /** Un envoi commencé va au bout : la feuille reste ouverte jusqu'au résultat. */
    fun closePhoto() = _state.update { if (it.photo?.busy != null) it else it.copy(photo = null) }

    fun photoProblem(message: String) = editPhoto { it.copy(error = message) }

    fun pickPhoto(uri: Uri) {
        // Feuille recréée si Android a fermé l'app pendant la prise de vue
        _state.update { it.copy(photo = (it.photo ?: PhotoEditor()).copy(busy = "Préparation…", error = null)) }
        viewModelScope.launch {
            val bytes = photos.prepare(uri)
            if (bytes == null) {
                editPhoto { it.copy(busy = null, error = "Cette photo n'a pas pu être lue. Choisissez-en une autre.") }
                return@launch
            }
            nextPhoto = bytes
            val preview = withContext(Dispatchers.Default) { BitmapFactory.decodeByteArray(bytes, 0, bytes.size) }
            editPhoto { PhotoEditor(preview = preview) }
        }
    }

    fun savePhoto() = nextPhoto?.let { sendPhoto(it, "Envoi…") }

    fun removePhoto() = sendPhoto(null, "Retrait…")

    private fun sendPhoto(bytes: ByteArray?, busy: String) {
        val product = _state.value.product ?: return
        if (_state.value.photo == null || _state.value.photo?.busy != null) return
        editPhoto { it.copy(busy = busy, error = null) }
        viewModelScope.launch {
            val problem = photos.save(product, bytes)
            if (problem != null) {
                editPhoto { it.copy(busy = null, error = problem) }
                return@launch
            }
            nextPhoto = null
            val fresh = repository.load(product.id)
            _state.update { it.copy(product = fresh ?: it.product, photo = null) }
        }
    }

    private fun editPhoto(change: (PhotoEditor) -> PhotoEditor) = _state.update { s -> s.copy(photo = s.photo?.let(change)) }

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
