// Local-only structured logger.
//
// Microphone data, device identifiers, and driver events never leave the phone.
// Records are kept in a small in-memory ring for the current app session and are
// printed only in development builds.

import { AppState, type AppStateStatus } from "react-native";

type ConnectionEvent = {
  health: string;
  rawState: string;
  note?: string;
  at?: number;
};
type ReclaimTrigger = string;
type Rec = {
  t: number;
  cat: string;
  event: string;
  seq: number;
  dt: number;
  data?: Record<string, unknown>;
};

const BUFFER_CAP = 500;

let seq = 0;
let lastT = 0;
let sessionId = "";
let started = false;
let records: Rec[] = [];
let subscriptions: { remove(): void }[] = [];

function newSessionId(): string {
  const random = Math.random().toString(36).slice(2, 8);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `open-g2-${stamp}-${random}`;
}

/** Record a non-sensitive event locally. This function never throws. */
export function emit(
  cat: string,
  event: string,
  data?: Record<string, unknown>,
): void {
  try {
    const t = Date.now();
    const record: Rec = {
      t,
      cat,
      event,
      seq: seq++,
      dt: lastT ? t - lastT : 0,
      ...(data ? { data } : {}),
    };
    lastT = t;
    records.push(record);
    if (records.length > BUFFER_CAP)
      records.splice(0, records.length - BUFFER_CAP);
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.log(`[open-g2 ${cat}] ${event}`, data ?? "");
    }
  } catch {
    // Diagnostics must never affect the glasses session.
  }
}

export const glog = {
  emit,
  conn(e: ConnectionEvent): void {
    emit("conn", "supervisor", {
      health: e.health,
      rawState: e.rawState,
      note: e.note,
      at: e.at,
    });
  },
  connState(state: {
    connected: boolean;
    ready: boolean;
    rawState: string;
    busy?: boolean;
    battery?: number | null;
    hasDefault?: boolean;
    error?: string | null;
  }): void {
    emit("conn", "state", state);
  },
  reclaim(trigger: ReclaimTrigger): void {
    emit("reclaim", "repaint", { trigger });
  },
  lifecycle(state: string): void {
    emit("lifecycle", state);
  },
  error(where: string, error: unknown): void {
    emit("error", where, {
      message: String((error as Error)?.message ?? error),
    });
  },
  session: (): string => sessionId,
  recent: (): readonly Rec[] => records,
};

export function initLoggerCore(boot?: Record<string, unknown>): void {
  if (started) return;
  started = true;
  sessionId = newSessionId();
  emit("lifecycle", "boot", { session: sessionId, ...(boot ?? {}) });
  const appSubscription = AppState.addEventListener(
    "change",
    (state: AppStateStatus) => emit("lifecycle", "appstate", { state }),
  );
  subscriptions.push(appSubscription);
}

export function stopLogger(): void {
  for (const subscription of subscriptions) {
    try {
      subscription.remove();
    } catch {
      // Best effort during app teardown.
    }
  }
  subscriptions = [];
  records = [];
  started = false;
}
