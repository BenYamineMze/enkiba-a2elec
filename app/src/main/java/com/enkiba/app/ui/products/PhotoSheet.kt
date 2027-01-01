package com.enkiba.app.ui.products

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.enkiba.app.models.Product
import com.enkiba.app.ui.components.PrimaryButton
import com.enkiba.app.ui.components.ProductPhoto
import com.enkiba.app.ui.components.SecondaryButton
import com.enkiba.app.ui.theme.EnkibaTheme
import com.enkiba.app.ui.theme.Spacing
import java.io.File

class PhotoActions(
    val onOpen: () -> Unit = {},
    val onClose: () -> Unit = {},
    val onPicked: (Uri) -> Unit = {},
    val onSave: () -> Unit = {},
    val onRemove: () -> Unit = {},
    val onProblem: (String) -> Unit = {},
)

/** Toujours le même fichier : l'appareil photo le remplace, rien ne s'accumule. */
private fun cameraUri(context: Context): Uri {
    val file = File(context.cacheDir, "camera/article.jpg").apply { parentFile?.mkdirs() }
    return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
}

/** Ajouter, changer ou retirer la photo d'un article (admin). L'aperçu est celui qui sera envoyé. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PhotoSheet(product: Product, editor: PhotoEditor, actions: PhotoActions) {
    val context = LocalContext.current
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { it?.let(actions.onPicked) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken ->
        if (taken) actions.onPicked(cameraUri(context))
    }
    val openCamera = {
        try {
            camera.launch(cameraUri(context))
        } catch (_: ActivityNotFoundException) {
            actions.onProblem("Aucun appareil photo sur ce téléphone")
        }
    }
    // Le scan des codes QR déclare la caméra : Android exige alors l'autorisation ici aussi
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) openCamera() else actions.onProblem("Autorisez l'appareil photo dans les réglages du téléphone, ou choisissez une photo")
    }
    val takePhoto = {
        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (granted) openCamera() else permission.launch(Manifest.permission.CAMERA)
    }
    val choose = { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    val idle = editor.busy == null

    ModalBottomSheet(
        onDismissRequest = actions.onClose,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.background,
    ) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding()
                .padding(horizontal = Spacing.screen).padding(bottom = Spacing.lg),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(Spacing.md),
        ) {
            Text("Photo de l'article", style = MaterialTheme.typography.titleLarge)
            val frame = Modifier.size(200.dp).clip(MaterialTheme.shapes.large)
            if (editor.preview != null) {
                Image(editor.preview.asImageBitmap(), contentDescription = "Aperçu de la nouvelle photo", modifier = frame)
            } else {
                ProductPhoto(product.image, frame, small = false) {
                    Box(frame.background(MaterialTheme.colorScheme.primaryContainer), contentAlignment = Alignment.Center) {
                        Icon(Icons.Rounded.PhotoCamera, contentDescription = null, tint = EnkibaTheme.colors.link, modifier = Modifier.size(44.dp))
                    }
                }
            }
            editor.error?.let {
                Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
            }
            if (!idle) {
                CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                Text(editor.busy.orEmpty(), style = MaterialTheme.typography.bodyMedium)
            } else {
                if (editor.preview != null) {
                    PrimaryButton("Enregistrer la photo", onClick = actions.onSave, modifier = Modifier.fillMaxWidth())
                    SecondaryButton("Reprendre une photo", onClick = takePhoto, modifier = Modifier.fillMaxWidth())
                } else {
                    PrimaryButton("Prendre une photo", onClick = takePhoto, modifier = Modifier.fillMaxWidth())
                }
                SecondaryButton("Choisir dans la galerie", onClick = choose, modifier = Modifier.fillMaxWidth())
                if (editor.preview == null && product.image != null) {
                    TextButton(onClick = actions.onRemove) { Text("Retirer la photo", color = MaterialTheme.colorScheme.error) }
                }
            }
            Text(
                "Recadrée en carré et réduite avant l'envoi. Les clients la voient sur le site.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        }
    }
}
