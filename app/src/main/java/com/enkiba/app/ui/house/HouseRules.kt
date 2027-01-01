package com.enkiba.app.ui.house

import com.enkiba.app.models.Product
import com.enkiba.app.ui.storefront.InvalidInput
import com.enkiba.app.ui.storefront.cutText
import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject

// Projets de la maison interactive du site, réglés par l'administrateur (colonne shops.house).
// Mêmes règles que le site et la PWA (web/src/projects.ts, web/src/team/house.ts) : à modifier ensemble.

/** [x], [y] : point à toucher, dans le repère du dessin (760 × 540). */
data class Place(val name: String, val piece: String, val x: Int, val y: Int)

/** Équipement : liste automatique ([auto]), ou articles choisis dans [items]. */
data class Line(val auto: String? = null, val name: String? = null, val items: List<String>? = null, val first: String? = null)

/** Projet enregistré ; null garde la valeur d'origine. */
data class SavedProject(
    val id: String, val on: Boolean, val title: String? = null, val chip: String? = null, val text: String? = null,
    val place: String? = null, val icon: String? = null, val lines: List<Line>? = null,
)

data class Project(
    val id: String, val own: Boolean, val icon: String, val place: Place,
    val chip: String, val title: String, val text: String, val needs: List<Need>,
)

/** [few] : un seul article suffit. */
class Origin(
    val icon: String, val place: Place, val chip: String, val title: String, val text: String,
    val needs: Map<String, List<Regex>>, val off: Boolean = false, val few: Boolean = false,
)

object House {
    const val MAX_SHOWN = 10
    const val MAX_LINES = 10
    const val MAX_ITEMS = 40
    const val MAX_TITLE = 40
    const val MAX_CHIP = 22
    const val MAX_TEXT = 80
    const val MAX_NAME = 40

    private fun breaker(amps: Int) = Regex("^disjoncteur (?!diff).*\\b$amps ?a\\b")
    private val POT = listOf(Regex("^boite d.encastrement simple"), Regex("^boite d.encastrement"), Regex("^pot\\b"))
    private val LIGHT = listOf(Regex("^fil .*\\b1[.,]5\\b"))
    private val POWER = listOf(Regex("^fil .*\\b2[.,]5\\b"))
    private val WAGO = listOf(Regex("wago 3\\b"), Regex("wago"))
    private val JUNCTION = listOf(Regex("^boite de derivation 80"), Regex("^boite de derivation"))
    private val SWITCH = listOf(Regex("^interrupteur simple encastr"), Regex("^interrupteur (?!diff)"))

