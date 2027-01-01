package com.enkiba.app.ui.storefront

import com.enkiba.app.models.Announcement
import com.enkiba.app.models.StorefrontRow
import com.google.gson.Gson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mêmes cas que les tests de l'app web (web/src/team/…test.ts). */
class StorefrontRulesTest {

    @Test
    fun annoncesNettoyees() {
        assertEquals(
            listOf(Announcement("Arrivage de câbles", null), Announcement("Promo", "2027-01-31")),
            News.clean(listOf(Announcement("  Arrivage\n de câbles ", ""), Announcement(" ", "2027-01-31"), Announcement("Promo", "2027-01-31"))),
        )
        assertThrows(InvalidInput::class.java) { News.clean(listOf(Announcement("x".repeat(81), null))) }
        assertThrows(InvalidInput::class.java) { News.clean(List(6) { Announcement("a", null) }) }
    }

    @Test
    fun annonceAfficheeSonDernierJour() {
        assertFalse(News.isOver(Announcement("a", "2027-01-31"), "2027-01-31"))
        assertTrue(News.isOver(Announcement("a", "2027-01-31"), "2027-02-01"))
        assertFalse(News.isOver(Announcement("a", null), "2027-02-01"))
    }

    @Test
    fun emojiJamaisCoupe() = assertEquals("x".repeat(79), News.limit("x".repeat(79) + "😀"))

    @Test
    fun positionLue() {
        assertEquals(Place(-11.70216, 43.25506), Place.parse(" -11.702161234, 43.25506 "))
        assertEquals(Place(-11.7, 43.25), Place.parse("(-11.7, 43.25)"))
        assertNull(Place.parse("  "))
        assertEquals("-11.70216, 43.25506", Place.parse("-11.70216, 43.25506").toString())
        assertEquals("0.00001, 43", Place(0.00001, 43.0).toString())
        for (bad in listOf("Moroni", "-11.7", "95, 43", "-11.7, 200", "-11,70216, 43,25506", "https://maps.app.goo.gl/x")) {
            assertThrows(bad, InvalidInput::class.java) { Place.parse(bad) }
        }
    }

    @Test
    fun reseauxAcceptes() {
        assertEquals("https://www.tiktok.com/@a2elec", Network.TIKTOK.parse(" @a2elec "))
        assertEquals("https://www.tiktok.com/@a2elec", Network.TIKTOK.parse("https://www.tiktok.com/@a2elec?_t=abc&_r=1"))
        assertEquals("https://vm.tiktok.com/ZMabc", Network.TIKTOK.parse("https://vm.tiktok.com/ZMabc/"))
        assertEquals("https://www.facebook.com/a2elec", Network.FACEBOOK.parse("facebook.com/a2elec"))
        assertEquals("https://www.facebook.com/profile.php?id=100012", Network.FACEBOOK.parse("https://m.facebook.com/profile.php?id=100012&ref=x"))
        assertEquals("https://www.facebook.com/share/18Ab", Network.FACEBOOK.parse("https://www.facebook.com/share/18Ab/?mibextid=x"))
        assertEquals("https://www.facebook.com/%C3%89lec", Network.FACEBOOK.parse("facebook.com/Élec"))
        assertEquals("https://www.instagram.com/a2.elec", Network.INSTAGRAM.parse("http://instagram.com/a2.elec/?igsh=abc"))
        assertNull(Network.INSTAGRAM.parse("  "))
    }

    @Test
    fun liensVersAilleursRefuses() {
        val bad = listOf(
            "https://exemple.com/a2elec", "https://facebook.com.exemple.com/x", "https://exemple-facebook.com/x", "javascript:alert(1)",
            "https://www.facebook.com/", "facebook.com", "https://www.facebook.com/profile.php", "deux mots", "https://www.tiktok.com/@a2elec",
            "https://facebook.com@exemple.com/x",
        )
        for (b in bad) assertThrows(b, InvalidInput::class.java) { Network.FACEBOOK.parse(b) }
    }

    @Test
    fun lienEnregistreReluSansChanger() {
        for ((n, t) in listOf(Network.TIKTOK to "@a", Network.FACEBOOK to "https://facebook.com/profile.php?id=5", Network.INSTAGRAM to "a.b")) {
            val link = n.parse(t)!!
            assertEquals(link, n.parse(link))
        }
    }

    @Test
    fun formulaireAllerRetour() {
        val json = """{"slug":"a","storefront_online":true,"storefront_show_stock":true,"geo_lat":-11.70216,"geo_lng":43.25506,
            "announcements":[{"text":"Promo","until":null}],"social_tiktok":"https://www.tiktok.com/@a","social_facebook":null}"""
        val form = StorefrontForm.of(Gson().fromJson(json, StorefrontRow::class.java))
        val fields = form.toFields()
        assertEquals(-11.70216, fields["geo_lat"])
        assertEquals(listOf(Announcement("Promo", null)), fields["announcements"])
        assertEquals("https://www.tiktok.com/@a", fields["social_tiktok"])
        // Champs vidés : envoyés à null, donc effacés sur le serveur
        val cleared = form.copy(place = "", socials = emptyMap()).toFields()
        assertTrue("geo_lat" in cleared && cleared["geo_lat"] == null)
        assertTrue("social_tiktok" in cleared && cleared["social_tiktok"] == null)
    }
}
