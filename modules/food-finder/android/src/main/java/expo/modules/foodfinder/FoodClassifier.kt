package expo.modules.foodfinder

import android.content.res.AssetManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Random
import kotlin.math.sqrt
import org.tensorflow.lite.Interpreter

private const val SIDE = 160
private const val FEATURES = 1280
private const val PRINT_INTS = 16

internal class FoodModel(assets: AssetManager) {
  val meal = weights(assets, "food.weights", 1)
  val individual = weights(assets, "produce.weights", 10)

  /** Always the same, because prints are kept and compared later. */
  val signs by lazy {
    val random = Random(7)
    Array(PRINT_INTS * 32) { IntArray(FEATURES) { if (random.nextBoolean()) 1 else -1 } }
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

  /** Lets a few photos too many through, because the server looks again at what was cut out of them. */
  fun margin(bitmap: Bitmap, degrees: Int): Float {
    look(bitmap, degrees)
    var squared = 0
    for (value in output[0]) {
      val x = value.toInt() + 128
      squared += x * x
    }
    if (squared == 0) return Float.NEGATIVE_INFINITY
    val length = sqrt(squared.toFloat())
    val meal = score(model.meal, 0, length)
    if (meal > 0f) return meal
    val item = (model.individual.indices step (FEATURES + 1)).maxOf { score(model.individual, it, length) }
    return maxOf(meal, item - 0.5f)
  }

  /** 512 yes-or-no answers about a picture. Two pictures of the same thing differ in few of them. */
  fun print(bitmap: Bitmap): List<Int> {
    look(bitmap, 0)
    return List(PRINT_INTS) { i ->
      var bits = 0
      for (bit in 0 until 32) {
        val signs = model.signs[i * 32 + bit]
        var sum = 0
        for (j in 0 until FEATURES) sum += signs[j] * (output[0][j].toInt() + 128)
        if (sum > 0) bits = bits or (1 shl bit)
      }
      bits
    }
  }

  private fun look(bitmap: Bitmap, degrees: Int) {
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