    /** Fils et disjoncteurs suivent les repères de Legrand : 1,5 mm² jusqu'à 16 A, 2,5 mm² à 20 A, 6 mm² à 32 A. */
    val ORIGINS: Map<String, Origin> = linkedMapOf(
        "lampe" to Origin(
            "bulb", Place("Salon", "salon", 187, 390), "Une lampe", "Installer une lampe", "Un point lumineux et son interrupteur.",
            linkedMapOf(
                "fil" to LIGHT,
                "disjoncteur" to listOf(breaker(10)),
                "interrupteur" to SWITCH,
                "boite" to POT,
                "ampoule" to listOf(Regex("""^ampoule""")),
            ),
        ),
        "lumiere" to Origin(
            "spots", Place("Plafond du salon", "salon", 272, 352), "Plus de lumière", "Mettre plus de lumière", "Des spots au plafond, pour éclairer toute la pièce.",
            linkedMapOf(
                "spot" to listOf(Regex("""^spot led"""), Regex("""^spot""")),
                "panneau" to listOf(Regex("""^panneau led""")),
                "interrupteur" to SWITCH,
                "fil" to LIGHT,
                "borne" to WAGO,
            ),
        ),
        "prise" to Origin(
            "plug", Place("Chambre", "chambre", 333, 283), "Une prise", "Ajouter une prise", "Pour une lampe de chevet, un téléphone, un ventilateur.",
            linkedMapOf(
                "fil" to POWER,
                "disjoncteur" to listOf(breaker(20)),
                "prise" to listOf(Regex("""^prise simple encastr"""), Regex("""^prise (?!.*(rj|tv))""")),
                "boite" to POT,
                "borne" to WAGO,
            ),
        ),
        "moulure" to Origin(
            "trunk", Place("Mur de la chambre", "chambre", 230, 214), "Sans casser le mur", "Passer les fils sans casser le mur", "Les fils courent dans une moulure, posée sur le mur.",
            linkedMapOf(
                "moulure" to listOf(Regex("""^moulure 32""")),
                "interieur" to listOf(Regex("""^angle interieur 32""")),
                "plat" to listOf(Regex("""^angle plat 32""")),
                "embout" to listOf(Regex("""^embout.* 32""")),
                "prise" to listOf(Regex("""^prise simple en saillie""")),
            ),
        ),
        "gaine" to Origin(
            "coil", Place("Sous le toit", "combles", 380, 114), "Dans le mur", "Passer les fils dans le mur", "La gaine protège les fils cachés dans le mur.",
            linkedMapOf(
                "gaine16" to listOf(Regex("""^gaine .*\b16\b""")),
                "gaine20" to listOf(Regex("""^gaine .*\b20\b""")),
                "boite" to POT,
                "derivation" to JUNCTION,
                "borne" to WAGO,
            ),
        ),
        "internet" to Origin(
            "wifi", Place("Bureau", "bureau", 419, 295), "Internet", "Amener Internet au bureau", "Une prise réseau au mur, plus stable que le Wi-Fi.",
            linkedMapOf(
                "prise" to listOf(Regex("""^prise .*rj ?45""")),
                "boite" to POT,
                "gaine" to listOf(Regex("""^gaine .*\b16\b""")),
            ),
        ),
        "plaque" to Origin(
            "pan", Place("Cuisine", "cuisine", 420, 413), "Une plaque de cuisson", "Brancher une plaque de cuisson", "Un circuit à part, avec un câble plus gros.",
            linkedMapOf(
                "cable" to listOf(Regex("""^(cable|fil) (.*[ g])?6( ?mm|${'$'})""")),
                "disjoncteur" to listOf(breaker(32)),
                "gaine" to listOf(Regex("""^gaine .*\b20\b""")),
                "derivation" to JUNCTION,
            ),
        ),
        "tableau" to Origin(
            "panel", Place("Entrée", "entree", 588, 402), "Le tableau", "Monter un tableau électrique", "Le cœur de la maison : il protège chaque circuit.",
            linkedMapOf(
                "coffret" to listOf(Regex("""^coffret"""), Regex("""^tableau""")),
                "differentiel" to listOf(Regex("""^(interrupteur )?differentiel .*\b40 ?a\b"""), Regex("""^(interrupteur )?differentiel""")),
                "disjoncteur" to listOf(Regex("""^disjoncteur (?!diff)""")),
                "peigne" to listOf(Regex("""^peigne""")),
            ),
        ),
        "allumer" to Origin(
            "push", Place("Porte d'entrée", "entree", 654, 362), "Plusieurs boutons", "Allumer depuis plusieurs endroits", "Un bouton à chaque porte, une seule lampe.",
            linkedMapOf(
                "telerupteur" to listOf(Regex("""^telerupteur""")),
                "bouton" to listOf(Regex("""^bouton poussoir""")),
                "fil" to LIGHT,
                "disjoncteur" to listOf(breaker(10)),
                "boite" to POT,
            ), off = true,
        ),
        "dehors" to Origin(
            "wall", Place("Façade", "dehors", 714, 322), "Dehors", "Éclairer dehors", "Une lumière devant la maison, dès la nuit tombée.",
            linkedMapOf(
                "eclairage" to listOf(Regex("""^eclairage led""")),
                "tube" to listOf(Regex("""^tube irl 16"""), Regex("""^tube""")),
                "derivation" to JUNCTION,
                "cable" to listOf(Regex("""^cable 3g1""")),
            ), off = true,
        ),
        "rallonge" to Origin(
            "strip", Place("Sol du bureau", "bureau", 565, 305), "Une rallonge", "Brancher plusieurs appareils", "Une rallonge ou une multiprise pour le bureau.",
            linkedMapOf(
                "rallonge" to listOf(Regex("""^rallonge""")),
                "multiprise" to listOf(Regex("""^multiprise""")),
            ), off = true, few = true,
        ),
    )

