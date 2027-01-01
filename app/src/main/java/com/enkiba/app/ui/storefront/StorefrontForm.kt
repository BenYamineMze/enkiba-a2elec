package com.enkiba.app.ui.storefront

import com.enkiba.app.models.Announcement
import com.enkiba.app.models.StorefrontRow
import com.enkiba.app.utils.WhatsAppShare

// Règles de saisie de « Site vitrine » (sans Android : testées en JVM)

data class StorefrontForm(
    val online: Boolean = false,
    val title: String = "",
    val hours: String = "",
    val showStock: Boolean = true,
    val news: List<Announcement> = emptyList(),
    /** Texte saisi pour chaque réseau : lien ou nom du compte. */
    val socials: Map<Network, String> = emptyMap(),
    val place: String = "",
) {
    /** Position lisible, ou null tant que la saisie est vide ou incomplète. */
    val readablePlace: Place? get() = try { Place.parse(place) } catch (_: InvalidInput) { null }

    /**
     * Valeurs envoyées au serveur ; null efface la valeur.
     * @throws InvalidInput si une saisie est refusée
     */
    fun toFields(): Map<String, Any?> = Place.parse(place).let { where -> mapOf(
        "storefront_online" to online,
        "storefront_title" to title.trim(),
        "opening_hours" to hours.trim(),
        "storefront_show_stock" to showStock,
        "geo_lat" to where?.lat,
        "geo_lng" to where?.lng,
        "announcements" to News.clean(news),
        "social_tiktok" to Network.TIKTOK.parse(socials[Network.TIKTOK].orEmpty()),
        "social_facebook" to Network.FACEBOOK.parse(socials[Network.FACEBOOK].orEmpty()),
        "social_instagram" to Network.INSTAGRAM.parse(socials[Network.INSTAGRAM].orEmpty()),
    ) }

    companion object {
        // Mêmes limites que la base (migration storefront)
        const val MAX_TITLE = 60
        const val MAX_HOURS = 300

        fun of(row: StorefrontRow) =
            StorefrontForm(
                online = row.online, title = row.title.orEmpty(), hours = row.hours.orEmpty(), showStock = row.showStock,
                news = row.announcements.orEmpty(),
                socials = mapOf(
                    Network.TIKTOK to row.tiktok.orEmpty(), Network.FACEBOOK to row.facebook.orEmpty(), Network.INSTAGRAM to row.instagram.orEmpty(),
                ),
                place = if (row.lat != null && row.lng != null) Place(row.lat, row.lng).toString() else "",
            )

        /** Conseil sur le téléphone de la boutique, dont dépend l'envoi des listes, ou null si tout va bien. */
        fun phoneAdvice(phone: String?): String? = when {
            phone.isNullOrBlank() ->
                "Ajoutez un téléphone dans « Ma boutique » pour recevoir les listes des clients sur WhatsApp."
            WhatsAppShare.normalizePhone(phone) == null ->
                "Le téléphone de la boutique n'est pas reconnu par WhatsApp. Ajoutez l'indicatif, par exemple +269."
            else -> null
        }
    }
}
