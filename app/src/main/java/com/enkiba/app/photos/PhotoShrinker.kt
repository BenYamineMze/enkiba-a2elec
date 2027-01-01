package com.enkiba.app.photos

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.util.Log
import java.io.ByteArrayOutputStream

/**
 * Photo réduite sur le téléphone avant l'envoi, avec les mêmes règles que l'app web :
 * carré pris au centre, sans les données de l'appareil photo (lieu, date), 30 Ko environ.
 */
object PhotoShrinker {

    /** Poids visé ; le serveur refuse au-delà de [LIMIT]. */
    const val TARGET = 30 * 1024
    const val LIMIT = 40 * 1024

    /** Du plus beau au plus léger : la qualité baisse d'abord, puis la taille. */
    val STEPS = listOf(480 to 75, 480 to 62, 480 to 50, 480 to 40, 400 to 45, 320 to 45, 320 to 30)

    /** Premier essai sous le poids visé, sinon le plus léger. */
    fun lightest(encode: (size: Int, quality: Int) -> ByteArray): ByteArray {
        var best: ByteArray? = null
        for ((size, quality) in STEPS) {
            val bytes = encode(size, quality)
            if (best == null || bytes.size < best.size) best = bytes
            if (bytes.size <= TARGET) return bytes
        }
        return best!!
    }

    /** @return la photo en WebP, ou null si l'image est illisible. */
    fun shrink(context: Context, uri: Uri): ByteArray? = try {
        readSquare(context, uri)?.let { square ->
            lightest { size, quality ->
                val scaled = if (size == square.width) square else Bitmap.createScaledBitmap(square, size, size, true)
                ByteArrayOutputStream().also { scaled.compress(webp(), quality, it) }.toByteArray()
            }
        }
    } catch (e: Exception) {
        Log.w("PhotoShrinker", "Photo illisible : ${e.message}")
        null
    } catch (e: OutOfMemoryError) {
        Log.w("PhotoShrinker", "Photo trop grande pour la mémoire")
        null
    }

    @Suppress("DEPRECATION")
    private fun webp() = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP

    /** Carré central de 480 points, redressé, sur fond blanc. */
    private fun readSquare(context: Context, uri: Uri): Bitmap? {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        val shortest = minOf(bounds.outWidth, bounds.outHeight)
        if (shortest <= 0) return null
        // Une photo de 12 millions de points n'est jamais chargée en entier
        var sample = 1
        while (shortest / (sample * 2) >= SIDE) sample *= 2
        val source = resolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: return null
        val turn = resolver.openInputStream(uri)?.use { runCatching { orientation(it) }.getOrNull() } ?: Matrix()

        val out = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888)
        val scale = SIDE.toFloat() / minOf(source.width, source.height)
        // Centre de l'image ramené à l'origine, redressé, agrandi, puis placé au centre du carré
        val matrix = Matrix().apply {
            postTranslate(-source.width / 2f, -source.height / 2f)
            postConcat(turn)
            postScale(scale, scale)
            postTranslate(SIDE / 2f, SIDE / 2f)
        }
        Canvas(out).apply {
            drawColor(Color.WHITE) // un fond transparent deviendrait noir
            drawBitmap(source, matrix, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        }
        source.recycle()
        return out
    }

    /** Sens de la photo noté par l'appareil : beaucoup de téléphones l'enregistrent couchée. */
    private fun orientation(input: java.io.InputStream): Matrix {
        val m = Matrix()
        when (ExifInterface(input).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> m.postScale(-1f, 1f)
            ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> m.postScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> { m.postRotate(90f); m.postScale(-1f, 1f) }
            ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f)
            ExifInterface.ORIENTATION_TRANSVERSE -> { m.postRotate(270f); m.postScale(-1f, 1f) }
            ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(270f)
        }
        return m
    }

    private const val SIDE = 480
}
