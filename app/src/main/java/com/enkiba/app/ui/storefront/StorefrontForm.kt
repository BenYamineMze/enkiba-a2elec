package com.enkiba.app.ui.storefront

import com.enkiba.app.models.StorefrontRow
import com.enkiba.app.utils.WhatsAppShare

// Règles de saisie de « Site vitrine » (sans Android : testées en JVM)

data class StorefrontForm(
    val online: Boolean = false,
    val title: String = "",
    val hours: String = "",
    val showStock: Boolean = true,
) {
    /** Valeurs envoyées au serveur, sans espaces superflus. */
    fun toFields(): Map<String, Any> = mapOf(
        "storefront_online" to online,
        "storefront_title" to title.trim(),
        "opening_hours" to hours.trim(),
        "storefront_show_stock" to showStock,
    )

    companion object {
        // Mêmes limites que la base (migration storefront)
        const val MAX_TITLE = 60
        const val MAX_HOURS = 300

        fun of(row: StorefrontRow) =
            StorefrontForm(online = row.online, title = row.title.orEmpty(), hours = row.hours.orEmpty(), showStock = row.showStock)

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
