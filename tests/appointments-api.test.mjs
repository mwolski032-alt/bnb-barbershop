import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";

import { getZonedDateTime } from "../shared/booking-time.mjs";

const databaseUrl = "https://mock-appointments.firebaseio.test";
const mateuszUid = "XxBe4dwVYWZPtl004J4tWq6AMZ73";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

process.env.FIREBASE_CLIENT_EMAIL = "service@bnb.test";
process.env.FIREBASE_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" });
process.env.FIREBASE_DATABASE_URL = databaseUrl;
process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "firebase-test-key";

let revision = 1;
const database = {
  appointmentSync: { revision: 1 },
  team: {
    owner: { userId: "owner-test-uid", active: true },
    barbers: {
      mateusz: {
        id: "mateusz",
        userId: mateuszUid,
        active: true,
        access: {
          schedule: true,
          clients: true,
          analytics: true,
          work: true,
          services: true,
          profile: true,
        },
      },
      kacper: { id: "kacper", userId: "kacper-uid", active: true },
    },
  },
  barbers: {
    mateusz: {
      services: {
        "mens-haircut": {
          id: "mens-haircut",
          barberId: "mateusz",
          name: "Strzyżenie męskie",
          price: "30 zł",
          durationMinutes: 60,
        },
      },
      workSettings: {
        availability: {
          "2099-08-20": {
            id: "2099-08-20",
            barberId: "mateusz",
            dateKey: "2099-08-20",
            startTime: "08:00",
            endTime: "16:00",
          },
        },
      },
    },
  },
  appointments: {
    own: {
      id: "own",
      barberId: "mateusz",
      userId: "client-uid",
      clientId: "client-uid",
      serviceId: "mens-haircut",
      clientName: "Własny Klient",
      clientEmail: "client@example.com",
      phone: "500600700",
      serviceName: "Strzyżenie",
      price: "30 zł",
      dateKey: "2099-08-20",
      startTime: "10:00",
      durationMinutes: 60,
      status: "confirmed",
      version: 1,
    },
    other: {
      id: "other",
      barberId: "kacper",
      userId: "other-uid",
      clientId: "other-uid",
      serviceId: "beard-trim",
      clientName: "Prywatne Dane",
      clientEmail: "private@example.com",
      phone: "999999999",
      serviceName: "Broda",
      price: "20 zł",
      dateKey: "2099-08-20",
      startTime: "11:00",
      durationMinutes: 60,
      status: "confirmed",
      version: 1,
    },
  },
  clients: {
    "client-uid": {
      id: "client-uid",
      email: "client@example.com",
      phone: "500600700",
      userId: "client-uid",
      barberIds: { mateusz: true },
    },
    "other-uid": {
      id: "other-uid",
      email: "private@example.com",
      phone: "999999999",
      userId: "other-uid",
      barberIds: { kacper: true },
    },
  },
};

const parts = (path) => path.split("/").filter(Boolean).map(decodeURIComponent);
const readPath = (path) => parts(path).reduce((current, part) => current?.[part], database);
const writePath = (path, value) => {
  const keys = parts(path);
  let target = database;
  for (const key of keys.slice(0, -1)) target = target[key] ??= {};
  if (value === null) delete target[keys.at(-1)];
  else target[keys.at(-1)] = value;
};

const applyQuery = (value, searchParams) => {
  const orderBy = JSON.parse(searchParams.get("orderBy") ?? "null");
  if (!orderBy || !value || typeof value !== "object") return value;
  const equalTo = JSON.parse(searchParams.get("equalTo") ?? "null");
  const readChild = (record) =>
    String(orderBy).split("/").reduce((current, key) => current?.[key], record);
  return Object.fromEntries(
    Object.entries(value).filter(([, record]) => readChild(record) === equalTo),
  );
};

globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  if (url === "https://oauth2.googleapis.com/token") {
    return Response.json({ access_token: "database-access-token" });
  }
  if (url.startsWith("https://identitytoolkit.googleapis.com/v1/accounts:lookup")) {
    const { idToken } = JSON.parse(options.body);
    if (idToken === "valid-client-token") {
      return Response.json({
        users: [{ localId: "client-uid", email: "client@example.com", emailVerified: true }],
      });
    }
    if (idToken === "valid-barber-token") {
      return Response.json({
        users: [{ localId: mateuszUid, email: "barber@example.com", emailVerified: true }],
      });
    }
    if (idToken === "valid-owner-token") {
      return Response.json({
        users: [{ localId: "owner-test-uid", email: "owner@example.com", emailVerified: true }],
      });
    }
    if (idToken === "invited-barber-token") {
      return Response.json({
        users: [{ localId: "invited-uid", email: "New.Barber@Example.com", emailVerified: true }],
      });
    }
    if (idToken === "unverified-invited-token") {
      return Response.json({
        users: [{ localId: "unverified-uid", email: "new.barber@example.com", emailVerified: false }],
      });
    }
    if (idToken === "second-invited-token") {
      return Response.json({
        users: [{ localId: "second-uid", email: "new.barber@example.com", emailVerified: true }],
      });
    }
    return new Response("Unauthorized", { status: 401 });
  }
  if (url.startsWith(databaseUrl)) {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/^\//, "").replace(/\.json$/, "");
    const method = options.method ?? "GET";
    if (method === "GET") {
      return new Response(JSON.stringify(applyQuery(readPath(path), parsed.searchParams) ?? null), {
        headers: options.headers?.["X-Firebase-ETag"] ? { ETag: `"${revision}"` } : {},
      });
    }
    if (method === "PUT") {
      if (options.headers?.["If-Match"] && options.headers["If-Match"] !== `"${revision}"`) {
        return new Response("Precondition failed", { status: 412 });
      }
      if (path === "") {
        const next = JSON.parse(options.body);
        for (const key of Object.keys(database)) delete database[key];
        Object.assign(database, next);
      } else {
        writePath(path, JSON.parse(options.body));
      }
      revision += 1;
      return Response.json(readPath(path));
    }
    if (method === "PATCH") {
      const updates = JSON.parse(options.body);
      for (const [relativePath, value] of Object.entries(updates)) {
        writePath(`${path}/${relativePath}`, value);
      }
      revision += 1;
      return Response.json({ ok: true });
    }
  }
  throw new Error(`Unexpected request in test: ${url}`);
};

const appointmentModule = await import("../netlify/functions/appointments.mjs");
let operationSequence = 0;
const request = (method, body, token = "valid-client-token") =>
  appointmentModule.default(
    new Request("https://bnb.example/.netlify/functions/appointments", {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "Content-Type": "application/json",
      },
      ...(body
        ? {
            body: JSON.stringify(
              method === "POST"
                ? {
                    operationId: body.operationId ?? `api-operation-${++operationSequence}`,
                    expectedVersion:
                      body.expectedVersion ??
                      (["create_client", "create_admin", "upsert_admin_client", "hide_admin_client", "delete_admin_client"].includes(
                        body.action,
                      )
                        ? 0
                        : 1),
                    ...body,
                  }
                : body,
            ),
          }
        : {}),
    }),
  );

test("client data contains only own details and sanitized occupancy", async () => {
  const response = await request("GET");
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(result.clientAppointments.map((item) => item.id), ["own"]);
  assert.equal(result.occupancy.length, 1);
  assert.equal("clientName" in result.occupancy[0], false);
  assert.equal(JSON.stringify(result.occupancy).includes("private@example.com"), false);
});

test("appointment endpoint rejects missing authentication", async () => {
  const response = await request("GET", null, "");
  assert.equal(response.status, 401);
});

