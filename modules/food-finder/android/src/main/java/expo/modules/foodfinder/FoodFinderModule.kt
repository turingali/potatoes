package expo.modules.foodfinder

import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.MediaStore
import android.system.Os
import android.system.OsConstants
import android.util.AtomicFile
import android.util.Log
import android.util.Size
import android.view.WindowManager
import androidx.exifinterface.media.ExifInterface
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeler
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileDescriptor
import java.io.IOException
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext

/** Longest side of the copy that's checked. Bigger ones find no more food. */
private const val LOOK_AT = 256
/** The camera's own small copy is used if it's at least this long. */
private const val SMALLEST_COPY = 200
/** ML Kit refuses anything thinner, like a very long panorama made small. */
private const val THINNEST = 32
private const val AT_ONCE = 4
private const val TIMEOUT_SECONDS = 30L

/** Finds the food photos in the gallery, on the phone. The app asks for permission first. */
class FoodFinderModule : Module() {
  private val workers = Dispatchers.IO.limitedParallelism(AT_ONCE)
  /** A labeler does one photo at a time, so each worker takes its own. */
  private val idle = ConcurrentLinkedQueue<ImageLabeler>()

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("FoodFinder")

    /** Where cut-outs of gallery photos are kept. The app's own file functions can't make files here, so that's done below. */
    Constant("folder") { Uri.fromFile(folder()).toString() }

    /** What was found so far, as it was last kept. */
    Function("readWall") {
      val file = wallFile()
      if (file.baseFile.exists()) String(file.readFully()) else null
    }

    /** All of it or none of it, even if the app is closed halfway. */
    Function("keepWall") { wall: String ->
      val file = wallFile()
      val stream = file.startWrite()
      try {
        stream.write(wall.toByteArray())
        file.finishWrite(stream)
      } catch (e: IOException) {
        file.failWrite(stream)
        throw e
      }
    }

    Function("deleteCut") { name: String -> File(folder(), name).delete() }

    Function("deleteAll") {
      folder().deleteRecursively()
      pictures(context.cacheDir).forEach { it.delete() }
      // Pictures that were shared are kept by react-native-view-shot under this name.
      listOfNotNull(context.cacheDir, context.externalCacheDir)
        .flatMap { dir -> dir.listFiles { file -> file.name.startsWith("ReactNative-snapshot-image") }.orEmpty().toList() }
        .forEach { it.delete() }
    }

    /** Every photo the app may see, newest first, without screenshots. */
    AsyncFunction("photos") Coroutine { ->
      withContext(Dispatchers.IO) { photos() }
    }

    /** Which of these photos are of food. */
    AsyncFunction("check") Coroutine { ids: List<Double> ->
      coroutineScope {
        val looks = ids.map { id -> async(workers) { look(id) } }.awaitAll()
        mapOf(
          "food" to looks.filter { it.food }.map { it.id },
          "unreadable" to looks.filter { it.unreadable }.map { it.id },
          "openMs" to looks.sumOf { it.openMs },
          "lookMs" to looks.sumOf { it.lookMs }
        )
      }
    }

    /** Draws cut-outs onto one see-through picture and gives its address. A place is [x, y, longest side, degrees]. */
    AsyncFunction("draw") Coroutine { cuts: List<String>, places: List<List<Double>>, width: Int, height: Int ->
      withContext(Dispatchers.IO) { draw(cuts, places, width, height) }
    }

    /** Keeps the screen from turning off during a long look. */
    Function("keepAwake") { on: Boolean ->
      val activity = appContext.currentActivity
      activity?.runOnUiThread {
        if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
    }

    OnDestroy {
      while (true) (idle.poll() ?: break).close()
    }
  }

  /** Android doesn't back this up, so what's in it stays on the phone. */
  private fun folder() = File(context.noBackupFilesDir, "food-wall").apply { mkdirs() }

  private fun wallFile() = AtomicFile(File(folder(), "wall.json"))

