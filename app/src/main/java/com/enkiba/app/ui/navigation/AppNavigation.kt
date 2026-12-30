package com.enkiba.app.ui.navigation

import android.app.Activity
import android.content.Intent
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.outlined.Assessment
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.rounded.AddShoppingCart
import androidx.compose.material.icons.rounded.Assessment
import androidx.compose.material.icons.rounded.Home
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.enkiba.app.ui.history.HistoryActivity
import com.enkiba.app.ui.components.EnkibaIcons
import com.enkiba.app.ui.components.FloatingBottomBar
import com.enkiba.app.ui.components.NavDestination
import com.enkiba.app.ui.home.HomeActivity
import com.enkiba.app.ui.products.ProductsActivity
import com.enkiba.app.ui.sale.SaleActivity
import com.enkiba.app.ui.stats.StatsActivity

/** Onglets de la barre de navigation (les statistiques sont réservées aux admins). */
enum class AppTab(val destination: NavDestination) {
    HOME(NavDestination("Accueil", Icons.Outlined.Home, Icons.Rounded.Home)),
    PRODUCTS(NavDestination("Produits", EnkibaIcons.BoxOutline, EnkibaIcons.Box)),
    HISTORY(NavDestination("Historique", Icons.AutoMirrored.Outlined.ReceiptLong, Icons.AutoMirrored.Rounded.ReceiptLong)),
    STATS(NavDestination("Stats", Icons.Outlined.Assessment, Icons.Rounded.Assessment)),
    ;

    companion object {
        fun visible(isAdmin: Boolean): List<AppTab> = if (isAdmin) entries else entries - STATS
    }
}

/** Barre de navigation commune à tous les écrans Compose principaux. */
@Composable
fun AppBottomBar(
    selected: AppTab,
    isAdmin: Boolean,
    onTab: (AppTab) -> Unit,
    onNewSale: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val tabs = AppTab.visible(isAdmin)
    FloatingBottomBar(
        destinations = tabs.map { it.destination },
        selectedIndex = tabs.indexOf(selected),
        onSelect = { i -> if (tabs[i] != selected) onTab(tabs[i]) },
        centerActionLabel = "Vendre",
        centerActionDescription = "Nouvelle vente",
        centerActionIcon = Icons.Rounded.AddShoppingCart,
        onCenterAction = onNewSale,
        modifier = modifier,
    )
}

/** Ouverture des écrans depuis la barre (les écrans pas encore migrés restent en XML). */
object AppNavigator {

    fun open(activity: Activity, tab: AppTab, isAdmin: Boolean) {
        val intent = when (tab) {
            // L'accueil est la racine : on y revient sans empiler d'écrans
            AppTab.HOME -> Intent(activity, HomeActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            AppTab.PRODUCTS -> Intent(activity, ProductsActivity::class.java)
            AppTab.HISTORY -> Intent(activity, HistoryActivity::class.java)
                .putExtra(HistoryActivity.EXTRA_TAB, HistoryActivity.TAB_SALES)
            AppTab.STATS -> if (isAdmin) Intent(activity, StatsActivity::class.java) else return
        }
        activity.startActivity(intent)
    }

    fun newSale(activity: Activity) = activity.startActivity(Intent(activity, SaleActivity::class.java))
}
