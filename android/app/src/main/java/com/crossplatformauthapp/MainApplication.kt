package com.crossplatformauthapp

import android.app.Application
import android.media.MediaRecorder
import android.os.Build
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.uimanager.ViewManager
import java.io.File

class NativeAudioRecorderModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var recorder: MediaRecorder? = null
    private var outputFilePath: String? = null

    override fun getName(): String = "NativeAudioRecorder"

    @ReactMethod
    fun startRecording(promise: Promise) {
        try {
            stopAndRelease()
            val outFile = File(
                reactApplicationContext.cacheDir,
                "voice_note_${System.currentTimeMillis()}.m4a"
            )
            outputFilePath = outFile.absolutePath

            val mr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(reactApplicationContext)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }

            mr.setAudioSource(MediaRecorder.AudioSource.MIC)
            mr.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            mr.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            mr.setAudioEncodingBitRate(96000)
            mr.setAudioSamplingRate(44100)
            mr.setOutputFile(outputFilePath)
            mr.prepare()
            mr.start()

            recorder = mr
            promise.resolve(outputFilePath)
        } catch (e: Exception) {
            stopAndRelease()
            promise.reject("REC_START_ERR", e.message, e)
        }
    }

    @ReactMethod
    fun stopRecording(promise: Promise) {
        try {
            recorder?.stop()
            val path = outputFilePath
            stopAndRelease()
            if (path != null) {
                promise.resolve("file://$path")
            } else {
                promise.reject("REC_NO_FILE", "No audio file recorded.")
            }
        } catch (e: Exception) {
            stopAndRelease()
            promise.reject("REC_STOP_ERR", e.message, e)
        }
    }

    @ReactMethod
    fun cancelRecording(promise: Promise) {
        val path = outputFilePath
        stopAndRelease()
        if (path != null) {
            try { File(path).delete() } catch (_: Exception) {}
        }
        promise.resolve(true)
    }

    private fun stopAndRelease() {
        try { recorder?.reset() } catch (_: Exception) {}
        try { recorder?.release() } catch (_: Exception) {}
        recorder = null
    }
}

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(object : ReactPackage {
            override fun createNativeModules(
              reactContext: ReactApplicationContext
            ): List<NativeModule> = listOf(NativeAudioRecorderModule(reactContext))

            override fun createViewManagers(
              reactContext: ReactApplicationContext
            ): List<ViewManager<*, *>> = emptyList()
          })
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
} 