test("appointment endpoint rejects an elapsed slot from the current day", async () => {
  const { dateKey } = getZonedDateTime();
  database.barbers.mateusz.workSettings.availability[dateKey] = {
    id: dateKey,
    barberId: "mateusz",
    dateKey,
    startTime: "00:00",
    endTime: "23:59",
  };

  const response = await request("POST", {
    action: "create_client",
    appointment: {
      id: "elapsed-slot",
      barberId: "mateusz",
      userId: "client-uid",
      clientId: "client-uid",
      serviceId: "mens-haircut",
      clientName: "Własny Klient",
      clientEmail: "client@example.com",
      phone: "500600700",
      dateKey,
      startTime: "00:00",
      durationMinutes: 60,
      status: "confirmed",
    },
  });
  const result = await response.json();

  assert.equal(response.status, 409);
  assert.match(result.error, /minionego terminu/);
  assert.equal(database.appointments["elapsed-slot"], undefined);
});

test("Mateusz receives only his own calendar from the canonical team assignment", async () => {
  const response = await request("GET", null, "valid-barber-token");
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.deepEqual(result.adminAppointments.map((item) => item.id), ["own"]);
  assert.equal(result.adminAppointments.some((item) => item.clientEmail === "private@example.com"), false);
  assert.deepEqual(result.clientAppointments, []);
  assert.equal(result.occupancy.length, 1);
});

test("a stale team assignment revokes Mateusz admin context", async () => {
  database.team.barbers.mateusz.userId = "stale-barber-uid";
  const response = await request("GET", null, "valid-barber-token");
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal("adminAppointments" in result, false);
  assert.equal(result.context.role, "client");
  database.team.barbers.mateusz.userId = mateuszUid;
});

test("atomic booking rejects an occupied time and accepts a free time", async () => {
  const baseAppointment = {
    id: "new-client-appointment",
    barberId: "mateusz",
    userId: "client-uid",
    clientName: "Nowy Klient",
    phone: "500600700",
    serviceId: "mens-haircut",
    serviceName: "Strzyżenie męskie",
    price: "30 zł",
    dateKey: "2099-08-20",
    startTime: "10:30",
    durationMinutes: 60,
    status: "confirmed",
  };
  const conflict = await request("POST", { action: "create_client", appointment: baseAppointment });
  assert.equal(conflict.status, 409);

  const success = await request("POST", {
    action: "create_client",
    appointment: { ...baseAppointment, id: "free-client-appointment", startTime: "12:00" },
  });
  assert.equal(success.status, 200, await success.text());
  assert.equal(database.appointments["free-client-appointment"].userId, "client-uid");
});

test("client add-ons are validated and their price, duration, and names are saved as a snapshot", async () => {
  const service = database.barbers.mateusz.services["mens-haircut"];
  service.addons = [
    { id: "beard-detail", name: "Kontur brody", price: "20 zł", durationMinutes: 10 },
    { id: "hair-color", name: "Koloryzacja", price: "25 zł", durationMinutes: 15 },
  ];
  service.allowMultipleAddons = false;
  const baseAppointment = {
    id: "addon-booking-single",
    barberId: "mateusz",
    userId: "client-uid",
    clientName: "Klient",
    phone: "500600700",
    serviceId: "mens-haircut",
    dateKey: "2099-08-20",
    startTime: "13:00",
    durationMinutes: 60,
    status: "confirmed",
    addonIds: ["beard-detail"],
  };
  const success = await request("POST", { action: "create_client", appointment: baseAppointment });
  assert.equal(success.status, 200, await success.text());
  const saved = database.appointments[baseAppointment.id];
  assert.equal(saved.serviceName, "Strzyżenie męskie + Kontur brody");
  assert.equal(saved.price, "50 zł");
  assert.equal(saved.priceAmount, 50);
  assert.equal(saved.durationMinutes, 70);
  assert.deepEqual(saved.addonIds, ["beard-detail"]);
  delete database.appointments[baseAppointment.id];

  const multipleRejected = await request("POST", {
    action: "create_client",
    appointment: { ...baseAppointment, id: "addon-booking-multiple-rejected", startTime: "14:30", addonIds: ["beard-detail", "hair-color"] },
  });
  assert.equal(multipleRejected.status, 409);
  assert.equal(database.appointments["addon-booking-multiple-rejected"], undefined);

  const unknownRejected = await request("POST", {
    action: "create_client",
    appointment: { ...baseAppointment, id: "addon-booking-unknown", startTime: "14:30", addonIds: ["made-up-addon"] },
  });
  assert.equal(unknownRejected.status, 409);
  assert.equal(database.appointments["addon-booking-unknown"], undefined);
  delete service.addons;
  delete service.allowMultipleAddons;
});

