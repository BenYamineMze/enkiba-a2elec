package com.enkiba.app.ui.storefront

import com.enkiba.app.models.ProductVisibilityRow
import com.enkiba.app.models.StorefrontRow
import com.google.gson.Gson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StorefrontFormTest {

    @Test
    fun horsLigneParDefaut() = assertFalse(StorefrontForm().online)

    @Test
    fun valeursEnvoyeesSansEspaces() = assertEquals(
        mapOf(
            "storefront_online" to true, "storefront_title" to "Tout pour l'électricité",
            "opening_hours" to "Lundi\n8 h", "storefront_show_stock" to false,
            "geo_lat" to null, "geo_lng" to null, "announcements" to emptyList<Any>(),
            "social_tiktok" to null, "social_facebook" to null, "social_instagram" to null,
        ),
        StorefrontForm(true, " Tout pour l'électricité ", "Lundi\n8 h\n", false).toFields(),
    )

    @Test
    fun reponseDuServeur() {
        val json = """{"slug":"a2elec","phone":"","storefront_online":true,"storefront_title":"","opening_hours":"8 h","storefront_show_stock":false}"""
        val row = Gson().fromJson(json, StorefrontRow::class.java)
        assertEquals("a2elec", row.slug)
        assertEquals(StorefrontForm(online = true, hours = "8 h", showStock = false, socials = Network.entries.associateWith { "" }), StorefrontForm.of(row))

        val product = Gson().fromJson("""{"storefront_visible":false,"shops":{"storefront_online":true}}""", ProductVisibilityRow::class.java)
        assertFalse(product.visible)
        assertTrue(product.shop!!.online)
    }

    @Test
    fun conseilTelephone() {
        assertNotNull(StorefrontForm.phoneAdvice(null))
        assertNotNull(StorefrontForm.phoneAdvice("0612345678")) // ambigu : pas d'indicatif
        assertNull(StorefrontForm.phoneAdvice("333 12 34"))
        assertNull(StorefrontForm.phoneAdvice("+269 333 12 34"))
    }
}
