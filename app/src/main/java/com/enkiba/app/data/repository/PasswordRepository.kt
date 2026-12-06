package com.enkiba.app.data.repository

import android.content.Context
import com.enkiba.app.api.RetrofitClient
import com.enkiba.app.ui.password.PasswordRules
import com.enkiba.app.utils.NetworkUtils
import com.enkiba.app.utils.SessionManager
import com.google.gson.JsonObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import retrofit2.awaitResponse
import java.io.IOException

/** Mot de passe : réinitialisation par code reçu par e-mail, ou changement une fois connecté. */
class PasswordRepository(context: Context) {

    private val appContext = context.applicationContext
    private val session = SessionManager(appContext)
    private val api get() = RetrofitClient.getSupabaseService(appContext)

    /** Envoie un code à [email]. Même réponse si l'adresse est inconnue (on ne révèle pas les comptes). */
    suspend fun sendCode(email: String): TeamResult<Unit> = call {
        val res = api.recoverPassword(JsonObject().apply { addProperty("email", email.trim()) }).awaitResponse()
        if (res.isSuccessful) TeamResult.Ok(Unit) else TeamResult.Failure(PasswordRules.authError(res.code(), res.errorBody()?.string()))
    }

    /** Vérifie le code puis enregistre le nouveau mot de passe (la session temporaire n'est pas gardée). */
    suspend fun reset(email: String, code: String, newPassword: String): TeamResult<Unit> = call {
        val verify = api.verifyRecovery(JsonObject().apply {
            addProperty("type", "recovery")
            addProperty("email", email.trim())
            addProperty("token", code)
        }).awaitResponse()
        val token = verify.body()?.accessToken
        if (!verify.isSuccessful || token.isNullOrEmpty()) {
            return@call TeamResult.Failure(PasswordRules.authError(verify.code(), verify.errorBody()?.string()))
        }
        update("Bearer $token", newPassword)
    }

    /** Connecté : vérifie le mot de passe actuel, puis le remplace ; la session reste ouverte. */
    suspend fun change(current: String, newPassword: String): TeamResult<Unit> = call {
        val email = session.email
        if (email.isNullOrBlank()) return@call TeamResult.Failure("Adresse e-mail inconnue : déconnectez-vous puis reconnectez-vous")
        val login = api.login(mapOf("email" to email, "password" to current)).awaitResponse()
        val auth = login.body()
        if (!login.isSuccessful || auth?.accessToken.isNullOrEmpty()) {
            return@call TeamResult.Failure(PasswordRules.authError(login.code(), login.errorBody()?.string()))
        }
        // Jetons tout neufs : la session continue sans reconnexion
        session.saveTokens(auth!!.accessToken, auth.refreshToken, auth.computeExpiresAt())
        update("Bearer ${auth.accessToken}", newPassword)
    }

    private suspend fun update(bearer: String, password: String): TeamResult<Unit> {
        val res = api.updatePassword(bearer, JsonObject().apply { addProperty("password", password) }).awaitResponse()
        return if (res.isSuccessful) TeamResult.Ok(Unit) else TeamResult.Failure(PasswordRules.authError(res.code(), res.errorBody()?.string()))
    }

    private suspend fun <T> call(block: suspend () -> TeamResult<T>): TeamResult<T> = withContext(Dispatchers.IO) {
        if (!NetworkUtils.isOnline(appContext)) return@withContext TeamResult.Failure("Connexion internet nécessaire")
        try {
            block()
        } catch (e: IOException) {
            TeamResult.Failure("Erreur réseau : réessayez")
        }
    }
}
