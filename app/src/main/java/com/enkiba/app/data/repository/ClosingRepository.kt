package com.enkiba.app.data.repository

import android.content.Context
import com.enkiba.app.api.RetrofitClient
import com.enkiba.app.data.local.AppDatabase
import com.enkiba.app.data.local.LocalShopData
import com.enkiba.app.data.local.ShopStore
import com.enkiba.app.models.ClosingRow
import com.enkiba.app.pdf.EnkibaPdf
import com.enkiba.app.pdf.PdfFolder
import com.enkiba.app.pdf.PdfText
import com.enkiba.app.ui.closing.ClosingRules
import com.enkiba.app.ui.components.parseIsoDate
import com.enkiba.app.ui.stats.marginStats
import com.enkiba.app.ui.users.serverErrorMessage
import com.enkiba.app.utils.FileShare
import com.enkiba.app.utils.NetworkUtils
import com.enkiba.app.utils.SessionManager
import com.enkiba.app.utils.SynchronizationManager
import com.google.gson.JsonObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.asRequestBody
import retrofit2.awaitResponse
import java.io.File
import java.io.IOException
import java.util.Date
import java.util.TimeZone
import java.util.UUID
import kotlin.coroutines.resume

/** Ce qu'une clôture jusqu'à une date archiverait (vu par ce téléphone). */
data class ClosingPreview(val salesCount: Int, val net: Double, val firstSale: String?)

/** Fichiers produits par une clôture (gardés aussi sur le serveur). */
data class ClosingFiles(val excel: File, val pdf: File?)

/**
 * Clôture de période (admin) : archive les ventes, retours et devis clos d'avant une date.
 * Le classeur Excel et le PDF récapitulatif sont créés sur le téléphone puis rangés dans le
 * stockage privé du serveur, d'où ils peuvent être retéléchargés.
 */
class ClosingRepository(context: Context) {

    private val appContext = context.applicationContext
    private val db = AppDatabase.get(appContext)
    private val session = SessionManager(appContext)
    private val api get() = RetrofitClient.getSupabaseService(appContext)
    private val exports = ExportRepository(appContext)

    suspend fun closings(): TeamResult<List<ClosingRow>> = call {
        val res = api.getClosings("eq.${session.shopId}", "id,closed_until,sales_count,created_at,reopened_at", "closed_until.desc").awaitResponse()
        val body = res.body()
        if (res.isSuccessful && body != null) TeamResult.Ok(body) else TeamResult.Failure(serverErrorMessage(res.code(), res.errorBody()?.string()))
    }

    /** [until] : instant de fin (exclu), au format local « yyyy-MM-ddTHH:mm » UTC. */
    suspend fun preview(until: String): ClosingPreview = withContext(Dispatchers.IO) {
        val dao = db.archiveDao()
        ClosingPreview(dao.salesBefore(until), dao.netBefore(until), dao.firstSaleBefore(until))
    }

