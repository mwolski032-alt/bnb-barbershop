import { appointmentTimestamp } from "./appointment-reminders.mjs";
import { appendAppointmentAudit } from "./appointment-audit.mjs";

const safeKey = (value) => String(value ?? "").replace(/[.#$\[\]/]/g, "-").slice(0, 120);

export const expireUnconfirmedAppointments = (database, now = Date.now()) => {
  database.appointments ??= {};
  database.appointmentOperations ??= {};
  database.notificationOutbox ??= {};
  database.appointmentAudit ??= {};
  const expiredIds = [];
  const notificationOperationIds = [];

  for (const [id, raw] of Object.entries(database.appointments)) {
    const appointment = { ...raw, id: raw?.id || id };
    const isAwaitingDecision = appointment.status === "awaiting_barber" || appointment.bookingApprovalFlow === true;
    if (!isAwaitingDecision || ["cancelled", "completed", "no_show", "confirmed"].includes(appointment.status)) continue;
    const startsAt = appointmentTimestamp(appointment.dateKey, appointment.startTime);
    const endsAt = startsAt + Number(appointment.durationMinutes) * 60_000;
    if (!Number.isFinite(endsAt) || endsAt > now) continue;

    const operationId = `expire-pending-${safeKey(appointment.id)}-${safeKey(appointment.dateKey)}-${safeKey(String(appointment.startTime).replace(":", "-"))}`;
    if (database.appointmentOperations[operationId]) continue;
    const before = { appointments: structuredClone(database.appointments) };
    const next = {
      ...appointment,
      status: "cancelled",
      cancelledBy: "system",
      cancelledAt: now,
      confirmationExpiredAt: now,
      version: Math.max(0, Number(appointment.version) || 0) + 1,
      updatedAt: now,
      lastOperationId: operationId,
    };
    database.appointments[id] = next;
    database.appointmentOperations[operationId] = {
      operationId,
      action: "expire_pending_booking",
      actorUid: "system",
      appointmentId: appointment.id,
      appointment: next,
      createdAt: now,
    };
    database.notificationOutbox[operationId] = {
      operationId,
      appointmentId: appointment.id,
      event: "booking_expired",
      barberId: appointment.barberId,
      userId: appointment.userId,
      status: "pending",
      attempts: 0,
      maxAttempts: 6,
      nextAttemptAt: now,
      deduplicationKey: operationId,
      createdAt: now,
      updatedAt: now,
    };
    appendAppointmentAudit(database, before, { operationId }, "system", now);
    expiredIds.push(appointment.id);
    notificationOperationIds.push(operationId);
  }

  return {
    changed: expiredIds.length > 0,
    expiredCount: expiredIds.length,
    expiredAppointmentIds: expiredIds,
    notificationOperationIds,
  };
};
