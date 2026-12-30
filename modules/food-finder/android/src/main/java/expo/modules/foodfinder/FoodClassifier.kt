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

internal class FoodModel(assets: AssetManager) {
  val weights = FloatArray(FEATURES + 1).also { values ->
    val bytes = assets.open("food.weights").use { it.readBytes() }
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

internal class FoodClassifier(model: FoodModel) : AutoCloseable {
  private val weights = model.weights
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
    var dot = 0f
    for (i in 0 until FEATURES) {
      val x = output[0][i].toInt() + 128
      squared += x * x
      dot += weights[i + 1] * x
    }
    if (squared == 0) return false
    val margin = weights[0] + dot / sqrt(squared.toFloat())
    return margin > (if (sticker) 0.4f else 0.6f)
  }

  override fun close() {
    interpreter.close()
    tile.recycle()
  }
}
