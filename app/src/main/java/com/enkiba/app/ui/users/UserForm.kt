package com.enkiba.app.ui.users

import com.google.gson.JsonParser

// Règles du formulaire vendeur et messages d'erreur du serveur (sans Android : testables en JVM)

data class UserForm(
    val firstName: String = "",
    val lastName: String = "",
    val phone: String = "",
    val email: String = "",
    val password: String = "",
    /** Création (e-mail et mot de passe obligatoires) ou modification (mot de passe facultatif). */
    val isNew: Boolean = true,
    /** Création seulement : le nouveau membre est admin (sinon vendeur). */
    val admin: Boolean = false,
) {
    /** Premier problème rencontré, ou null si le formulaire peut être envoyé. */
    fun validate(): String? = when {
        firstName.isBlank() || lastName.isBlank() || phone.isBlank() -> "Prénom, nom et téléphone sont obligatoires"
        isNew && !EMAIL.matches(email.trim()) -> "Adresse e-mail invalide"
        isNew && password.length < MIN_PASSWORD -> "Le mot de passe doit faire au moins $MIN_PASSWORD caractères"
        !isNew && password.isNotEmpty() && password.length < MIN_PASSWORD ->
            "Le nouveau mot de passe doit faire au moins $MIN_PASSWORD caractères"
        else -> null
    }

    companion object {
        const val MIN_PASSWORD = 8
        private val EMAIL = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
    }
}

/** Message lisible pour une réponse en erreur des fonctions create-seller / update-seller / set-seller-status. */
fun serverErrorMessage(code: Int, body: String?): String {
    val json = runCatching { JsonParser.parseString(body.orEmpty()).asJsonObject }.getOrNull()
    val error = json?.get("error")?.takeIf { it.isJsonPrimitive }?.asString
    val detail = json?.get("detail")?.takeIf { it.isJsonPrimitive }?.asString.orEmpty().lowercase()
    // Fonctions SQL (RPC) : l'erreur est dans « message »
    val message = json?.get("message")?.takeIf { it.isJsonPrimitive }?.asString
    return when {
        message == "last_admin" -> "La boutique doit garder au moins un admin actif"
        message == "not_a_member" -> "Ce membre ne fait plus partie de la boutique"
        message == "shop_suspended" -> "Cette boutique est suspendue"
        error == "create_failed" && ("already" in detail || "registered" in detail || "exists" in detail) ->
            "Cette adresse e-mail est déjà utilisée"
        error == "shop_suspended" -> "Cette boutique est suspendue"
        error == "shop_failed" -> "La boutique n'a pas pu être créée"
        error == "forbidden" || code == 403 -> "Action réservée à l'administrateur de la boutique"
        error == "unauthorized" || code == 401 -> "Session expirée : reconnectez-vous"
        error == "invalid_input" -> "Informations invalides"
        else -> "Le serveur a refusé l'opération (code $code)"
    }
}
