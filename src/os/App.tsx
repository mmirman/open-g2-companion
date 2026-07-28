// OpenG2 Companion — local-first iOS control surface for Even Realities G2.

import * as DocumentPicker from "expo-document-picker";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as Sharing from "expo-sharing";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import FfsBle, {
  type OnImuEvent,
  type OnRecordingStatusEvent,
} from "../../modules/ffs-ble";
import {
  useConnectionSupervisor,
  healthLabel,
  type ConnectionHealth,
} from "./connection";
import { glog, initLoggerCore } from "./log";
import { PhoneNav, type PhoneCtx } from "./phone/nav";
import { homeScreen } from "./phone/screens";
import { screenOwner } from "./reclaim";
import { theme } from "./theme";
import { Group, Progress, Row, SectionLabel } from "./ui";
import { useFfsBluetooth } from "./useFfsBluetooth";

const APP_VERSION = "0.1.0";
const TARGET_FIRMWARE = "2.2.6.10";
const FLASH_PHRASE = `FLASH G2 ${TARGET_FIRMWARE}`;
const KEEP_AWAKE_TAG = "open-g2-firmware-flash";

const FLASH_CHECKS = [
  "Glasses are off my face, stable, and at least 25% charged.",
  "The iPhone is within 1 metre and will stay there.",
  "I will keep this app foregrounded until both lenses finish.",
];

type FirmwareFile = {
  uri: string;
  name: string;
  size: number | null;
};

type FlashMode = "validate" | "write" | null;

function healthColor(health: ConnectionHealth): string {
  switch (health) {
    case "healthy":
      return theme.accent;
    case "degraded":
    case "connecting":
    case "reconnecting":
      return theme.warn;
    case "disconnected":
      return theme.textDim;
  }
}

