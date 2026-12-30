package com.enkiba.app.ui.storefront

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.utils.SessionManager

/** « Site vitrine » : réservé à l'admin (le serveur refuse aussi toute autre modification). */
class StorefrontActivity : ComponentActivity() {

    private val viewModel: StorefrontViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val session = SessionManager(this)
        if (!session.isLoggedIn || !session.isAdmin) {
            finish(); return
        }
        enableEdgeToEdge()
        setContent {
            EnkibaTheme {
                val state by viewModel.state.collectAsStateWithLifecycle()
                StorefrontScreen(state, onChange = viewModel::update, onSave = viewModel::save, onRetry = viewModel::load, onBack = ::finish)
            }
        }
    }
}
