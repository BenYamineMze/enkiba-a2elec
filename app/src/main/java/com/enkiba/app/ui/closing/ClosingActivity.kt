package com.enkiba.app.ui.closing

import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.utils.FileShare
import com.enkiba.app.utils.SessionManager

/** Clôture de période (admin) : archiver les ventes d'avant une date, retrouver les fichiers. */
class ClosingActivity : ComponentActivity() {

    private val viewModel: ClosingViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val session = SessionManager(this)
        if (!session.isLoggedIn) {
            session.logout(); finish(); return
        }
        if (!session.isAdmin) {
            finish(); return
        }
        enableEdgeToEdge()
        if (savedInstanceState == null) viewModel.load()
        setContent {
            EnkibaTheme {
                val state by viewModel.state.collectAsStateWithLifecycle()
                LaunchedEffect(state.share) {
                    state.share?.let { file ->
                        val mime = if (file.extension == "pdf") "application/pdf" else FileShare.MIME_XLSX
                        if (!FileShare.share(this@ClosingActivity, file, mime, "Envoyer la clôture", file.nameWithoutExtension)) {
                            Toast.makeText(this@ClosingActivity, "Fichier enregistré dans Documents/Enkiba", Toast.LENGTH_LONG).show()
                        }
                        viewModel.shareHandled()
                    }
                }
                ClosingScreen(
                    state = state,
                    actions = ClosingActions(
                        onBack = ::finish,
                        onChoose = viewModel::choose,
                        onPick = viewModel::pick,
                        onDismiss = viewModel::dismiss,
                        onConfirmClose = viewModel::confirmClose,
                        onAskReopen = viewModel::askReopen,
                        onConfirmReopen = viewModel::confirmReopen,
                        onDownload = viewModel::download,
                        onMessageShown = viewModel::messageShown,
                    ),
                )
            }
        }
    }
}
