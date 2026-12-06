package com.enkiba.app.ui.password

import com.enkiba.app.ui.users.UserForm
import com.google.gson.JsonParser

/** Règles et messages du mot de passe (sans Android : testés en unitaire). */
object PasswordRules {

    /** Premier problème du nouveau mot de passe, ou null s'il est valide. */
    fun validate(password: String, confirm: String): String? = when {
        password.length < UserForm.MIN_PASSWORD -> "Le mot de passe doit faire au moins ${UserForm.MIN_PASSWORD} caractères"
        password != confirm -> "Les deux mots de passe sont différents"
        else -> null
    }

    /** Code reçu par e-mail : 6 à 8 chiffres selon le réglage du projet. */
    fun parseCode(text: String): String? = text.filter(Char::isDigit).takeIf { it.length in 6..8 }

    fun isEmail(text: String) = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").matches(text.trim())

    /** Message lisible pour une erreur de Supabase Auth. */
    fun authError(code: Int, body: String?): String {
        val json = runCatching { JsonParser.parseString(body.orEmpty()).asJsonObject }.getOrNull()
        val errorCode = json?.get("error_code")?.takeIf { it.isJsonPrimitive }?.asString.orEmpty()
        val msg = (json?.get("msg") ?: json?.get("message") ?: json?.get("error_description"))
            ?.takeIf { it.isJsonPrimitive }?.asString.orEmpty().lowercase()
        return when {
            code == 429 || errorCode == "over_email_send_rate_limit" || "rate limit" in msg ->
                "Trop de demandes : réessayez dans quelques minutes"
            errorCode == "otp_expired" || "expired" in msg || "invalid" in msg && "token" in msg ->
                "Code incorrect ou expiré : demandez-en un nouveau"
            errorCode == "same_password" || "different from the old" in msg ->
                "Choisissez un mot de passe différent de l'ancien"
            errorCode == "weak_password" || "password should" in msg ->
                "Mot de passe trop faible : allongez-le ou mélangez lettres et chiffres"
            errorCode == "invalid_credentials" || "invalid login" in msg -> "Mot de passe actuel incorrect"
            else -> "Le serveur a refusé l'opération (code $code)"
        }
    }
}
