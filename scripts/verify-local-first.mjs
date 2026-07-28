import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

function fail(message) {
  console.error(`local-first policy failed: ${message}`);
  process.exitCode = 1;
}

const appConfig = JSON.parse(readFileSync("app.json", "utf8"));
const expo = appConfig.expo ?? {};

if (expo.updates?.enabled !== false)
  fail("Expo OTA updates must stay disabled");
if ("owner" in expo) fail("Expo owner must not be bound to a private account");
if (expo.extra?.eas?.projectId)
  fail("private EAS project id must not be present");

function collectRuntimeSources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectRuntimeSources(path);
    return /\.(?:ts|tsx|swift|m)$/.test(entry.name) ? [path] : [];
  });
}

const runtimeFiles = [
  "index.ts",
  ...collectRuntimeSources("src"),
  ...collectRuntimeSources("modules/ffs-ble/ios"),
];

const forbidden = [
  ["private x36 endpoint", /x36\.site/i],
  ["Expo OTA endpoint", /u\.expo\.dev/i],
  ["WebSocket client", /\bWebSocket\s*\(/],
  ["JavaScript fetch", /\bfetch\s*\(/],
  ["native URLSession network task", /URLSession\.shared\.dataTask/],
];

for (const file of runtimeFiles) {
  const source = readFileSync(file, "utf8");
  for (const [label, pattern] of forbidden) {
    if (pattern.test(source)) fail(`${label} found in ${file}`);
  }
}

const central = readFileSync("modules/ffs-ble/ios/G2Central.swift", "utf8");
if (!central.includes("guard url.isFileURL")) {
  fail("firmware input is not explicitly restricted to local file URLs");
}

const nativeBridge = readFileSync(
  "modules/ffs-ble/ios/FfsBleModule.swift",
  "utf8",
);
for (const unsafeExport of ["pushToService", "pushPayloadViaImage"]) {
  if (nativeBridge.includes(`Function("${unsafeExport}")`)) {
    fail(`arbitrary native-payload bridge is exported: ${unsafeExport}`);
  }
}

if (!process.exitCode) {
  console.log("local-first policy passed");
}
