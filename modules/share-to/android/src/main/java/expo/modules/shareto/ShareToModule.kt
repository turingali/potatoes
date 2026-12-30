package expo.modules.shareto

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/** Opens one app with a picture in it, without the phone's list of every app. */
class ShareToModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShareTo")

    /** False when that app isn't on this phone. */
    AsyncFunction("send") { app: String, picture: String ->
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
      try {
        activity.startActivity(intent)
        true
      } catch (e: ActivityNotFoundException) {
        false
      }
    }
  }
}