    /**
     * Clôture jusqu'à [untilDay] inclus (jour local). Tout doit être envoyé avant : sinon une vente
     * de la période manquerait au classeur.
     */
    suspend fun close(untilDay: Date, zone: TimeZone = TimeZone.getDefault()): TeamResult<ClosingFiles> {
        if (!NetworkUtils.isOnline(appContext)) return TeamResult.Failure(OFFLINE)
        syncAndWait()
        if (withContext(Dispatchers.IO) { LocalShopData.pendingChanges(appContext) } > 0) {
            return TeamResult.Failure("Des ventes ou modifications n'ont pas encore été envoyées. Réessayez dans un instant.")
        }
        val until = ClosingRules.endExclusive(untilDay, zone)
        val untilLocal = ClosingRules.toLocalQuery(until)
        val label = "Jusqu'au ${ClosingRules.dayLabel(untilDay, zone)} inclus"
        val shop = ShopStore.get(appContext, session.shopId)
        val id = UUID.randomUUID().toString()
        val stamp = ClosingRules.fileStamp(untilDay, zone)

        // 1. Fichiers, calculés avant l'archivage (les lignes quittent ensuite le téléphone)
        val files = withContext(Dispatchers.IO) {
            val excel = exports.exportRange(EPOCH, untilLocal, label, "Cloture_${PdfText.safeFilePart(shop.name)}_$stamp.xlsx")
            val sales = db.exportDao().sales(EPOCH, untilLocal).filter { it.deletedAt == null }
            val months = ClosingRules.byMonth(sales.map { parseIsoDate(it.saleDate) to it.totalPrice - it.refunded }, zone)
            val m = marginStats(db.costDao().marginRowsBetween(EPOCH, untilLocal))
            val pdf = EnkibaPdf.closingReport(
                appContext, shop, label, months,
                gross = sales.sumOf { it.totalPrice }, refunds = sales.sumOf { it.refunded },
                margin = m.margin.takeIf { m.hasData }, salesCount = sales.size,
            )
            ClosingFiles(excel, pdf)
        }

        // 2. Rangés sur le serveur avant la clôture (un fichier orphelin est sans danger)
        val upload = call {
            val excelRes = api.uploadClosingFile(path(id, "xlsx"), "true", files.excel.asRequestBody(FileShare.MIME_XLSX.toMediaType())).awaitResponse()
            if (!excelRes.isSuccessful) return@call TeamResult.Failure("Le classeur n'a pas pu être envoyé (code ${excelRes.code()})")
            files.pdf?.let { pdf ->
                val pdfRes = api.uploadClosingFile(path(id, "pdf"), "true", pdf.asRequestBody("application/pdf".toMediaType())).awaitResponse()
                if (!pdfRes.isSuccessful) return@call TeamResult.Failure("Le PDF n'a pas pu être envoyé (code ${pdfRes.code()})")
            }
            TeamResult.Ok(Unit)
        }
        if (upload is TeamResult.Failure) return upload

        // 3. Archivage sur le serveur, puis synchro : les lignes archivées quittent le téléphone
        val closed = call {
            val body = JsonObject().apply {
                addProperty("p_id", id)
                addProperty("p_shop", session.shopId)
                addProperty("p_until", ClosingRules.toIsoUtc(until))
            }
            val res = api.closePeriod(body).awaitResponse()
            if (res.isSuccessful) TeamResult.Ok(Unit) else TeamResult.Failure(closingError(res.code(), res.errorBody()?.string()))
        }
        if (closed is TeamResult.Failure) return closed
        syncAndWait()
        return TeamResult.Ok(files)
    }

    /** Rouvre la dernière clôture : ses ventes reviennent dans l'app à la synchro. */
    suspend fun reopen(id: String): TeamResult<Unit> {
        val r = call {
            val res = api.reopenPeriod(JsonObject().apply { addProperty("p_id", id) }).awaitResponse()
            if (res.isSuccessful) TeamResult.Ok(Unit) else TeamResult.Failure(closingError(res.code(), res.errorBody()?.string()))
        }
        if (r is TeamResult.Ok) syncAndWait()
        return r
    }

    /** Retélécharge le classeur (xlsx) ou le PDF d'une clôture. */
    suspend fun download(closing: ClosingRow, extension: String): TeamResult<File> = call {
        val res = api.downloadClosingFile(path(closing.id, extension)).awaitResponse()
        val body = res.body()
        if (!res.isSuccessful || body == null) return@call TeamResult.Failure(
            if (res.code() == 400 || res.code() == 404) "Fichier introuvable sur le serveur" else "Téléchargement impossible (code ${res.code()})",
        )
        val day = parseIsoDate(closing.closedUntil)?.let { Date(it.time - 1) } ?: Date()
        val folder = if (extension == "pdf") PdfFolder.REPORTS else PdfFolder.EXPORTS
        val file = folder.file(appContext, "Cloture_${ClosingRules.fileStamp(day, TimeZone.getDefault())}.$extension")
        body.byteStream().use { input -> file.outputStream().use { input.copyTo(it) } }
        TeamResult.Ok(file)
    }

    private fun path(id: String, extension: String) = "${session.shopId}/$id.$extension"

    private fun closingError(code: Int, body: String?): String = when {
        body.orEmpty().contains("already_closed") -> "Cette période est déjà clôturée : choisissez une date plus récente"
        body.orEmpty().contains("future_date") -> "La date de clôture ne peut pas être dans le futur"
        body.orEmpty().contains("not_last") -> "Seule la dernière clôture peut être rouverte"
        else -> serverErrorMessage(code, body)
    }

    private suspend fun <T> call(block: suspend () -> TeamResult<T>): TeamResult<T> = withContext(Dispatchers.IO) {
        if (!NetworkUtils.isOnline(appContext)) return@withContext TeamResult.Failure(OFFLINE)
        try {
            block()
        } catch (e: IOException) {
            TeamResult.Failure("Erreur réseau : réessayez")
        }
    }

    private suspend fun syncAndWait() = suspendCancellableCoroutine { cont ->
        SynchronizationManager(appContext).startSynchronization { if (cont.isActive) cont.resume(Unit) }
    }

    companion object {
        const val OFFLINE = "Connexion internet nécessaire pour la clôture"
        private const val EPOCH = "1970-01-01T00:00"
    }
}