test("a service configured for multiple add-ons sums the selections", async () => {
  const service = database.barbers.mateusz.services["mens-haircut"];
  service.addons = [
    { id: "beard-detail", name: "Kontur brody", price: "20 zł", durationMinutes: 10 },
    { id: "hair-color", name: "Koloryzacja", price: "25 zł", durationMinutes: 15 },
  ];
  service.allowMultipleAddons = true;
  const response = await request("POST", {
    action: "create_client",
    appointment: {
      id: "addon-booking-multiple",
      barberId: "mateusz",
      userId: "client-uid",
      clientName: "Klient",
      phone: "500600700",
      serviceId: "mens-haircut",
      dateKey: "2099-08-20",
      startTime: "13:30",
      durationMinutes: 60,
      status: "confirmed",
      addonIds: ["beard-detail", "hair-color"],
    },
  });
  assert.equal(response.status, 200, await response.text());
  assert.equal(database.appointments["addon-booking-multiple"].price, "75 zł");
  assert.equal(database.appointments["addon-booking-multiple"].durationMinutes, 85);
  assert.equal(database.appointments["addon-booking-multiple"].serviceName, "Strzyżenie męskie + Kontur brody + Koloryzacja");
  delete database.appointments["addon-booking-multiple"];
  delete service.addons;
  delete service.allowMultipleAddons;
});

