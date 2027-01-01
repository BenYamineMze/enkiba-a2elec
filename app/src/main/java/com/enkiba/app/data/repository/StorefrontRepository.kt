package com.enkiba.app.data.repository

import android.content.Context
import android.util.Log
import com.enkiba.app.api.RetrofitClient
import com.enkiba.app.models.ProductVisibilityRow
import com.enkiba.app.models.StorefrontRow
import com.enkiba.app.ui.storefront.InvalidInput
import com.enkiba.app.ui.storefront.StorefrontForm
import com.enkiba.app.utils.NetworkUtils
import com.enkiba.app.utils.SessionManager
import com.google.gson.GsonBuilder
import com.google.gson.JsonParseException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import retrofit2.Response
import retrofit2.awaitResponse
import java.io.IOException

sealed interface StorefrontResult<out T> {
    data class Success<T>(val value: T) : StorefrontResult<T>
    data class Failure(val message: String) : StorefrontResult<Nothing>
}

/**
 * Site vitrine (admin) : réglages lus et modifiés sur le serveur, sans copie locale,
 * car ils n'ont d'effet que sur le site.
 */
class StorefrontRepository(context: Context) {

    private val appContext = context.applicationContext
    private val session = SessionManager(appContext)
    private val api get() = RetrofitClient.getSupabaseService(appContext)

    suspend fun load(): StorefrontResult<StorefrontRow> =
        firstRow { shop -> api.getStorefront("eq.$shop", SELECT).awaitResponse() }

    suspend fun save(form: StorefrontForm): StorefrontResult<StorefrontRow> {
        // Valeurs vides écrites aussi : le convertisseur de l'app les saute, et un lien retiré resterait en ligne
        val fields = try {
            GsonBuilder().serializeNulls().create().toJson(form.toFields()).toRequestBody("application/json".toMediaType())
        } catch (e: InvalidInput) {
            return StorefrontResult.Failure(e.message)
        }
        return firstRow { shop -> api.updateStorefront("eq.$shop", SELECT, fields).awaitResponse() }
    }

    /** Échec aussi quand l'article n'est pas encore synchronisé. */
    suspend fun productVisibility(productId: String): StorefrontResult<ProductVisibilityRow> =
        firstRow { shop -> api.getProductVisibility("eq.$productId", "eq.$shop", PRODUCT_SELECT).awaitResponse() }

    suspend fun setProductVisible(productId: String, visible: Boolean): StorefrontResult<ProductVisibilityRow> =
        firstRow { shop ->
            api.updateProductVisibility("eq.$productId", "eq.$shop", PRODUCT_SELECT, mapOf("storefront_visible" to visible)).awaitResponse()
        }

    /** Première ligne renvoyée ; aucune ligne = la policy a refusé, ou la ligne n'existe pas. */
    private suspend fun <T> firstRow(call: suspend (shopId: String) -> Response<List<T>>): StorefrontResult<T> =
        withContext(Dispatchers.IO) {
            val shopId = session.shopId ?: return@withContext StorefrontResult.Failure("Session invalide")
            if (!NetworkUtils.isOnline(appContext)) {
                return@withContext StorefrontResult.Failure("Une connexion internet est nécessaire")
            }
            try {
                val res = call(shopId)
                res.body()?.firstOrNull()?.let { return@withContext StorefrontResult.Success(it) }
                Log.w(TAG, "Site vitrine : code ${res.code()} ${res.errorBody()?.string()}")
                StorefrontResult.Failure("Le serveur a refusé la demande")
            } catch (e: IOException) {
                StorefrontResult.Failure("Erreur réseau")
            } catch (e: JsonParseException) {
                Log.e(TAG, "Réponse illisible : ${e.message}")
                StorefrontResult.Failure("Réponse du serveur illisible")
            }
        }

    private companion object {
        const val TAG = "StorefrontRepository"
        const val SELECT = "slug,phone,storefront_online,storefront_title,opening_hours,storefront_show_stock," +
            "geo_lat,geo_lng,announcements,social_tiktok,social_facebook,social_instagram"
        const val PRODUCT_SELECT = "storefront_visible,shops(storefront_online)"
    }
}
