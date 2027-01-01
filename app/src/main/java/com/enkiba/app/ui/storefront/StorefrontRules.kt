package com.enkiba.app.ui.storefront

import com.enkiba.app.models.Announcement
import java.math.BigDecimal
import java.math.RoundingMode
import java.net.URLEncoder

// Règles du site vitrine, identiques à celles de l'app web (sans Android : testées en JVM)

/** Saisie refusée ; le message est montré tel quel. */
class InvalidInput(override val message: String) : Exception(message)

/** Coupe sans séparer les deux moitiés d'un emoji. */
fun cutText(text: String, max: Int): String = text.take(max).let { if (it.lastOrNull()?.isHighSurrogate() == true) it.dropLast(1) else it }

// --- Annonces

object News {
    const val MAX = 5
    const val MAX_TEXT = 80

    /** Prêtes à enregistrer : sans les lignes vides, texte sur une seule ligne. */
    fun clean(list: List<Announcement>): List<Announcement> {
        val news = list.map { Announcement(it.text.orEmpty().replace(Regex("\\s+"), " ").trim(), it.until?.ifBlank { null }) }
            .filter { !it.text.isNullOrEmpty() }
        if (news.size > MAX) throw InvalidInput("$MAX annonces au plus")
        if (news.any { it.text!!.length > MAX_TEXT }) throw InvalidInput("Annonce trop longue : $MAX_TEXT caractères au plus")
        return news
    }

    /** [today] : AAAA-MM-JJ. Le dernier jour est compris. */
    fun isOver(a: Announcement, today: String) = !a.until.isNullOrEmpty() && a.until < today

    /** Limite la saisie sans couper un emoji en deux (le serveur refuserait le texte). */
    fun limit(text: String): String = cutText(text, MAX_TEXT)
}

// --- Position du magasin

data class Place(val lat: Double, val lng: Double) {
    /** « -11.70216, 43.25506 », relu par [parse]. */
    override fun toString() = "${plain(lat)}, ${plain(lng)}"

    val mapUrl get() = "https://www.google.com/maps/search/?api=1&query=${plain(lat)},${plain(lng)}"

    companion object {
        private val FORM = Regex("""^\(?(-?\d{1,2}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)\)?$""")

        /** Cinq décimales : un mètre environ. */
        fun of(lat: Double, lng: Double) = Place(round(lat), round(lng))

        /** Vide : pas de position. */
        fun parse(text: String): Place? {
            if (text.isBlank()) return null
            val m = FORM.find(text.trim())
            val lat = m?.groupValues?.get(1)?.toDouble()
            val lng = m?.groupValues?.get(2)?.toDouble()
            if (lat == null || lng == null || lat !in -90.0..90.0 || lng !in -180.0..180.0) {
                throw InvalidInput("Position invalide. Exemple : -11.70216, 43.25506")
            }
            return of(lat, lng)
        }

        private fun round(n: Double) = BigDecimal(n).setScale(5, RoundingMode.HALF_UP).toDouble()
        private fun plain(n: Double): String = BigDecimal.valueOf(n).stripTrailingZeros().toPlainString()
    }
}

// --- Réseaux sociaux

/** [allowed] : mêmes règles que la base (migration shop_socials). */
enum class Network(val label: String, val example: String, private val site: String, private val allowed: Regex) {
    TIKTOK("TikTok", "@maboutique", "tiktok.com", Regex("^https://(www|vm|vt)\\.tiktok\\.com/[A-Za-z0-9@._/-]{1,100}$")),
    FACEBOOK(
        "Facebook", "facebook.com/maboutique", "facebook.com",
        Regex("^https://www\\.facebook\\.com/(profile\\.php\\?id=[0-9]{1,20}|[A-Za-z0-9%._/-]{1,150})$"),
    ),
    INSTAGRAM("Instagram", "@maboutique", "instagram.com", Regex("^https://www\\.instagram\\.com/[A-Za-z0-9._/]{1,60}$"));

    /** Lien complet et sans suivi publicitaire, depuis un lien copié ou un nom de compte ; null si le champ est vide. */
    fun parse(text: String): String? {
        val typed = text.trim()
        if (typed.isEmpty()) return null
        val link = if (ACCOUNT.matches(typed) && !typed.endsWith(".com", ignoreCase = true)) {
            "https://www.$site/${if (this == TIKTOK) "@" else ""}${typed.removePrefix("@")}"
        } else {
            rebuild(typed)
        }
        if (link == null || !allowed.matches(link) || link.endsWith(".php")) throw InvalidInput("Lien $label invalide. Exemple : $example")
        return link
    }

    private fun rebuild(typed: String): String? {
        val (rawHost, rawPath, query) = LINK.matchEntire(typed)?.destructured ?: return null
        val host = rawHost.lowercase()
        if (host != site && !host.endsWith(".$site")) return null
        // vm. et vt. : liens courts donnés par l'application TikTok
        val sub = if (this == TIKTOK && (host.startsWith("vm.") || host.startsWith("vt."))) host.take(2) else "www"
        val path = NOT_ASCII.replace(rawPath) { URLEncoder.encode(it.value, "UTF-8") }
        val id = if (this == FACEBOOK && path == "/profile.php") query.split('&').firstOrNull { it.startsWith("id=") }?.drop(3) else null
        return "https://$sub.$site${path.trimEnd('/')}${id?.let { "?id=$it" }.orEmpty()}"
    }

    private companion object {
        val ACCOUNT = Regex("^@?[A-Za-z0-9._-]+$")
        val LINK = Regex("^(?:https?://)?([^/?#]+)([^?#]*)\\??([^#]*)(?:#.*)?$", RegexOption.IGNORE_CASE)
        val NOT_ASCII = Regex("[^\\x00-\\x7F]+")
    }
}