test("two simultaneous requests cannot reserve the same free slot", async () => {
  const create = (id) =>
    request("POST", {
      action: "create_client",
      appointment: {
        id,
        barberId: "mateusz",
        userId: "client-uid",
        clientName: "Klient",
        phone: "500600700",
        serviceId: "mens-haircut",
        serviceName: "Strzyżenie męskie",
        price: "30 zł",
        dateKey: "2099-08-20",
        startTime: "14:00",
        durationMinutes: 60,
        status: "confirmed",
      },
    });
  const responses = await Promise.all([create("race-one"), create("race-two")]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
});

test("client cannot cancel another user's appointment", async () => {
  const response = await request("POST", { action: "cancel_client", appointmentId: "other" });
  assert.notEqual(response.status, 200);
  assert.equal(database.appointments.other.status, "confirmed");
});

test("client can confirm an admin-rescheduled appointment", async () => {
  database.appointments.own.status = "rescheduled";
  database.appointments.own.rescheduledBy = "admin";
  database.appointments.own.version = 1;
  const response = await request("POST", { action: "confirm_client", appointmentId: "own" });
  assert.equal(response.status, 200, await response.text());
  assert.equal(database.appointments.own.status, "confirmed");
  assert.equal(database.appointments.own.confirmedBy, "client");
  assert.equal(typeof database.appointments.own.confirmedAt, "number");
});

test("client can vouch for a booked visit once, without changing its status", async () => {
  database.appointments.own.status = "confirmed";
  database.appointments.own.version = 1;
  delete database.appointments.own.attendanceConfirmedAt;
  const response = await request("POST", { action: "attend_client", appointmentId: "own" });
  assert.equal(response.status, 200, await response.text());
  assert.equal(database.appointments.own.status, "confirmed");
  assert.equal(typeof database.appointments.own.attendanceConfirmedAt, "number");
  assert.equal(database.appointments.own.version, 2);

  const again = await request("POST", { action: "attend_client", appointmentId: "own" });
  assert.equal(again.status, 409);
});

test("attendance cannot be confirmed for a visit awaiting a new-term decision or someone else's visit", async () => {
  database.appointments.own.status = "rescheduled";
  database.appointments.own.rescheduledBy = "admin";
  database.appointments.own.version = 1;
  delete database.appointments.own.attendanceConfirmedAt;
  const pendingMove = await request("POST", { action: "attend_client", appointmentId: "own" });
  assert.equal(pendingMove.status, 409);
  assert.equal(database.appointments.own.attendanceConfirmedAt, undefined);

  const foreign = await request("POST", { action: "attend_client", appointmentId: "other" });
  assert.notEqual(foreign.status, 200);
  assert.equal(database.appointments.other.attendanceConfirmedAt, undefined);
});

test("client cannot approve a reschedule they requested themselves", async () => {
  database.appointments.own.status = "rescheduled";
  database.appointments.own.rescheduledBy = "client";
  database.appointments.own.version = 1;
  const response = await request("POST", { action: "confirm_client", appointmentId: "own" });
  assert.equal(response.status, 409);
  assert.equal(database.appointments.own.status, "rescheduled");
});

test("active barber can confirm a rescheduled appointment in own calendar", async () => {
  database.appointments.own.status = "rescheduled";
  database.appointments.own.rescheduledBy = "client";
  database.appointments.own.version = 1;
  const response = await request(
    "POST",
    { action: "confirm_admin", appointmentId: "own" },
    "valid-barber-token",
  );
  assert.equal(response.status, 200, await response.text());
  assert.equal(database.appointments.own.status, "confirmed");
});

const invitedCard = (overrides = {}) => ({
  id: "invited",
  name: "Nowy",
  label: "Barber 3",
  accent: "blue",
  userId: "",
  email: "new.barber@example.com",
  active: false,
  access: { schedule: false, clients: false, analytics: false, work: false, services: false, profile: true },
  ...overrides,
});

test("a barber added by e-mail is linked at the first Google sign-in, but works only once the owner switches the card on", async () => {
  database.team.barbers.invited = invitedCard();
  try {
    const response = await request("GET", null, "invited-barber-token");
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    // Linked in the database as a barber, but switched off: no panel yet.
    assert.equal(body.context.role, "client");
    assert.equal(body.context.assignedRole, "barber");
    assert.equal(body.context.active, false);
    assert.equal(database.team.barbers.invited.userId, "invited-uid");
    assert.equal(database.team.barbers.invited.active, false);
    assert.equal(typeof database.team.barbers.invited.claimedAt, "number");
    assert.equal(database.team.barbers.invited.email, "new.barber@example.com");

    // Signing in again changes nothing, and somebody else with the same address cannot take the card over.
    const again = await (await request("GET", null, "invited-barber-token")).json();
    assert.equal(again.context.role, "client");
    assert.equal(again.context.active, false);

    // The owner switches the card on: now the same account is a barber with the access the owner gave.
    database.team.barbers.invited.active = true;
    const working = await (await request("GET", null, "invited-barber-token")).json();
    assert.equal(working.context.role, "barber");
    assert.equal(working.context.barberId, "invited");
    assert.equal(working.context.access.profile, true);
    assert.equal(working.context.access.schedule, false);
    const intruder = await (await request("GET", null, "second-invited-token")).json();
    assert.equal(intruder.context.role, "client");
    assert.equal(database.team.barbers.invited.userId, "invited-uid");
  } finally {
    delete database.team.barbers.invited;
  }
});

test("a waiting barber card is not claimed by an unverified address or another e-mail", async () => {
  database.team.barbers.invited = invitedCard();
  try {
    const unverified = await (await request("GET", null, "unverified-invited-token")).json();
    assert.equal(unverified.context.role, "client");
    const other = await (await request("GET", null, "valid-client-token")).json();
    assert.equal(other.context.role, "client");
    assert.equal(database.team.barbers.invited.userId, "");
    assert.equal(database.team.barbers.invited.active, false);
  } finally {
    delete database.team.barbers.invited;
  }
});

test("two waiting cards with the same e-mail are never claimed", async () => {
  database.team.barbers.invited = invitedCard();
  database.team.barbers.invited2 = invitedCard({ id: "invited2" });
  try {
    const body = await (await request("GET", null, "invited-barber-token")).json();
    assert.equal(body.context.role, "client");
    assert.equal(database.team.barbers.invited.userId, "");
    assert.equal(database.team.barbers.invited2.userId, "");
  } finally {
    delete database.team.barbers.invited;
    delete database.team.barbers.invited2;
  }
});

const teamMemberModule = await import("../netlify/functions/team-member.mjs");
const deleteBarber = (barberId, token = "valid-owner-token") =>
  teamMemberModule.default(
    new Request("https://bnb.example/api/team-member", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ barberId }),
    }),
  );
