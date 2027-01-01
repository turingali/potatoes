package expo.modules.foodfinder

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.MediaStore
import android.system.Os
import android.system.OsConstants
import android.util.AtomicFile
import android.util.Base64
import android.util.Log
import android.util.Size
import android.view.WindowManager
import androidx.exifinterface.media.ExifInterface
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileDescriptor
import java.io.IOException
import java.util.concurrent.ConcurrentLinkedQueue
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext

private const val LOOK_AT = 160
private const val MIN_CAMERA_COPY = 200
private const val THINNEST = 32
private const val AT_ONCE = 4
/** Longest side of a cut-out sent to the server. */
private const val COPY = 384

/** Finds the food photos in the gallery, on the phone. The app asks for permission first. */
class FoodFinderModule : Module() {
  private val openers = Dispatchers.IO.limitedParallelism(AT_ONCE)
  private val checkers = Dispatchers.IO.limitedParallelism(AT_ONCE)
  private val lookAhead = (Runtime.getRuntime().availableProcessors() - AT_ONCE).coerceIn(0, 2)
  private val inFlight = Semaphore(AT_ONCE + lookAhead)
  private val model by lazy { FoodModel(context.assets) }
  private val idle = ConcurrentLinkedQueue<FoodClassifier>()

  private fun readCut(name: String): Bitmap {
    require(File(name).name == name && name.endsWith(".webp"))
    return checkNotNull(BitmapFactory.decodeFile(File(folder(), name).path))
  }

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("FoodFinder")
    Constant("foodModel") { 3 }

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

    /** Every photo the app may see, newest first: only ones from the camera, unless the person picked them. */
    AsyncFunction("photos") Coroutine { ->
      withContext(Dispatchers.IO) { photos() }
    }

    /** Which of these photos are of food. */
    AsyncFunction("check") Coroutine { ids: List<Double> ->
      coroutineScope {
        val looks = ids.map { id ->
          async(openers) { inFlight.withPermit { look(id) } }
        }.awaitAll()
        mapOf(
          "food" to looks.filter { it.margin > 0f }.map { it.id },
          "unsure" to looks.filter { it.margin in -1f..0f }.map { it.id },
          "unreadable" to looks.filter { it.unreadable }.map { it.id },
          "openMs" to looks.sumOf { it.openMs },
          "lookMs" to looks.sumOf { it.lookMs }
        )
      }
    }

