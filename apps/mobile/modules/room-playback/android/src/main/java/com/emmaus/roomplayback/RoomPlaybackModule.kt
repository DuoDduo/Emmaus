package com.emmaus.roomplayback

import android.content.Context
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RoomPlaybackModule : Module() {
  private fun context(): Context = requireNotNull(appContext.reactContext).applicationContext

  private fun run(microphone: Boolean): Boolean {
    val context = context()
    val intent = Intent(context, RoomPlaybackService::class.java)
      .putExtra(RoomPlaybackService.MICROPHONE, microphone)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      context.startForegroundService(intent)
    } else {
      context.startService(intent)
    }
    return true
  }

  override fun definition() = ModuleDefinition {
    Name("EmmausRoomPlayback")
    Function("start") { run(false) }
    // Called while the app is open, right after the person turns their microphone on or off.
    Function("setMicrophone") { on: Boolean -> run(on) }
    Function("stop") {
      val context = context()
      context.stopService(Intent(context, RoomPlaybackService::class.java))
      true
    }
    OnDestroy {
      appContext.reactContext?.let { context ->
        context.stopService(Intent(context, RoomPlaybackService::class.java))
      }
    }
  }
}
