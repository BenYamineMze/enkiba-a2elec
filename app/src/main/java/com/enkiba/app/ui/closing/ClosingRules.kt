package com.enkiba.app.ui.closing

import com.enkiba.app.ui.stats.MonthKey
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** Dates de la clôture (sans Android : testées en unitaire). */
object ClosingRules {

    /** Fin exclue d'une clôture « jusqu'au [day] inclus » : le lendemain à 0 h, heure locale. */
    fun endExclusive(day: Date, zone: TimeZone): Date = Calendar.getInstance(zone).apply {
        time = day
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        add(Calendar.DAY_OF_MONTH, 1)
    }.time

    /** Dernier jour du mois précédent et 31 décembre de l'année précédente (choix proposés). */
    fun lastDayOfPreviousMonth(now: Date, zone: TimeZone): Date = Calendar.getInstance(zone).apply {
        time = now
        set(Calendar.DAY_OF_MONTH, 1)
        add(Calendar.DAY_OF_MONTH, -1)
    }.time

    fun lastDayOfPreviousYear(now: Date, zone: TimeZone): Date = Calendar.getInstance(zone).apply {
        time = now
        set(Calendar.MONTH, Calendar.JANUARY)
        set(Calendar.DAY_OF_MONTH, 1)
        add(Calendar.DAY_OF_MONTH, -1)
    }.time

    /** Le sélecteur de date renvoie minuit UTC : même jour calendaire, à midi heure locale. */
    fun localDayFromUtcMidnight(utcMillis: Long, zone: TimeZone): Date {
        val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = utcMillis }
        return Calendar.getInstance(zone).apply {
            clear()
            set(utc.get(Calendar.YEAR), utc.get(Calendar.MONTH), utc.get(Calendar.DAY_OF_MONTH), 12, 0)
        }.time
    }

    /** Format des requêtes locales (sale_date >= … < …) : « yyyy-MM-ddTHH:mm » en UTC. */
    fun toLocalQuery(instant: Date): String = utc("yyyy-MM-dd'T'HH:mm").format(instant)

    fun toIsoUtc(instant: Date): String = utc("yyyy-MM-dd'T'HH:mm:ss'Z'").format(instant)

    /** « 30/11/2026 » */
    fun dayLabel(day: Date, zone: TimeZone): String = SimpleDateFormat("dd/MM/yyyy", Locale.FRENCH).apply { timeZone = zone }.format(day)

    /** « 2026-11-30 » pour les noms de fichiers. */
    fun fileStamp(day: Date, zone: TimeZone): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = zone }.format(day)

    /** Ventes nettes groupées par mois local, du plus ancien au plus récent : (« novembre 2026 », nombre, net). */
    fun byMonth(sales: List<Pair<Date?, Double>>, zone: TimeZone): List<Triple<String, Int, Double>> {
        val cal = Calendar.getInstance(zone)
        return sales.mapNotNull { (d, net) -> d?.let { cal.time = it; MonthKey(cal.get(Calendar.YEAR), cal.get(Calendar.MONTH)) to net } }
            .groupBy({ it.first }, { it.second })
            .toSortedMap(compareBy<MonthKey>({ it.year }, { it.month }))
            .map { (m, nets) -> Triple("${m.longLabel.replaceFirstChar { it.uppercase() }} ${m.year}", nets.size, nets.sum()) }
    }

    private fun utc(pattern: String) = SimpleDateFormat(pattern, Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
}