  private fun photos(): Map<String, Any> {
    val columns = mutableListOf(
      MediaStore.Images.Media._ID,
      MediaStore.Images.Media.DATE_TAKEN,
      MediaStore.Images.Media.DATE_ADDED,
      MediaStore.Images.Media.MIME_TYPE,
      MediaStore.Images.Media.DISPLAY_NAME,
      MediaStore.Images.Media.BUCKET_DISPLAY_NAME
    )
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) columns += MediaStore.Images.Media.RELATIVE_PATH
    val found = ArrayList<Pair<Double, Double>>()
    var screenshots = 0
    context.contentResolver.query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, columns.toTypedArray(), null, null, null)
      ?.use { row ->
        while (row.moveToNext()) {
          if (row.getString(3) == "image/gif") continue
          if ((4 until columns.size).any { row.getString(it)?.contains("screenshot", ignoreCase = true) == true }) {
            screenshots += 1
            continue
          }
          val taken = row.getLong(1).takeIf { it > 0 } ?: (row.getLong(2) * 1000)
          found += row.getLong(0).toDouble() to taken.toDouble()
        }
      } ?: throw UnreadableGalleryException()
    found.sortByDescending { it.second }
    return mapOf("ids" to found.map { it.first }, "taken" to found.map { it.second }, "screenshots" to screenshots)
  }

  private fun pictures(dir: File) = dir.listFiles { file -> file.name.startsWith("wall-") }.orEmpty()

  /** One cut-out is open at a time, so even a wall of thousands fits in memory. */
  private fun draw(cuts: List<String>, places: List<List<Double>>, width: Int, height: Int): String {
    val picture = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(picture)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    cuts.zip(places).forEach { (cut, place) ->
      val (x, y, side, turn) = place.map { it.toFloat() }
      val path = Uri.parse(cut).path ?: return@forEach
      val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(path, size)
      val options = BitmapFactory.Options().apply {
        inSampleSize = 1
        while (maxOf(size.outWidth, size.outHeight) / (inSampleSize * 2) >= side) inSampleSize *= 2
      }
      val food = BitmapFactory.decodeFile(path, options) ?: return@forEach
      val scale = side / maxOf(food.width, food.height)
      canvas.save()
      canvas.translate(x, y)
      canvas.rotate(turn)
      canvas.scale(scale, scale)
      canvas.drawBitmap(food, -food.width / 2f, -food.height / 2f, paint)
      canvas.restore()
      food.recycle()
    }
    // A new name each time, so the last picture isn't shown instead.
    // Only old ones go: another may have just been drawn.
    val old = System.currentTimeMillis() - 60_000
    pictures(context.cacheDir).filter { it.lastModified() < old }.forEach { it.delete() }
    val file = File(context.cacheDir, "wall-${System.currentTimeMillis()}.png")
    file.outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
    picture.recycle()
    return Uri.fromFile(file).toString()
  }

  private class Look(
    val id: Double,
    val food: Boolean,
    val unreadable: Boolean,
    val openMs: Double,
    val lookMs: Double
  )

  private fun look(id: Double): Look {
    val start = SystemClock.elapsedRealtimeNanos()
    val image = try {
      open(ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id.toLong()))
    } catch (e: Exception) {
      null
    }
    val opened = SystemClock.elapsedRealtimeNanos()
    val openMs = (opened - start) / 1e6
    if (image == null) return Look(id, food = false, unreadable = true, openMs, 0.0)
    if (minOf(image.width, image.height) < THINNEST) return Look(id, food = false, unreadable = false, openMs, 0.0)

    val labeler = idle.poll() ?: ImageLabeling.getClient(ImageLabelerOptions.DEFAULT_OPTIONS)
    try {
      val labels = Tasks.await(labeler.process(image), TIMEOUT_SECONDS, TimeUnit.SECONDS)
      val food = isFood(labels.associate { it.text to it.confidence })
      return Look(id, food, unreadable = false, openMs, (SystemClock.elapsedRealtimeNanos() - opened) / 1e6)
    } catch (e: Exception) {
      // One odd photo doesn't stop the rest.
      Log.w("FoodFinder", "Could not check a photo", e)
      return Look(id, food = false, unreadable = true, openMs, (SystemClock.elapsedRealtimeNanos() - opened) / 1e6)
    } finally {
      idle.add(labeler)
    }
  }

  /** A small copy of a photo, without opening all of it when there's a faster way. */
  private fun open(photo: Uri): InputImage? {
    context.contentResolver.openFileDescriptor(photo, "r")?.use { opened ->
      val file = opened.fileDescriptor
      val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFileDescriptor(file, null, size)
      if (size.outWidth <= 0 || size.outHeight <= 0) return null

      // Opening these takes the whole photo, but Android can make a small copy. It comes turned the right way.
      val whole = size.outMimeType == "image/heif" || size.outMimeType == "image/heic" || size.outMimeType == "image/avif"
      if (whole && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val copy = context.contentResolver.loadThumbnail(photo, Size(LOOK_AT, LOOK_AT), null)
        return InputImage.fromBitmap(copy, 0)
      }

      rewind(file)
      val exif = runCatching { ExifInterface(file) }.getOrNull()
      val copy = exif?.let { cameraCopy(it, size.outWidth, size.outHeight) } ?: run {
        rewind(file)
        val options = BitmapFactory.Options().apply {
          inSampleSize = 1
          while (maxOf(size.outWidth, size.outHeight) / (inSampleSize * 2) >= LOOK_AT) inSampleSize *= 2
        }
        BitmapFactory.decodeFileDescriptor(file, null, options)
      } ?: return null
      return InputImage.fromBitmap(fit(copy), if (whole) 0 else exif?.rotationDegrees ?: 0)
    }
    return null
  }

  /** The small copy cameras keep inside a photo, unless the photo was cropped since. */
  private fun cameraCopy(exif: ExifInterface, width: Int, height: Int): Bitmap? {
    val copy = exif.thumbnailBitmap ?: return null
    val sameShape = abs(copy.width.toFloat() / copy.height - width.toFloat() / height) < 0.03f
    return copy.takeIf { sameShape && maxOf(it.width, it.height) >= SMALLEST_COPY }
  }

  private fun rewind(file: FileDescriptor) {
    Os.lseek(file, 0, OsConstants.SEEK_SET)
  }

  private fun fit(picture: Bitmap): Bitmap {
    val scale = LOOK_AT.toFloat() / maxOf(picture.width, picture.height)
    if (scale >= 1f) return picture
    return Bitmap.createScaledBitmap(
      picture,
      maxOf(1, Math.round(picture.width * scale)),
      maxOf(1, Math.round(picture.height * scale)),
      true
    )
  }
}

private class UnreadableGalleryException : CodedException("The gallery couldn’t be read")