function includesTargetVersion(version: string | null | undefined): boolean {
  return version?.includes(TARGET_FIRMWARE) ?? false;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

function Button({
  label,
  onPress,
  disabled = false,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        danger && styles.buttonDanger,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonText, danger && styles.buttonDangerText]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperControls}>
        <Pressable
          disabled={disabled || value <= min}
          onPress={() => onChange(Math.max(min, value - step))}
          style={styles.stepperButton}
        >
          <Text style={styles.stepperButtonText}>−</Text>
        </Pressable>
        <Text style={styles.stepperValue}>{value}</Text>
        <Pressable
          disabled={disabled || value >= max}
          onPress={() => onChange(Math.min(max, value + step))}
          style={styles.stepperButton}
        >
          <Text style={styles.stepperButtonText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function App() {
  const bt = useFfsBluetooth({ autoScan: true });
  const supervisor = useConnectionSupervisor(bt, { onEvent: glog.conn });
  const [hudText, setHudText] = useState("Hello from OpenG2");
  const [hudShellActive, setHudShellActive] = useState(false);
  const [swirlOn, setSwirlOn] = useState(false);
  const [brightness, setBrightness] = useState(50);
  const [autoBrightness, setAutoBrightness] = useState(true);
  const [headUpEnabled, setHeadUpEnabled] = useState(true);
  const [headUpAngle, setHeadUpAngle] = useState(30);
  const [screenHeight, setScreenHeight] = useState(6);
  const [screenDepth, setScreenDepth] = useState(1);
  const [imuEnabled, setImuEnabled] = useState(false);
  const [imu, setImu] = useState<OnImuEvent | null>(null);

  const [recording, setRecording] = useState<OnRecordingStatusEvent>({
    recording: false,
    fileUrl: null,
    pcmBytes: 0,
  });

  const [firmwareFile, setFirmwareFile] = useState<FirmwareFile | null>(null);
  const [firmwareSha, setFirmwareSha] = useState("");
  const [flashProbe, setFlashProbe] = useState("");
  const [flashMessage, setFlashMessage] = useState("");
  const [flashProgress, setFlashProgress] = useState(0);
  const [flashBusy, setFlashBusy] = useState(false);
  const [validatedKey, setValidatedKey] = useState("");
  const [flashPhrase, setFlashPhrase] = useState("");
  const [flashChecks, setFlashChecks] = useState(() =>
    FLASH_CHECKS.map(() => false),
  );
  const flashMode = useRef<FlashMode>(null);
  const flashRequestKey = useRef("");

  const btRef = useRef(bt);
  btRef.current = bt;
  const navRef = useRef<PhoneNav | null>(null);
  if (!navRef.current) {
    const context: PhoneCtx = {
      pairReady: () => btRef.current.pairReady,
      sides: () => btRef.current.sides,
      battery: () => btRef.current.deviceInfo?.battery ?? -1,
      version: () => APP_VERSION,
      gestures: () => navRef.current?.gestureCount ?? 0,
    };
    navRef.current = new PhoneNav(homeScreen, context, () =>
      screenOwner.reclaimNow(),
    );
  }

  useEffect(() => {
    initLoggerCore({ app: "open-g2-companion", version: APP_VERSION });
  }, []);

  useEffect(() => {
    const subscriptions = [
      FfsBle.addListener("onFlashProbe", (event) => {
        setFlashProbe(event.detail);
      }),
      FfsBle.addListener("onFlashProgress", (event) => {
        setFlashMessage(event.message);
        setFlashProgress(event.progress);
        if (!event.done) return;

        setFlashBusy(false);
        if (flashMode.current === "validate" && event.ok) {
          setValidatedKey(flashRequestKey.current);
        }
        if (flashMode.current === "write") {
          void deactivateKeepAwake(KEEP_AWAKE_TAG);
          setFlashPhrase("");
          setFlashChecks(FLASH_CHECKS.map(() => false));
        }
        flashMode.current = null;
        flashRequestKey.current = "";
      }),
      FfsBle.addListener("onRecordingStatus", setRecording),
      FfsBle.addListener("onImu", setImu),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  useEffect(() => {
    const subscription = FfsBle.addListener("onGesture", (gesture) => {
      if (hudShellActive) navRef.current?.handleGesture(gesture.gesture);
    });
    return () => subscription.remove();
  }, [hudShellActive]);

  useEffect(() => {
    if (bt.pairReady) return;
    setHudShellActive(false);
    setImuEnabled(false);
    screenOwner.stop();
  }, [bt.pairReady]);

  useEffect(() => {
    setValidatedKey("");
  }, [firmwareFile?.uri, firmwareSha]);

  const normalizedSha = firmwareSha.trim().toLowerCase();
  const hashValid = /^[a-f0-9]{64}$/.test(normalizedSha);
  const currentFileKey = firmwareFile
    ? `${firmwareFile.uri}:${normalizedSha}`
    : "";
  const dryRunPassed = currentFileKey !== "" && validatedKey === currentFileKey;
  const firmwareMatches =
    includesTargetVersion(bt.deviceInfo?.leftVersion) &&
    includesTargetVersion(bt.deviceInfo?.rightVersion);
  const batteryReady = (bt.deviceInfo?.battery ?? -1) >= 25;
  const checklistReady = flashChecks.every(Boolean);
  const realFlashArmed =
    bt.pairReady &&
    firmwareMatches &&
    batteryReady &&
    dryRunPassed &&
    !bt.audio.enabled &&
    !recording.recording &&
    !imuEnabled &&
    checklistReady &&
    flashPhrase.trim() === FLASH_PHRASE &&
    !flashBusy;
  const canAct = bt.pairReady && !flashBusy;

  const stopHudShell = () => {
    setHudShellActive(false);
    screenOwner.stop();
  };

  const launchHudShell = () => {
    if (!bt.pairReady) return;
    setHudShellActive(true);
    screenOwner.start();
    void screenOwner.setSurface(() => navRef.current!.paint());
  };

  const chooseFirmware = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: "application/octet-stream",
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    setFirmwareFile({
      uri: asset.uri,
      name: asset.name,
      size: asset.size ?? null,
    });
    setFlashMessage("");
    setFlashProgress(0);
  };

  const startFirmwareOperation = async (mode: Exclude<FlashMode, null>) => {
    if (!firmwareFile || !hashValid || flashBusy) return;
    if (mode === "write" && !realFlashArmed) return;
    flashMode.current = mode;
    flashRequestKey.current = currentFileKey;
    setFlashBusy(true);
    setFlashMessage(
      mode === "validate" ? "Opening local image…" : "Preparing local image…",
    );
    setFlashProgress(0);
    try {
      if (mode === "write") {
        await activateKeepAwakeAsync(KEEP_AWAKE_TAG);
      }
      FfsBle.startCfwFlash(
        firmwareFile.uri,
        normalizedSha,
        mode === "validate",
        mode === "write" ? flashPhrase.trim() : "",
      );
    } catch (error) {
      if (mode === "write") void deactivateKeepAwake(KEEP_AWAKE_TAG);
      flashMode.current = null;
      flashRequestKey.current = "";
      setFlashBusy(false);
      setFlashMessage(
        `Could not start: ${String((error as Error).message ?? error)}`,
      );
    }
  };

  const startRecording = () => {
    const fileUrl = FfsBle.startAudioRecording();
    if (!fileUrl) {
      Alert.alert(
        "Recording unavailable",
        "The app could not create a local WAV file.",
      );
      return;
    }
    FfsBle.setMicEnabled(true);
  };

  const stopRecording = () => {
    const fileUrl = FfsBle.stopAudioRecording();
    if (fileUrl) {
      setRecording((current) => ({ ...current, recording: false, fileUrl }));
    }
  };

  const shareRecording = async () => {
    if (!recording.fileUrl || !(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(recording.fileUrl, {
      mimeType: "audio/wav",
      UTI: "com.microsoft.waveform-audio",
      dialogTitle: "Export G2 microphone recording",
    });
  };

  const health = supervisor.health;
  const color = healthColor(health);
  const durationSeconds = Math.floor(bt.audio.elapsedMs / 1000);
  const imuMagnitude = imu
    ? Math.sqrt(imu.x * imu.x + imu.y * imu.y + imu.z * imu.z)
    : null;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View style={styles.headerLine}>
          <View>
            <Text style={styles.title}>OpenG2 Companion</Text>
            <Text style={styles.subtitle}>
              G2 {TARGET_FIRMWARE} · iOS {String(Platform.Version)}
            </Text>
          </View>
          <View style={styles.statusPill}>
            <View style={[styles.statusDot, { backgroundColor: color }]} />
            <Text style={[styles.statusText, { color }]}>
              {healthLabel(health)}
            </Text>
          </View>
        </View>
        <Text style={styles.meta}>
          L {bt.sides.L ? "●" : "○"} · R {bt.sides.R ? "●" : "○"} ·{" "}
          {bt.deviceInfo?.battery == null
            ? "battery ?"
            : `${bt.deviceInfo.battery}%`}
          {bt.deviceInfo?.charging ? " charging" : ""}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <SectionLabel note="CoreBluetooth, dual arm">Bluetooth</SectionLabel>
        <Group>
          <Row
            badge="BT"
            tint={theme.tint.blue}
            title={
              bt.pairReady
                ? "Both lenses connected"
                : "Find and connect both lenses"
            }
            subtitle={
              bt.devices.length
                ? bt.devices
                    .map(
                      (device) =>
                        `${device.side}: ${device.name} (${device.rssi})`,
                    )
                    .join("\n")
                : "Scanning for Even G2 left and right peripherals"
            }
            tag={bt.state}
            disabled={flashBusy}
            onPress={supervisor.reconnect}
          />
          <Row
            divider
            badge="ID"
            tint={theme.tint.purple}
            title="Read battery and firmware"
            subtitle={`L ${bt.deviceInfo?.leftVersion ?? "?"} · R ${bt.deviceInfo?.rightVersion ?? "?"}`}
            tag={firmwareMatches ? "2.2.6.10 ✓" : "READ"}
            disabled={!bt.pairReady || flashBusy}
            onPress={bt.requestDeviceInfo}
          />
          <Row
            divider
            badge="×"
            tint={theme.tint.grey}
            title="Disconnect"
            disabled={
              flashBusy ||
              (!bt.sides.L && !bt.sides.R && bt.state === "idle")
            }
            onPress={supervisor.disconnect}
          />
        </Group>

        <SectionLabel note="Stock firmware settings">
          Display settings
        </SectionLabel>
        <View style={styles.card}>
          <Stepper
            label="Brightness %"
            value={brightness}
            min={0}
            max={100}
            step={10}
            onChange={setBrightness}
            disabled={!canAct}
          />
          <View style={styles.buttonRow}>
            <Button
              label={`Auto brightness ${autoBrightness ? "on" : "off"}`}
              disabled={!canAct}
              onPress={() => setAutoBrightness((value) => !value)}
            />
            <Button
              label="Apply brightness"
              disabled={!canAct}
              onPress={() => FfsBle.setBrightness(brightness, autoBrightness)}
            />
          </View>
          <Stepper
            label="Look-up angle °"
            value={headUpAngle}
            min={0}
            max={60}
            step={5}
            onChange={setHeadUpAngle}
            disabled={!canAct}
          />
          <View style={styles.buttonRow}>
            <Button
              label={`Head-up ${headUpEnabled ? "on" : "off"}`}
              disabled={!canAct}
              onPress={() => setHeadUpEnabled((value) => !value)}
            />
            <Button
              label="Apply head-up"
              disabled={!canAct || bt.audio.enabled}
              onPress={() => FfsBle.setHeadUp(headUpEnabled, headUpAngle)}
            />
          </View>
          <Stepper
            label="HUD height"
            value={screenHeight}
            min={0}
            max={12}
            onChange={setScreenHeight}
            disabled={!canAct}
          />
          <Stepper
            label="HUD depth"
            value={screenDepth}
            min={0}
            max={2}
            onChange={setScreenDepth}
            disabled={!canAct}
          />
          <Button
            label="Apply HUD position"
            disabled={!canAct}
            onPress={() => FfsBle.setScreenPosition(screenHeight, screenDepth)}
          />
          <Text style={styles.hint}>
            Changes are sent to both arms using the stock G2 settings service.
            Head-up changes are disabled while microphone capture owns the
            EvenHub page.
          </Text>
        </View>

        <SectionLabel note="576 × 288, both eyes">
          Screen + touchpad
        </SectionLabel>
        <View style={styles.card}>
          <TextInput
            value={hudText}
            onChangeText={setHudText}
            placeholder="Text to show on the glasses"
            placeholderTextColor={theme.textDim}
            multiline
            style={styles.input}
          />
          <View style={styles.buttonRow}>
            <Button
              label="Show text"
              disabled={!canAct}
              onPress={() => {
                stopHudShell();
                bt.showText(hudText || " ");
              }}
            />
            <Button
              label="Test image"
              disabled={!canAct}
              onPress={() => {
                stopHudShell();
                bt.showImage();
              }}
            />
          </View>
          <View style={styles.buttonRow}>
            <Button
              label={hudShellActive ? "HUD shell active" : "Launch HUD shell"}
              disabled={!canAct}
              onPress={launchHudShell}
            />
            <Button
              label="HUD home"
              disabled={!canAct || !hudShellActive}
              onPress={() => navRef.current?.goHome()}
            />
          </View>
          <View style={styles.buttonRow}>
            <Button
              label={swirlOn ? "Stop AI swirl" : "Start AI swirl"}
              disabled={!canAct}
              onPress={() => {
                const next = !swirlOn;
                setSwirlOn(next);
                FfsBle.showAiSwirl(next);
              }}
            />
            <Button
              label="Stock dashboard"
              disabled={!canAct || bt.audio.enabled || imuEnabled}
              onPress={() => {
                stopHudShell();
                FfsBle.showStockDashboard();
              }}
            />
          </View>
          <Text style={styles.hint}>
            HUD shell: swipe to move, tap to open, double-tap to go back. The
            stock dashboard is disabled while the mic is on because firmware
            requires an active EvenHub page for audio.
          </Text>
        </View>

        <SectionLabel note="Four-mic array, input only">Audio</SectionLabel>
        <View style={styles.card}>
          <View style={styles.audioTop}>
            <View>
              <Text style={styles.cardTitle}>
                {bt.audio.streaming
                  ? "LC3 stream active"
                  : bt.audio.enabled
                    ? "Waiting for audio…"
                    : "Microphone off"}
              </Text>
              <Text style={styles.cardBody}>
                16 kHz · mono · 10 ms · 40-byte LC3 frames
              </Text>
            </View>
            <View
              style={[styles.liveDot, bt.audio.streaming && styles.liveDotOn]}
            />
          </View>
          <View style={styles.stats}>
            <Text style={styles.stat}>{bt.audio.frames} frames</Text>
            <Text style={styles.stat}>{formatBytes(bt.audio.bytes)}</Text>
            <Text style={styles.stat}>{durationSeconds}s</Text>
            <Text style={styles.stat}>{bt.audio.duplicates} dup</Text>
          </View>
          <View style={styles.buttonRow}>
            <Button
              label={bt.audio.enabled ? "Stop microphone" : "Start microphone"}
              disabled={!canAct}
              onPress={() => bt.setMicEnabled(!bt.audio.enabled)}
            />
            <Button
              label={recording.recording ? "Stop WAV" : "Record WAV"}
              disabled={!canAct}
              onPress={recording.recording ? stopRecording : startRecording}
            />
          </View>
          {recording.fileUrl && !recording.recording ? (
            <Button
              label={`Export WAV (${formatBytes(recording.pcmBytes)})`}
              disabled={flashBusy}
              onPress={() => void shareRecording()}
            />
          ) : null}
          <Text style={styles.hint}>
            LC3 is decoded to signed 16-bit PCM on the iPhone. Recordings stay
            in the app’s local Documents folder until you explicitly export
            them. G2 has no speaker, so audio output cannot be sent to the
            glasses.
          </Text>
        </View>

        <SectionLabel note="Gravity-normalized accelerometer">
          Motion sensor
        </SectionLabel>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {imuEnabled ? "IMU reporting enabled" : "IMU reporting off"}
          </Text>
          <View style={styles.stats}>
            <Text style={styles.stat}>x {imu?.x.toFixed(3) ?? "—"}</Text>
            <Text style={styles.stat}>y {imu?.y.toFixed(3) ?? "—"}</Text>
            <Text style={styles.stat}>z {imu?.z.toFixed(3) ?? "—"}</Text>
            <Text style={styles.stat}>
              |g| {imuMagnitude?.toFixed(3) ?? "—"}
            </Text>
          </View>
          <Button
            label={imuEnabled ? "Stop motion stream" : "Start motion stream"}
            disabled={!canAct}
            onPress={() => {
              const next = !imuEnabled;
              setImuEnabled(next);
              if (!next) setImu(null);
              FfsBle.setImuEnabled(next, 100);
            }}
          />
          <Text style={styles.hint}>
            This is the G2 accelerometer report exposed by EvenHub. It is useful
            for tilt/head-motion interfaces; gyro and magnetometer vectors are
            not present in this packet.
          </Text>
        </View>

        <SectionLabel note="Hardware limitation">
          Wi-Fi + networking
        </SectionLabel>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>There is no Wi-Fi radio in G2</Text>
          <Text style={styles.cardBody}>
            Bluetooth is the glasses’ only phone link. Any internet feature must
            use the iPhone connection. This build makes no telemetry, update,
            firmware, or microphone network requests.
          </Text>
        </View>

        <SectionLabel note="Local file only">Firmware lab</SectionLabel>
        <View style={styles.warningCard}>
          <Text style={styles.warningTitle}>
            Experimental — a failed write can brick a lens
          </Text>
          <Text style={styles.cardBody}>
            The normal companion controls above work on stock {TARGET_FIRMWARE};
            no firmware patch is required. Flashing is optional. A replacement
            firmware is not yet a complete open OS: current community images are
            patches over Even’s stock image. The app refuses unknown images and
            validates before any write.
          </Text>
        </View>
        <Group>
          <Row
            badge="0"
            tint={theme.tint.blue}
            title="Probe OTA channels"
            subtitle={
              flashProbe || "Read-only characteristic check; sends zero bytes"
            }
            tag="NO WRITES"
            disabled={!bt.pairReady || flashBusy}
            onPress={() => FfsBle.flashDryRun()}
          />
          <Row
            divider
            badge="1"
            tint={theme.tint.purple}
            title={firmwareFile?.name ?? "Choose firmware image"}
            subtitle={
              firmwareFile
                ? `${firmwareFile.size == null ? "size unknown" : formatBytes(firmwareFile.size)} · copied into app cache`
                : "No download: select a locally built or independently obtained .bin"
            }
            tag="LOCAL"
            disabled={flashBusy}
            onPress={() => void chooseFirmware()}
          />
        </Group>

        <TextInput
          value={firmwareSha}
          onChangeText={setFirmwareSha}
          editable={!flashBusy}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Expected SHA-256 (64 hex characters)"
          placeholderTextColor={theme.textDim}
          style={[styles.input, styles.hashInput]}
        />
        <Button
          label={
            dryRunPassed ? "Validation passed ✓" : "Validate image — no writes"
          }
          disabled={!bt.pairReady || !firmwareFile || !hashValid || flashBusy}
          onPress={() => void startFirmwareOperation("validate")}
        />

        {flashMessage ? (
          <View style={styles.progressCard}>
            <Text style={styles.cardTitle}>{flashMessage}</Text>
            <Progress
              frac={flashProgress}
              tint={flashMode.current === "write" ? theme.danger : theme.accent}
            />
          </View>
        ) : null}

        <View style={styles.preflight}>
          <Text style={styles.cardTitle}>Real-write gate</Text>
          <Text style={styles.gateLine}>
            {firmwareMatches ? "✓" : "○"} both lenses report {TARGET_FIRMWARE}
          </Text>
          <Text style={styles.gateLine}>
            {batteryReady ? "✓" : "○"} battery is at least 25%
          </Text>
          <Text style={styles.gateLine}>
            {dryRunPassed ? "✓" : "○"} current file passed dry-run
          </Text>
          <Text style={styles.gateLine}>
            {!bt.audio.enabled && !recording.recording && !imuEnabled
              ? "✓"
              : "○"}{" "}
            microphone, recording, and IMU are stopped
          </Text>
          {FLASH_CHECKS.map((check, index) => (
            <Pressable
              key={check}
              disabled={flashBusy}
              onPress={() =>
                setFlashChecks((current) =>
                  current.map((value, itemIndex) =>
                    itemIndex === index ? !value : value,
                  ),
                )
              }
              style={styles.checkRow}
            >
              <Text style={styles.checkbox}>
                {flashChecks[index] ? "☑" : "☐"}
              </Text>
              <Text style={styles.checkText}>{check}</Text>
            </Pressable>
          ))}
          <TextInput
            value={flashPhrase}
            onChangeText={setFlashPhrase}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder={`Type ${FLASH_PHRASE}`}
            placeholderTextColor={theme.textDim}
            style={styles.input}
          />
          <Button
            danger
            label="Write both lenses"
            disabled={!realFlashArmed}
            onPress={() => void startFirmwareOperation("write")}
          />
        </View>

        <Text style={styles.footer}>
          OpenG2 Companion {APP_VERSION} · local-first clean-room driver ·
          target configuration: G2 {TARGET_FIRMWARE} / iOS 26.5.2
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bg },
  header: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.surfaceAlt,
    backgroundColor: theme.bg,
  },
  headerLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: { color: theme.text, fontSize: 21, fontWeight: "800" },
  subtitle: { color: theme.textDim, fontSize: 11, marginTop: 2 },
  meta: { color: theme.textDim, fontSize: 12, marginTop: 8 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: theme.surface,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  statusText: { fontSize: 11, fontWeight: "700" },
  content: { paddingHorizontal: 16, paddingBottom: 50 },
  card: {
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.surfaceAlt,
    padding: 14,
    gap: 11,
  },
  warningCard: {
    backgroundColor: "#261A12",
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: "#68401F",
    padding: 14,
    gap: 6,
    marginBottom: 10,
  },
  warningTitle: { color: theme.warn, fontSize: 14, fontWeight: "800" },
  cardTitle: { color: theme.text, fontSize: 14, fontWeight: "700" },
  cardBody: { color: theme.textDim, fontSize: 12, lineHeight: 17 },
  hint: { color: theme.textDim, fontSize: 11, lineHeight: 16 },
  input: {
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: theme.surfaceAlt,
    backgroundColor: theme.bg,
    color: theme.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  hashInput: {
    marginTop: 10,
    marginBottom: 9,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  buttonRow: { flexDirection: "row", gap: 9 },
  button: {
    flex: 1,
    minHeight: 42,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: theme.accentDim,
    backgroundColor: "#10281D",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  buttonDanger: { borderColor: theme.danger, backgroundColor: "#301416" },
  buttonText: {
    color: theme.accent,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  buttonDangerText: { color: "#FF8A8A" },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.72 },
  audioTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  liveDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: theme.surfaceAlt,
  },
  liveDotOn: { backgroundColor: theme.accent },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: {
    color: theme.textDim,
    backgroundColor: theme.bg,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 10,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  progressCard: {
    marginTop: 10,
    borderRadius: 12,
    backgroundColor: theme.surface,
    padding: 12,
  },
  preflight: {
    marginTop: 12,
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.surfaceAlt,
    padding: 14,
    gap: 9,
  },
  gateLine: { color: theme.textDim, fontSize: 12 },
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingVertical: 3,
  },
  checkbox: { color: theme.accent, fontSize: 17, lineHeight: 19 },
  checkText: { color: theme.textDim, fontSize: 12, lineHeight: 18, flex: 1 },
  stepper: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepperLabel: { color: theme.text, fontSize: 13, fontWeight: "600" },
  stepperControls: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepperButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: theme.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperButtonText: { color: theme.accent, fontSize: 20, lineHeight: 22 },
  stepperValue: {
    color: theme.text,
    minWidth: 28,
    textAlign: "center",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  footer: {
    color: theme.textDim,
    opacity: 0.65,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 24,
  },
});
