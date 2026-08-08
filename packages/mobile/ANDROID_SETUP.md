# Running the Android app

This app is **Expo SDK 57 (React Native)**, Android-only, fully offline. It uses two
native libraries — `react-native-track-player` (background playback + lockscreen
controls) and the Android Storage Access Framework (folder picking for import) —
so it **cannot run in Expo Go**. It needs a real development build.

## Option A — EAS Build: build in the cloud, no Android Studio (recommended)

Expo's cloud build service compiles the APK on Expo's servers. You never install
Android Studio, the Android SDK, Java, or Gradle, and nothing is written to your
C: drive.

1. Create a free account at https://expo.dev/signup.
2. In this directory (`packages/mobile`):
   ```sh
   npx eas-cli login
   npx eas-cli build --platform android --profile preview
   ```
   Follow the prompts to link the project to your account (create a new project
   if asked, keep the default settings).
3. When the build finishes, EAS prints a link — open it, download the `.apk`,
   and install it on your Android phone (allow "install unknown apps" for your
   browser/downloads app). **No USB cable needed.**
4. Re-run step 2 any time you change the app to produce a fresh APK.

Notes:
- A physical Android phone is still required to run it. This app has native
  modules, so **Expo Go cannot run it** — the cloud build is what produces the
  installable app.
- The free Expo plan includes a monthly build allowance — enough for iterating.
- Profiles: `preview` = installable APK (share with friends). `development` =
  dev-client paired with `npx expo start` for hot-reload iteration.
  `production` = same as preview but auto-increments the version number.
- `eas build` prefers a git repo (it fingerprints the code). If prompted, run
  `git init` in `packages/mobile` first, or accept the warning and continue.

## Option B — Android Studio (local, free-space check applies)

### B0. Free up space on C: first (important)

Android Studio, the Android SDK, and the Gradle build cache all install to `C:` by
default, and your `C:` drive was nearly full the last time we checked (~100 MB free).
A full disk will make the Gradle build fail with confusing `ENOSPC` errors.

- Delete or move large files off `C:` until you have several GB free, **or**
- Install Android Studio / SDK on a drive with room (G:) and point Gradle's cache
  elsewhere, e.g. in `~/.gradle/gradle.properties`:
  ```
  org.gradle.jvmargs=-Xmx4g
  android.builder.sdkDownload=true
  ```
  (The SDK location itself is chosen inside Android Studio during setup.)

### B1. Install the tools

1. Install **Android Studio** (current stable).
2. In Android Studio → **SDK Manager** → **SDK Platforms**: install the Android SDK
   Platform matching the app's target (SDK 36) and at least the latest stable.
3. In **SDK Manager** → **SDK Tools**: enable the Android SDK **Build-Tools** and
   **Platform-Tools**, and create an emulator with a virtual device (AVD) if you
   want to test on an emulator instead of a physical phone.
4. Set the `ANDROID_HOME` environment variable to your SDK path
   (e.g. `C:\Users\Hamza\AppData\Local\Android\Sdk`).

### B2. Run on a physical phone

On the phone:

- Enable **Developer options** → **USB debugging**.
- Plug the phone in and allow the USB debugging prompt.

In this directory:

```sh
npx expo run:android
```

This compiles the native app (first build downloads Gradle + dependencies, so it
takes a while), installs it on the phone, and starts the Metro bundler. If the phone
is on the same Wi-Fi you can also run without USB:

```sh
npx expo start
# then press `a`, or scan the QR code in Expo Go is NOT supported — use the
# development build already installed on the device
```

### B3. Build a standalone APK (to share with friends)

```sh
npx expo prebuild --platform android   # generates the android/ folder
cd android
.\gradlew assembleRelease             # produces app/build/outputs/apk/release/
```

The release APK is self-contained — install it on any Android phone. The first
launch of a downloaded MP3 app like this needs nothing special; the folder picker
handles storage permissions for you (no "media permission" prompt needed on
Android 11+ thanks to SAF).

## 4. Importing music

Tap **Import** → **Choose music folder** → pick the folder containing your bulk-
downloaded MP3s. Android asks you to grant access to that folder once. The app
copies the files into its own storage (so they stay even if you delete the originals),
parses ID3 tags for title/artist/album/artwork, and keeps a SQLite library.

> If a downloaded file has no readable tags, the app falls back to parsing
> `Artist - Title.mp3` from the filename.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Gradle fails with `ENOSPC` / disk full | Free space on `C:` (see B0). |
| `run:android` can't find the phone | Check USB debugging, run `adb devices`. |
| Build error about Java version | Install a current JDK 17+ in Android Studio. |
| Notification/lockscreen controls don't work | Grant **Notifications** permission on Android 13+ if prompted. |
| First build is very slow | Normal — Gradle downloads the whole toolchain once. |
