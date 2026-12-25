package com.emmaus.roomplayback

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

/** Keeps the process eligible for live playout. LiveKit owns the audio tracks and focus. */
class RoomPlaybackService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val microphone = intent?.getBooleanExtra(MICROPHONE, false) == true
    val manager = requireNotNull(getSystemService(NotificationManager::class.java))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL, "Live room audio", NotificationManager.IMPORTANCE_LOW)
      )
    }
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL)
    } else {
      Notification.Builder(this)
    }
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch != null) {
      builder.setContentIntent(PendingIntent.getActivity(
        this, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      ))
    }
    val notification = builder
      .setSmallIcon(android.R.drawable.ic_media_play)
      .setContentTitle("Emmaus live room")
      .setContentText(if (microphone) "Your microphone is on" else "Live room audio is active")
      .setOngoing(true)
      .setCategory(Notification.CATEGORY_SERVICE)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val playback = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
      val both = if (microphone && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        playback or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
      } else {
        playback
      }
      try {
        startForeground(NOTIFICATION_ID, notification, both)
      } catch (_: SecurityException) {
        // Android refused the microphone part: listening must still go on.
        startForeground(NOTIFICATION_ID, notification, playback)
      }
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    super.onDestroy()
  }

  companion object {
    const val MICROPHONE = "microphone"
    private const val CHANNEL = "emmaus_live_audio"
    private const val NOTIFICATION_ID = 7401
  }
}
