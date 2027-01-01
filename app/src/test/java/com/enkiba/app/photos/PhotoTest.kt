package com.enkiba.app.photos

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhotoTest {

    private val id = "0f8fad5b-d9cb-469f-a165-70867728950e"

    @Test
    fun premierEssaiSousLePoidsVise() {
        var tries = 0
        val out = PhotoShrinker.lightest { _, _ -> tries++; ByteArray(if (tries < 3) 50_000 else 20_000) }
        assertEquals(3, tries)
        assertEquals(20_000, out.size)
    }

    @Test
    fun sinonLePlusLeger() {
        val out = PhotoShrinker.lightest { size, quality -> ByteArray(30_000 + size * quality) }
        assertEquals(30_000 + 320 * 30, out.size)
    }

    @Test
    fun nomDeFichierStrict() {
        assertTrue(ProductPhotos.isValid("$id/$id.webp"))
        assertTrue(ProductPhotos.isValid("$id/$id.jpg"))
        assertFalse(ProductPhotos.isValid(null))
        assertFalse(ProductPhotos.isValid("$id/../$id.webp"))
        assertFalse(ProductPhotos.isValid("$id/$id.png"))
    }
}
