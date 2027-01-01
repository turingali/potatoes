package expo.modules.photocutout

/** Parts smaller than this next to the biggest one are crumbs and corners of other things. */
private const val SMALLEST_PART = 0.1
/** Bigger gaps than this are really see-through, like the inside of a handle. */
private const val BIGGEST_HOLE = 0.15
/** Less of the photo than this isn't a dish, and more means nothing was cut away. */
private const val LEAST_COVERED = 0.05
private const val MOST_COVERED = 0.95
/** How far a soft edge reaches past the solid part, in pixels. */
private const val EDGE = 3

/** How solid each pixel of the photo is, 0 to 255, and the part of the photo it takes up. */
class CutoutMask(val alpha: IntArray, val left: Int, val top: Int, val width: Int, val height: Int)

/**
 * Tidies the model's guess at what is in front (0 to 1 for each pixel): drops stray bits, fills
 * small holes and softens the edge. Null when it isn't a cut-out worth showing.
 */
fun cleanMask(confidence: FloatArray, width: Int, height: Int): CutoutMask? {
  val total = width * height
  val solid = BooleanArray(total) { confidence[it] >= 0.5f }

  val parts = regions(solid, true, width, height)
  val biggest = parts.sizes.maxOrNull() ?: return null
  for (i in 0 until total) {
    if (solid[i] && parts.sizes[parts.of[i]] < biggest * SMALLEST_PART) solid[i] = false
  }

  val gaps = regions(solid, false, width, height)
  for (i in 0 until total) {
    if (!solid[i]) {
      val gap = gaps.of[i]
      if (!gaps.touchesEdge[gap] && gaps.sizes[gap] < biggest * BIGGEST_HOLE) solid[i] = true
    }
  }

  val covered = solid.count { it }.toDouble() / total
  if (covered < LEAST_COVERED || covered > MOST_COVERED) return null

  val alpha = IntArray(total)
  for (y in 0 until height) {
    for (x in 0 until width) {
      val i = y * width + x
      val soft = ((confidence[i] - 0.3f) / 0.4f).coerceIn(0f, 1f)
      alpha[i] = when {
        // Only the outline is soft. Further in, the food is never see-through.
        solid[i] -> if (soft < 1f && near(solid, false, x, y, width, height)) maxOf(127, (soft * 255).toInt()) else 255
        soft > 0f && near(solid, true, x, y, width, height) -> (soft * 255).toInt()
        else -> 0
      }
    }
  }
  return around(alpha, width, height)
}

/** The parts of a cut-out with see-through space between them, biggest first. */
fun CutoutMask.pieces(photoWidth: Int, photoHeight: Int, most: Int): List<CutoutMask> {
  // A soft edge can touch the next part's, so only what's more than half solid holds a part together.
  val parts = regions(BooleanArray(alpha.size) { alpha[it] >= 128 }, true, photoWidth, photoHeight)
  return parts.sizes.indices.sortedByDescending { parts.sizes[it] }.take(most).map { part ->
    val solid = BooleanArray(alpha.size) { parts.of[it] == part }
    val own = IntArray(alpha.size) { i ->
      if (solid[i] || (alpha[i] in 1..127 && near(solid, true, i % photoWidth, i / photoWidth, photoWidth, photoHeight))) alpha[i] else 0
    }
    around(own, photoWidth, photoHeight)
  }
}

private fun around(alpha: IntArray, width: Int, height: Int): CutoutMask {
  var left = width
  var top = height
  var right = -1
  var bottom = -1
  for (y in 0 until height) {
    for (x in 0 until width) {
      if (alpha[y * width + x] == 0) continue
      left = minOf(left, x)
      right = maxOf(right, x)
      top = minOf(top, y)
      bottom = maxOf(bottom, y)
    }
  }
  return CutoutMask(alpha, left, top, right - left + 1, bottom - top + 1)
}

/** Whether a pixel within EDGE of this one has `value`. */
private fun near(solid: BooleanArray, value: Boolean, x: Int, y: Int, width: Int, height: Int): Boolean {
  for (ny in maxOf(0, y - EDGE)..minOf(height - 1, y + EDGE)) {
    for (nx in maxOf(0, x - EDGE)..minOf(width - 1, x + EDGE)) {
      if (solid[ny * width + nx] == value) return true
    }
  }
  return false
}

private class Regions(val of: IntArray, val sizes: IntArray, val touchesEdge: BooleanArray)

/** Groups touching pixels that have `value`; the rest are -1. */
private fun regions(pixels: BooleanArray, value: Boolean, width: Int, height: Int): Regions {
  val of = IntArray(pixels.size) { -1 }
  val queue = IntArray(pixels.size)
  val sizes = ArrayList<Int>()
  val edges = ArrayList<Boolean>()
  for (start in pixels.indices) {
    if (pixels[start] != value || of[start] != -1) continue
    val region = sizes.size
    var head = 0
    var tail = 0
    var edge = false
    of[start] = region
    queue[tail++] = start
    while (head < tail) {
      val i = queue[head++]
      val x = i % width
      val y = i / width
      if (x == 0 || y == 0 || x == width - 1 || y == height - 1) edge = true
      for (side in 0 until 4) {
        val next = when (side) {
          0 -> if (x > 0) i - 1 else -1
          1 -> if (x < width - 1) i + 1 else -1
          2 -> if (y > 0) i - width else -1
          else -> if (y < height - 1) i + width else -1
        }
        if (next >= 0 && pixels[next] == value && of[next] == -1) {
          of[next] = region
          queue[tail++] = next
        }
      }
    }
    sizes.add(tail)
    edges.add(edge)
  }
  return Regions(of, sizes.toIntArray(), edges.toBooleanArray())
}
