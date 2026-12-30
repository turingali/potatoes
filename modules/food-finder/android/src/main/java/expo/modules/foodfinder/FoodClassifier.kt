package expo.modules.foodfinder

import android.content.res.AssetManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.sqrt
import org.tensorflow.lite.Interpreter

private const val SIDE = 160
private const val FEATURES = 1280
private const val OBJECTS = 5
private const val CLASSES = OBJECTS + 49
private const val LOGIT_STEP = 0.00008980513f

internal class FoodModel(assets: AssetManager) {
  val meal = weights(assets, "food.weights", 1)
  val individual = weights(assets, "produce.weights", 10)
  private val bias = IntArray(CLASSES)
  private val categories = ByteArray(CLASSES * FEATURES)

  init {
    val bytes = assets.open("objects.weights").use { it.readBytes() }
    val data = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    for (i in bias.indices) bias[i] = data.int
    data.get(categories)
  }

  fun looksLikePackagingOrGear(features: ByteArray): Boolean {
    var objectScore = Int.MIN_VALUE
    var foodScore = Int.MIN_VALUE
    for (i in bias.indices) {
      var total = bias[i]
      val offset = i * FEATURES
      for (j in features.indices) total += categories[offset + j] * (features[j].toInt() + 128)
      if (i < OBJECTS) objectScore = maxOf(objectScore, total) else foodScore = maxOf(foodScore, total)
    }
    return (objectScore - foodScore) * LOGIT_STEP >= 1f
  }

  private fun weights(assets: AssetManager, name: String, count: Int) = FloatArray((FEATURES + 1) * count).also { values ->
    val bytes = assets.open(name).use { it.readBytes() }
    require(bytes.size == values.size * Float.SIZE_BYTES)
    ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer().get(values)
  }
  val network = assets.open("potatoes.tflite").use { stream ->
    val data = stream.readBytes()
    ByteBuffer.allocateDirect(data.size).order(ByteOrder.nativeOrder()).apply {
      put(data)
      rewind()
    }
  }
}

internal class FoodClassifier(private val model: FoodModel) : AutoCloseable {
  private val interpreter = Interpreter(
    model.network.duplicate().order(ByteOrder.nativeOrder()),
    Interpreter.Options().setNumThreads(1)
  )
  private val input = ByteBuffer.allocateDirect(SIDE * SIDE * 3).order(ByteOrder.nativeOrder())
  private val output = Array(1) { ByteArray(FEATURES) }
  private val pixels = IntArray(SIDE * SIDE)
  private val tile = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888)
  private val canvas = Canvas(tile)
  private val bounds = Rect(0, 0, SIDE, SIDE)
  private val filter = Paint(Paint.FILTER_BITMAP_FLAG)

  fun accepts(bitmap: Bitmap, degrees: Int, sticker: Boolean): Boolean {
    tile.eraseColor(Color.rgb(244, 246, 253))
    canvas.save()
    try {
      canvas.rotate(degrees.toFloat(), SIDE / 2f, SIDE / 2f)
      canvas.drawBitmap(bitmap, null, bounds, filter)
    } finally {
      canvas.restore()
    }
    tile.getPixels(pixels, 0, SIDE, 0, 0, SIDE, SIDE)
    input.rewind()
    for (pixel in pixels) {
      input.put((pixel shr 16).toByte())
      input.put((pixel shr 8).toByte())
      input.put(pixel.toByte())
    }
    input.rewind()
    interpreter.run(input, output)
    var squared = 0
    for (value in output[0]) {
      val x = value.toInt() + 128
      squared += x * x
    }
    if (squared == 0) return false
    val length = sqrt(squared.toFloat())
    val meal = score(model.meal, 0, length) > (if (sticker) 0.4f else 0.6f)
    if (!meal && (model.individual.indices step (FEATURES + 1)).none { score(model.individual, it, length) > 1f }) {
      return false
    }
    return !sticker || !model.looksLikePackagingOrGear(output[0])
  }

  private fun score(weights: FloatArray, offset: Int, length: Float): Float {
    var dot = 0f
    for (i in 0 until FEATURES) dot += weights[offset + 1 + i] * (output[0][i].toInt() + 128)
    return weights[offset] + dot / length
  }

  override fun close() {
    interpreter.close()
    tile.recycle()
  }
}
