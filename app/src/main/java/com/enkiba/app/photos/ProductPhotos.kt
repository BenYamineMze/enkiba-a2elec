package com.enkiba.app.photos

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Log
import android.util.LruCache
import com.enkiba.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * Photos des articles : téléchargées une fois, puis lues sur le téléphone (donc hors ligne).
 * Un nom de fichier n'est jamais réutilisé par le serveur : une photo gardée reste toujours juste.
 */
object ProductPhotos {

    private const val TAG = "ProductPhotos"
    private const val MAX_BYTES = 200 * 1024L

    // Même forme que la contrainte du serveur : le nom sert aussi de nom de fichier local
    private val PATH = Regex("[0-9a-f-]{36}/[0-9a-f-]{36}\\.(webp|jpg)")

    private val memory = object : LruCache<String, Bitmap>((Runtime.getRuntime().maxMemory() / 10).toInt()) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }

    // Photos publiques : ni jeton ni clé. Quelques téléchargements à la fois seulement
    private val http by lazy {
        OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS).build()
    }
    private val slots = Semaphore(4)

    fun isValid(path: String?): Boolean = path != null && PATH.matches(path)

    /** Photo déjà en mémoire : affichée sans attendre quand la liste défile. */
    fun cached(path: String?, small: Boolean): Bitmap? = path?.let { memory.get(key(it, small)) }

    /** Photo de l'article, ou null (aucune photo, hors ligne et jamais chargée, fichier illisible). */
    suspend fun load(context: Context, path: String?, small: Boolean): Bitmap? {
        if (path == null || !isValid(path)) return null
        cached(path, small)?.let { return it }
        return withContext(Dispatchers.IO) {
            val file = fileOf(context, path)
            if (!file.exists()) slots.withPermit { if (!file.exists()) download(path, file) }
            if (!file.exists()) return@withContext null
            // Petite vignette : deux fois moins large, quatre fois moins de mémoire
            val bitmap = BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = if (small) 2 else 1 })
            if (bitmap == null) file.delete() else memory.put(key(path, small), bitmap)
            bitmap
        }
    }

    /** Photo que ce téléphone vient d'envoyer : inutile de la retélécharger. */
    fun store(context: Context, path: String, bytes: ByteArray) {
        if (isValid(path)) write(fileOf(context, path), bytes)
    }

    fun forget(context: Context, path: String?) {
        if (path == null || !isValid(path)) return
        memory.remove(key(path, true))
        memory.remove(key(path, false))
        fileOf(context, path).delete()
    }

    private fun key(path: String, small: Boolean) = if (small) "$path#s" else path

    private fun fileOf(context: Context, path: String) = File(context.cacheDir, "photos/${path.replace('/', '_')}")

    private fun download(path: String, file: File) {
        try {
            val url = "${BuildConfig.SUPABASE_URL}storage/v1/object/public/products/$path"
            http.newCall(Request.Builder().url(url).build()).execute().use { res ->
                val body = res.body
                if (!res.isSuccessful || body == null || body.contentLength() > MAX_BYTES) {
                    Log.w(TAG, "Photo non reçue (code ${res.code})")
                    return
                }
                write(file, body.bytes())
            }
        } catch (e: IOException) {
            Log.w(TAG, "Photo non reçue : ${e.message}")
        }
    }

    /** Écrit à côté puis renomme : une coupure ne laisse jamais une photo à moitié écrite. */
    private fun write(file: File, bytes: ByteArray) {
        file.parentFile?.mkdirs()
        val part = File.createTempFile("photo", ".part", file.parentFile)
        part.writeBytes(bytes)
        if (!part.renameTo(file)) part.delete()
    }
}
