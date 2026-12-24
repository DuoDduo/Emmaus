# LoudnessModule finds these by name. Release builds rename what they do not see being used.
-keepclassmembers class expo.modules.video.player.VideoPlayer {
  public ** getPlayer();
}
-keep interface androidx.media3.exoplayer.ExoPlayer {
  int getAudioSessionId();
}