const addExtraBarber = () => {
  database.team.barbers.extra = { id: "extra", userId: "extra-uid", active: true, access: {} };
  database.barbers.extra = { profile: { displayName: "Extra", phone: "500" }, services: {}, workSettings: { availability: {} } };
  database.appointmentSync.barbers = { ...(database.appointmentSync.barbers ?? {}), extra: { revision: 1 } };
  database.shopfront = { gallery: { 0: { id: "g", barberId: "extra" }, 1: { id: "h", barberId: "mateusz" } } };
  database.clients = { c1: { barberIds: { extra: true, mateusz: true } } };
};
const removeExtraBarber = () => {
  delete database.team.barbers.extra;
  delete database.barbers.extra;
  delete database.shopfront;
  delete database.clients;
  delete database.waitlistEntries;
  delete database.appointments["extra-visit"];
};

test("the owner deletes a barber who has no visits, with their profile, client links and photo credits", async () => {
  addExtraBarber();
  try {
    const response = await deleteBarber("extra");
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    assert.equal(database.team.barbers.extra, undefined);
    assert.equal(database.barbers.extra, undefined);
    assert.equal(database.appointmentSync.barbers.extra, undefined);
    assert.equal(database.clients.c1.barberIds.extra, undefined);
    assert.equal(database.clients.c1.barberIds.mateusz, true);
    assert.equal(database.shopfront.gallery[0].barberId, undefined);
    assert.equal(database.shopfront.gallery[1].barberId, "mateusz");
    // The other barbers are untouched.
    assert.ok(database.team.barbers.mateusz && database.barbers.mateusz);
  } finally {
    removeExtraBarber();
  }
});

test("a barber with a visit or a waiting client is kept, and nobody but the owner can delete", async () => {
  addExtraBarber();
  try {
    database.appointments["extra-visit"] = {
      id: "extra-visit", barberId: "extra", userId: "client-uid", dateKey: "2099-08-21", startTime: "09:00",
      durationMinutes: 30, status: "completed", version: 1,
    };
    const blocked = await deleteBarber("extra");
    assert.equal(blocked.status, 409);
    assert.match((await blocked.json()).error, /Wyłącz jego konto/);
    assert.ok(database.team.barbers.extra);

    delete database.appointments["extra-visit"];
    database.waitlistEntries = { w1: { id: "w1", barberId: "extra", status: "waiting" } };
    assert.equal((await deleteBarber("extra")).status, 409);
    assert.ok(database.team.barbers.extra);
    delete database.waitlistEntries;

    // A client, a barber and an anonymous caller are refused whatever the barber's state.
    assert.equal((await deleteBarber("extra", "valid-client-token")).status, 403);
    assert.equal((await deleteBarber("extra", "valid-barber-token")).status, 403);
    assert.equal((await deleteBarber("extra", "nonsense-token")).status, 403);
    assert.ok(database.team.barbers.extra);
    assert.equal((await deleteBarber("../team")).status, 400);
    assert.equal((await deleteBarber("nobody")).status, 404);
  } finally {
    removeExtraBarber();
  }
});
