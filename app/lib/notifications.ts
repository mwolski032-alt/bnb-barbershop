import { get, ref, set, update } from "firebase/database";
import { getAuth } from "firebase/auth";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
} from "firebase/messaging";

import { firebaseApp, realtimeDb } from "./firebase";
import { resolvePushDeviceStatus } from "../../shared/push-notifications.mjs";

type NotificationUser = {
  uid: string;
  displayName: string | null;
  email: string | null;
};

export type PushRegistrationResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "unsupported_browser"
        | "missing_vapid_key"
        | "unsupported_firebase_messaging"
        | "permission_denied"
        | "service_worker_unavailable"
        | "token_unavailable"
        | "token_error";
    };

export type PushDeviceStatus =
  | "checking"
  | "enabled"
  | "disabled"
  | "blocked"
  | "unsupported"
  | "error";

export type SendPushResult = {
  ok: boolean;
  sent: number;
  targets: number;
  failed: number;
  error?: string;
  firstError?: string;
};

const fallbackVapidKey =
  "BGsfxDp9YC0FwBQOvxytQHKSy9-U5x15LCFl76w3Jlj3-dtPDADSV7VbKSc4q-JRyLXSOhwt9NAmX1H17aco5YU";

const readVapidKey = () =>
  (import.meta.env.VITE_FIREBASE_VAPID_KEY ||
    import.meta.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ||
    fallbackVapidKey) as string | undefined;

const tokenPathKey = (token: string) =>
  token
    .replaceAll(".", "_")
    .replaceAll("#", "_")
    .replaceAll("$", "_")
    .replaceAll("[", "_")
    .replaceAll("]", "_")
    .replaceAll("/", "_");

const pushOptOutKey = (uid: string) => `bnb-push-disabled:${uid}`;
const nativePushTokenKey = (uid: string) => `bnb-native-push-token:${uid}`;
const isNativeAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export const isPushNotificationsLocallyDisabled = (uid: string) => {
  try {
    return window.localStorage.getItem(pushOptOutKey(uid)) === "true";
  } catch {
    return false;
  }
};

const setPushNotificationsLocallyDisabled = (uid: string, disabled: boolean) => {
  try {
    if (disabled) {
      window.localStorage.setItem(pushOptOutKey(uid), "true");
    } else {
      window.localStorage.removeItem(pushOptOutKey(uid));
    }
  } catch {
    // Firebase remains the binding source when local storage is unavailable.
  }
};

const getCurrentMessagingToken = async () => {
  if (isNativeAndroid()) {
    try {
      return window.localStorage.getItem(nativePushTokenKey(getAuth(firebaseApp).currentUser?.uid ?? "")) ?? "";
    } catch {
      return "";
    }
  }
  if (!(await isSupported()) || !("serviceWorker" in navigator)) return "";

  const serviceWorkerRegistration = await navigator.serviceWorker.getRegistration();
  if (!serviceWorkerRegistration) return "";

  return getToken(getMessaging(firebaseApp), {
    vapidKey: readVapidKey(),
    serviceWorkerRegistration,
  });
};

export const getPushNotificationDeviceStatus = async (
  user: NotificationUser,
): Promise<PushDeviceStatus> => {
  if (isNativeAndroid()) {
    try {
      const permission = (await PushNotifications.checkPermissions()).receive;
      if (permission === "denied") return "blocked";
      if (permission !== "granted" || isPushNotificationsLocallyDisabled(user.uid)) return "disabled";
      const token = window.localStorage.getItem(nativePushTokenKey(user.uid)) ?? "";
      if (!token) return "disabled";
      const snapshot = await get(
        ref(realtimeDb, `notificationTokens/${user.uid}/${tokenPathKey(token)}`),
      );
      return resolvePushDeviceStatus({
        supported: true,
        permission: "granted",
        tokenActive: snapshot.val()?.active === true,
      }) as PushDeviceStatus;
    } catch {
      return "error";
    }
  }

  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("PushManager" in window)
  ) {
    return "unsupported";
  }

  const permission = Notification.permission;
  const optedOut = isPushNotificationsLocallyDisabled(user.uid);
  if (permission !== "granted" || optedOut) {
    return resolvePushDeviceStatus({
      supported: true,
      permission,
      optedOut,
    }) as PushDeviceStatus;
  }

  try {
    if (!(await isSupported()) || !("serviceWorker" in navigator)) return "unsupported";
    const token = await getCurrentMessagingToken();
    if (!token) return "disabled";
    const snapshot = await get(
      ref(realtimeDb, `notificationTokens/${user.uid}/${tokenPathKey(token)}`),
    );
    return resolvePushDeviceStatus({
      supported: true,
      permission,
      tokenActive: snapshot.val()?.active === true,
    }) as PushDeviceStatus;
  } catch {
    return "error";
  }
};

