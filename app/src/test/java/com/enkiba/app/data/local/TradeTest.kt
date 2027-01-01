package com.enkiba.app.data.local

import org.junit.Assert.assertEquals
import org.junit.Test

class TradeTest {

    @Test
    fun absentConnuEtInconnu() {
        assertEquals(Trade.ELECTRICAL, Trade.of(null))
        Trade.entries.forEach { assertEquals(it, Trade.of(it.code)) }
        assertEquals(Trade.GENERAL, Trade.of("boulangerie"))
    }
}
