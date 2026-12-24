package com.emmaus.loudness

import android.media.audiofx.LoudnessEnhancer
import android.util.Log
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedObject

/** Makes a recording louder than it was saved. Android's own effect, which also keeps loud
 * moments from crackling. */
class LoudnessModule : Module() {
  private var enhancer: LoudnessEnhancer? = null
  private var session = 0

  override fun definition() = ModuleDefinition {
    Name("EmmausLoudness")

    // `player` is expo-video's player. Answers whether the phone could do it.
    AsyncFunction("setGain") { player: SharedObject, millibels: Int ->
      runCatching { boost(audioSession(player), millibels) }
        .onFailure { Log.w("EmmausLoudness", "This phone could not boost the sound", it) }
        .getOrDefault(false)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("release") { release() }.runOnQueue(Queues.MAIN)

    OnDestroy { release() }
  }

  private fun boost(id: Int, millibels: Int): Boolean {
    if (id == 0) return false
    if (enhancer == null || session != id) {
      release()
      enhancer = LoudnessEnhancer(id)
      session = id
    }
    enhancer?.setTargetGain(millibels)
    return enhancer?.setEnabled(millibels > 0) == LoudnessEnhancer.SUCCESS
  }

  private fun release() {
    runCatching { enhancer?.release() }
    enhancer = null
    session = 0
  }

  /** Read by name, because expo-video arrives already built and cannot be compiled against. */
  private fun audioSession(player: SharedObject): Int {
    val exoPlayer = player.javaClass.getMethod("getPlayer").invoke(player)
    val type = Class.forName("androidx.media3.exoplayer.ExoPlayer")
    return type.getMethod("getAudioSessionId").invoke(exoPlayer) as Int
  }
}