export const registerPushNotifications = async (
  user: NotificationUser,
  isAdmin: boolean,
): Promise<PushRegistrationResult> => {
  if (isNativeAndroid()) {
    let permission = await PushNotifications.checkPermissions();
    if (permission.receive !== "granted") permission = await PushNotifications.requestPermissions();
    if (permission.receive !== "granted") return { ok: false, reason: "permission_denied" };
    await PushNotifications.createChannel({
      id: "bnb-bookings",
      name: "Wizyty BNB",
      description: "Nowe rezerwacje i zmiany w grafiku salonu.",
      importance: 5,
      visibility: 1,
      vibration: true,
    }).catch(() => undefined);

    let registrationListener: PluginListenerHandle | undefined;
    let errorListener: PluginListenerHandle | undefined;
    let timeoutId = 0;
    let token = "";
    try {
      token = await new Promise<string>(async (resolve, reject) => {
        registrationListener = await PushNotifications.addListener("registration", (event) => resolve(event.value));
        errorListener = await PushNotifications.addListener("registrationError", (event) => {
          reject(new Error(String(event.error ?? "Native push registration failed.")));
        });
        timeoutId = window.setTimeout(() => reject(new Error("Native push registration timed out.")), 15000);
        await PushNotifications.register();
      });
    } catch {
      return { ok: false, reason: "token_error" };
    } finally {
      window.clearTimeout(timeoutId);
      await registrationListener?.remove();
      await errorListener?.remove();
    }

    if (!token) return { ok: false, reason: "token_unavailable" };
    const now = Date.now();
    await set(ref(realtimeDb, `notificationTokens/${user.uid}/${tokenPathKey(token)}`), {
      token,
      active: true,
      isAdmin,
      displayName: user.displayName ?? "",
      email: user.email ?? "",
      userAgent: navigator.userAgent,
      platform: "android-native",
      lastSeenAt: now,
      updatedAt: now,
    });
    window.localStorage.setItem(nativePushTokenKey(user.uid), token);
    setPushNotificationsLocallyDisabled(user.uid, false);
    return { ok: true };
  }

  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("PushManager" in window)
  ) {
    return { ok: false, reason: "unsupported_browser" };
  }

  const vapidKey = readVapidKey();
  if (!vapidKey) {
    return { ok: false, reason: "missing_vapid_key" };
  }

  if (!(await isSupported())) {
    return { ok: false, reason: "unsupported_firebase_messaging" };
  }

  const permission =
    Notification.permission === "default"
      ? await Notification.requestPermission()
      : Notification.permission;

  if (permission !== "granted") {
    return { ok: false, reason: "permission_denied" };
  }

  if (!("serviceWorker" in navigator)) {
    return { ok: false, reason: "service_worker_unavailable" };
  }

  const serviceWorkerRegistration = await navigator.serviceWorker.ready;
  const messaging = getMessaging(firebaseApp);
  let token = "";

  try {
    token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration,
    });
  } catch {
    return { ok: false, reason: "token_error" };
  }

  if (!token) {
    return { ok: false, reason: "token_unavailable" };
  }

  await set(ref(realtimeDb, `notificationTokens/${user.uid}/${tokenPathKey(token)}`), {
    token,
    active: true,
    isAdmin,
    displayName: user.displayName ?? "",
    email: user.email ?? "",
    userAgent: navigator.userAgent,
    lastSeenAt: Date.now(),
    updatedAt: Date.now(),
  });
  setPushNotificationsLocallyDisabled(user.uid, false);

  return { ok: true };
};

