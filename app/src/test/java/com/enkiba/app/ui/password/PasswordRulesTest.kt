package com.enkiba.app.ui.password

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PasswordRulesTest {

    @Test
    fun nouveauMotDePasse() {
        assertNull(PasswordRules.validate("motdepasse1", "motdepasse1"))
        assertEquals("Le mot de passe doit faire au moins 8 caractères", PasswordRules.validate("court", "court"))
        assertEquals("Les deux mots de passe sont différents", PasswordRules.validate("motdepasse1", "motdepasse2"))
    }

    @Test
    fun codeEtEmail() {
        assertEquals("123456", PasswordRules.parseCode(" 123 456 "))
        assertEquals("12345678", PasswordRules.parseCode("12345678"))
        assertNull(PasswordRules.parseCode("12345"))
        assertTrue(PasswordRules.isEmail("awa@boutique.km"))
        assertFalse(PasswordRules.isEmail("awa@boutique"))
    }

    @Test
    fun erreursSupabase() {
        assertEquals("Code incorrect ou expiré : demandez-en un nouveau",
            PasswordRules.authError(403, """{"code":403,"error_code":"otp_expired","msg":"Token has expired or is invalid"}"""))
        assertEquals("Trop de demandes : réessayez dans quelques minutes",
            PasswordRules.authError(429, """{"error_code":"over_email_send_rate_limit","msg":"email rate limit exceeded"}"""))
        assertEquals("Mot de passe actuel incorrect",
            PasswordRules.authError(400, """{"error":"invalid_grant","error_code":"invalid_credentials","error_description":"Invalid login credentials"}"""))
        assertEquals("Choisissez un mot de passe différent de l'ancien",
            PasswordRules.authError(422, """{"error_code":"same_password","msg":"New password should be different from the old password."}"""))
    }
}
