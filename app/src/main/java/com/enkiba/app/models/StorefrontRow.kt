package com.enkiba.app.models

import com.google.gson.annotations.SerializedName

/** Réglages du site vitrine (colonnes de public.shops). */
data class StorefrontRow(
    @SerializedName("slug") val slug: String?,
    @SerializedName("phone") val phone: String?,
    @SerializedName("storefront_online") val online: Boolean,
    @SerializedName("storefront_title") val title: String?,
    @SerializedName("opening_hours") val hours: String?,
    @SerializedName("storefront_show_stock") val showStock: Boolean,
)

/** Visibilité d'un article sur le site, avec l'état du site de sa boutique. */
data class ProductVisibilityRow(
    @SerializedName("storefront_visible") val visible: Boolean,
    @SerializedName("shops") val shop: ShopOnline?,
) {
    data class ShopOnline(@SerializedName("storefront_online") val online: Boolean)
}
