package com.enkiba.app.ui.house

import com.enkiba.app.models.Product
import com.enkiba.app.ui.storefront.InvalidInput
import com.google.gson.JsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mêmes cas que le site (web/src/projects.test.ts et web/src/team/house.test.ts). */
class HouseRulesTest {

    private fun make(name: String, price: Int = 100, available: Boolean? = true) = SiteProduct(name, name, price = price.toDouble(), available = available)
    private val shop = listOf(
        make("Fil 1,5 mm² bleu", 27000), make("Fil 1,5 mm² gris", 20000), make("Fil 2,5 mm² rouge", 25000),
        make("Disjoncteur 10A ABB", 5000), make("Disjoncteur 10A Merlin Gerin", 4000, false), make("Disjoncteur 20A Hager", 8000),
        make("Disjoncteur différentiel 63A Hager", 40000), make("Différentiel 40A Hager", 21500),
        make("Interrupteur simple encastré", 3500), make("Interrupteur double en saillie", 5000), make("Prise RJ45", 4000), make("Câble 3G1,5 mm²", 80000),
    )

    private fun needs(id: String, list: List<SiteProduct> = shop, saved: List<SavedProject>? = null) =
        House.shown(House.all(saved), list).first { it.id == id }.needs.map { n -> "${n.name}: ${n.options.joinToString(", ") { it.label }}" }

    @Test
    fun trouveLesArticles() {
        assertEquals(
            listOf("Fil 1,5 mm²: bleu, gris", "Disjoncteur 10A ABB: Disjoncteur 10A ABB", "Interrupteur simple encastré: Interrupteur simple encastré"),
            needs("lampe"),
        )
        assertEquals(listOf("Différentiel 40A Hager: Différentiel 40A Hager", "Disjoncteur: 10A ABB, 20A Hager"), needs("tableau"))
    }

    @Test
    fun autresFaconsDEcrire() {
        val other = listOf("FIL 1.5 noir", "Disjoncteur Hager 10 A", "Câble 3G6 mm²", "Disjoncteur 32A ABB", "Câble 16 mm²", "Câble 3G2,5 mm²").map { make(it) }
        assertEquals(listOf("FIL 1.5 noir: FIL 1.5 noir", "Disjoncteur Hager 10 A: Disjoncteur Hager 10 A"), needs("lampe", other))
        assertEquals(listOf("Câble 3G6 mm²: Câble 3G6 mm²", "Disjoncteur 32A ABB: Disjoncteur 32A ABB"), needs("plaque", other))
    }

    @Test
    fun projetSansAssezDArticles() =
        assertEquals(listOf("lampe", "lumiere", "prise", "tableau"), House.shown(House.all(null), shop).map { it.id })

    @Test
    fun suitLeReglage() {
        val saved = listOf(
            SavedProject(
                "prise", true, title = "Une prise de plus",
                lines = listOf(
                    Line("fil"),
                    Line("disjoncteur", "Le disjoncteur", listOf("Disjoncteur 20A Hager", "Disjoncteur 10A ABB", "Disjoncteur 10A Merlin Gerin", "disparu"), "Disjoncteur 20A Hager"),
                ),
            ),
            SavedProject("lampe", false),
            SavedProject("perso-1", true, title = "Ventilateur", place = "plafond", icon = "fan", lines = listOf(Line(name = "La commande", items = listOf("Interrupteur simple encastré")))),
        )
        val list = House.shown(House.all(saved), shop)
        assertEquals(listOf("prise" to false, "perso-1" to true), list.map { it.id to it.own })
        assertEquals(listOf("Fil 2,5 mm² rouge: Fil 2,5 mm² rouge", "Le disjoncteur: Disjoncteur 20A Hager, Disjoncteur 10A ABB"), needs("prise", shop, saved))
        assertEquals("Disjoncteur 20A Hager", list[0].needs[1].proposed.name)
        assertEquals("Fil 1,5 mm² gris", House.shown(House.all(null), shop)[0].needs[0].proposed.name)
    }