    AsyncFunction("photoCopy") Coroutine { id: Double ->
      withContext(openers) {
        val uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id.toLong())
        val photo = open(uri, COPY) ?: return@withContext null
        val original = photo.bitmap
        try {
          val scale = minOf(1f, COPY.toFloat() / maxOf(original.width, original.height))
          val matrix = android.graphics.Matrix().apply {
            setScale(scale, scale)
            postRotate(photo.rotation.toFloat())
          }
          val copy = Bitmap.createBitmap(original, 0, 0, original.width, original.height, matrix, true)
          try {
            val jpeg = ByteArrayOutputStream()
            check(copy.compress(Bitmap.CompressFormat.JPEG, 85, jpeg))
            Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP)
          } finally {
            if (copy !== original) copy.recycle()
          }
        } finally {
          original.recycle()
        }
      }
    }

    /** What a cut-out looks like, to find the same food twice. */
    AsyncFunction("print") Coroutine { name: String ->
      withContext(checkers) { classify(Picture(readCut(name), 0)) { print(it.bitmap) } }
    }

    /** A cut-out as a small JPEG on white, in base64, to send to the server. */
    AsyncFunction("smallCopy") Coroutine { name: String ->
      withContext(Dispatchers.IO) {
        val cut = readCut(name)
        val scale = minOf(1f, COPY.toFloat() / maxOf(cut.width, cut.height))
        val copy = Bitmap.createBitmap(
          maxOf(1, (cut.width * scale).toInt()),
          maxOf(1, (cut.height * scale).toInt()),
          Bitmap.Config.ARGB_8888
        )
        try {
          val canvas = Canvas(copy)
          canvas.drawColor(Color.WHITE)
          canvas.drawBitmap(cut, null, Rect(0, 0, copy.width, copy.height), Paint(Paint.FILTER_BITMAP_FLAG))
          val jpeg = ByteArrayOutputStream()
          copy.compress(Bitmap.CompressFormat.JPEG, 85, jpeg)
          Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP)
        } finally {
          cut.recycle()
          copy.recycle()
        }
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

  /** Where phones and cameras save what they take, on the phone or its memory card, and an album of food made from it. */
  private val cameraFolder = Regex("""/DCIM/(Camera|OpenCamera|Expert RAW|Food|\d{3}[^/]*)/""", RegexOption.IGNORE_CASE)
  /** Pictures shared from this app that the person saved. They're made of food photos already on the wall. */
  private val ourAlbum = "/Pictures/Potatoes/"
  private val screenshot = Regex("""^screen[ _-]?shot[ _-]*\d""", RegexOption.IGNORE_CASE)

  /** Someone who picked which photos the app sees meant all of those, wherever they came from. */
  private fun picked() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
    context.checkSelfPermission(Manifest.permission.READ_MEDIA_IMAGES) != PackageManager.PERMISSION_GRANTED

  private fun photos(): Map<String, Any> {
    // Marked deprecated for opening files by path, but it's the one column that says where a photo is on every Android.
    @Suppress("DEPRECATION")
    val columns = arrayOf(
      MediaStore.Images.Media._ID,
      MediaStore.Images.Media.DATE_TAKEN,
      MediaStore.Images.Media.DATE_ADDED,
      MediaStore.Images.Media.MIME_TYPE,
      MediaStore.Images.Media.DATA
    )
    val found = ArrayList<Pair<Double, Double>>()
    val picked = picked()
    var others = 0
    context.contentResolver.query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, columns, null, null, null)
      ?.use { row ->
        while (row.moveToNext()) {
          val path = row.getString(4).orEmpty()
          val wanted = picked || (cameraFolder.containsMatchIn(path) && !screenshot.containsMatchIn(path.substringAfterLast('/')))
          if (!wanted || path.contains(ourAlbum) || row.getString(3) == "image/gif") {
            others += 1
            continue
          }
          val taken = row.getLong(1).takeIf { it > 0 } ?: (row.getLong(2) * 1000)
          found += row.getLong(0).toDouble() to taken.toDouble()
        }
      } ?: throw UnreadableGalleryException()
    found.sortByDescending { it.second }
    // Updates made for older installs still read "screenshots".
    return mapOf("ids" to found.map { it.first }, "taken" to found.map { it.second }, "others" to others, "screenshots" to others)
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
    val file = File.createTempFile("wall-", ".png", context.cacheDir)
    file.outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
    picture.recycle()
    return Uri.fromFile(file).toString()
  }

  private class Look(
    val id: Double,
    val margin: Float,
    val unreadable: Boolean,
    val openMs: Double,
    val lookMs: Double
  )

  private suspend fun look(id: Double): Look {
    val start = SystemClock.elapsedRealtimeNanos()
    val image = try {
      open(ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id.toLong()))
    } catch (e: Exception) {
      null
    }
    val opened = SystemClock.elapsedRealtimeNanos()
    val openMs = (opened - start) / 1e6
    if (image == null) return Look(id, Float.NEGATIVE_INFINITY, true, openMs, 0.0)
    if (minOf(image.bitmap.width, image.bitmap.height) < THINNEST) {
      image.bitmap.recycle()
      return Look(id, Float.NEGATIVE_INFINITY, false, openMs, 0.0)
    }

    return withContext(checkers) { checkImage(id, image, openMs) }
  }

  private class Picture(val bitmap: Bitmap, val rotation: Int)

  private fun <T> classify(image: Picture, ask: FoodClassifier.(Picture) -> T): T {
    try {
      val classifier = idle.poll() ?: FoodClassifier(model)
      try {
        return classifier.ask(image)
      } finally {
        idle.add(classifier)
      }
    } finally {
      image.bitmap.recycle()
    }
  }

  private fun checkImage(id: Double, image: Picture, openMs: Double): Look {
    val start = SystemClock.elapsedRealtimeNanos()
    try {
      val margin = classify(image) { margin(it.bitmap, it.rotation) }
      return Look(id, margin, false, openMs, (SystemClock.elapsedRealtimeNanos() - start) / 1e6)
    } catch (e: Exception) {
      // One odd photo doesn't stop the rest.
      Log.w("FoodFinder", "Could not check a photo", e)
      return Look(id, Float.NEGATIVE_INFINITY, true, openMs, (SystemClock.elapsedRealtimeNanos() - start) / 1e6)
    }
  }

  /** A small copy of a photo, without opening all of it when there's a faster way. */
  private fun open(photo: Uri, side: Int = LOOK_AT): Picture? {
    context.contentResolver.openFileDescriptor(photo, "r")?.use { opened ->
      val file = opened.fileDescriptor
      val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFileDescriptor(file, null, size)
      if (size.outWidth <= 0 || size.outHeight <= 0) return null

      // Opening these takes the whole photo, but Android can make a small copy. It comes turned the right way.
      val whole = size.outMimeType == "image/heif" || size.outMimeType == "image/heic" || size.outMimeType == "image/avif"
      if (whole && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val copy = context.contentResolver.loadThumbnail(photo, Size(side, side), null)
        return Picture(copy, 0)
      }

      rewind(file)
      val exif = runCatching { ExifInterface(file) }.getOrNull()
      val copy = exif?.takeIf { side == LOOK_AT }?.let { cameraCopy(it, size.outWidth, size.outHeight) } ?: run {
        rewind(file)
        val options = BitmapFactory.Options().apply {
          inSampleSize = 1
          while (maxOf(size.outWidth, size.outHeight) / (inSampleSize * 2) >= side) inSampleSize *= 2
        }
        BitmapFactory.decodeFileDescriptor(file, null, options)
      } ?: return null
      return Picture(copy, if (whole) 0 else exif?.rotationDegrees ?: 0)
    }
    return null
  }

  /** The small copy cameras keep inside a photo, unless the photo was cropped since. */
  private fun cameraCopy(exif: ExifInterface, width: Int, height: Int): Bitmap? {
    val copy = exif.thumbnailBitmap ?: return null
    val sameShape = abs(copy.width.toFloat() / copy.height - width.toFloat() / height) < 0.03f
    if (sameShape && maxOf(copy.width, copy.height) >= MIN_CAMERA_COPY) return copy
    copy.recycle()
    return null
  }

  private fun rewind(file: FileDescriptor) {
    Os.lseek(file, 0, OsConstants.SEEK_SET)
  }
}

private class UnreadableGalleryException : CodedException("The gallery couldn’t be read")
