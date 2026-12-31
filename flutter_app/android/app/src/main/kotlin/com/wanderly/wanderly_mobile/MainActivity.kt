package com.wanderly.wanderly_mobile

import android.content.pm.PackageManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            "com.wanderly.mobile/maps_config"
        ).setMethodCallHandler { call, result ->
            if (call.method == "isGoogleMapsKeyConfigured") {
                try {
                    val appInfo = packageManager.getApplicationInfo(
                        packageName,
                        PackageManager.GET_META_DATA
                    )
                    val key = appInfo.metaData
                        ?.getString("com.google.android.geo.API_KEY")
                        ?.trim()
                        .orEmpty()
                    val isConfigured = key.isNotEmpty() && !key.startsWith("REPLACE_")
                    result.success(isConfigured)
                } catch (_: Exception) {
                    result.success(false)
                }
            } else {
                result.notImplemented()
            }
        }
    }
}
