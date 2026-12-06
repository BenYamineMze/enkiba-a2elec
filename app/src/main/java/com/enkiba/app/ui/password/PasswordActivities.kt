package com.enkiba.app.ui.password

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
import com.enkiba.app.utils.SessionManager

/** « Mot de passe oublié » (depuis la connexion). Extra facultatif : l'e-mail déjà saisi. */
class ForgotPasswordActivity : ComponentActivity() {

    private val viewModel: ForgotPasswordViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        viewModel.start(intent.getStringExtra(EXTRA_EMAIL))
        setContent {
            EnkibaTheme {
                val state by viewModel.state.collectAsStateWithLifecycle()
                LaunchedEffect(state.done) {
                    if (state.done) {
                        Toast.makeText(this@ForgotPasswordActivity, "Mot de passe changé : connectez-vous", Toast.LENGTH_LONG).show()
                        finish()
                    }
                }
                ForgotPasswordScreen(state, viewModel::update, viewModel::sendCode, viewModel::reset, viewModel::back, ::finish)
            }
        }
    }

    companion object {
        const val EXTRA_EMAIL = "email"
    }
}

/** « Changer mon mot de passe » (depuis Mon profil). */
class ChangePasswordActivity : ComponentActivity() {

    private val viewModel: ChangePasswordViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val session = SessionManager(this)
        if (!session.isLoggedIn) {
            session.logout(); finish(); return
        }
        enableEdgeToEdge()
        setContent {
            EnkibaTheme {
                val state by viewModel.state.collectAsStateWithLifecycle()
                LaunchedEffect(state.done) {
                    if (state.done) {
                        Toast.makeText(this@ChangePasswordActivity, "Mot de passe changé", Toast.LENGTH_LONG).show()
                        finish()
                    }
                }
                ChangePasswordScreen(state, viewModel::update, viewModel::save, ::finish)
            }
        }
    }
}
