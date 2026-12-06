package com.yaqeen.rpw

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AudioEffect
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.Process
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Reads the piezo signal from the Behringer UCA202 (USB audio input) with Android's
 * audio processing turned off, band-pass filters it, and reports 10 ms frame statistics
 * (min, max, RMS of the filtered signal) to the UI every 50 ms.
 *
 * Processing off:
 *  - UNPROCESSED audio source when the phone supports it, otherwise VOICE_RECOGNITION
 *    (which Android requires to have no automatic gain control and no noise reduction).
 *  - AutomaticGainControl, NoiseSuppressor and AcousticEchoCanceler are explicitly disabled
 *    on the recording session when the phone offers them.
 */
class AudioEngine(private val context: Context, private val emit: (JSONObject) -> Unit) {

    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    @Volatile private var running = false
    private var worker: Thread? = null
    private var record: AudioRecord? = null
    private val effects = mutableListOf<AudioEffect>()

    @Volatile var highPassHz = 150.0
    @Volatile var lowPassHz = 4000.0
    @Volatile private var filtersDirty = true

    var sampleRate = 48000
        private set
    var channels = 1
        private set
    var sourceName = ""
        private set

    fun isRunning() = running

    fun setBand(hp: Double, lp: Double) {
        highPassHz = hp
        lowPassHz = lp
        filtersDirty = true
    }

    fun usbInput(): AudioDeviceInfo? =
        audioManager.getDevices(AudioManager.GET_DEVICES_INPUTS).firstOrNull {
            it.type == AudioDeviceInfo.TYPE_USB_DEVICE || it.type == AudioDeviceInfo.TYPE_USB_HEADSET
        }

    private fun unprocessedSupported(): Boolean =
        audioManager.getProperty(AudioManager.PROPERTY_SUPPORT_AUDIO_SOURCE_UNPROCESSED) == "true"

    fun info(): JSONObject {
        val usb = usbInput()
        return JSONObject()
            .put("usb", usb != null)
            .put("usbName", usb?.productName?.toString() ?: "")
            .put("unprocessed", unprocessedSupported())
            .put("running", running)
            .put("sampleRate", sampleRate)
            .put("channels", channels)
            .put("source", sourceName)
    }

    /** Starts capture. Returns a JSON object with ok=true, or ok=false and a reason. */
    @SuppressLint("MissingPermission")
    @Synchronized
    fun start(): JSONObject {
        if (running) return info().put("ok", true)

        val usb = usbInput()
        val unprocessed = unprocessedSupported()
        val source = if (unprocessed) MediaRecorder.AudioSource.UNPROCESSED
        else MediaRecorder.AudioSource.VOICE_RECOGNITION

        var rec: AudioRecord? = null
        var chosenRate = 48000
        var chosenChannels = 1
        loop@ for (rate in intArrayOf(48000, 44100)) {
            for ((mask, n) in listOf(AudioFormat.CHANNEL_IN_STEREO to 2, AudioFormat.CHANNEL_IN_MONO to 1)) {
                val minBuf = AudioRecord.getMinBufferSize(rate, mask, AudioFormat.ENCODING_PCM_16BIT)
                if (minBuf <= 0) continue
                val r = try {
                    AudioRecord(source, rate, mask, AudioFormat.ENCODING_PCM_16BIT, max(minBuf * 2, rate / 5 * 2 * n))
                } catch (e: Exception) {
                    null
                }
                if (r != null && r.state == AudioRecord.STATE_INITIALIZED) {
                    rec = r; chosenRate = rate; chosenChannels = n
                    break@loop
                }
                r?.release()
            }
        }
        if (rec == null) return JSONObject().put("ok", false).put("reason", "init")

        if (usb != null) rec.setPreferredDevice(usb)
        disableEffects(rec.audioSessionId)

        try {
            rec.startRecording()
        } catch (e: Exception) {
            rec.release()
            return JSONObject().put("ok", false).put("reason", "start")
        }
        if (rec.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
            rec.release()
            return JSONObject().put("ok", false).put("reason", "busy")
        }

        record = rec
        sampleRate = chosenRate
        channels = chosenChannels
        sourceName = (if (unprocessed) "UNPROCESSED" else "VOICE_RECOGNITION") +
            (if (usb != null) " · USB" else " · phone microphone")
        filtersDirty = true
        running = true
        worker = Thread({ captureLoop(rec) }, "yaqeen-audio").also { it.start() }
        return info().put("ok", true)
    }

