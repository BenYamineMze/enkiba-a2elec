package com.enkiba.app.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import com.enkiba.app.photos.ProductPhotos

/**
 * Photo d'un article, ou [fallback] s'il n'en a pas ou si elle n'est pas encore sur le téléphone.
 * Décorative : le nom de l'article est toujours écrit à côté.
 */
@Composable
fun ProductPhoto(
    path: String?,
    modifier: Modifier = Modifier,
    small: Boolean = true,
    contentScale: ContentScale = ContentScale.Crop,
    fallback: @Composable () -> Unit,
) {
    val context = LocalContext.current
    var bitmap by remember(path, small) { mutableStateOf(ProductPhotos.cached(path, small)) }
    LaunchedEffect(path, small) {
        if (bitmap == null) bitmap = ProductPhotos.load(context, path, small)
    }
    val shown = bitmap
    if (shown == null) fallback()
    else Box(modifier.background(Color.White), contentAlignment = Alignment.Center) {
        Image(shown.asImageBitmap(), contentDescription = null, modifier = Modifier.fillMaxSize(), contentScale = contentScale)
    }
}
