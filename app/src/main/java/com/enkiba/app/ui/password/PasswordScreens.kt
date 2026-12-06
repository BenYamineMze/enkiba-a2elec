package com.enkiba.app.ui.password

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.enkiba.app.ui.components.EnkibaCard
import com.enkiba.app.ui.components.EnkibaTextField
import com.enkiba.app.ui.components.PrimaryButton
import com.enkiba.app.ui.components.ScreenHeader
import com.enkiba.app.ui.theme.Spacing
import com.enkiba.app.ui.users.UserForm

@Composable
private fun PasswordScaffold(title: String, onBack: () -> Unit, content: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding().imePadding()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            ScreenHeader(title = title, onBack = onBack)
            Column(Modifier.padding(horizontal = Spacing.screen), verticalArrangement = Arrangement.spacedBy(Spacing.lg)) { content() }
        }
    }
}

@Composable
private fun ErrorAndButton(error: String?, busy: Boolean, label: String, onClick: () -> Unit) {
    error?.let {
        Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
    }
    if (busy) {
        Box(Modifier.fillMaxWidth().height(52.dp), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
        }
    } else {
        PrimaryButton(label, onClick = onClick, modifier = Modifier.fillMaxWidth())
    }
}

@Composable
fun ForgotPasswordScreen(state: ForgotUiState, onUpdate: ((ForgotUiState) -> ForgotUiState) -> Unit, onSend: () -> Unit, onReset: () -> Unit,
                         onChangeEmail: () -> Unit, onBack: () -> Unit) {
    PasswordScaffold("Mot de passe oublié", onBack) {
        if (!state.codeSent) {
            EnkibaCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
                    Text("Saisissez l'adresse e-mail de votre compte : vous recevrez un code pour choisir un nouveau mot de passe.",
                        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    EnkibaTextField(state.email, { v -> onUpdate { it.copy(email = v) } }, "E-mail", enabled = !state.busy,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Done))
                }
            }
            ErrorAndButton(state.error, state.busy, "Recevoir un code", onSend)
        } else {
            EnkibaCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
                    state.info?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    EnkibaTextField(state.code, { v -> onUpdate { it.copy(code = v.filter(Char::isDigit).take(8)) } }, "Code reçu par e-mail",
                        enabled = !state.busy, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Next))
                    EnkibaTextField(state.password, { v -> onUpdate { it.copy(password = v) } }, "Nouveau mot de passe", isPassword = true,
                        enabled = !state.busy, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next))
                    EnkibaTextField(state.confirm, { v -> onUpdate { it.copy(confirm = v) } }, "Confirmer le mot de passe", isPassword = true,
                        enabled = !state.busy, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done))
                    Text("Au moins ${UserForm.MIN_PASSWORD} caractères. Le code est valable une heure.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            ErrorAndButton(state.error, state.busy, "Changer le mot de passe", onReset)
            TextButton(onClick = onChangeEmail, enabled = !state.busy) { Text("Pas reçu ? Renvoyer un code ou changer d'adresse") }
        }
    }
}

@Composable
fun ChangePasswordScreen(state: ChangeUiState, onUpdate: ((ChangeUiState) -> ChangeUiState) -> Unit, onSave: () -> Unit, onBack: () -> Unit) {
    PasswordScaffold("Changer mon mot de passe", onBack) {
        EnkibaCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
                EnkibaTextField(state.current, { v -> onUpdate { it.copy(current = v) } }, "Mot de passe actuel", isPassword = true,
                    enabled = !state.busy, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next))
                EnkibaTextField(state.password, { v -> onUpdate { it.copy(password = v) } }, "Nouveau mot de passe", isPassword = true,
                    enabled = !state.busy, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next))
                EnkibaTextField(state.confirm, { v -> onUpdate { it.copy(confirm = v) } }, "Confirmer le nouveau mot de passe", isPassword = true,
                    enabled = !state.busy, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done))
                Text("Au moins ${UserForm.MIN_PASSWORD} caractères. Vous restez connecté sur ce téléphone.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        ErrorAndButton(state.error, state.busy, "Enregistrer", onSave)
    }
}
