package com.enkiba.app.data.repository

import android.content.Context
import android.net.Uri
import android.util.Log
import com.enkiba.app.api.RetrofitClient
import com.enkiba.app.data.local.AppDatabase
import com.enkiba.app.models.Product
import com.enkiba.app.photos.PhotoShrinker
import com.enkiba.app.photos.ProductPhotos
import com.enkiba.app.utils.NetworkUtils
import com.enkiba.app.utils.SessionManager
import com.google.gson.JsonParseException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import retrofit2.awaitResponse
import java.io.IOException
import java.util.UUID

/** Photo d'un article (admin) : enregistrée en ligne, puis visible par l'équipe et sur le site. */
class ProductPhotoRepository(context: Context) {

    private val appContext = context.applicationContext
    private val session = SessionManager(appContext)
    private val dao = AppDatabase.get(appContext).productDao()
    private val api get() = RetrofitClient.getSupabaseService(appContext)

    /** Photo réduite, prête à l'envoi ; null si l'image est illisible. */
    suspend fun prepare(uri: Uri): ByteArray? = withContext(Dispatchers.Default) { PhotoShrinker.shrink(appContext, uri) }

    /**
     * Remplace la photo ; [photo] null la retire. L'ancienne est effacée du serveur : une seule
     * photo par article.
     * @return le message d'erreur, ou null si tout s'est bien passé.
     */
    suspend fun save(product: Product, photo: ByteArray?): String? = withContext(Dispatchers.IO) {
        val shop = session.shopId ?: return@withContext "Session invalide"
        if (!NetworkUtils.isOnline(appContext)) return@withContext "Une connexion internet est nécessaire"
        if (photo != null && photo.size > PhotoShrinker.LIMIT) {
            return@withContext "Cette photo reste trop lourde. Prenez l'article sur un fond simple."
        }
        val old = dao.getEntity(product.id)?.image
        val path = photo?.let { "$shop/${UUID.randomUUID()}.webp" }
        try {
            if (path != null) {
                val sent = api.uploadProductPhoto(path, photo.toRequestBody("image/webp".toMediaType())).awaitResponse()
                if (!sent.isSuccessful) {
                    Log.w(TAG, "Envoi refusé : code ${sent.code()} ${sent.errorBody()?.string()}")
                    return@withContext "Le serveur a refusé la photo"
                }
            }
            // Réponse perdue ici : l'article porte peut-être déjà la nouvelle photo, elle reste en ligne
            // JSON écrit à la main : le convertisseur de l'app saute les valeurs nulles, et la photo ne serait pas retirée
            val fields = """{"image":${path?.let { "\"$it\"" }}}""".toRequestBody("application/json".toMediaType())
            val saved = api.updateProductImage("eq.${product.id}", "eq.$shop", "id,image", fields).awaitResponse()
            if (saved.body().isNullOrEmpty()) {
                Log.w(TAG, "Photo non enregistrée : code ${saved.code()} ${saved.errorBody()?.string()}")
                if (path != null) deleteQuietly(path)
                return@withContext if (saved.isSuccessful) "L'article n'est pas encore sur le serveur. Synchronisez puis réessayez." else "Le serveur a refusé la demande"
            }
        } catch (e: IOException) {
            return@withContext "Erreur réseau"
        } catch (e: JsonParseException) {
            return@withContext "Réponse du serveur illisible"
        }
        if (path != null) ProductPhotos.store(appContext, path, photo)
        dao.setImage(product.id, path)
        if (old != null && ProductPhotos.isValid(old)) {
            deleteQuietly(old)
            ProductPhotos.forget(appContext, old)
        }
        null
    }

    /** Un fichier resté en trop ne gêne personne : l'échec est seulement noté. */
    private suspend fun deleteQuietly(path: String) {
        try {
            val res = api.deleteProductPhoto(path).awaitResponse()
            if (!res.isSuccessful) Log.w(TAG, "Ancienne photo non effacée : code ${res.code()} ${res.errorBody()?.string()}")
        } catch (e: IOException) {
            Log.w(TAG, "Ancienne photo non effacée : ${e.message}")
        }
    }

    private companion object {
        const val TAG = "ProductPhotoRepository"
    }
}
