package com.lumidren.frostride.shell

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException
import java.util.UUID

/**
 * Where the camera app writes a photo for the page: a file in this app's cache, handed to the
 * camera as a content:// address it may write once. Not exported; the camera gets access to a
 * single file through the intent's grant. The page then shrinks the photo before it is sent.
 */
class PhotoProvider : ContentProvider() {
    companion object {
        private const val DAY = 24 * 60 * 60 * 1000L
        private val NAME = Regex("[0-9a-f-]{36}\\.jpg")

        private fun dir(c: Context) = File(c.cacheDir, "photos").apply { mkdirs() }

        /** A new, empty place for one photo. */
        fun newPhoto(c: Context): Uri =
            Uri.Builder().scheme("content").authority("${c.packageName}.photos").appendPath("${UUID.randomUUID()}.jpg").build()

        fun hasContent(c: Context, uri: Uri): Boolean = file(c, uri)?.let { it.isFile && it.length() > 0 } == true

        /** Photos are only needed until the page has read them. */
        fun clean(c: Context) {
            dir(c).listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > DAY }?.forEach { it.delete() }
        }

        private fun file(c: Context, uri: Uri): File? {
            val name = uri.lastPathSegment ?: return null
            if (uri.authority != "${c.packageName}.photos" || !NAME.matches(name)) return null
            return File(dir(c), name)
        }
    }

    override fun onCreate() = true

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        val f = file(context!!, uri) ?: throw FileNotFoundException(uri.toString())
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mode))
    }

    override fun getType(uri: Uri) = "image/jpeg"

    override fun query(uri: Uri, projection: Array<String>?, selection: String?, args: Array<String>?, sort: String?): Cursor? {
        val f = file(context!!, uri) ?: return null
        val columns = projection ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        return MatrixCursor(columns).apply {
            addRow(
                columns.map {
                    when (it) {
                        OpenableColumns.DISPLAY_NAME -> f.name
                        OpenableColumns.SIZE -> f.length()
                        else -> null
                    }
                },
            )
        }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<String>?) = 0
    override fun delete(uri: Uri, selection: String?, args: Array<String>?) = 0
}
