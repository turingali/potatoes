package expo.modules.foodfinder

import android.content.res.AssetManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel
import org.tensorflow.lite.Interpreter

private const val SIDE = 224

/** Looks harder at a cut-out than FoodClassifier does at a photo. Too slow for a whole gallery, fine for what's left of it. */
internal class StickerScorer(assets: AssetManager) : AutoCloseable {
  // Read from the installed app as needed, so its 40 MB never sit in the app's own memory twice.
  private val network = assets.openFd("stickers.tflite").use { file ->
    file.createInputStream().use { it.channel.map(FileChannel.MapMode.READ_ONLY, file.startOffset, file.declaredLength) }
  }
  private val interpreter = Interpreter(network, Interpreter.Options().setNumThreads(4))
  private val input = ByteBuffer.allocateDirect(SIDE * SIDE * 3 * Float.SIZE_BYTES).order(ByteOrder.nativeOrder())
  private val output = Array(1) { FloatArray(1) }
  private val pixels = IntArray(SIDE * SIDE)
  private val tile = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888)
  private val canvas = Canvas(tile)
  private val bounds = Rect(0, 0, SIDE, SIDE)
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)

  /** How much it looks like food: over 3 is food. The average of a few views, because one can be misleading. */
  @Synchronized
  fun score(cut: Bitmap): Float {
    // Halved until it's close, so shrinking it doesn't skip pixels.
    var small = cut
    while (minOf(small.width, small.height) >= SIDE * 2) {
      val half = Bitmap.createScaledBitmap(small, small.width / 2, small.height / 2, true)
      if (small !== cut) small.recycle()
      small = half
    }
    try {
      return (view(small) + view(small, mirrored = true) + view(small, degrees = 10f) + view(small, degrees = -10f)) / 4
    } finally {
      if (small !== cut) small.recycle()
    }
  }

  private fun view(cut: Bitmap, degrees: Float = 0f, mirrored: Boolean = false): Float {
    tile.eraseColor(Color.rgb(244, 246, 253))
    canvas.save()
    try {
      canvas.rotate(degrees, SIDE / 2f, SIDE / 2f)
      if (mirrored) canvas.scale(-1f, 1f, SIDE / 2f, SIDE / 2f)
      canvas.drawBitmap(cut, null, bounds, paint)
    } finally {
      canvas.restore()
    }
    tile.getPixels(pixels, 0, SIDE, 0, 0, SIDE, SIDE)
    input.rewind()
    for (pixel in pixels) {
      input.putFloat((pixel shr 16 and 0xFF).toFloat())
      input.putFloat((pixel shr 8 and 0xFF).toFloat())
      input.putFloat((pixel and 0xFF).toFloat())
    }
    input.rewind()
    interpreter.run(input, output)
    return output[0][0]
  }

  @Synchronized
  override fun close() {
    interpreter.close()
    tile.recycle()
  }
}
