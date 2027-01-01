package expo.modules.photocutout

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.system.Os
import android.system.OsConstants
import androidx.exifinterface.media.ExifInterface
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenter
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Longest side of the photo the model looks at. It works best above 512. */
private const val LOOK_AT = 1024
/** Longest side of a finished cut-out: sharp as the big dish on Saved. */
private const val CUTOUT = 640
/** A part of a photo smaller than this is too blurry for the wall. */
private const val SMALLEST_PIECE = 96
/** ML Kit refuses anything thinner. */
private const val THINNEST = 32
private const val TIMEOUT_SECONDS = 30L

/** Cuts what's in front out of a photo, on the phone. The model comes from Google Play services. */
class PhotoCutoutModule : Module() {
  private var open: SubjectSegmenter? = null

  @Synchronized
  private fun segmenter() = open ?: SubjectSegmentation.getClient(
    SubjectSegmenterOptions.Builder().enableForegroundConfidenceMask().build()
  ).also { open = it }

  @Synchronized
  private fun close() {
    open?.close()
    open = null
  }

  override fun definition() = ModuleDefinition {
    Name("PhotoCutout")

    /** Lets the app cut photos again once it's an install that makes them bigger. */
    Constant("longest") { CUTOUT }

    /** Whether the model is on this phone. If not, asks Google Play services to fetch it. */
    AsyncFunction("prepare") Coroutine { ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      withContext(Dispatchers.IO) {
        val client = ModuleInstall.getClient(context)
        val model = segmenter()
        val ready = Tasks.await(client.areModulesAvailable(model), TIMEOUT_SECONDS, TimeUnit.SECONDS).areModulesAvailable()
        if (!ready) {
          val request = ModuleInstallRequest.newBuilder().addApi(model).build()
          Tasks.await(client.installModules(request), TIMEOUT_SECONDS, TimeUnit.SECONDS)
        }
        ready
      }
    }

    /** Writes the cut-out of `from` to `to` and gives its size, or null when there's nothing good to cut out. */
    AsyncFunction("cutOut") Coroutine { from: String, to: String ->
      withContext(Dispatchers.IO) { cutOut(from, to) }
    }

    /**
     * Cuts `from` out again and writes its separate parts to `to`, biggest first and as many as there
     * are names. Gives a size for each one written, or none when it's all one part.
     */
    AsyncFunction("cutPieces") Coroutine { from: String, to: List<String> ->
      withContext(Dispatchers.IO) { cutPieces(from, to) }
    }

    OnDestroy { close() }
  }

  private fun cutOut(from: String, to: String): Map<String, Int>? {
    val photo = read(from) ?: throw UnreadablePhotoException()
    val mask = maskOf(photo) ?: return null
    return save(photo, mask, to)
  }

  private fun cutPieces(from: String, to: List<String>): List<Map<String, Int>> {
    val photo = read(from) ?: throw UnreadablePhotoException()
    val pieces = maskOf(photo)?.pieces(photo.width, photo.height, to.size) ?: return emptyList()
    if (pieces.size < 2) return emptyList()
    return pieces.filter { maxOf(it.width, it.height) >= SMALLEST_PIECE }.mapIndexed { i, piece -> save(photo, piece, to[i]) }
  }

  private fun maskOf(photo: Bitmap): CutoutMask? {
    if (minOf(photo.width, photo.height) < THINNEST) return null
    val result = Tasks.await(segmenter().process(InputImage.fromBitmap(photo, 0)), TIMEOUT_SECONDS, TimeUnit.SECONDS)
    val buffer = result.foregroundConfidenceMask ?: return null
    val confidence = FloatArray(photo.width * photo.height)
    buffer.rewind()
    buffer.get(confidence)
    return cleanMask(confidence, photo.width, photo.height)
  }

  private fun save(photo: Bitmap, mask: CutoutMask, to: String): Map<String, Int> {
    val pixels = IntArray(mask.width * mask.height)
    photo.getPixels(pixels, 0, mask.width, mask.left, mask.top, mask.width, mask.height)
    for (y in 0 until mask.height) {
      for (x in 0 until mask.width) {
        val i = y * mask.width + x
        val alpha = mask.alpha[(mask.top + y) * photo.width + mask.left + x]
        pixels[i] = (alpha shl 24) or (pixels[i] and 0xFFFFFF)
      }
    }
    val cut = Bitmap.createBitmap(pixels, mask.width, mask.height, Bitmap.Config.ARGB_8888)
    val small = fit(cut, CUTOUT)

    // Written under another name first, so a half-written one is never shown.
    val file = File(Uri.parse(to).path ?: to)
    val part = File("${file.path}.part")
    @Suppress("DEPRECATION")
    val saved = part.outputStream().use { small.compress(Bitmap.CompressFormat.WEBP, 90, it) }
    if (!saved || !part.renameTo(file)) {
      part.delete()
      throw UnsavedCutoutException()
    }
    return mapOf("width" to small.width, "height" to small.height)
  }

  /** `from` is one of the app's own files, or a photo in the gallery (content://). */
  private fun read(from: String): Bitmap? {
    val uri = Uri.parse(from)
    val opened = if (uri.scheme == "content") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      context.contentResolver.openFileDescriptor(uri, "r")
    } else {
      ParcelFileDescriptor.open(File(uri.path ?: from), ParcelFileDescriptor.MODE_READ_ONLY)
    }
    return opened?.use {
      val file = it.fileDescriptor
      val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFileDescriptor(file, null, size)
      // Android turns these the right way itself.
      val turned = size.outMimeType == "image/heif" || size.outMimeType == "image/heic" || size.outMimeType == "image/avif"
      Os.lseek(file, 0, OsConstants.SEEK_SET)
      val degrees = if (turned) 0 else runCatching { ExifInterface(file).rotationDegrees }.getOrDefault(0)
      Os.lseek(file, 0, OsConstants.SEEK_SET)
      val options = BitmapFactory.Options().apply {
        inPreferredConfig = Bitmap.Config.ARGB_8888
        inSampleSize = 1
        while (maxOf(size.outWidth, size.outHeight) / (inSampleSize * 2) >= LOOK_AT) inSampleSize *= 2
      }
      BitmapFactory.decodeFileDescriptor(file, null, options)?.let { photo -> turn(fit(photo, LOOK_AT), degrees) }
    }
  }

  private fun turn(picture: Bitmap, degrees: Int): Bitmap {
    if (degrees == 0) return picture
    val matrix = Matrix().apply { postRotate(degrees.toFloat()) }
    return Bitmap.createBitmap(picture, 0, 0, picture.width, picture.height, matrix, true)
  }

  /** The picture, made smaller if its longest side is over `longest`. */
  private fun fit(picture: Bitmap, longest: Int): Bitmap {
    val scale = longest.toFloat() / maxOf(picture.width, picture.height)
    if (scale >= 1f) return picture
    return Bitmap.createScaledBitmap(
      picture,
      maxOf(1, Math.round(picture.width * scale)),
      maxOf(1, Math.round(picture.height * scale)),
      true
    )
  }
}

private class UnreadablePhotoException : CodedException("The photo couldn’t be read")

private class UnsavedCutoutException : CodedException("The cut-out couldn’t be saved")