    @Test
    fun articlesDisparus() =
        assertTrue(House.shown(listOf(SavedProject("prise", true, lines = listOf(Line(name = "La prise", items = listOf("disparu"))))), shop).isEmpty())

    @Test
    fun relitAvecPrudence() {
        assertNull(House.read(null))
        assertNull(House.read(JsonParser.parseString("{}")))
        val json = """[null,5,{"id":"inconnu","on":true},{"id":"prise","on":"oui","title":5,"lines":[null,{"items":[1,"a"]}]},{"id":"prise","on":true}]"""
        assertEquals(listOf(SavedProject("prise", false, lines = listOf(Line(items = listOf("a"))))), House.read(JsonParser.parseString(json)))
    }

    @Test
    fun ecritSeulementLeNecessaire() {
        val house = listOf(
            SavedProject("prise", true, text = ""),
            SavedProject("perso-1", false, title = "V", place = "mur", icon = "fan", lines = listOf(Line("fil"), Line(name = "L", items = listOf("a"), first = "a"))),
        )
        assertEquals(
            """[{"id":"prise","on":true,"text":""},{"id":"perso-1","on":false,"title":"V","place":"mur","icon":"fan","lines":[{"auto":"fil"},{"name":"L","items":["a"],"first":"a"}]}]""",
            House.write(house).toString(),
        )
        assertEquals(house, House.read(House.write(house)))
    }

    @Test
    fun projetJamaisVuEteint() {
        val all = House.all(listOf(SavedProject("prise", true)))
        assertEquals(House.ORIGINS.size, all.size)
        assertEquals(listOf("prise"), all.filter { it.on }.map { it.id })
    }

    private val small = listOf("Fil 2,5 mm² bleu", "Disjoncteur 20A Hager", "Prise simple encastrée").map { make(it, available = null) }
    private val own = SavedProject(
        "perso-1", true, "  Installer   un ventilateur ", "", " ", "plafond", "fan",
        listOf(Line(name = " La prise ", items = listOf("Prise simple encastrée"), first = "retiré")),
    )

    @Test
    fun enregistreSeulementCeQuiChange() {
        assertEquals(SavedProject("prise", true), House.clean(SavedProject("prise", true, title = "Ajouter une prise", chip = " ", lines = House.autoLines("prise")), small))
        assertEquals(SavedProject("prise", true, text = ""), House.clean(SavedProject("prise", true, text = ""), small))
        val lines = listOf(Line("fil"), Line("prise", "La prise", listOf("Prise simple encastrée"), "Prise simple encastrée"))
        assertEquals(SavedProject("prise", true, lines = lines), House.clean(SavedProject("prise", true, lines = lines), small))
        assertEquals(
            SavedProject("perso-1", true, "Installer un ventilateur", "Installer un ventilate", place = "plafond", icon = "fan", lines = listOf(Line(name = "La prise", items = listOf("Prise simple encastrée")))),
            House.clean(own, small).copy(text = null),
        )
    }

    @Test
    fun refuseUnProjetIncomplet() {
        assertThrows(InvalidInput::class.java) { House.clean(own.copy(title = " "), small) }
        assertThrows(InvalidInput::class.java) { House.clean(own.copy(lines = emptyList()), small) }
        assertNull(House.clean(own.copy(on = false, lines = emptyList()), small).lines)
        assertThrows(InvalidInput::class.java) { House.clean(SavedProject("rallonge", true), small) }
    }

    @Test
    fun catalogueCommeSurLeSite() {
        val rows = listOf("a", "b").map { Product(it, "Câble $it$it", "Fils", 0, 5.0) }
        assertEquals(listOf(SiteProduct("a", "Câble aa", "Fils", 5.0, available = false)), House.siteProducts(rows, setOf("b"), showStock = true))
        assertNull(House.siteProducts(rows, emptySet(), showStock = false)[0].available)
        assertEquals(listOf("b"), House.search(House.siteProducts(rows, emptySet(), false), " cable  BB").map { it.id })
    }

    @Test
    fun ordreNaturel() = assertEquals(listOf("2 entrées", "5 entrées", "10 entrées"), listOf("10 entrées", "5 entrées", "2 entrées").sortedWith(NATURAL))
}
