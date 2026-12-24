package dev.mygo

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File

class StudyInstaller : MyGoPlugin {
    override fun call(method: String, args: JSONObject, reply: PluginReply) {
        val ctx = PluginHost.context
        if (method == "cache") {
            reply.success(ctx.cacheDir.absolutePath)
            return
        }
        if (method != "install") {
            reply.failure(PluginFailure("NoMethod"))
            return
        }
        val apk = File(ctx.cacheDir, "study-update.apk")
        val pm = ctx.packageManager
        fun launch() {
            try {
                val activity = PluginHost.activity ?: error("NoActivity")
                if (!pm.canRequestPackageInstalls()) error("Permission")
                val uri = FileProvider.getUriForFile(ctx, ctx.packageName + ".mygo.files", apk)
                activity.startActivity(Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                reply.success(null)
            } catch (_: Exception) {
                reply.failure(PluginFailure("Installer", "无法启动安装，请允许本应用安装更新"))
            }
        }
        // Verify package identity and the installed signing certificate off the UI thread.
        val activity = PluginHost.activity
        if (activity == null) {
            reply.failure(PluginFailure("NoActivity"))
            return
        }
        @Suppress("DEPRECATION")
        Thread {
            val valid = runCatching {
                val installed = pm.getPackageInfo(ctx.packageName, PackageManager.GET_SIGNATURES)
                val next = pm.getPackageArchiveInfo(apk.absolutePath, PackageManager.GET_SIGNATURES)
                next != null && next.packageName == ctx.packageName && next.versionCode > installed.versionCode &&
                    !installed.signatures.isNullOrEmpty() && installed.signatures.contentEquals(next.signatures)
            }.getOrDefault(false)
            activity.runOnUiThread {
                if (!valid) {
                    reply.failure(PluginFailure("Identity", "更新包签名或版本不匹配，请勿卸载原应用"))
                } else if (pm.canRequestPackageInstalls()) {
                    launch()
                } else {
                    try {
                        val request = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.packageName))
                        PluginHost.startForResult(request) { _, _ -> launch() }
                    } catch (_: Exception) {
                        reply.failure(PluginFailure("Permission", "请允许本应用安装更新"))
                    }
                }
            }
        }.start()
    }
}
