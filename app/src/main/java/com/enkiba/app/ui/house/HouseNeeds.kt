package com.enkiba.app.ui.house

import java.text.Collator
import java.text.Normalizer
import java.util.Locale

// Besoins d'une installation et articles qui y répondent, trouvés par leur nom.
// Mêmes règles que le site (web/src/needs.ts) : l'aperçu doit montrer ce que verra le client.

/** Article tel que le site le montre ; [available] null : la boutique n'affiche pas la disponibilité. */
data class SiteProduct(
    val id: String, val name: String, val category: String = "", val price: Double = 0.0,
    val image: String? = null, val available: Boolean? = null,
) {
    /** Calculés une seule fois : chaque motif est essayé sur tous les articles. */
    val matchName: String by lazy { normalize(name.trim()) }
    val searchText: String by lazy { normalize("$name $category") }
}

data class NeedOption(val product: SiteProduct, val label: String)

/** [first] : article à proposer d'office, s'il est choisi par la boutique. */
data class Need(val name: String, val options: List<NeedOption>, val first: String? = null) {
    /** Article proposé d'office : celui choisi par la boutique, sinon le moins cher. */
    val proposed: SiteProduct get() = options.firstOrNull { it.product.id == first }?.product ?: options.minBy { it.product.price }.product
}

private val ACCENTS = Regex("[\\u0300-\\u036f]")
private val SPACES = Regex("\\s+")

/** Sans accents ni majuscules, pour chercher et reconnaître les articles. */
fun normalize(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFD).replace(ACCENTS, "").lowercase(Locale.ROOT)

/** Ordre français où « 2 » passe avant « 10 ». */
internal val NATURAL = Comparator<String> { a, b ->
    val collator = Collator.getInstance(Locale.FRENCH)
    val x = CHUNKS.findAll(a).map { it.value }.toList()
    val y = CHUNKS.findAll(b).map { it.value }.toList()
    x.zip(y).firstNotNullOfOrNull { (p, q) ->
        val c = if (p[0].isDigit() && q[0].isDigit()) p.toBigInteger().compareTo(q.toBigInteger()) else collator.compare(p, q)
        c.takeIf { it != 0 }
    } ?: x.size.compareTo(y.size)
}
private val CHUNKS = Regex("[0-9]+|[^0-9]+")

/** « Disjoncteur 10A ABB » et « Disjoncteur 10A Hager » : « Disjoncteur 10A », au choix ABB ou Hager. */
private fun toNeed(products: List<SiteProduct>): Need {
    val names = products.map { it.name.trim().split(SPACES) }
    var same = 0
    if (names.size > 1) while (same < names[0].size && names.all { it.getOrNull(same) == names[0][same] }) same++
    return Need(
        name = if (same > 0) names[0].take(same).joinToString(" ") else products[0].name,
        options = products.mapIndexed { i, p -> NeedOption(p, names[i].drop(same).joinToString(" ").ifEmpty { p.name }) }
            .sortedWith { a, b -> NATURAL.compare(a.label, b.label) },
    )
}

/** Articles du premier motif qui trouve quelque chose ; null : aucun. En rupture seulement s'il n'y a rien d'autre. */
internal fun findNeed(products: List<SiteProduct>, patterns: List<Regex>): Need? {
    for (pattern in patterns) {
        val found = products.filter { pattern.containsMatchIn(it.matchName) }
        if (found.isNotEmpty()) return toNeed(found.inStock())
    }
    return null
}

internal fun List<SiteProduct>.inStock(): List<SiteProduct> = filter { it.available != false }.ifEmpty { this }