export const disablePushNotifications = async (
  user: NotificationUser,
): Promise<PushRegistrationResult> => {
  if (isNativeAndroid()) {
    try {
      const token = window.localStorage.getItem(nativePushTokenKey(user.uid)) ?? "";
      if (token) {
        await update(
          ref(realtimeDb, `notificationTokens/${user.uid}/${tokenPathKey(token)}`),
          { active: false, updatedAt: Date.now() },
        );
      }
      window.localStorage.removeItem(nativePushTokenKey(user.uid));
      setPushNotificationsLocallyDisabled(user.uid, true);
      return { ok: true };
    } catch {
      return { ok: false, reason: "token_error" };
    }
  }

  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("PushManager" in window)
  ) {
    return { ok: false, reason: "unsupported_browser" };
  }

  if (Notification.permission !== "granted") {
    setPushNotificationsLocallyDisabled(user.uid, true);
    return { ok: true };
  }

  try {
    const token = await getCurrentMessagingToken();
    if (token) {
      await update(
        ref(realtimeDb, `notificationTokens/${user.uid}/${tokenPathKey(token)}`),
        {
          active: false,
          updatedAt: Date.now(),
        },
      );
      await deleteToken(getMessaging(firebaseApp)).catch(() => false);
    }
    setPushNotificationsLocallyDisabled(user.uid, true);
    return { ok: true };
  } catch {
    return { ok: false, reason: "token_error" };
  }
};

const requestTestNotification = async (
  appointment: {
    id: string;
    barberId: string;
    userId: string;
    clientName: string;
    serviceName: string;
    dateKey: string;
    startTime: string;
  },
): Promise<SendPushResult> => {
  try {
    const user = getAuth(firebaseApp).currentUser;
    if (!user) {
      return { ok: false, sent: 0, targets: 0, failed: 0, error: "Authentication required." };
    }
    const response = await fetch("/.netlify/functions/send-push", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ event: "test_push", appointment }),
    });
    const result = (await response.json().catch(() => null)) as Partial<SendPushResult> | null;

    if (!response.ok) {
      return {
        ok: false,
        sent: 0,
        targets: 0,
        failed: 0,
        error: result?.error ?? "Push notification request failed.",
      };
    }

    return {
      ok: result?.ok ?? true,
      sent: result?.sent ?? 0,
      targets: result?.targets ?? 0,
      failed: result?.failed ?? 0,
      firstError: result?.firstError,
      error: result?.error,
    };
  } catch {
    return { ok: false, sent: 0, targets: 0, failed: 0, error: "Push request failed." };
  }
};

export const sendTestNotification = async (user: NotificationUser) =>
  requestTestNotification({
    id: `test-${Date.now()}`,
    barberId: "mateusz",
    userId: user.uid,
    clientName: user.displayName ?? "Klient",
    serviceName: "Test powiadomienia",
    dateKey: new Date().toISOString().slice(0, 10),
    startTime: new Date().toTimeString().slice(0, 5),
  });

export const listenForForegroundPushNotifications = async (
  onNotification?: (payload: MessagePayload) => void,
) => {
  if (isNativeAndroid()) {
    const handles: PluginListenerHandle[] = [];
    handles.push(await PushNotifications.addListener("pushNotificationReceived", (notification) => {
      onNotification?.({
        data: notification.data ?? {},
        notification: { title: notification.title, body: notification.body },
      } as MessagePayload);
    }));
    handles.push(await PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
      const link = String(notification.data?.link ?? "");
      if (!link) return;
      try {
        const url = new URL(link, window.location.origin);
        // Notification links are generated from the public site URL. Keep the route and query
        // inside this installed app's local origin so the user stays in BNB Biz.
        window.location.assign(`${window.location.origin}${url.pathname}${url.search}${url.hash}`);
      } catch {
        window.location.assign("/");
      }
    }));
    return () => { for (const handle of handles) void handle.remove(); };
  }

  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted" ||
    !(await isSupported())
  ) {
    return () => undefined;
  }

  const messaging = getMessaging(firebaseApp);

  return onMessage(messaging, (payload: MessagePayload) => {
    onNotification?.(payload);
    const notification = payload.notification ?? {};
    const data = payload.data ?? {};
    const title = notification.title ?? data.title ?? "BNB Barbershop";
    const confirmActionToken = data.confirmActionToken ?? "";
    const isAndroid = /Android/i.test(navigator.userAgent);
    const options: NotificationOptions = {
      body: notification.body ?? data.body ?? "Masz nowe powiadomienie.",
      icon: notification.icon ?? data.icon ?? "/icons/icon-192.png",
      badge: "/icons/notification-b-v4.png",
      tag: data.tag ?? "bnb-barbershop",
      data: {
        url: data.link ?? "/",
        confirmActionToken,
      },
      ...(confirmActionToken && isAndroid
        ? {
            actions: [
              { action: "confirm", title: "Potwierdź" },
              { action: "details", title: "Zobacz szczegóły" },
            ],
          }
        : {}),
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready
        .then((registration) => registration.showNotification(title, options))
        .catch(() => new Notification(title, options));
      return;
    }

    new Notification(title, options);
  });
};
