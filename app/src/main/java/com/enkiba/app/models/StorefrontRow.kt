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
    @SerializedName("geo_lat") val lat: Double? = null,
    @SerializedName("geo_lng") val lng: Double? = null,
    @SerializedName("announcements") val announcements: List<Announcement>? = null,
    @SerializedName("social_tiktok") val tiktok: String? = null,
    @SerializedName("social_facebook") val facebook: String? = null,
    @SerializedName("social_instagram") val instagram: String? = null,
)

/** Annonce du site ; [until] : dernier jour d'affichage (AAAA-MM-JJ), ou null. */
data class Announcement(
    @SerializedName("text") val text: String?,
    @SerializedName("until") val until: String?,
)

/** Visibilité d'un article sur le site, avec l'état du site de sa boutique. */
data class ProductVisibilityRow(
    @SerializedName("storefront_visible") val visible: Boolean,
    @SerializedName("shops") val shop: ShopOnline?,
) {
    data class ShopOnline(@SerializedName("storefront_online") val online: Boolean)
}
