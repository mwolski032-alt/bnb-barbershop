import {
  getAccessToken,
  jsonResponse,
} from "./_firebase-admin.mjs";
import { mutateScopedDatabase } from "./_scoped-database.mjs";
import { processDueNotificationJobs } from "./_notification-service.mjs";
import {
  advanceExpiredWaitlistOffers,
  notifyNewWaitlistDays,
} from "../../shared/waitlist.mjs";
import { enqueueAppointmentReminders, enqueueBarberConfirmationReminders } from "../../shared/appointment-reminders.mjs";
import { expireUnconfirmedAppointments } from "../../shared/pending-appointments.mjs";

const advanceWaitlist = async (accessToken, now) => {
  return mutateScopedDatabase(
    accessToken,
    (database) => {
    const expiredBookings = expireUnconfirmedAppointments(database, now);
    const expired = advanceExpiredWaitlistOffers(database, now);
    // Expired offers pass the held slot on (a cancellation). New availability only notifies: it holds nothing.
    const available = notifyNewWaitlistDays(database, {
      now,
      excludedEntryIds: expired.expiredEntryIds,
    });
    const reminders = enqueueAppointmentReminders(database, now);
    const barberConfirmationReminders = enqueueBarberConfirmationReminders(database, now);
    const changed = expiredBookings.changed || expired.changed || available.changed || reminders.changed || barberConfirmationReminders.changed;
    const result = {
      changed,
      operationId: expiredBookings.notificationOperationIds.at(-1),
      expiredBookingCount: expiredBookings.expiredCount,
      expiredCount: expired.expiredCount,
      notifiedCount: available.notifiedCount,
      reminderCount: reminders.queuedCount + barberConfirmationReminders.queuedCount,
      notificationOperationIds: [
        ...expiredBookings.notificationOperationIds,
        ...expired.notificationOperationIds,
        ...available.notificationOperationIds,
        ...reminders.notificationOperationIds,
        ...barberConfirmationReminders.notificationOperationIds,
      ],
    };
    if (!changed) return { ...result, database, idempotent: true };
    return { ...result, database };
    },
    {
      lockScope: "appointments",
      sections: [
        "appointments",
        "waitlistEntries",
        "appointmentOperations",
        "notificationOutbox",
        "team",
        "barbers",
      ],
    },
  );
};

const handler = async () => {
  try {
    const accessToken = await getAccessToken();
    const now = Date.now();
    const waitlist = await advanceWaitlist(accessToken, now);
    const result = await processDueNotificationJobs({
      accessToken,
      now,
      siteUrl: process.env.URL || process.env.DEPLOY_PRIME_URL,
      limit: 20,
    });
    return jsonResponse({ ...result, waitlist }, result.ok ? 200 : 207);
  } catch (error) {
    return jsonResponse(
      { ok: false, error: error instanceof Error ? error.message : "Notification worker failed." },
      500,
    );
  }
};

export const config = {
  schedule: "* * * * *",
};

export default handler;
