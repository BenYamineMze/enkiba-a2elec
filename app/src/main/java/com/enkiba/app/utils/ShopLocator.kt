package com.enkiba.app.utils

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationManager
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull

/** Position du téléphone, demandée une seule fois pour placer le magasin ; jamais suivie. */
object ShopLocator {

    private const val TIMEOUT_MS = 20_000L
    private const val GOOD_ENOUGH_M = 50f

    fun isOn(context: Context) = LocationManagerCompat.isLocationEnabled(manager(context))

    /**
     * Interroge ensemble le GPS et le réseau : la première réponse précise, sinon la moins
     * mauvaise après vingt secondes. null si rien n'est trouvé. L'autorisation est déjà vérifiée.
     */
    @SuppressLint("MissingPermission")
    suspend fun find(context: Context): Location? {
        val lm = manager(context)
        val wanted = listOfNotNull(
            if (Build.VERSION.SDK_INT >= 31) LocationManager.FUSED_PROVIDER else null,
            LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER,
        )
        val providers = wanted.filter { it in lm.allProviders && lm.isProviderEnabled(it) }
        val answers = Channel<Location?>(Channel.UNLIMITED)
        val signal = android.os.CancellationSignal()
        var best: Location? = null
        try {
            withTimeoutOrNull(TIMEOUT_MS) {
                var waiting = 0
                for (p in providers) {
                    try {
                        LocationManagerCompat.getCurrentLocation(lm, p, signal, ContextCompat.getMainExecutor(context)) { answers.trySend(it) }
                        waiting++
                    } catch (_: SecurityException) {
                        // Position approximative seulement : le GPS est refusé, le réseau suffit
                    }
                }
                while (waiting-- > 0) {
                    val found = answers.receive() ?: continue
                    if (best == null || found.accuracy < best!!.accuracy) best = found
                    if (found.accuracy <= GOOD_ENOUGH_M) break
                }
            }
        } finally {
            signal.cancel()
        }
        return best
    }

    private fun manager(context: Context) = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
}
