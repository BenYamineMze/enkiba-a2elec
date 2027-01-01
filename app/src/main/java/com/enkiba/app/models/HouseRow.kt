package com.enkiba.app.models

import com.google.gson.JsonElement
import com.google.gson.annotations.SerializedName

/** Maison interactive du site (colonnes de public.shops) ; [house] null : la maison d'origine. */
data class HouseRow(
    @SerializedName("storefront_online") val online: Boolean,
    @SerializedName("storefront_show_stock") val showStock: Boolean,
    @SerializedName("house") val house: JsonElement?,
)

data class IdRow(@SerializedName("id") val id: String)
