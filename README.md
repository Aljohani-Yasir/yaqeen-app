# Yaqeen · يقين

Android app for the **Yaqeen** EE311 project (KFUPM): early detection of red palm weevil (RPW) activity inside a date palm by listening to larval feeding vibrations through a contact probe.

**Proof of concept. Not a certified inspection tool.** The app never says a palm is "healthy". Its only results are:

- **Suspected RPW activity – further inspection recommended**
- **No RPW-like activity detected during the measurement**

## Download the app

| Version | What it is | Download |
|---|---|---|
| **Version 2 (latest)** | Adds tablet rotation and landscape layouts for every screen. Installs as a separate app, **"Yaqeen v2"**. | [Yaqeen-v2.apk](https://github.com/Aljohani-Yasir/yaqeen-app/releases/latest/download/Yaqeen-v2.apk) |
| Version 1 | First test build, phone portrait only. App name **"Yaqeen"**. | [Yaqeen.apk (build 1)](https://github.com/Aljohani-Yasir/yaqeen-app/releases/download/build-1/Yaqeen.apk) |

Both versions can be installed on the same device side by side, each with its own saved measurements.

1. Open the link on the Android phone or tablet (Android 7.0 or newer).
2. Open the downloaded file and allow installing from your browser when Android asks.
3. New Version 2 builds install over the previous Version 2 build, and saved measurements are kept.

Phones stay in portrait. Tablets (smallest width 600 dp or more) follow the device rotation and switch to two-column layouts in landscape.

Every push to `main` builds a new APK in GitHub Actions and publishes it under [Releases](https://github.com/Aljohani-Yasir/yaqeen-app/releases). The Version 1 source is kept at the `build-1` tag.

## Web version

**[Open Yaqeen in the browser](https://aljohani-yasir.github.io/yaqeen-app/)** (Chrome or Edge on a laptop, tablet or Android phone).

- The same screens as the app. Plug the UCA202 into the laptop or device and allow the microphone when the browser asks. The page picks the UCA202 ("USB Audio CODEC") and turns echo cancellation, noise suppression and auto gain off.
- Same processing as the APK: left channel, band-pass, 10 ms frames, same detection rules.
- **[Preview with a simulated signal](https://aljohani-yasir.github.io/yaqeen-app/#preview)** for demonstrations without a sensor.
- Measurements are saved in that browser only. A laptop connected to an HDMI screen is an easy way to show the app at an exhibition.
- Built by `.github/workflows/pages.yml` from `app/src/main/assets/www` plus `web/web-bridge.js`. Web-only changes do not create a new APK release.

## Hardware chain

Steel probe → 20 mm piezo → two-stage LM358 preamp (×22 / ×245) → Behringer UCA202 **INPUT L** → USB‑C OTG adapter → Android phone.

Without the UCA202 the app falls back to the phone microphone, for testing only.

## What the app does

| Screen | What happens |
|---|---|
| **Ready** | Palm ID (next free number filled in), listening time (30 s, 1 min, 2 min), sensor status. |
| **Sensor check** | Measures the background for 5 s (fails if it is too loud), then waits for 3 taps on the probe. |
| **Measuring** | Live waveform with the detection line, pulse count, pulses per minute, time left. Gets the GPS position. |
| **Result** | Suspected / no activity / not valid (too short or clipping), the numbers, location, technical details. *Save and report* shares the result. |
| **History and map** | Live satellite map (Esri World Imagery), one point per palm, inspection zones around suspected palms, re-check list, zone report. |
| **Settings** | Detection level, suspected rate, filter band, background limit, zone radii, report recipient, English / Arabic, demo data. |

### Signal processing

- Audio is read with Android's processing **off**: the `UNPROCESSED` source when the phone supports it, otherwise `VOICE_RECOGNITION` (no AGC or noise reduction by Android's rules). `AutomaticGainControl`, `NoiseSuppressor` and `AcousticEchoCanceler` are also explicitly disabled. The UCA202 is selected as the preferred input.
- 48 kHz, 16-bit, left channel. 4th-order band-pass (two high-pass + two low-pass biquads, default 150–4000 Hz).
- 10 ms frames: min, max and RMS of the filtered signal.
- Background: 95th percentile of frame peaks over the check (noise floor). Detection level = noise floor + 8 dB (setting).
- Pulse = frame peak rising above the detection level (re-arms below 70 % of it, at least 40 ms apart).
- **Suspected** when pulses per minute ≥ 5 (setting). **Not valid** if shorter than 10 s or more than 25 % of the signal clipped.

All thresholds are starting values for the team to tune with real recordings.

### Inspection zones

- **Inspection zone**: union of circles (default 100 m) around every palm whose latest result is suspected. Overlapping circles merge.
- **Watch zone**: default 500 m, drawn as a dashed ring.
- Defaults follow the UK red palm weevil contingency plan (infested zone ≥ 100 m, buffer zone ≥ 500 m). The treating authority sets the real values.
- **Re-check**: a palm with no activity becomes *Re-check* when a suspected palm within the inspection radius was found **after** it was measured.

### Demo data

*Settings → Load Al-Qatif demo data* adds 38 sample measurements placed in real palm groves of the Al-Qatif oasis (where RPW was first recorded in Saudi Arabia, 1987). The results are made up for demonstration.

## Project structure

```
app/src/main/java/com/yaqeen/rpw/
  MainActivity.kt     WebView host, permissions, bridge (window.YaqeenNative)
  AudioEngine.kt      USB audio capture with processing off, band-pass, frame statistics
app/src/main/assets/www/
  index.html          screens and styles
  app.js              detection logic, records, map and zones, English/Arabic
  lib/                MapLibre GL JS 5.24.1, Turf.js 7.4.0
  fonts/              IBM Plex Sans and IBM Plex Sans Arabic (offline)
.github/workflows/build-apk.yml   cloud build and release
```

Open `app/src/main/assets/www/index.html` in a desktop browser to preview the screens with a simulated signal.

## Build locally

Android Studio (JDK 17): open the folder and run, or `./gradlew assembleDebug`.

The repository includes a fixed **test** signing key (`app/debug.keystore`) so that updates install over each other. Replace it with a private key before any public release.

## Credits

EE311 – Fundamentals of Engineering, KFUPM · Instructor: Muhammad Rehan Farooq · Team Yaqeen.
Map imagery © Esri, Maxar, Earthstar Geographics. MapLibre GL JS (BSD-3-Clause), Turf.js (MIT), IBM Plex (OFL).