    /** Emplacements libres, pour les projets créés par la boutique. */
    val PLACES: Map<String, Place> = linkedMapOf(
        "jardin" to Place("Jardin", "dehors", 28, 372),
        "mur" to Place("Mur du salon", "salon", 121, 383),
        "travail" to Place("Plan de travail", "cuisine", 489, 408),
        "plafond" to Place("Plafond de la chambre", "chambre", 322, 212),
        "etagere" to Place("Étagère du bureau", "bureau", 648, 262),
    )

    private val START = ORIGINS.map { (id, o) -> SavedProject(id, !o.off) }

    fun autoLines(id: String): List<Line> = ORIGINS[id]?.needs?.keys?.map { Line(auto = it) }.orEmpty()

    // --- Lecture et écriture

    private fun JsonElement?.string(): String? = this?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isString }?.asString
    private fun JsonElement?.filled(): String? = string()?.takeIf { it.isNotBlank() }

    /** Valeur de la base relue avec prudence ; null : la maison d'origine. */
    fun read(value: JsonElement?): List<SavedProject>? {
        if (value == null || !value.isJsonArray) return null
        val seen = mutableSetOf<String>()
        return value.asJsonArray.mapNotNull { e ->
            val v = e.takeIf { it.isJsonObject }?.asJsonObject ?: return@mapNotNull null
            val id = v["id"].filled() ?: return@mapNotNull null
            if (id in seen || (id !in ORIGINS && v["place"].filled() !in PLACES)) return@mapNotNull null
            seen += id
            SavedProject(
                id = id,
                on = v["on"]?.let { it.isJsonPrimitive && it.asJsonPrimitive.isBoolean && it.asBoolean } ?: false,
                title = v["title"].filled(), chip = v["chip"].filled(), text = v["text"].string(),
                place = v["place"].filled(), icon = v["icon"].filled(),
                lines = v["lines"]?.takeIf { it.isJsonArray }?.asJsonArray?.filter { it.isJsonObject }?.map { it.asJsonObject }?.map { l ->
                    Line(
                        auto = l["auto"].filled(), name = l["name"].filled(), first = l["first"].filled(),
                        items = l["items"]?.takeIf { it.isJsonArray }?.asJsonArray?.mapNotNull { it.string() },
                    )
                },
            )
        }
    }

    /** Les valeurs d'origine (null) ne sont pas écrites : le projet suit alors les améliorations du site. */
    fun write(house: List<SavedProject>): JsonArray = JsonArray().apply {
        house.forEach { p ->
            add(JsonObject().apply {
                addProperty("id", p.id)
                addProperty("on", p.on)
                listOf("title" to p.title, "chip" to p.chip, "text" to p.text, "place" to p.place, "icon" to p.icon)
                    .forEach { (k, v) -> if (v != null) addProperty(k, v) }
                p.lines?.let { lines -> add("lines", JsonArray().apply { lines.forEach { add(writeLine(it)) } }) }
            })
        }
    }

    private fun writeLine(l: Line) = JsonObject().apply {
        if (l.auto != null) addProperty("auto", l.auto)
        if (l.name != null) addProperty("name", l.name)
        l.items?.let { items -> add("items", JsonArray().apply { items.forEach(::add) }) }
        if (l.first != null) addProperty("first", l.first)
    }

    // --- Projets prêts à afficher

    /** Le catalogue tel que le site le montre. */
    fun siteProducts(products: List<Product>, hidden: Set<String>, showStock: Boolean): List<SiteProduct> =
        products.filter { it.id !in hidden }.map {
            SiteProduct(it.id, it.name.orEmpty(), it.category.orEmpty(), it.price, it.image, if (showStock) it.quantity > 0 else null)
        }

    /** Articles dont le nom ou la catégorie contient tous les mots. */
    fun search(products: List<SiteProduct>, query: String): List<SiteProduct> {
        val words = normalize(query).split(" ").filter { it.isNotBlank() }
        return products.filter { p -> words.all { it in p.searchText } }
    }

    /** Articles d'un équipement ; null : aucun dans le catalogue. */
    fun needOf(projectId: String, line: Line, products: List<SiteProduct>): Need? {
        if (line.items == null) return ORIGINS[projectId]?.needs?.get(line.auto)?.let { findNeed(products, it) }
        val byId = products.associateBy { it.id }
        val options = line.items.mapNotNull { byId[it] }.inStock().map { NeedOption(it, it.name.trim()) }
        return if (options.isEmpty()) null else Need(line.name ?: options[0].label, options, line.first)
    }

    /** null : ni d'origine, ni placé dans la maison. */
    fun project(saved: SavedProject, products: List<SiteProduct>): Project? {
        val origin = ORIGINS[saved.id]
        val place = origin?.place ?: PLACES[saved.place] ?: return null
        val title = saved.title ?: origin?.title ?: ""
        return Project(
            id = saved.id, own = origin == null, icon = origin?.icon ?: saved.icon ?: "tool", place = place, title = title,
            chip = saved.chip ?: origin?.chip ?: title, text = saved.text ?: origin?.text ?: "",
            needs = (saved.lines ?: autoLines(saved.id)).mapNotNull { needOf(saved.id, it, products) },
        )
    }

    /** Assez d'articles pour être utile : une liste automatique d'un seul article n'explique rien. */
    fun isUseful(saved: SavedProject, project: Project) =
        project.needs.size >= if (saved.lines != null || ORIGINS[saved.id]?.few == true) 1 else 2

    /** Projets visibles dans la maison, dans l'ordre. */
    fun shown(list: List<SavedProject>, products: List<SiteProduct>): List<Project> =
        list.filter { it.on }.mapNotNull { s -> project(s, products)?.takeIf { isUseful(s, it) } }.take(MAX_SHOWN)

    /** Tous les projets : ceux réglés, puis ceux d'origine pas encore enregistrés (éteints). */
    fun all(saved: List<SavedProject>?): List<SavedProject> =
        if (saved == null) START else saved + START.filter { s -> saved.none { it.id == s.id } }.map { it.copy(on = false) }

    // --- Enregistrement

    private fun oneLine(t: String?) = t.orEmpty().replace(Regex("\\s+"), " ").trim()

    /**
     * Prêt à enregistrer : seulement ce qui change de l'original.
     * @throws InvalidInput si le projet est incomplet
     */
    fun clean(draft: SavedProject, products: List<SiteProduct>): SavedProject {
        val origin = ORIGINS[draft.id]
        val title = oneLine(draft.title).ifEmpty { origin?.title.orEmpty() }
        if (title.isEmpty()) throw InvalidInput("Donnez un titre au projet")
        val chip = oneLine(draft.chip).ifEmpty { origin?.chip ?: cutText(title, MAX_CHIP).trim() }
        val text = oneLine(draft.text)
        val saved = SavedProject(
            id = draft.id, on = draft.on,
            title = title.takeIf { it != origin?.title },
            chip = chip.takeIf { it != origin?.chip },
            text = text.takeIf { draft.text != null && it != origin?.text.orEmpty() },
            place = if (origin == null) draft.place ?: PLACES.keys.first() else null,
            icon = if (origin == null) draft.icon ?: "tool" else null,
            lines = draft.lines?.takeUnless { sameAsOrigin(it, draft.id) }?.map(::cleanLine),
        )
        val project = project(saved, products)
        if (saved.on && (project == null || !isUseful(saved, project))) {
            throw InvalidInput("Choisissez d'abord des articles, ou éteignez le projet")
        }
        return saved
    }

    private fun sameAsOrigin(lines: List<Line>, id: String): Boolean {
        val auto = autoLines(id)
        return lines.size == auto.size && lines.zip(auto).all { (l, o) -> l.items == null && l.auto == o.auto }
    }

    private fun cleanLine(l: Line): Line {
        if (l.items == null) return Line(auto = l.auto)
        if (l.items.size > MAX_ITEMS) throw InvalidInput("$MAX_ITEMS articles au plus par équipement")
        return Line(l.auto, oneLine(l.name).ifEmpty { null }, l.items, l.first?.takeIf { it in l.items })
    }
}
