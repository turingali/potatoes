package expo.modules.shareto

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException

/** Opens one app with a picture in it, without the phone's list of every app. */
class ShareToModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShareTo")

    /**
     * Goes straight to the app's screen with `screen` in its name, like Instagram's for stories. If
     * it has none, the app or the phone asks where to put the picture. False when the app isn't here.
     */
    AsyncFunction("sendTo") { app: String, screen: String, picture: String ->
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      val file = File(Uri.parse(picture).path ?: picture)
      // expo-sharing already lets other apps read the files it's asked to share.
      val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.SharingFileProvider", file)
      val intent = Intent(Intent.ACTION_SEND).apply {
        type = "image/jpeg"
        setPackage(app)
        putExtra(Intent.EXTRA_STREAM, uri)
        clipData = ClipData.newRawUri(null, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      activity.packageManager.queryIntentActivities(intent, 0)
          .firstOrNull { it.activityInfo.exported && it.activityInfo.name.contains(screen, ignoreCase = true) }
          ?.let { intent.setClassName(app, it.activityInfo.name) }
      try {
        activity.startActivity(intent)
        true
      } catch (e: ActivityNotFoundException) {
        false
      }
    }

    /** Puts a JPEG in the gallery, in an album called Potatoes. Before Android 10 this would need the person's permission. */
    AsyncFunction("saveToGallery") { picture: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return@AsyncFunction false
      save(File(Uri.parse(picture).path ?: picture))
      true
    }
  }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun save(picture: File) {
    val gallery = (appContext.reactContext ?: throw Exceptions.ReactContextLost()).contentResolver
    // Other apps don't see it until all of it is there.
    val about = ContentValues().apply {
      put(MediaStore.Images.Media.DISPLAY_NAME, "potatoes-${System.currentTimeMillis()}.jpg")
      put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
      put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Potatoes")
      put(MediaStore.Images.Media.IS_PENDING, 1)
    }
    val saved = gallery.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), about)
      ?: throw IOException("The gallery didn’t take the picture")
    try {
      (gallery.openOutputStream(saved) ?: throw IOException("The gallery didn’t take the picture")).use { to ->
        picture.inputStream().use { it.copyTo(to) }
      }
      gallery.update(saved, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
    } catch (e: Exception) {
      gallery.delete(saved, null, null)
      throw e
    }
  }
}
