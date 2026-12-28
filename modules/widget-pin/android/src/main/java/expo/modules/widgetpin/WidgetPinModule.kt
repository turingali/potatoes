package expo.modules.widgetpin

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.RemoteViews
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Small enough to hand to the home screen app, which refuses anything near a megabyte. */
private const val PREVIEW_WIDTH = 300
private const val PREVIEW_CORNER = 20f

/** Asks the phone to show its own "Add to Home screen?" sheet for one of the app's widgets. */
class WidgetPinModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WidgetPin")

    /** False when this phone's home screen doesn't take widgets from apps. */
    AsyncFunction("add") { widgetName: String, picture: String? ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@AsyncFunction false
      val manager = AppWidgetManager.getInstance(context)
      if (!manager.isRequestPinAppWidgetSupported) return@AsyncFunction false

      val provider = ComponentName(context.packageName, "${context.packageName}.${widgetName}Provider")
      val extras = picture?.let { preview(context, it) }?.let { views ->
        Bundle().apply { putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, views) }
      }
      return@AsyncFunction manager.requestPinAppWidget(provider, extras, null)
    }
  }

  /** The picture as the sheet shows it; without one, the sheet uses the widget's sample picture. */
  private fun preview(context: Context, picture: String): RemoteViews? {
    val full = BitmapFactory.decodeFile(Uri.parse(picture).path) ?: return null
    val height = PREVIEW_WIDTH * full.height / full.width
    val small = Bitmap.createScaledBitmap(full, PREVIEW_WIDTH, height, true)
    val rounded = Bitmap.createBitmap(PREVIEW_WIDTH, height, Bitmap.Config.ARGB_8888)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      shader = BitmapShader(small, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
    }
    Canvas(rounded).drawRoundRect(0f, 0f, PREVIEW_WIDTH.toFloat(), height.toFloat(), PREVIEW_CORNER, PREVIEW_CORNER, paint)
    return RemoteViews(context.packageName, R.layout.widget_pin_preview).apply {
      setImageViewBitmap(R.id.widget_pin_picture, rounded)
    }
  }
}
