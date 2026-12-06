package com.enkiba.app.models

import com.google.gson.annotations.SerializedName

/** Ligne de public.period_closings (admins). */
data class ClosingRow(
    @SerializedName("id") val id: String,
    @SerializedName("closed_until") val closedUntil: String,
    @SerializedName("sales_count") val salesCount: Int,
    @SerializedName("created_at") val createdAt: String?,
    @SerializedName("reopened_at") val reopenedAt: String?,
)
