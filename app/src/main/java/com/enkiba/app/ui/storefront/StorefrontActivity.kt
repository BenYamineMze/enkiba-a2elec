package com.enkiba.app.ui.storefront

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.utils.SessionManager

/** « Site vitrine » : réservé à l'admin (le serveur refuse aussi toute autre modification). */
class StorefrontActivity : ComponentActivity() {

    private val viewModel: StorefrontViewModel by viewModels()

    private val positionPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        if (granted.values.any { it }) viewModel.locate()
        else viewModel.placeProblem("L'accès à la position est refusé. Autorisez-le dans les réglages du téléphone, ou collez la position.")
    }

    private fun askPosition() {
        val precise = Manifest.permission.ACCESS_FINE_LOCATION
        if (ContextCompat.checkSelfPermission(this, precise) == PackageManager.PERMISSION_GRANTED) viewModel.locate()
        else positionPermission.launch(arrayOf(precise, Manifest.permission.ACCESS_COARSE_LOCATION))
    }

    private fun openLink(url: String) = open(Intent(Intent.ACTION_VIEW, Uri.parse(url)))

    private fun shareLink(url: String) =
        open(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url), "Partager l'adresse"))

    private fun open(intent: Intent) {
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "Aucune application ne peut ouvrir ce lien", Toast.LENGTH_LONG).show()
        }
    }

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
                StorefrontScreen(
                    state,
                    StorefrontActions(
                        onChange = viewModel::update, onSave = viewModel::save, onRetry = viewModel::load, onBack = ::finish,
                        onPlaceChange = viewModel::changePlace, onLocate = ::askPosition, onOpenLink = ::openLink, onShareLink = ::shareLink,
                    ),
                )
            }
        }
    }
}
