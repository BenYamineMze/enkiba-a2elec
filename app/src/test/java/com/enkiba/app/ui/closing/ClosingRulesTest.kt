package com.enkiba.app.ui.closing

import org.junit.Assert.assertEquals
import org.junit.Test
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class ClosingRulesTest {

    private val moroni = TimeZone.getTimeZone("Indian/Comoro") // UTC+3
    private fun local(s: String) = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).apply { timeZone = moroni }.parse(s)!!

    @Test
    fun finExclueLeLendemainAMinuitLocal() {
        val end = ClosingRules.endExclusive(local("2026-11-30 15:20"), moroni)
        assertEquals("2026-11-30T21:00", ClosingRules.toLocalQuery(end))       // 1er déc. 0 h à Moroni
        assertEquals("2026-11-30T21:00:00Z", ClosingRules.toIsoUtc(end))
    }

    @Test
    fun choixProposes() {
        val now = local("2026-12-06 10:00")
        assertEquals("30/11/2026", ClosingRules.dayLabel(ClosingRules.lastDayOfPreviousMonth(now, moroni), moroni))
        assertEquals("31/12/2025", ClosingRules.dayLabel(ClosingRules.lastDayOfPreviousYear(now, moroni), moroni))
    }

    @Test
    fun jourDuSelecteur() {
        // 30/11/2026 à minuit UTC : le même jour en heure locale
        val day = ClosingRules.localDayFromUtcMidnight(1795996800000L, moroni)
        assertEquals("30/11/2026", ClosingRules.dayLabel(day, moroni))
    }

    @Test
    fun ventesParMois() {
        val months = ClosingRules.byMonth(
            listOf(local("2026-11-02 10:00") to 1000.0, local("2026-10-31 23:30") to 500.0, local("2026-11-20 09:00") to 250.0, null to 99.0),
            moroni,
        )
        assertEquals(listOf("Octobre 2026", "Novembre 2026"), months.map { it.first })
        assertEquals(2, months[1].second)
        assertEquals(1250.0, months[1].third, 0.001)
    }
}
