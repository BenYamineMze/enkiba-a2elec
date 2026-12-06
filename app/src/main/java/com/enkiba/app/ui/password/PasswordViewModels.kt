package com.enkiba.app.ui.password

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.enkiba.app.data.repository.PasswordRepository
import com.enkiba.app.data.repository.TeamResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ForgotUiState(
    val email: String = "",
    /** Le code a été envoyé : on passe à la saisie du code et du nouveau mot de passe. */
    val codeSent: Boolean = false,
    val code: String = "",
    val password: String = "",
    val confirm: String = "",
    val busy: Boolean = false,
    val error: String? = null,
    val info: String? = null,
    /** Mot de passe changé : retour à la connexion. */
    val done: Boolean = false,
)

/** « Mot de passe oublié » : e-mail → code reçu → nouveau mot de passe. */
class ForgotPasswordViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = PasswordRepository(application)
    private val _state = MutableStateFlow(ForgotUiState())
    val state: StateFlow<ForgotUiState> = _state.asStateFlow()

    fun start(email: String?) {
        if (!email.isNullOrBlank() && _state.value.email.isEmpty()) _state.update { it.copy(email = email) }
    }

    fun update(t: (ForgotUiState) -> ForgotUiState) = _state.update { t(it).copy(error = null) }

    fun sendCode() {
        val s = _state.value
        if (s.busy) return
        if (!PasswordRules.isEmail(s.email)) return _state.update { it.copy(error = "Adresse e-mail invalide") }
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            when (val r = repository.sendCode(s.email)) {
                is TeamResult.Ok -> _state.update {
                    it.copy(busy = false, codeSent = true, info = "Si un compte existe pour ${s.email.trim()}, un code vient d'y être envoyé. Pensez aux courriers indésirables.")
                }
                is TeamResult.Failure -> _state.update { it.copy(busy = false, error = r.message) }
            }
        }
    }

    fun reset() {
        val s = _state.value
        if (s.busy) return
        val code = PasswordRules.parseCode(s.code) ?: return _state.update { it.copy(error = "Saisissez le code reçu par e-mail") }
        PasswordRules.validate(s.password, s.confirm)?.let { msg -> return _state.update { it.copy(error = msg) } }
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            when (val r = repository.reset(s.email, code, s.password)) {
                is TeamResult.Ok -> _state.update { it.copy(busy = false, done = true) }
                is TeamResult.Failure -> _state.update { it.copy(busy = false, error = r.message) }
            }
        }
    }

    /** Revenir à la saisie de l'e-mail (mauvaise adresse, renvoyer un code). */
    fun back() = _state.update { it.copy(codeSent = false, code = "", info = null, error = null) }
}

data class ChangeUiState(
    val current: String = "",
    val password: String = "",
    val confirm: String = "",
    val busy: Boolean = false,
    val error: String? = null,
    val done: Boolean = false,
)

/** Changer son mot de passe (connecté) : actuel + nouveau. */
class ChangePasswordViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = PasswordRepository(application)
    private val _state = MutableStateFlow(ChangeUiState())
    val state: StateFlow<ChangeUiState> = _state.asStateFlow()

    fun update(t: (ChangeUiState) -> ChangeUiState) = _state.update { t(it).copy(error = null) }

    fun save() {
        val s = _state.value
        if (s.busy) return
        if (s.current.isEmpty()) return _state.update { it.copy(error = "Saisissez votre mot de passe actuel") }
        PasswordRules.validate(s.password, s.confirm)?.let { msg -> return _state.update { it.copy(error = msg) } }
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            when (val r = repository.change(s.current, s.password)) {
                is TeamResult.Ok -> _state.update { it.copy(busy = false, done = true) }
                is TeamResult.Failure -> _state.update { it.copy(busy = false, error = r.message) }
            }
        }
    }
}