    @Synchronized
    fun stop() {
        running = false
        worker?.join(500)
        worker = null
        record?.let {
            try { it.stop() } catch (_: Exception) {}
            it.release()
        }
        record = null
        effects.forEach { try { it.release() } catch (_: Exception) {} }
        effects.clear()
    }

    private fun disableEffects(session: Int) {
        try {
            if (AutomaticGainControl.isAvailable()) AutomaticGainControl.create(session)?.let { it.enabled = false; effects.add(it) }
        } catch (_: Exception) {}
        try {
            if (NoiseSuppressor.isAvailable()) NoiseSuppressor.create(session)?.let { it.enabled = false; effects.add(it) }
        } catch (_: Exception) {}
        try {
            if (AcousticEchoCanceler.isAvailable()) AcousticEchoCanceler.create(session)?.let { it.enabled = false; effects.add(it) }
        } catch (_: Exception) {}
    }

    /** Second-order (RBJ) biquad in direct form I. */
    private class Biquad {
        var b0 = 1.0; var b1 = 0.0; var b2 = 0.0; var a1 = 0.0; var a2 = 0.0
        var x1 = 0.0; var x2 = 0.0; var y1 = 0.0; var y2 = 0.0
        var bypass = true

        fun set(highPass: Boolean, f: Double, fs: Double) {
            if (f <= 0 || f >= fs / 2 * 0.98) { bypass = true; return }
            bypass = false
            val w0 = 2 * PI * f / fs
            val alpha = sin(w0) / (2 * 0.7071067811865476)
            val c = cos(w0)
            val a0 = 1 + alpha
            if (highPass) {
                b0 = (1 + c) / 2 / a0; b1 = -(1 + c) / a0; b2 = (1 + c) / 2 / a0
            } else {
                b0 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; b2 = (1 - c) / 2 / a0
            }
            a1 = -2 * c / a0; a2 = (1 - alpha) / a0
        }

        fun process(x: Double): Double {
            if (bypass) return x
            val y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
            x2 = x1; x1 = x; y2 = y1; y1 = y
            return y
        }
    }

    private fun captureLoop(rec: AudioRecord) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
        val fs = sampleRate.toDouble()
        val n = channels
        val frame = sampleRate / 100               // 10 ms
        val framesPerBatch = 5                     // emit every 50 ms
        val buf = ShortArray(frame * n)
        val hp1 = Biquad(); val hp2 = Biquad(); val lp1 = Biquad(); val lp2 = Biquad()
        val batch = JSONArray()
        var clipped = 0
        var lastDeviceCheck = 0L

        while (running) {
            if (filtersDirty) {
                hp1.set(true, highPassHz, fs); hp2.set(true, highPassHz, fs)
                lp1.set(false, lowPassHz, fs); lp2.set(false, lowPassHz, fs)
                filtersDirty = false
            }
            var got = 0
            while (got < buf.size && running) {
                val r = rec.read(buf, got, buf.size - got)
                if (r <= 0) break
                got += r
            }
            if (!running || got < buf.size) {
                if (running) emit(JSONObject().put("t", "error").put("reason", "read"))
                break
            }
            var mn = 0.0; var mx = 0.0; var sum = 0.0
            var i = 0
            while (i < frame) {
                val raw = buf[i * n].toInt()          // left channel = UCA202 INPUT L
                if (abs(raw) >= 32000) clipped++
                var y = raw / 32768.0
                y = lp2.process(lp1.process(hp2.process(hp1.process(y))))
                if (y < mn) mn = y
                if (y > mx) mx = y
                sum += y * y
                i++
            }
            val rms = sqrt(sum / frame)
            batch.put(JSONArray().put(r4(mn)).put(r4(mx)).put(r5(rms)))

            if (batch.length() >= framesPerBatch) {
                val msg = JSONObject().put("t", "audio").put("f", JSONArray(batch.toString())).put("clip", clipped)
                val now = System.currentTimeMillis()
                if (now - lastDeviceCheck > 1000) {
                    lastDeviceCheck = now
                    msg.put("dev", rec.routedDevice?.productName?.toString() ?: "")
                }
                emit(msg)
                while (batch.length() > 0) batch.remove(0)
                clipped = 0
            }
        }
    }

    private fun r4(v: Double) = Math.round(v * 10000.0) / 10000.0
    private fun r5(v: Double) = Math.round(v * 100000.0) / 100000.0
}
