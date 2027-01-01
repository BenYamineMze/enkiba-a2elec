package com.enkiba.app.data.local

/**
 * Métier d'une boutique (contrainte shops_trade de la base) : il choisit l'apparence du site vitrine.
 * Mêmes valeurs et mêmes exemples que `web/src/trades.ts` : à modifier ensemble.
 */
enum class Trade(val code: String, val label: String, val titleExample: String, val newsExample: String) {
    GENERAL("general", "Commerce général", "Tout pour la maison", "Nouvel arrivage cette semaine"),
    ELECTRICAL("electrical", "Électricité", "Tout pour l'électricité", "Arrivage de câbles 2,5 mm²"),
    FOOD("food", "Alimentation en gros", "Remplissez la réserve", "Arrivage de riz 25 kg"),
    CLOTHING("clothing", "Vêtements", "La nouvelle collection est là", "Nouvelles robes en magasin");

    companion object {
        /** Absent : cache d'avant les métiers, donc une boutique d'électricité. Inconnu : version neutre. */
        fun of(code: String?): Trade = if (code == null) ELECTRICAL else entries.firstOrNull { it.code == code } ?: GENERAL
    }
}
