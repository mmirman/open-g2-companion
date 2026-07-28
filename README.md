# OpenG2 Companion

An open-source, local-first iOS companion and clean-room Bluetooth operating
layer for Even Realities G2 glasses.

Targeted configuration:

- Even Realities G2
- Stock firmware `2.2.6.10`
- iOS `26.5.2`

This repository does **not** claim to be a complete replacement firmware. The
usable open layer runs on the iPhone and controls the existing G2 firmware over
Bluetooth. Community custom firmware remains an optional, experimental patch
over Even's stock image; the known open firmware reconstruction is not yet a
complete buildable replacement OS.

## Implemented controls

The source and generated iOS configuration pass the repository checks described
below. The newly added native microphone/settings/IMU paths still need an Xcode
build and a session on the target glasses before they should be called
hardware-verified.

| Area        | Control                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| Bluetooth   | Scan, identify, pair, authenticate, reconnect, and coordinate both lens radios                           |
| Screen      | Text, 4-bit image data, full 576×288 frame path, native dashboard, native animation                      |
| Settings    | Brightness/auto-brightness, head-up enable/angle, and HUD height/depth                                   |
| Touchpad    | Tap, double-tap, swipe up, and swipe down                                                                |
| Motion      | Start/stop gravity-normalized x/y/z accelerometer reports                                                |
| Device      | Battery, charging state, and per-lens firmware version                                                   |
| Microphones | Start/stop the four-mic array; receive 16 kHz mono LC3; decode to PCM; record/export WAV                 |
| Firmware    | Read-only OTA probe; local-file SHA-256 validation; MRAM guard; known-image-only dry run and gated write |
| Networking  | No app telemetry or remote firmware fetches                                                              |

G2 has no speaker, camera, or Wi-Fi radio. It cannot play audio or join a Wi-Fi
network. Internet features must use the paired iPhone connection.

## Local-first guarantees

- Expo OTA updates are disabled.
- The app is not bound to somebody else's Expo/EAS account.
- Logging is an in-memory local ring; there is no WebSocket collector.
- Firmware must be selected from a local file and match a supplied SHA-256.
- Microphone LC3/PCM never leaves the phone unless the user exports a WAV.
- `bun run verify:local` enforces the key invariants in CI.

## Driver layout

- `modules/ffs-ble/ios/G2Central.swift` — dual-lens CoreBluetooth session,
  microphone capture, device controls, and optional OTA state machine.
- `modules/ffs-ble/ios/G2Protocol.swift` — clean-room protobuf and G2 transport.
- `modules/ffs-ble/ios/G2LC3Decoder.*` — small wrapper around Apache-2.0 LC3.
- `modules/ffs-ble/ios/G2Flash.swift` — firmware parser and brick-prevention
  checks.
- `modules/ffs-ble/src/FfsBleModule.ts` — typed React Native API.
- `src/os/App.tsx` — iPhone control surface.
- `src/os/phone/` — touchpad-driven on-glass HUD shell.

## Build and check

Requirements for local native builds are Node/Bun, Expo tooling, macOS, and
Xcode. Linux can still run all JavaScript/config checks.

```sh
bun install
bun run typecheck
bun run verify:local
bun run test:lc3
bun x expo-doctor
```

For an iOS development build on macOS:

```sh
bun x expo prebuild -p ios --clean
bun run ios
```

This app uses a custom Swift/CoreBluetooth module and therefore cannot run in
the generic Expo Go client.

The ready-to-enable GitHub Actions workflow at `ci/ios-unsigned.yml` builds an
unsigned IPA on macOS. Copy it to
`.github/workflows/ios-unsigned.yml`, commit, and manually trigger it from the
Actions tab. (The OAuth credential used for the initial repository push did
not have GitHub's separate `workflow` scope, so the active workflow could not
be included in that push.)

## First hardware session

1. Keep the official Even app installed as a recovery option, but fully close it
   before connecting this app. Only one app should own the BLE session.
2. Tap **Find and connect both lenses**.
3. Confirm both L and R are connected.
4. Tap **Read battery and firmware** and verify both report `2.2.6.10`.
5. Test **Show text**, gestures, and **Start microphone** before considering
   firmware changes.

No firmware patch is required for the companion controls.

## Firmware safety model

Firmware writing is intentionally inconvenient. The app requires:

1. Both lens OTA services to be discoverable.
2. A user-selected local file.
3. An independently supplied 64-character SHA-256.
4. A recognized golden image and passing EVENOTA/MRAM self-tests.
5. Both lenses reporting the target firmware family.
6. Battery of at least 25%.
7. A successful no-write dry run for the exact selected file.
8. Three explicit readiness acknowledgements.
9. The phrase `FLASH G2 2.2.6.10`.

The iPhone screen is held awake during a real write. This reduces risk; it does
not eliminate it. A lost link, bad image, power loss, or unmodeled bootloader
behavior can still leave one or both lenses requiring hardware recovery.

Firmware binaries are intentionally not included or downloaded by this project.
Only flash an image you are legally entitled to use and can independently
verify. Keep a verified stock restore image before experimenting.

### Reproduce the supported community image

The optional write path recognizes the public `g2flash` community build pinned
at revision `6d5c58598e047ca5980065a9ee7570ce2d172ca7`. Build it yourself in a
separate directory:

```sh
git clone https://github.com/jimrandomh/g2flash.git
cd g2flash
git checkout 6d5c58598e047ca5980065a9ee7570ce2d172ca7
./build_cfw.sh
shasum -a 256 g2_2.2.6.10_cfw.bin
```

The script downloads Even's stock `2.2.6.10` image directly from Even's CDN,
verifies its pinned hash, applies the committed source patch set locally, and
verifies the result. The supported output is:

```text
ba7e896e516d049e530d7aaed30e358b45f940e81a90f997a44465299151b452
```

Its independently checked main-app payload is 3,542,584 bytes and programs
through `0x00798e18`, 356,840 bytes below this app's conservative MRAM ceiling.
The only other accepted write image is the exact, hash-verified stock restore.
No historical/private experimental firmware images are accepted.

## Open-firmware reality

Useful upstream research:

- [Official Even G2 developer docs](https://hub.evenrealities.com/docs)
- [Open G2 protocol notes](https://github.com/empathic-ai/g2-protocol)
- [g2flash](https://github.com/jimrandomh/g2flash)
- [evenRealities-openCFW](https://github.com/kalanihelekunihi/evenRealities-openCFW)
- [MentraOS](https://github.com/Mentra-Community/MentraOS)

`evenRealities-openCFW` documents a promising Apache/NuttX-style reconstruction,
but its principal glasses targets are still incomplete. The practical near-term
architecture is therefore:

```text
iPhone app (open source)
        │ CoreBluetooth + clean-room G2 protocol
        ▼
stock G2 firmware 2.2.6.10
        │ optional, explicitly gated patch
        ▼
experimental community firmware
```

## License

GPL-3.0-only. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.
