"use client";

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { getAuth, getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut } from "firebase/auth";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { onValue, ref, serverTimestamp, set, update } from "firebase/database";
import {
  Bell,
  BellRing,
  Calendar,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Mail,
  Megaphone,
  MessageSquare,
  Phone,
  RefreshCw,
  ChevronRight,
  Scissors,
  Users,
  X,
} from "lucide-react";
import {
  dateFromKey,
  getAppointmentDateTime,
  getAppointmentEndDateTime,
  normalizeAppointmentStatus,
  isPotentialNoShow,
  isClosedAppointmentStatus,
  getAppointmentPriceValue,
  getServicePriceValue,
  getAdminClientId,
  getPhoneDigits,
  timeToMinutes,
  getAppointmentSortValue,
  canSettleAppointment,
  minutesToTime,
  dayKey,
} from "./lib/booking-selectors";
import {
  type Step,
  type BarberAdminSection,
  type AdminSection,
  type AdminWorkspaceTab,
  type WorkWorkspaceTab,
  type Service,
  type Appointment,
  type FormState,
  type ServiceDraft,
  type AdminEditDraft,
  type BookingSummary,
  type AdminAppointment,
  type AvailabilityWindow,
  type AuthUser,
  type SessionContext,
  type SmsTemplate,
  type ClientFilter,
  type ClientWorkspaceTab,
  type AnalyticsPeriod,
  type AdminClientProfile,
  type ClientRecord,
  type ClientDraft,
  type ManualBookingDraft,
  type ClientDialogState,
  type SmsComposerState,
  type WorkFeedback,
  type ActionFeedback,
  type ClientSaveMode,
  type WaitlistEntry,
  type WaitlistDraft,
  type PendingWaitlistSelection,
  type PendingAdminWaitlistSelection,
  type BarberProfile,
  type TeamMemberDraft,
  type BarberDetails,
  type InstallPlatform,
} from "./lib/booking-types";
import { firebaseApp, realtimeDb } from "./lib/firebase";
import BookingHero from "./components/booking-hero";
import SalonHome from "./components/salon-home";
import BookingWizard from "./components/booking-wizard";
import { instagramUrl } from "../shared/shopfront.mjs";
import { buildInvitedMember, isInviteEmail, makeBarberId } from "../shared/team-invite.mjs";
import { orderTeamEntries } from "../shared/team-order.mjs";
import { withViewTransition } from "./lib/view-transition";
import { confirmAction } from "./lib/confirm-action";
import ProfileAvatar from "./components/profile-avatar";
import ClientMergePanel from "./components/client-merge-panel";
import ClientScreen from "./components/screens/client-screen";
import { LoginScreen, SessionCheckScreen } from "./components/screens/auth-screen";
import SuccessScreen from "./components/screens/success-screen";
import ModalPresence from "./components/modal-presence";
import ReviewPrompt from "./components/review-prompt";
import { fetchReviewedBarberIds } from "./lib/reviews";
import DayPicker from "./components/day-picker";
import { useEndOfDayPrompt } from "./hooks/use-end-of-day-prompt";
import { usePushLinkActions, useReminderAnswer } from "./hooks/use-push-link-actions";
import { useKnownPhone } from "./hooks/use-known-phone";
import { saveClientProfile } from "./lib/client-profile";
import { useClientAccount } from "./hooks/use-client-account";
import { useNotificationNudge } from "./hooks/use-notification-nudge";
import { usePushDevice } from "./hooks/use-push-device";
import NotificationNudge from "./components/notification-nudge";
import PhotoCropDialog from "./components/photo-crop-dialog";
import { useBackNavigation } from "./hooks/use-back-navigation";
import { listenToBarberProfile } from "./lib/barber-profile-listener";
import { useAutoGrow } from "./hooks/use-auto-grow";
import OfflineBanner from "./components/offline-banner";
import ConfirmButton from "./components/confirm-button";
import { deleteTeamMember } from "./lib/team-member-api";
import { useOfflineQueue, useOnlineStatus } from "./hooks/use-offline-queue";
import {
  clearOfflineAppointments,
  readOfflineAppointments,
  readOfflineQueue,
  saveOfflineAppointments,
} from "./lib/offline-store";
import { applyQueuedActions, isQueueableAction } from "../shared/offline-queue.mjs";
import { AppointmentApiError, createAppointmentOperationId, mutateAppointment, type AppointmentApiResult, type AppointmentMutationAction } from "./lib/appointments";
import { listenForForegroundPushNotifications } from "./lib/notifications";
import { isServiceCatalogReady, resolveActiveBarberId } from "../shared/appointment-sync.mjs";
import { useAppointmentSynchronization } from "./hooks/use-appointment-synchronization";
import { useClientDirectory } from "./hooks/use-client-directory";
import { useBarberCatalog } from "./hooks/use-barber-catalog";
import { useAdminCalendar } from "./hooks/use-admin-calendar";
import { getGoogleSignInErrorMessage, shouldFallbackToRedirect, shouldUseRedirectSignIn } from "../shared/auth-flow.mjs";
import {
  appointmentActionFeedback,
  barberAdminSections,
  standaloneAdminSections,
  fullBarberAccess,
  noBarberAccess,
  emptyBarberDetails,
  waitlistTimeChoices,
  waitlistTimePreferenceLabels,
  unavailableService,
  appointmentStatusLabels,
  adminSectionLabels,
  teamAccessLabels,
  adminNavigationLabels,
  adminNavigationIcons,
  smsTemplateLabels,
  workTimeOptions,
} from "./lib/booking-labels";
import {
  monthFormatter,
  selectedDayFormatter,
  dayFormatter,
  clientMonthFormatter,
  adminClientDateFormatter,
  getAppointmentDistanceLabel,
  normalizeAppointmentColor,
  getNextAppointmentColor,
  addMinutesToTime,
  formatDuration,
  shiftDateKey,
  formatAppointmentPrice,
  getAppointmentEditablePriceValue,
  getAppointmentPriceInputValue,
  getAppointmentDisplayPrice,
  parseAppointmentPriceInput,
  isValidAppointmentPriceInput,
  formatPhoneNumber,
  splitClientName,
  isValidEmail,
  isFirebaseKeySafe,
  createEntityId,
  getTimestamp,
  createServiceId,
  formatServicePrice,
  availabilityLabel,
} from "./lib/booking-format";
import { appointmentToBookingSummary } from "./lib/calendar-export";
import CalendarButton from "./components/calendar-button";
import { smsTemplates, buildClientSmsMessage, buildSmsHref } from "./lib/client-sms";
import { rangesOverlap, getAvailableTimes, buildCalendarDays } from "./lib/availability-helpers";
import { servicesToRecord, normalizeBarberDetails, normalizeTeamMember } from "./lib/team-normalizers";
import {
  viewMemoryVersion,
  isDateKeyValue,
  isMonthKeyValue,
  isOneOf,
  readViewMemory,
  writeViewMemory,
  clearViewMemory,
  type OwnerPanelTab,
} from "./lib/view-memory";
import { clearPendingGoogleRedirect, shouldResolveGoogleRedirect, signInWithGoogleRedirect } from "./lib/google-redirect";
import InstallGuideDialog from "./components/install-guide-dialog";
import { detectInstallPlatform, isRunningAsInstalledApp, type DeferredInstallPromptEvent } from "./lib/pwa-install";

type BnbWidgetVisit = {
  date: string;
  time: string;
  client: string;
  service: string;
  barber: string;
};

const BnbAndroidWidget = registerPlugin<{
  updateUpcomingVisits(options: { visits: BnbWidgetVisit[] }): Promise<void>;
}>("BnbAndroidWidget");

const AdminCalendarScreen = lazy(() => import("./components/screens/admin-calendar-screen"));

const AdminClientsScreen = lazy(() => import("./components/screens/admin-clients-screen"));
const ClientBroadcast = lazy(() => import("./components/client-broadcast"));

const AdminAnalyticsScreen = lazy(() => import("./components/screens/admin-analytics-screen"));

const AdminSettingsScreen = lazy(() => import("./components/screens/admin-settings-screen"));

type AvailabilityDraft = { dates: string[]; startTime: string; endTime: string };
const defaultAvailabilityTimes = { startTime: "09:00", endTime: "17:00" };


const SalonManager = lazy(() => import("./components/salon-manager"));
const BarberGallery = lazy(() => import("./components/barber-gallery"));

const ErrorMonitoringPanel = lazy(() => import("./components/error-monitoring-panel"));
const AppointmentHistoryPanel = lazy(() => import("./components/appointment-history-panel"));

/** How many visited sections the Back button remembers inside the admin area. */
const ADMIN_BACK_LIMIT = 20;

function PwaUpdateNotice({
  visible,
  refreshing,
  onRefresh,
  onDismiss,
}: {
  visible: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onDismiss: () => void;
}) {
  if (!visible) return null;

  return (
    <aside className="pwa-update-notice" role="status" aria-live="polite" aria-label="Aktualizacja aplikacji">
      <span className="pwa-update-notice-icon" aria-hidden="true">
        <RefreshCw />
      </span>
      <div className="pwa-update-notice-copy">
        <strong>Pojawiła się aktualizacja</strong>
        <span>Odśwież, aby korzystać z najnowszej wersji.</span>
      </div>
      <div className="pwa-update-notice-actions">
        <button type="button" className="pwa-update-later" onClick={onDismiss} disabled={refreshing}>
          Później
        </button>
        <button
          type="button"
          className="pwa-update-refresh"
          onClick={onRefresh}
          disabled={refreshing}
          aria-busy={refreshing}
        >
          {refreshing ? "Odświeżam…" : "Odśwież"}
        </button>
      </div>
    </aside>
  );
}

/** Stands in for a team member while the "add a barber" form is open. */
const NEW_TEAM_MEMBER_ID = "__new__";
const newTeamMemberPlaceholder: BarberProfile = {
  id: NEW_TEAM_MEMBER_ID,
  name: "Nowy barber",
  label: "",
  accent: "blue",
  userId: "",
  email: "",
  active: false,
  access: { schedule: false, clients: false, analytics: false, work: false, services: false, profile: true, gallery: false },
};

export function BookingHome() {
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const today = currentDate;
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [sessionContext, setSessionContext] = useState<SessionContext | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [installGuidePlatform, setInstallGuidePlatform] = useState<InstallPlatform | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<DeferredInstallPromptEvent | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState(false);
  const [isInstallPrompting, setIsInstallPrompting] = useState(false);
  const closeInstallGuide = useCallback(() => {
    setInstallGuideOpen(false);
    setInstallGuidePlatform(null);
  }, []);
  const [isPwaUpdateReady, setIsPwaUpdateReady] = useState(false);
  const [isPwaUpdateRefreshing, setIsPwaUpdateRefreshing] = useState(false);
  const pwaRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const pwaUpdateReloadingRef = useRef(false);
  const [bookingError, setBookingError] = useState("");
  const [actionFeedback, setActionFeedback] = useState<ActionFeedback | null>(null);
  const [pendingActionKeys, setPendingActionKeys] = useState<Set<string>>(() => new Set());
  const [dataError, setDataError] = useState("");
  const [isRetryingData, setIsRetryingData] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [step, setStep] = useState<Step>("booking");
  const [salonOpen, setSalonOpen] = useState(true);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [bookingWizardStep, setBookingWizardStep] = useState(0);
  const [viewMemoryReadyUser, setViewMemoryReadyUser] = useState("");
  // Barber chosen on the salon page ("Umów wizytę" in his profile). Survives the login step.
  const [bookingBarberIntent, setBookingBarberIntent] = useState<string | null>(null);
  // Only the navigation intent survives a Google redirect; no personal data is stored.
  useEffect(() => {
    try {
      const savedBarber = sessionStorage.getItem("bnb-booking-barber");
      if (savedBarber) {
        setBookingBarberIntent(savedBarber);
        sessionStorage.removeItem("bnb-booking-barber");
      }
      if (sessionStorage.getItem("bnb-booking-intent") === "open") {
        setWizardOpen(true);
        setSalonOpen(false);
        sessionStorage.removeItem("bnb-booking-intent");
      }
    } catch { /* Storage may be unavailable in private browsing. */ }
  }, []);
  const [adminSection, setAdminSection] = useState<AdminSection>("schedule");
  // Sections visited before the current one, oldest first. The phone's Back button walks this trail.
  const [adminBackStack, setAdminBackStack] = useState<AdminSection[]>([]);
  const adminBackStackRef = useRef<AdminSection[]>([]);
  const [adminWorkspaceTab, setAdminWorkspaceTab] =
    useState<AdminWorkspaceTab>("upcoming");
  const [ownerPanelTab, setOwnerPanelTab] = useState<OwnerPanelTab>("photos");
  const [workWorkspaceTab, setWorkWorkspaceTab] = useState<WorkWorkspaceTab>("days");
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedKey, setSelectedKey] = useState(() => dayKey(today));
  const [adminSelectedKey, setAdminSelectedKey] = useState(() => dayKey(today));
  const [selectedBarberId, setSelectedBarberId] = useState<string | null>(null);
  const [teamMembers, setTeamMembers] = useState<BarberProfile[]>([]);
  const [teamDialogMemberId, setTeamDialogMemberId] = useState<string | null>(null);
  const [teamMemberDraft, setTeamMemberDraft] = useState<TeamMemberDraft>({
    name: "",
    email: "",
  });
  const [teamFeedback, setTeamFeedback] = useState<WorkFeedback | null>(null);
  const [isTeamSaving, setIsTeamSaving] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [loadedAppointmentScope, setLoadedAppointmentScope] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [allAdminAppointments, setAllAdminAppointments] = useState<AdminAppointment[]>([]);
  const [ownClientAppointments, setOwnClientAppointments] = useState<AdminAppointment[]>([]);
  const [clientRecords, setClientRecords] = useState<ClientRecord[]>([]);
  const [clientWaitlistEntries, setClientWaitlistEntries] = useState<WaitlistEntry[]>([]);
  const [allAdminWaitlistEntries, setAllAdminWaitlistEntries] = useState<WaitlistEntry[]>([]);
  const [waitlistDialogOpen, setWaitlistDialogOpen] = useState(false);
  const [waitlistDraft, setWaitlistDraft] = useState<WaitlistDraft>(() => ({
    dates: [],
    timePreference: "any",
    clientName: "",
    phone: "",
  }));
  const [waitlistFeedback, setWaitlistFeedback] = useState<WorkFeedback | null>(null);
  const [isWaitlistSaving, setIsWaitlistSaving] = useState(false);
  const [pendingWaitlistSelection, setPendingWaitlistSelection] =
    useState<PendingWaitlistSelection | null>(null);
  const [pendingAdminWaitlistSelection, setPendingAdminWaitlistSelection] =
    useState<PendingAdminWaitlistSelection | null>(null);
  const [form, setForm] = useState<FormState>({ fullName: "", phone: "" });
  const [serviceDraft, setServiceDraft] = useState<ServiceDraft>({
    name: "",
    price: "",
    durationMinutes: "60",
    addons: [],
    allowMultipleAddons: false,
  });
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [bookingSummary, setBookingSummary] = useState<BookingSummary | null>(null);
  const [clientAppointmentId, setClientAppointmentId] = useState<string | null>(null);
  const [clientAppointmentsListOpen, setClientAppointmentsListOpen] = useState(false);
  const [showAllPastClientVisits, setShowAllPastClientVisits] = useState(false);
  const [pendingClientCancellationId, setPendingClientCancellationId] = useState<string | null>(
    null,
  );
  const [adminEditAppointmentId, setAdminEditAppointmentId] = useState<string | null>(null);
  const [reschedulingAppointmentId, setReschedulingAppointmentId] = useState<string | null>(null);
  const [repeatBookingIntent, setRepeatBookingIntent] = useState<{
    barberId: string;
    serviceId: string;
    serviceName: string;
    durationMinutes: number;
  } | null>(null);
  const [successReady, setSuccessReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingNotificationAppointmentId, setPendingNotificationAppointmentId] = useState("");
  // The visits on screen come from this device's memory because the server could not be reached.
  const [showingSavedAppointments, setShowingSavedAppointments] = useState(false);
  const [notificationConfirmationAppointmentId, setNotificationConfirmationAppointmentId] =
    useState("");
  const closeClientAppointmentDetails = () => {
    setClientAppointmentId(null);
    setNotificationConfirmationAppointmentId("");
  };
  const [clientSearch, setClientSearch] = useState("");
  const [calendarClientSearch, setCalendarClientSearch] = useState("");
  const [calendarClientPickerOpen, setCalendarClientPickerOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [clientFilter, setClientFilter] = useState<ClientFilter>("all");
  const [clientWorkspaceTab, setClientWorkspaceTab] = useState<ClientWorkspaceTab>("appointments");
  const [pendingClientRemovalId, setPendingClientRemovalId] = useState<string | null>(null);
  const [clientDialog, setClientDialog] = useState<ClientDialogState | null>(null);
  const [clientSaveMode, setClientSaveMode] = useState<ClientSaveMode>("record");
  const [clientDraft, setClientDraft] = useState<ClientDraft>({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
  });
  const [manualBookingDraft, setManualBookingDraft] = useState<ManualBookingDraft>({
    serviceId: "",
    dateKey: dayKey(today),
    startTime: "18:00",
  });
  const [clientFeedback, setClientFeedback] = useState<WorkFeedback | null>(null);
  const [isClientSaving, setIsClientSaving] = useState(false);
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>("month");
  const [selectedAdminClientId, setSelectedAdminClientId] = useState<string | null>(null);
  const [settlingAppointmentId, setSettlingAppointmentId] = useState<string | null>(null);
  const [smsComposer, setSmsComposer] = useState<SmsComposerState | null>(null);
  const smsMessageRef = useAutoGrow(smsComposer?.message ?? "");
  const [editingAvailabilityKey, setEditingAvailabilityKey] = useState<string | null>(null);
  const [pendingAvailabilityRemovalKey, setPendingAvailabilityRemovalKey] = useState<string | null>(
    null,
  );
  const [isWorkSaving, setIsWorkSaving] = useState(false);
  const [workFeedback, setWorkFeedback] = useState<WorkFeedback | null>(null);
  const [barberProfiles, setBarberProfiles] = useState<Record<string, BarberDetails>>({});
  const [profileDraft, setProfileDraft] = useState<BarberDetails>(emptyBarberDetails);
  const [profileFeedback, setProfileFeedback] = useState<WorkFeedback | null>(null);
  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const bookingServiceRef = useRef<HTMLDivElement | null>(null);
  const bookingBarberRef = useRef<HTMLDivElement | null>(null);
  const bookingCalendarRef = useRef<HTMLDivElement | null>(null);
  const bookingTimeRef = useRef<HTMLDivElement | null>(null);
  const salonScrollPositionRef = useRef(0);
  const viewScrollPositionsRef = useRef<Record<string, number>>({ salon: 0 });
  const pendingAppointmentOperationsRef = useRef(
    new Map<string, Promise<AppointmentApiResult<AdminAppointment>>>(),
  );
  const retryOperationIdsRef = useRef(new Map<string, string>());
  const calendarGestureRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const calendarSwipeConsumedRef = useRef(false);
  const sheetGestureRef = useRef<{ pointerId: number; y: number } | null>(null);
  const [availabilityDraft, setAvailabilityDraft] = useState<AvailabilityDraft>(() => ({
    dates: [],
    startTime: defaultAvailabilityTimes.startTime,
    endTime: defaultAvailabilityTimes.endTime,
  }));
  const [adminEditDraft, setAdminEditDraft] = useState<AdminEditDraft>({
    dateKey: dayKey(today),
    startTime: "10:00",
    price: "",
  });
  const [expandedAvailabilityMonth, setExpandedAvailabilityMonth] = useState<string | null>(null);

  const activeUser = currentUser;
  const isOwner = sessionContext?.role === "owner" && sessionContext.active;
  const signedInBarberId =
    sessionContext?.role === "barber" && sessionContext.active
      ? sessionContext.barberId
      : null;
  const isBarber = Boolean(signedInBarberId);
  const isAdmin = isOwner || isBarber;
  const { pushDeviceStatus, isPushDeviceUpdating, pushDeviceFeedback, pushDeviceEnabled, pushDeviceLabel, registerCurrentPushDevice, handlePushDeviceToggle } =
    usePushDevice({ activeUser, isOwner, isAdmin, setActionFeedback });
  const notificationNudge = useNotificationNudge({ ready: Boolean(activeUser) && !isOwner && sessionReady, status: pushDeviceStatus });
  const signedInBarberAccess = sessionContext?.access ?? fullBarberAccess;
  const canAccessAdminSchedule =
    Boolean(isOwner) || Boolean(isBarber && signedInBarberAccess.schedule);
  const canAccessAdminClients =
    Boolean(isOwner) || Boolean(isBarber && signedInBarberAccess.clients);
  const canAccessAdminWorkspace = canAccessAdminSchedule || canAccessAdminClients;
  const canAccessAdminWork =
    Boolean(isOwner) || Boolean(isBarber && signedInBarberAccess.work);
  const canAccessAdminServices =
    Boolean(isOwner) || Boolean(isBarber && signedInBarberAccess.services);
  const canAccessAdminWorkWorkspace = canAccessAdminWork || canAccessAdminServices;
  const canAccessAdminSection = (section: AdminSection) => {
    if (isOwner) return true;
    if (!isBarber || section === "team") return false;
    if (section === "work") return canAccessAdminWorkWorkspace;
    return signedInBarberAccess[section];
  };
  const visibleAdminSections: AdminSection[] = [
    ...(canAccessAdminWorkspace ? (["schedule"] as AdminSection[]) : []),
    // The owner manages every photo in their own panel, so "Galeria" is a barber-only tab.
    ...standaloneAdminSections.filter((section) => canAccessAdminSection(section) && !(isOwner && section === "gallery")),
    ...(isOwner ? (["team"] as AdminSection[]) : []),
  ];
  const activeAdminNavIndex = Math.max(0, visibleAdminSections.indexOf(adminSection));
  const activeBarberId = resolveActiveBarberId({
    step,
    signedInBarberId,
    selectedBarberId,
    activeBarberIds: teamMembers.filter((barber) => barber.active).map((barber) => barber.id),
  });
  const visibleBarberId = isOwner
    ? selectedBarberId
    : step === "admin"
      ? signedInBarberId
      : selectedBarberId;
  const selectedBarber =
    teamMembers.find((barber) => barber.id === visibleBarberId) ?? null;
  const signedInBarber =
    teamMembers.find((barber) => barber.id === signedInBarberId) ?? null;
  // The owner may switch a barber's "Napisz do klientów" off in the team screen; the owner always may write.
  const canWriteToClients = isOwner || (isBarber && signedInBarber?.broadcastBlocked !== true);
  const signedInBarberProfile = signedInBarberId
    ? barberProfiles[signedInBarberId] ?? emptyBarberDetails
    : emptyBarberDetails;
  const signedInBarberName =
    signedInBarberProfile.displayName || signedInBarber?.name || "Barber";
  const activeBarberProfile = barberProfiles[activeBarberId] ?? emptyBarberDetails;
  const activeBarberName = activeBarberProfile.displayName || selectedBarber?.name || "Barber";
  const clientBarberOptions = useMemo(
    () =>
      teamMembers.filter((barber) => barber.active).map((barber) => {
        const profile = barberProfiles[barber.id] ?? emptyBarberDetails;
        return {
          ...barber,
          name: profile.displayName || barber.name,
          photoUrl: profile.photoUrl,
          bio: profile.bio,
          instagram: profile.instagram,
        };
      }),
    [barberProfiles, teamMembers],
  );
  const activeClientBarber =
    clientBarberOptions.find((barber) => barber.id === activeBarberId) ??
    selectedBarber ??
    teamMembers[0];
  const { barberServices, setBarberServices, loadedServicesBarberId, areBarberServicesLoading, barberServicesError,
    barberWorkSettings, setBarberWorkSettings, loadedWorkBarberId, workSettingsError, retryCatalog } = useBarberCatalog(activeUser?.uid ?? "", activeBarberId);
  const calendarDataReady = loadedAppointmentScope === `${activeUser?.uid ?? ""}:${activeBarberId}` && loadedWorkBarberId === activeBarberId;
  const serviceCatalogReady = isServiceCatalogReady({
    activeBarberId,
    loadedBarberId: loadedServicesBarberId,
    isLoading: areBarberServicesLoading,
    error: barberServicesError,
  });
  const services = useMemo(
    () => (serviceCatalogReady ? barberServices : []),
    [barberServices, serviceCatalogReady],
  );
  const workSettings = barberWorkSettings;
  const barberAllAppointments = useMemo(
    () =>
      allAdminAppointments.filter(
        (appointment) =>
          !isAdmin || appointment.barberId === activeBarberId,
      ),
    [activeBarberId, allAdminAppointments, isAdmin],
  );
  const adminAppointments = useMemo(
    () =>
      barberAllAppointments.filter(
        (appointment) => normalizeAppointmentStatus(appointment.status) !== "cancelled",
      ),
    [barberAllAppointments],
  );
  const ownerBarberSummaries = useMemo(
    () =>
      teamMembers.map((barber) => {
        const profile = barberProfiles[barber.id] ?? emptyBarberDetails;
        const barberAppointments = allAdminAppointments.filter(
          (appointment) =>
            appointment.barberId === barber.id &&
            normalizeAppointmentStatus(appointment.status) !== "cancelled",
        );
        const upcomingAppointments = barberAppointments
          .filter(
            (appointment) =>
              !isClosedAppointmentStatus(appointment.status) &&
              getAppointmentEndDateTime(appointment).getTime() > currentDate.getTime(),
          )
          .sort((first, second) =>
            getAppointmentSortValue(first).localeCompare(getAppointmentSortValue(second)),
          );

        return {
          ...barber,
          name: profile.displayName || barber.name,
          photoUrl: profile.photoUrl,
          appointments: barberAppointments.length,
          today: barberAppointments.filter((appointment) => appointment.dateKey === dayKey(today))
            .length,
          clients: new Set(barberAppointments.map(getAdminClientId)).size,
          nextAppointment: upcomingAppointments[0] ?? null,
        };
      }),
    [allAdminAppointments, barberProfiles, currentDate, teamMembers, today],
  );
  const reschedulingAppointment =
    ownClientAppointments.find((appointment) => appointment.id === reschedulingAppointmentId) ?? null;
  const activeBarberAppointments = useMemo(
    () => appointments.filter((appointment) => appointment.barberId === activeBarberId),
    [activeBarberId, appointments],
  );
  const schedulingAppointments = reschedulingAppointment
    ? activeBarberAppointments.filter(
        (appointment) => appointment.id !== reschedulingAppointment.id,
      )
    : activeBarberAppointments;
  const selectedService = useMemo(
    () =>
      services.find((item) => item.id === selectedServiceId) ??
      services[0] ??
      { ...unavailableService, barberId: activeBarberId },
    [activeBarberId, selectedServiceId, services],
  );
  const selectedAddons = useMemo(
    () => (selectedService.addons ?? []).filter((addon) => selectedAddonIds.includes(addon.id)),
    [selectedAddonIds, selectedService],
  );
  const selectedBookingService = useMemo(() => {
    if (reschedulingAppointment && reschedulingAppointment.serviceId === selectedService.id) {
      return {
        ...selectedService,
        name: reschedulingAppointment.serviceName,
        price: reschedulingAppointment.price,
        durationMinutes: reschedulingAppointment.durationMinutes,
        addons: [],
      };
    }
    const addonPrice = selectedAddons.reduce((sum, addon) => sum + (getServicePriceValue(addon.price) || 0), 0);
    return {
      ...selectedService,
      name: [selectedService.name, ...selectedAddons.map((addon) => addon.name)].join(" + "),
      price: formatServicePrice(String((getServicePriceValue(selectedService.price) || 0) + addonPrice)),
      durationMinutes: selectedService.durationMinutes + selectedAddons.reduce((sum, addon) => sum + addon.durationMinutes, 0),
    };
  }, [reschedulingAppointment, selectedAddons, selectedService]);
  const activeClientWaitlistEntry =
    clientWaitlistEntries.find(
      (entry) =>
        entry.barberId === activeBarberId && entry.serviceId === selectedService.id,
    ) ?? null;
  const adminWaitlistEntries = useMemo(
    () =>
      allAdminWaitlistEntries
        .filter((entry) => entry.barberId === activeBarberId)
        .sort(
          (first, second) =>
            (first.status === "offered" ? -1 : 1) -
              (second.status === "offered" ? -1 : 1) ||
            first.dateFrom.localeCompare(second.dateFrom) ||
            first.createdAt - second.createdAt,
        ),
    [activeBarberId, allAdminWaitlistEntries],
  );
  const days = useMemo(
    () => buildCalendarDays(visibleMonth, selectedBookingService, schedulingAppointments, workSettings, today),
    [schedulingAppointments, selectedBookingService, visibleMonth, workSettings, today],
  );
  const selectedDay =
    days.find((day) => dayKey(day.date) === selectedKey) ??
    days.find((day) => day.monthOffset === 0) ??
    days[0];
  const selectedDayKey = dayKey(selectedDay.date);
  const { adminClientAppointments, adminDayAppointments, upcomingAdminAppointments, nearestAdminAppointments, adminDayAvailability, adminScheduleDays } =
    useAdminCalendar({ adminAppointments, barberAllAppointments, adminSelectedKey, workSettings, currentDate, today });
  const { adminClientProfiles, directoryAdminClientProfiles, filteredAdminClients, calendarBookingClients } =
    useClientDirectory({ activeBarberId, adminClientAppointments, clientRecords, currentDate, clientWorkspaceTab: "directory", clientSearch, clientFilter, calendarClientSearch });
  const availableTimes = useMemo(
    () => !calendarDataReady ? [] :
      getAvailableTimes(
        selectedDayKey,
        selectedBookingService.durationMinutes,
        schedulingAppointments,
        workSettings,
        currentDate,
      ),
    [calendarDataReady, currentDate, schedulingAppointments, selectedDayKey, selectedBookingService, workSettings],
  );
  const nearestFreeSlot = useMemo(() => {
    if (!calendarDataReady) return null;
    const searchDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    for (let offset = 0; offset < 180; offset += 1) {
      const date = new Date(searchDate);
      date.setDate(searchDate.getDate() + offset);
      const dateKeyValue = dayKey(date);
      const times = getAvailableTimes(
        dateKeyValue,
        selectedBookingService.durationMinutes,
        schedulingAppointments,
        workSettings,
        currentDate,
      );

      if (times.length > 0) {
        return {
          date,
          dateKey: dateKeyValue,
          time: times[0],
        };
      }
    }

    return null;
  }, [calendarDataReady, currentDate, schedulingAppointments, selectedBookingService, today, workSettings]);
  const clientAppointments = useMemo(
    () =>
      activeUser
        ? ownClientAppointments
            .filter(
              (appointment) =>
                appointment.userId === activeUser.uid &&
                !isClosedAppointmentStatus(appointment.status) &&
                getAppointmentEndDateTime(appointment).getTime() > currentDate.getTime(),
            )
            .sort((first, second) => {
              if (first.dateKey !== second.dateKey) return first.dateKey.localeCompare(second.dateKey);
              return timeToMinutes(first.startTime) - timeToMinutes(second.startTime);
            })
        : [],
    [activeUser, currentDate, ownClientAppointments],
  );
  const clientVisitsBadgeCount = useMemo(() => {
    const soonThreshold = currentDate.getTime() + 24 * 60 * 60 * 1000;
    return clientAppointments.filter((appointment) => {
      const status = normalizeAppointmentStatus(appointment.status);
      const needsConfirmation = status === "rescheduled" && appointment.rescheduledBy === "admin";
      const startsAt = getAppointmentDateTime(appointment).getTime();
      const startsSoon = startsAt >= currentDate.getTime() && startsAt <= soonThreshold;
      return needsConfirmation || startsSoon;
    }).length;
  }, [clientAppointments, currentDate]);
  // A settled visit whose barber the client has not reviewed yet keeps a reminder on the salon page.
  const [reviewedBarberIds, setReviewedBarberIds] = useState<string[] | null>(null);
  const lastSettledClientVisits = useMemo(() => {
    if (!activeUser) return [];
    const latest = new Map<string, AdminAppointment>();
    for (const appointment of ownClientAppointments) {
      if (appointment.userId !== activeUser.uid || normalizeAppointmentStatus(appointment.status) !== "completed") continue;
      const known = latest.get(appointment.barberId);
      if (!known || getAppointmentDateTime(appointment).getTime() > getAppointmentDateTime(known).getTime()) {
        latest.set(appointment.barberId, appointment);
      }
    }
    return [...latest.values()];
  }, [activeUser, ownClientAppointments]);
  const settledVisitBarberKey = lastSettledClientVisits.map((visit) => visit.barberId).sort().join(",");
  useEffect(() => {
    if (!activeUser || !settledVisitBarberKey) {
      setReviewedBarberIds(null);
      return undefined;
    }
    let stopped = false;
    fetchReviewedBarberIds()
      .then((ids) => { if (!stopped) setReviewedBarberIds(ids); })
      .catch(() => { if (!stopped) setReviewedBarberIds(null); });
    return () => { stopped = true; };
  }, [activeUser, settledVisitBarberKey]);
  const pendingReview = useMemo(() => {
    if (!reviewedBarberIds) return null;
    const visit = lastSettledClientVisits
      .filter((item) => !reviewedBarberIds.includes(item.barberId))
      .sort((first, second) => getAppointmentDateTime(second).getTime() - getAppointmentDateTime(first).getTime())[0];
    if (!visit) return null;
    const barber = clientBarberOptions.find((option) => option.id === visit.barberId);
    return { appointmentId: visit.id, barberId: visit.barberId, barberName: barber?.name ?? "" };
  }, [clientBarberOptions, lastSettledClientVisits, reviewedBarberIds]);
  const nearestClientAppointment = clientAppointments[0] ?? null;
  const nearestClientAppointmentBarber = nearestClientAppointment
    ? clientBarberOptions.find((barber) => barber.id === nearestClientAppointment.barberId) ?? null
    : null;
  const lastCompletedClientAppointment = useMemo(
    () =>
      activeUser
        ? ownClientAppointments
            .filter(
              (appointment) =>
                appointment.userId === activeUser.uid &&
                normalizeAppointmentStatus(appointment.status) === "completed",
            )
            .sort(
              (first, second) =>
                getAppointmentEndDateTime(second).getTime() -
                getAppointmentEndDateTime(first).getTime(),
            )[0] ?? null
        : null,
    [activeUser, ownClientAppointments],
  );
  const lastCompletedClientAppointmentBarber = lastCompletedClientAppointment
    ? clientBarberOptions.find(
        (barber) => barber.id === lastCompletedClientAppointment.barberId,
      ) ?? null
    : null;
  const reschedulingClientBarber = reschedulingAppointment
    ? clientBarberOptions.find((barber) => barber.id === reschedulingAppointment.barberId) ?? null
    : null;
  const clientBarberNames = useMemo(() => clientBarberOptions.map((barber) => ({ id: barber.id, name: barber.name })), [clientBarberOptions]);
  const clientAccount = useClientAccount({ user: activeUser, ownAppointments: ownClientAppointments, upcoming: clientAppointments, barbers: clientBarberNames, setForm });
  const clientFirstName = clientAccount.name.trim().split(/\s+/)[0] || "Kliencie";
  const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const canShiftToPreviousMonth = visibleMonth.getTime() > currentMonthStart.getTime();
  const selectedClientAppointment =
    clientAppointments.find((appointment) => appointment.id === clientAppointmentId) ??
    ownClientAppointments.find(
      (appointment) =>
        appointment.id === clientAppointmentId && appointment.userId === activeUser?.uid,
    ) ??
    null;
  const selectedClientAppointmentIsClosed = Boolean(
    selectedClientAppointment &&
      isClosedAppointmentStatus(selectedClientAppointment.status),
  );
  const selectedClientAppointmentIsRescheduled = Boolean(
    selectedClientAppointment &&
      normalizeAppointmentStatus(selectedClientAppointment.status) === "rescheduled",
  );
  const selectedClientNeedsConfirmation = Boolean(
    selectedClientAppointmentIsRescheduled &&
      selectedClientAppointment &&
      selectedClientAppointment.rescheduledBy !== "client",
  );
  const selectedClientAwaitingBarber = Boolean(
    selectedClientAppointment &&
      normalizeAppointmentStatus(selectedClientAppointment.status) === "awaiting_barber",
  );
  // Asked by the reminder: a visit that stands as booked and has not been vouched for yet.
  const selectedClientCanConfirmAttendance = Boolean(
    selectedClientAppointment &&
      normalizeAppointmentStatus(selectedClientAppointment.status) === "confirmed" &&
      !selectedClientAppointment.attendanceConfirmedAt,
  );
  const selectedClientOpenedFromConfirmationNotification = Boolean(
    selectedClientAppointment &&
      selectedClientAppointment.id === notificationConfirmationAppointmentId,
  );
  const selectedClientAppointmentBarber = selectedClientAppointment
    ? clientBarberOptions.find((barber) => barber.id === selectedClientAppointment.barberId) ?? null
    : null;
  const pendingClientCancellation =
    clientAppointments.find((appointment) => appointment.id === pendingClientCancellationId) ?? null;
  const selectedAdminEditAppointment =
    adminAppointments.find((appointment) => appointment.id === adminEditAppointmentId) ??
    allAdminAppointments.find(
      (appointment) =>
        appointment.id === adminEditAppointmentId && appointment.barberId === activeBarberId,
    ) ??
    null;
  const selectedAdminEditAppointmentIsClosed = Boolean(
    selectedAdminEditAppointment &&
      isClosedAppointmentStatus(selectedAdminEditAppointment.status),
  );
  const selectedAdminEditAppointmentIsCompleted = Boolean(
    selectedAdminEditAppointment &&
      normalizeAppointmentStatus(selectedAdminEditAppointment.status) === "completed",
  );
  const selectedAdminEditAppointmentIsReadOnly =
    selectedAdminEditAppointmentIsClosed && !selectedAdminEditAppointmentIsCompleted;
  const selectedAdminClient =
    adminClientProfiles.find((client) => client.id === selectedAdminClientId) ?? null;
  const pendingClientRemoval =
    adminClientProfiles.find((client) => client.id === pendingClientRemovalId) ?? null;
  const manualBookingClient =
    clientDialog?.mode === "book"
      ? adminClientProfiles.find((client) => client.id === clientDialog.clientId) ?? null
      : null;
  const manualBookingWaitlistEntry = clientDialog?.waitlistEntryId
    ? allAdminWaitlistEntries.find((entry) => entry.id === clientDialog.waitlistEntryId) ?? null
    : null;
  const manualBookingService =
    services.find((service) => service.id === manualBookingDraft.serviceId) ?? services[0];
  const manualBookingHasConflict = Boolean(
    manualBookingService &&
      adminAppointments.some(
        (appointment) =>
          appointment.dateKey === manualBookingDraft.dateKey &&
          rangesOverlap(
            timeToMinutes(manualBookingDraft.startTime),
            manualBookingService.durationMinutes,
            timeToMinutes(appointment.startTime),
            appointment.durationMinutes,
          ),
      ),
  );
  const manualBookingStatus = !serviceCatalogReady
    ? {
        kind: barberServicesError ? "unavailable" : "loading",
        message: barberServicesError || "Pobieram usługi wybranego barbera...",
      }
    : services.length === 0
      ? {
          kind: "unavailable",
          message: "Ten barber nie ma jeszcze aktywnych usług.",
        }
      : manualBookingHasConflict
        ? {
            kind: "conflict",
            message: "Termin koliduje z inną wizytą",
          }
        : {
            kind: "free",
            message: "Termin jest wolny i może zostać zapisany",
          };
  const clientDraftIsValid = Boolean(
    clientDraft.firstName.trim() &&
      clientDraft.lastName.trim() &&
      getPhoneDigits(clientDraft.phone).length === 9 &&
      isValidEmail(clientDraft.email),
  );
  const smsClient =
    adminClientProfiles.find((client) => client.id === smsComposer?.clientId) ?? null;
  const smsAppointment =
    smsClient?.appointments.find((appointment) => appointment.id === smsComposer?.appointmentId) ??
    null;
  const editingService = services.find((service) => service.id === editingServiceId) ?? null;
  const addingTeamMember = teamDialogMemberId === NEW_TEAM_MEMBER_ID;
  const editingTeamMember = addingTeamMember
    ? newTeamMemberPlaceholder
    : teamDialogMemberId
      ? teamMembers.find((member) => member.id === teamDialogMemberId) ?? null
      : null;
  const activeTeamMembersCount = teamMembers.filter((member) => member.active).length;
  const hasSelectedBarber = Boolean(selectedBarber);
  const hasSelectedDay = selectedKey === selectedDayKey && availableTimes.length > 0;
  const canContinue = Boolean(
    hasSelectedBarber && selectedServiceId && hasSelectedDay && selectedTime,
  );
  const canConfirm =
    Boolean(activeUser) && calendarDataReady && form.fullName.trim().length >= 3 && getPhoneDigits(form.phone).length === 9;
  const canJoinWaitlist = Boolean(
    activeUser &&
      selectedBarber &&
      selectedService.id &&
      waitlistDraft.clientName.trim().length >= 3 &&
      getPhoneDigits(waitlistDraft.phone).length === 9 &&
      waitlistDraft.dates.length > 0 &&
      waitlistDraft.dates[0] >= dayKey(today),
  );
  const canSaveService =
    serviceDraft.name.trim().length >= 2 &&
    Number.isFinite(getServicePriceValue(serviceDraft.price)) &&
    getServicePriceValue(serviceDraft.price) > 0 &&
    Number(serviceDraft.durationMinutes) >= 15 &&
    serviceDraft.addons.every((addon) =>
      addon.name.trim().length >= 2 &&
      Number.isFinite(getServicePriceValue(addon.price)) &&
      getServicePriceValue(addon.price) > 0 &&
      Number.isFinite(Number(addon.durationMinutes)) && Number(addon.durationMinutes) >= 0,
    );
  const availabilityWindows = useMemo(
    () =>
      Object.values(workSettings.availability)
        .filter((windowItem) => windowItem.dateKey >= dayKey(today))
        .sort((first, second) => {
          if (first.dateKey !== second.dateKey) return first.dateKey.localeCompare(second.dateKey);
          return timeToMinutes(first.startTime) - timeToMinutes(second.startTime);
        }),
    [today, workSettings.availability],
  );
  const availabilityDraftKeys = availabilityDraft.dates;
  const availabilityDraftDuration =
    timeToMinutes(availabilityDraft.endTime) - timeToMinutes(availabilityDraft.startTime);
  const availabilityOverwriteCount = availabilityDraftKeys.filter(
    (key) => Boolean(workSettings.availability[key]) && key !== editingAvailabilityKey,
  ).length;
  const canSaveAvailability =
    availabilityDraftKeys.length > 0 &&
    availabilityDraftKeys.every((key) => key >= dayKey(today)) &&
    availabilityDraftDuration >= 15;
  const availabilityMonthGroups = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; label: string; items: AvailabilityWindow[]; totalMinutes: number }
    >();

    availabilityWindows.forEach((windowItem) => {
      const monthKey = windowItem.dateKey.slice(0, 7);
      const monthDate = dateFromKey(`${monthKey}-01`);
      const existingGroup =
        groups.get(monthKey) ??
        ({
          key: monthKey,
          label: monthFormatter.format(monthDate),
          items: [],
          totalMinutes: 0,
        } satisfies {
          key: string;
          label: string;
          items: AvailabilityWindow[];
          totalMinutes: number;
        });

      existingGroup.items.push(windowItem);
      existingGroup.totalMinutes +=
        timeToMinutes(windowItem.endTime) - timeToMinutes(windowItem.startTime);
      groups.set(monthKey, existingGroup);
    });

    return Array.from(groups.values());
  }, [availabilityWindows]);
  const nearestAvailability = availabilityWindows[0] ?? null;
  const visibleStep = step === "admin" && !isAdmin ? "booking" : step;
  useEffect(() => {
    const screen = wizardOpen
      ? `rezerwacja-krok-${bookingWizardStep + 1}`
      : visibleStep === "admin"
        ? isOwner && !selectedBarber
          ? `wlasciciel-${ownerPanelTab}`
          : `panel-${adminSection}`
        : visibleStep === "confirm"
          ? "potwierdzenie-rezerwacji"
          : visibleStep === "success"
            ? "rezerwacja-zakonczona"
            : "strona-glowna";
    document.body.dataset.bnbScreen = screen;
    return () => { delete document.body.dataset.bnbScreen; };
  }, [adminSection, bookingWizardStep, isOwner, ownerPanelTab, selectedBarber, visibleStep, wizardOpen]);
  const activeViewScrollKey =
    visibleStep === "admin"
      ? isOwner && !selectedBarber
        ? `owner:${ownerPanelTab}`
        : adminSection === "schedule"
          ? `admin:schedule:${adminWorkspaceTab}`
          : adminSection === "work"
            ? `admin:work:${workWorkspaceTab}`
            : `admin:${adminSection}`
      : visibleStep === "booking" && !wizardOpen
        ? "salon"
        : "";
  const persistViewMemory = useCallback(() => {
    if (!activeUser || !sessionReady || viewMemoryReadyUser !== activeUser.uid) return;
    const scrollPositions = { ...viewScrollPositionsRef.current };
    if (activeViewScrollKey) scrollPositions[activeViewScrollKey] = window.scrollY;
    viewScrollPositionsRef.current = scrollPositions;
    writeViewMemory(activeUser.uid, {
      version: viewMemoryVersion,
      surface: visibleStep === "admin" ? "admin" : "salon",
      wizardOpen: wizardOpen && !reschedulingAppointmentId,
      wizardStep: bookingWizardStep,
      adminSection,
      adminWorkspaceTab,
      ownerPanelTab,
      workWorkspaceTab,
      clientWorkspaceTab,
      analyticsPeriod,
      clientFilter,
      selectedBarberId,
      selectedServiceId,
      visibleMonth: `${visibleMonth.getFullYear()}-${String(visibleMonth.getMonth() + 1).padStart(2, "0")}`,
      selectedKey,
      selectedTime,
      form,
      adminSelectedKey,
      clientSearch,
      calendarClientSearch,
      expandedAvailabilityMonth,
      scrollPositions,
    });
  }, [
    activeUser,
    activeViewScrollKey,
    adminSection,
    adminSelectedKey,
    adminWorkspaceTab,
    analyticsPeriod,
    bookingWizardStep,
    calendarClientSearch,
    clientFilter,
    clientSearch,
    clientWorkspaceTab,
    expandedAvailabilityMonth,
    form,
    ownerPanelTab,
    reschedulingAppointmentId,
    selectedBarberId,
    selectedKey,
    selectedServiceId,
    selectedTime,
    sessionReady,
    viewMemoryReadyUser,
    visibleMonth,
    visibleStep,
    wizardOpen,
    workWorkspaceTab,
  ]);
  const receiveAppointmentSnapshot = useCallback(
    (result: AppointmentApiResult<AdminAppointment>) => {
      const normalizeLoadedAppointments = (items: AdminAppointment[] = []) =>
        items
        .map((appointment) => ({
          ...appointment,
          version: Math.max(1, Number(appointment.version) || 1),
          barberId: appointment.barberId,
          status: normalizeAppointmentStatus(appointment.status),
          color: normalizeAppointmentColor(appointment.color),
        }))
        .sort((first, second) => {
          if (first.dateKey !== second.dateKey) return first.dateKey.localeCompare(second.dateKey);
          return timeToMinutes(first.startTime) - timeToMinutes(second.startTime);
        });

      const loadedAdminAppointments = normalizeLoadedAppointments(
        result.adminAppointments ?? result.clientAppointments ?? [],
      );
      const loadedClientAppointments = normalizeLoadedAppointments(result.clientAppointments ?? []);

      setAllAdminAppointments(loadedAdminAppointments);
      setOwnClientAppointments(loadedClientAppointments);
      setAppointments(result.occupancy ?? []);
      setLoadedAppointmentScope(`${result.sync?.uid ?? ""}:${result.sync?.barberId ?? ""}`);
      setClientRecords((result.adminClients ?? []) as ClientRecord[]);
      setClientWaitlistEntries((result.clientWaitlist ?? []) as WaitlistEntry[]);
      setAllAdminWaitlistEntries((result.adminWaitlist ?? []) as WaitlistEntry[]);
      if (result.teamMembers) {
        setTeamMembers(
          (result.teamMembers as Partial<BarberProfile>[]).map((member, index) =>
            normalizeTeamMember(member.id ?? `barber-${index + 1}`, member, index),
          ),
        );
      }
      if (result.context) {
        setSessionContext(result.context as SessionContext);
      }
      // A client keeps their own visits for the next time there is no connection.
      if (result.sync?.uid && result.context && !result.context.isAdmin) {
        saveOfflineAppointments(result.sync.uid, loadedClientAppointments);
      }
      setShowingSavedAppointments(false);
      setSessionReady(true);
      setDataError("");
      return true;
    },
    [],
  );

  const activeUserUid = activeUser?.uid ?? "";
  const onAppointmentSyncError = useCallback(() => {
    setSessionReady(true);
    const saved = activeUserUid ? readOfflineAppointments<AdminAppointment>(activeUserUid) : null;
    if (saved) {
      // No server, but this device remembers the visits (with the answers given offline applied).
      const visits = applyQueuedActions(saved.appointments, readOfflineQueue(activeUserUid)) as AdminAppointment[];
      setOwnClientAppointments((current) => (current.length > 0 ? current : visits));
      setShowingSavedAppointments(true);
      setDataError("");
      return;
    }
    setDataError("Nie udało się odświeżyć terminarza. Sprawdź połączenie i spróbuj ponownie.");
  }, [activeUserUid]);
  const { captureSnapshotContext, applyAppointmentSnapshot, refreshClientAppointmentData, broadcastChange } =
    useAppointmentSynchronization<AdminAppointment>(activeUser?.uid ?? "", activeBarberId,
      receiveAppointmentSnapshot, onAppointmentSyncError);

  const online = useOnlineStatus();
  const { enqueue: enqueueOffline, ...offlineQueue } = useOfflineQueue({
    uid: activeUserUid,
    online,
    onSettled: () => { void refreshClientAppointmentData(true).catch(() => undefined); },
  });
  // Back online: reload the visits, which also replaces the copy kept in this device's memory.
  useEffect(() => {
    if (online && showingSavedAppointments) void refreshClientAppointmentData(true).catch(() => undefined);
  }, [online, refreshClientAppointmentData, showingSavedAppointments]);

  const retryClientAppointmentData = useCallback(async () => {
    if (isRetryingData) return;
    setIsRetryingData(true);
    setDataError("");
    try {
      await refreshClientAppointmentData();
    } catch (error) {
      console.error("Appointment data refresh failed", error);
      setDataError("Nie udało się odświeżyć terminarza. Sprawdź połączenie i spróbuj ponownie.");
    } finally {
      setIsRetryingData(false);
    }
  }, [isRetryingData, refreshClientAppointmentData]);

  const applyOptimisticAppointmentOperation = useCallback(
    (action: AppointmentMutationAction, payload: Record<string, unknown>, operationId: string) => {
      const requestedAppointment = payload.appointment as AdminAppointment | undefined;
      const appointmentId = String(payload.appointmentId ?? requestedAppointment?.id ?? "");
      const previousAdminAppointment = allAdminAppointments.find((item) => item.id === appointmentId);
      const previousClientAppointment = ownClientAppointments.find((item) => item.id === appointmentId);
      const previousOccupancy = appointments.find((item) => item.id === appointmentId);
      const now = Date.now();
      const isCreate = action === "create_client" || action === "create_admin";
      const removesAppointment = ["cancel_client", "cancel_admin", "mark_no_show_admin"].includes(action);

      const optimisticAppointment = (current?: AdminAppointment) => {
        const base = current ?? requestedAppointment;
        if (!base) return null;
        const next: AdminAppointment = {
          ...base,
          version: isCreate ? 1 : Math.max(1, Number(base.version) || 1) + 1,
          lastOperationId: operationId,
          updatedAt: now,
        };

        if (action === "update_admin") {
          const nextDateKey = String(payload.dateKey ?? next.dateKey);
          const nextStartTime = String(payload.startTime ?? next.startTime);
          const priceAmount = Number(payload.priceAmount);
          const scheduleChanged =
            nextDateKey !== next.dateKey || nextStartTime !== next.startTime;
          if (scheduleChanged) {
            next.dateKey = nextDateKey;
            next.startTime = nextStartTime;
            next.status = "rescheduled";
            next.rescheduledBy = "admin";
          }
          if (
            Number.isFinite(priceAmount) &&
            Math.round(priceAmount * 100) !== Math.round(getAppointmentPriceValue(next) * 100)
          ) {
            next.originalPriceAmount = Number.isFinite(Number(next.originalPriceAmount))
              ? Number(next.originalPriceAmount)
              : getAppointmentPriceValue(next);
            next.priceAmount = Math.round(priceAmount * 100) / 100;
            next.price = formatAppointmentPrice(next.priceAmount);
            next.priceAdjustedAt = now;
            next.priceAdjustedBy = "admin";
          }
        } else if (action === "reschedule_client" || action === "reschedule_admin") {
          next.dateKey = String(payload.dateKey ?? next.dateKey);
          next.startTime = String(payload.startTime ?? next.startTime);
          next.status = "rescheduled";
          next.rescheduledBy = action === "reschedule_client" ? "client" : "admin";
        } else if (action === "confirm_client" || action === "confirm_admin") {
          next.status = "confirmed";
        } else if (action === "refuse_admin") {
          if (next.previousDateKey && next.previousStartTime) {
            next.dateKey = next.previousDateKey;
            next.startTime = next.previousStartTime;
            next.status = "confirmed";
            delete next.previousDateKey;
            delete next.previousStartTime;
          }
        } else if (action === "attend_client") {
          next.attendanceConfirmedAt = now;
        } else if (action === "settle_admin") {
          next.status = "completed";
          next.settlement = {
            barberId: next.barberId,
            settledAt: now,
            amount: Math.max(0, Number(payload.amount) || 0),
          };
        }
        return next;
      };

      if (appointmentId && (isCreate || previousAdminAppointment || previousClientAppointment)) {
        const updateList = (items: AdminAppointment[], allowCreate: boolean) => {
          if (removesAppointment) return items.filter((item) => item.id !== appointmentId);
          const nextItems = items.map((item) =>
            item.id === appointmentId ? optimisticAppointment(item) ?? item : item,
          );
          if (allowCreate && !nextItems.some((item) => item.id === appointmentId)) {
            const created = optimisticAppointment();
            if (created) nextItems.push(created);
          }
          return nextItems;
        };

        setAllAdminAppointments((items) => updateList(items, isCreate && Boolean(isAdmin)));
        setOwnClientAppointments((items) =>
          updateList(
            items,
            isCreate &&
              Boolean(requestedAppointment?.userId) &&
              requestedAppointment?.userId === activeUser?.uid,
          ),
        );
        setAppointments((items) => {
          if (removesAppointment || action === "settle_admin") {
            return items.filter((item) => item.id !== appointmentId);
          }
          if (action === "confirm_client" || action === "confirm_admin" || action === "attend_client") return items;
          const base = previousOccupancy ?? requestedAppointment;
          if (!base) return items;
          const optimisticOccupancy: Appointment = {
            id: appointmentId,
            barberId: base.barberId,
            dateKey:
              action === "update_admin" || action === "reschedule_client" || action === "reschedule_admin"
                ? String(payload.dateKey ?? base.dateKey)
                : base.dateKey,
            startTime:
              action === "update_admin" || action === "reschedule_client" || action === "reschedule_admin"
                ? String(payload.startTime ?? base.startTime)
                : base.startTime,
            durationMinutes: base.durationMinutes,
            lastOperationId: operationId,
          };
          return items.some((item) => item.id === appointmentId)
            ? items.map((item) => (item.id === appointmentId ? optimisticOccupancy : item))
            : [...items, optimisticOccupancy];
        });
      }

      const waitlistId = String(
        payload.waitlistId ?? (payload.waitlistEntry as Partial<WaitlistEntry> | undefined)?.id ?? "",
      );
      const previousClientWaitlist = clientWaitlistEntries.find((entry) => entry.id === waitlistId);
      const previousAdminWaitlist = allAdminWaitlistEntries.find((entry) => entry.id === waitlistId);
      if (action === "join_waitlist") {
        const draft = payload.waitlistEntry as Partial<WaitlistEntry>;
        const optimisticEntry: WaitlistEntry = {
          id: waitlistId,
          userId: activeUser?.uid ?? "",
          clientName: draft.clientName ?? "",
          clientEmail: activeUser?.email ?? "",
          phone: draft.phone ?? "",
          barberId: draft.barberId ?? activeBarberId,
          serviceId: draft.serviceId ?? selectedService.id,
          serviceName: selectedService.name,
          durationMinutes: selectedService.durationMinutes,
          dateFrom: draft.dateFrom ?? dayKey(today),
          dateTo: draft.dateTo ?? dayKey(today),
          timePreference: draft.timePreference ?? "any",
          status: "waiting",
          offer: null,
          version: 1,
          createdAt: now,
          updatedAt: now,
          lastOperationId: operationId,
        };
        setClientWaitlistEntries((entries) => [...entries, optimisticEntry]);
        if (isAdmin) setAllAdminWaitlistEntries((entries) => [...entries, optimisticEntry]);
      } else if (action === "leave_waitlist") {
        setClientWaitlistEntries((entries) => entries.filter((entry) => entry.id !== waitlistId));
      } else if (action === "remove_waitlist_admin") {
        setAllAdminWaitlistEntries((entries) => entries.filter((entry) => entry.id !== waitlistId));
      }

      const restoreAppointmentList = (
        setter: typeof setAllAdminAppointments,
        previous: AdminAppointment | undefined,
      ) => {
        setter((items) => {
          const withoutOptimistic = items.filter(
            (item) => !(item.id === appointmentId && item.lastOperationId === operationId),
          );
          if (previous && !withoutOptimistic.some((item) => item.id === appointmentId)) {
            withoutOptimistic.push(previous);
          }
          return withoutOptimistic;
        });
      };

      return () => {
        if (appointmentId) {
          restoreAppointmentList(setAllAdminAppointments, previousAdminAppointment);
          restoreAppointmentList(setOwnClientAppointments, previousClientAppointment);
          setAppointments((items) => {
            const withoutOptimistic = items.filter(
              (item) => !(item.id === appointmentId && item.lastOperationId === operationId),
            );
            if (previousOccupancy && !withoutOptimistic.some((item) => item.id === appointmentId)) {
              withoutOptimistic.push(previousOccupancy);
            }
            return withoutOptimistic;
          });
        }
        if (waitlistId) {
          const restoreWaitlist = (
            entries: WaitlistEntry[],
            previous: WaitlistEntry | undefined,
          ) => {
            const withoutOptimistic = entries.filter(
              (entry) => !(entry.id === waitlistId && entry.lastOperationId === operationId),
            );
            if (previous && !withoutOptimistic.some((entry) => entry.id === waitlistId)) {
              withoutOptimistic.push(previous);
            }
            return withoutOptimistic;
          };
          setClientWaitlistEntries((entries) => restoreWaitlist(entries, previousClientWaitlist));
          setAllAdminWaitlistEntries((entries) => restoreWaitlist(entries, previousAdminWaitlist));
        }
      };
    },
    [
      activeBarberId,
      activeUser,
      allAdminAppointments,
      allAdminWaitlistEntries,
      appointments,
      clientWaitlistEntries,
      isAdmin,
      ownClientAppointments,
      selectedService,
      today,
    ],
  );

  const runAppointmentOperation = useCallback(
    (
      action: AppointmentMutationAction,
      payload: Record<string, unknown>,
      options: { key: string; expectedVersion: number },
    ) => {
      const pending = pendingAppointmentOperationsRef.current.get(options.key);
      if (pending) return pending;

      const operationId =
        retryOperationIdsRef.current.get(options.key) ?? createAppointmentOperationId();
      const feedback = appointmentActionFeedback[action];
      const appointmentIdToQueue = String(payload.appointmentId ?? "");
      // An answer to a visit that cannot be sent now waits on this device and goes out when the connection is back.
      const queueForLater = () => {
        enqueueOffline({
          action: action as "attend_client" | "cancel_client",
          operationId,
          appointmentId: appointmentIdToQueue,
          expectedVersion: options.expectedVersion,
          queuedAt: Date.now(),
        });
        retryOperationIdsRef.current.delete(options.key);
        setActionFeedback({
          key: options.key,
          kind: "success",
          message: "Zapisane offline. Wyślemy to, gdy wróci internet.",
        });
        return { ok: true, operationId } as AppointmentApiResult<AdminAppointment>;
      };
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (!isQueueableAction(action) || !appointmentIdToQueue) {
          return Promise.reject(
            new Error("Brak połączenia z internetem. Tej czynności nie da się wykonać offline."),
          );
        }
        applyOptimisticAppointmentOperation(action, payload, operationId);
        return Promise.resolve(queueForLater());
      }
      retryOperationIdsRef.current.set(options.key, operationId);
      const rollbackOptimisticChange = applyOptimisticAppointmentOperation(
        action,
        payload,
        operationId,
      );
      setPendingActionKeys((keys) => new Set(keys).add(options.key));
      setActionFeedback({ key: options.key, kind: "pending", message: feedback.pending });

      const snapshotContext = captureSnapshotContext();
      const operation = mutateAppointment<AdminAppointment>(action, payload, {
        operationId,
        expectedVersion: options.expectedVersion,
      })
        .then((result) => {
          if (result.refreshRequired || !applyAppointmentSnapshot(result, snapshotContext)) {
            void refreshClientAppointmentData(true).catch(() => undefined);
          }
          retryOperationIdsRef.current.delete(options.key);
          broadcastChange();
          setActionFeedback((current) =>
            current?.key === options.key
              ? {
                  key: options.key,
                  kind: "success",
                  message:
                    action === "create_client" && result.appointment?.status === "awaiting_barber"
                      ? "Prośba o wizytę została wysłana do barbera. Termin jest wstępnie zarezerwowany."
                      : feedback.success,
                }
              : current,
          );
          return result;
        })
        .catch((error: unknown) => {
          // The request never reached the server (the connection dropped): keep the change and send it later.
          if (error instanceof TypeError && isQueueableAction(action) && appointmentIdToQueue) {
            return queueForLater();
          }
          if (captureSnapshotContext().generation === snapshotContext.generation) rollbackOptimisticChange();
          if (error instanceof AppointmentApiError) {
            if (error.result) applyAppointmentSnapshot(error.result, snapshotContext);
            if (error.status < 500) retryOperationIdsRef.current.delete(options.key);
          }
          setActionFeedback((current) =>
            current?.key === options.key
              ? {
                  key: options.key,
                  kind: "error",
                  message: error instanceof Error ? error.message : "Nie udało się zapisać zmiany.",
                }
              : current,
          );
          throw error;
        })
        .finally(() => {
          pendingAppointmentOperationsRef.current.delete(options.key);
          setPendingActionKeys((keys) => {
            const next = new Set(keys);
            next.delete(options.key);
            return next;
          });
        });

      pendingAppointmentOperationsRef.current.set(options.key, operation);
      return operation;
    },
    [applyAppointmentSnapshot, applyOptimisticAppointmentOperation, captureSnapshotContext, enqueueOffline, refreshClientAppointmentData, broadcastChange],
  );

  const isActionPending = (key: string) => pendingActionKeys.has(key);
  const isDirectActionPending = (key: string) =>
    actionFeedback?.kind === "pending" && actionFeedback.key === key;
  const showActionFeedback = useCallback((
    key: string,
    kind: ActionFeedback["kind"],
    message: string,
  ) => setActionFeedback({ key, kind, message }), []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event as DeferredInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsPwaInstalled(true);
      setIsInstallPrompting(false);
      closeInstallGuide();
      showActionFeedback("pwa_install", "success", "Aplikacja BNB została zainstalowana.");
    };

    setIsPwaInstalled(isRunningAsInstalledApp());
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [closeInstallGuide, showActionFeedback]);

  const handleInstallApp = useCallback(async () => {
    if (isPwaInstalled) {
      showActionFeedback("pwa_install", "success", "Aplikacja BNB jest już zainstalowana.");
      return;
    }
    if (isInstallPrompting) return;

    if (deferredInstallPrompt) {
      const installPrompt = deferredInstallPrompt;
      setDeferredInstallPrompt(null);
      setIsInstallPrompting(true);
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === "accepted") {
          showActionFeedback(
            "pwa_install",
            "success",
            "Instalacja została zaakceptowana. Za chwilę pojawi się ikona BNB.",
          );
        } else {
          showActionFeedback("pwa_install", "error", "Instalacja nie została jeszcze potwierdzona.");
        }
        return;
      } catch {
        // Some Chromium-based browsers can withdraw the prompt between the
        // click and prompt(). Give the user a clear, platform-specific route.
        setInstallGuidePlatform(detectInstallPlatform());
        setInstallGuideOpen(true);
      } finally {
        setIsInstallPrompting(false);
      }
      return;
    }

    setInstallGuidePlatform(detectInstallPlatform());
    setInstallGuideOpen(true);
  }, [deferredInstallPrompt, isInstallPrompting, isPwaInstalled, showActionFeedback]);

  const refreshPwaUpdate = useCallback(() => {
    const waitingWorker = pwaRegistrationRef.current?.waiting;
    if (!waitingWorker || isPwaUpdateRefreshing) return;

    pwaUpdateReloadingRef.current = true;
    setIsPwaUpdateRefreshing(true);
    waitingWorker.postMessage({ type: "SKIP_WAITING" });

    window.setTimeout(() => {
      if (!pwaUpdateReloadingRef.current) return;
      pwaUpdateReloadingRef.current = false;
      setIsPwaUpdateRefreshing(false);
      setIsPwaUpdateReady(false);
    }, 8_000);
  }, [isPwaUpdateRefreshing]);

  useEffect(() => {
    let timerId = 0;
    const updateAtNextMinute = () => {
      const now = new Date();
      setCurrentDate(now);
      timerId = window.setTimeout(updateAtNextMinute, 60000 - (now.getTime() % 60000) + 25);
    };
    updateAtNextMinute();
    return () => window.clearTimeout(timerId);
  }, []);

  useEffect(() => {
    if (!actionFeedback || actionFeedback.kind === "pending") return undefined;
    const feedbackKey = actionFeedback.key;
    const timeoutId = window.setTimeout(() => {
      setActionFeedback((current) => (current?.key === feedbackKey ? null : current));
    }, 4200);
    return () => window.clearTimeout(timeoutId);
  }, [actionFeedback]);

  useEffect(() => {
    const performanceNavigator = window.navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateEffectsProfile = () => {
      const memory = Number(performanceNavigator.deviceMemory) || 0;
      const cores = Number(performanceNavigator.hardwareConcurrency) || 0;
      const reduceEffects = Boolean(
        motionQuery.matches ||
        performanceNavigator.connection?.saveData ||
        (memory > 0 && memory <= 4) ||
        (cores > 0 && cores <= 4)
      );
      document.documentElement.classList.toggle("reduced-effects", reduceEffects);
    };

    updateEffectsProfile();
    motionQuery.addEventListener("change", updateEffectsProfile);
    return () => {
      motionQuery.removeEventListener("change", updateEffectsProfile);
      document.documentElement.classList.remove("reduced-effects");
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) {
      return;
    }

    let active = true;
    let observedWorker: ServiceWorker | null = null;
    let removeInstallingListener: () => void = () => {};
    let removeUpdateFoundListener: () => void = () => {};

    const revealUpdate = (currentRegistration: ServiceWorkerRegistration) => {
      if (!active || !navigator.serviceWorker.controller || !currentRegistration.waiting) return;
      pwaRegistrationRef.current = currentRegistration;
      setIsPwaUpdateReady(true);
    };
    const observeInstallingWorker = (currentRegistration: ServiceWorkerRegistration) => {
      const installingWorker = currentRegistration.installing;
      if (!installingWorker || installingWorker === observedWorker) return;
      removeInstallingListener();
      observedWorker = installingWorker;
      const handleStateChange = () => {
        if (installingWorker.state === "installed") revealUpdate(currentRegistration);
      };
      installingWorker.addEventListener("statechange", handleStateChange);
      removeInstallingListener = () => installingWorker.removeEventListener("statechange", handleStateChange);
    };
    const handleControllerChange = () => {
      if (pwaUpdateReloadingRef.current) window.location.reload();
    };
    const checkForUpdateOnFocus = () => {
      pwaRegistrationRef.current?.update().catch(() => undefined);
    };

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    window.addEventListener("focus", checkForUpdateOnFocus);
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((currentRegistration) => {
        if (!active) return;
        pwaRegistrationRef.current = currentRegistration;
        const handleUpdateFound = () => observeInstallingWorker(currentRegistration);
        currentRegistration.addEventListener("updatefound", handleUpdateFound);
        removeUpdateFoundListener = () => currentRegistration.removeEventListener("updatefound", handleUpdateFound);
        observeInstallingWorker(currentRegistration);
        revealUpdate(currentRegistration);
        currentRegistration.update().catch(() => undefined);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      removeInstallingListener();
      removeUpdateFoundListener();
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      window.removeEventListener("focus", checkForUpdateOnFocus);
    };
  }, []);

  useEffect(() => {
    if (!activeUser || (isOwner && !Capacitor.isNativePlatform())) return undefined;

    let stopped = false;
    let unsubscribe: (() => void) | undefined;
    void listenForForegroundPushNotifications(() => {
      void refreshClientAppointmentData();
    })
      .then((listener) => {
        if (stopped) {
          listener();
          return;
        }
        unsubscribe = listener;
      })
      .catch(() => undefined);

    return () => {
      stopped = true;
      unsubscribe?.();
    };
  }, [activeUser, isOwner, refreshClientAppointmentData]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const event = url.searchParams.get("event")?.trim() ?? "";
    const appointmentId = url.searchParams.get("appointment")?.trim();
    if (appointmentId) {
      setPendingNotificationAppointmentId(appointmentId);
      if (event === "admin_rescheduled" || event === "admin_reschedule_reminder") {
        setNotificationConfirmationAppointmentId(appointmentId);
      }
    }
    const waitlistId = url.searchParams.get("waitlist")?.trim() ?? "";
    const barberId = url.searchParams.get("barber")?.trim() ?? "";
    const serviceId = url.searchParams.get("service")?.trim() ?? "";
    const dateKey = url.searchParams.get("date")?.trim() ?? "";
    const startTime = url.searchParams.get("time")?.trim() ?? "";
    if (event === "waitlist_joined" && waitlistId && barberId) {
      setPendingAdminWaitlistSelection({ waitlistId, barberId });
    } else if (waitlistId && barberId && serviceId && dateKey && startTime) {
      setPendingWaitlistSelection({ waitlistId, barberId, serviceId, dateKey, startTime });
    } else if (event === "waitlist_day_open" && waitlistId && barberId && serviceId && dateKey) {
      // New days from the barber: no time is chosen yet, the booking opens on the list of hours of that day.
      setPendingWaitlistSelection({ waitlistId, barberId, serviceId, dateKey, startTime: "" });
    }
  }, []);

  useEffect(() => {
    if (
      expandedAvailabilityMonth &&
      !availabilityMonthGroups.some((group) => group.key === expandedAvailabilityMonth)
    ) {
      setExpandedAvailabilityMonth(null);
    }
  }, [availabilityMonthGroups, expandedAvailabilityMonth]);

  useEffect(() => {
    const firebaseAuth = getAuth(firebaseApp);

    if (!Capacitor.isNativePlatform() && shouldResolveGoogleRedirect()) {
      void getRedirectResult(firebaseAuth)
        .catch((error: { code?: string }) => {
          setAuthError(getGoogleSignInErrorMessage(error.code));
          setIsSigningIn(false);
        })
        .finally(clearPendingGoogleRedirect);
    }

    return onAuthStateChanged(firebaseAuth, (user) => {
      setCurrentUser(user);
      setSessionContext(null);
      setSessionReady(!user);
      setAuthReady(true);
      if (user) setAuthError("");

      if (user?.displayName) {
        setForm((current) => ({
          ...current,
          fullName: current.fullName || user.displayName || "",
        }));
      }
    });
  }, []);

  useEffect(() => {
    setSelectedBarberId(null);
    if (activeUser) {
      window.localStorage.removeItem(`bnb-notifications-${activeUser.uid}`);
    }
  }, [activeUser]);

  useEffect(() => {
    if (!activeUser || !sessionReady) {
      setViewMemoryReadyUser("");
      return;
    }
    if (viewMemoryReadyUser === activeUser.uid) return;

    const memory = readViewMemory(activeUser.uid);
    if (memory) {
      if (isOneOf(memory.adminSection, ["schedule", "analytics", "work", "profile", "gallery", "team"])) {
        setAdminSection(memory.adminSection);
      }
      if (isOneOf(memory.adminWorkspaceTab, ["upcoming", "schedule", "clients"])) {
        setAdminWorkspaceTab(memory.adminWorkspaceTab);
      }
      if (isOneOf(memory.ownerPanelTab, ["photos", "barbers", "history", "errors"])) {
        setOwnerPanelTab(memory.ownerPanelTab);
      }
      if (isOneOf(memory.workWorkspaceTab, ["days", "services"])) {
        setWorkWorkspaceTab(memory.workWorkspaceTab);
      }
      if (isOneOf(memory.clientWorkspaceTab, ["appointments", "directory"])) {
        setClientWorkspaceTab(memory.clientWorkspaceTab);
      }
      if (isOneOf(memory.analyticsPeriod, ["week", "month", "quarter", "year"])) {
        setAnalyticsPeriod(memory.analyticsPeriod);
      }
      if (isOneOf(memory.clientFilter, ["all", "upcoming", "rescheduled", "missing-phone"])) {
        setClientFilter(memory.clientFilter);
      }

      const restoredBarberId =
        typeof memory.selectedBarberId === "string" && memory.selectedBarberId.length <= 100
          ? memory.selectedBarberId
          : null;
      const restoredServiceId =
        typeof memory.selectedServiceId === "string" && memory.selectedServiceId.length <= 100
          ? memory.selectedServiceId
          : "";
      const restoredDateKey =
        isDateKeyValue(memory.selectedKey) && memory.selectedKey >= dayKey(today)
          ? memory.selectedKey
          : dayKey(today);
      const restoredTime =
        typeof memory.selectedTime === "string" && /^\d{2}:\d{2}$/.test(memory.selectedTime)
          ? memory.selectedTime
          : "";
      const restoredName = typeof memory.form?.fullName === "string"
        ? memory.form.fullName.slice(0, 120)
        : "";
      const restoredPhone = typeof memory.form?.phone === "string"
        ? memory.form.phone.slice(0, 20)
        : "";
      const maximumRestorableStep = !restoredBarberId
        ? 0
        : !restoredServiceId
          ? 1
          : !restoredTime
            ? 3
            : restoredName.trim().length < 3 || getPhoneDigits(restoredPhone).length !== 9
              ? 4
              : 5;

      setSelectedBarberId(restoredBarberId);
      setSelectedServiceId(restoredServiceId);
      setSelectedKey(restoredDateKey);
      setSelectedTime(restoredTime);
      setForm({ fullName: restoredName || activeUser.displayName || "", phone: restoredPhone });
      setBookingWizardStep(
        Math.min(
          maximumRestorableStep,
          Math.max(0, Math.min(5, Number(memory.wizardStep) || 0)),
        ),
      );

      if (isMonthKeyValue(memory.visibleMonth)) {
        const [year, month] = memory.visibleMonth.split("-").map(Number);
        const restoredMonth = new Date(year, month - 1, 1);
        const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        if (restoredMonth.getTime() >= currentMonth.getTime()) setVisibleMonth(restoredMonth);
      }
      if (isDateKeyValue(memory.adminSelectedKey)) setAdminSelectedKey(memory.adminSelectedKey);
      if (typeof memory.clientSearch === "string") setClientSearch(memory.clientSearch.slice(0, 120));
      if (typeof memory.calendarClientSearch === "string") {
        setCalendarClientSearch(memory.calendarClientSearch.slice(0, 120));
      }
      if (memory.scrollPositions && typeof memory.scrollPositions === "object") {
        viewScrollPositionsRef.current = Object.fromEntries(
          Object.entries(memory.scrollPositions).filter(
            ([key, value]) => key.length <= 100 && Number.isFinite(value) && value >= 0 && value < 10_000_000,
          ),
        );
        salonScrollPositionRef.current = viewScrollPositionsRef.current.salon ?? 0;
      }

      const url = new URL(window.location.href);
      const hasNotificationTarget = ["appointment", "waitlist", "event"].some((key) =>
        url.searchParams.has(key),
      );
      if (!hasNotificationTarget) {
        if (memory.wizardOpen) {
          setStep("booking");
          setWizardOpen(true);
          setSalonOpen(false);
        } else if (memory.surface === "admin" && isAdmin) {
          setWizardOpen(false);
          setSalonOpen(false);
          setStep("admin");
        }
      }
    }
    setViewMemoryReadyUser(activeUser.uid);
  }, [activeUser, isAdmin, sessionReady, today, viewMemoryReadyUser]);

  useEffect(() => {
    if (!activeViewScrollKey || !activeUser || viewMemoryReadyUser !== activeUser.uid) return;
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({
        top: viewScrollPositionsRef.current[activeViewScrollKey] ?? 0,
        behavior: "instant",
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      viewScrollPositionsRef.current[activeViewScrollKey] = window.scrollY;
      if (activeViewScrollKey === "salon") salonScrollPositionRef.current = window.scrollY;
    };
  }, [activeUser, activeViewScrollKey, viewMemoryReadyUser]);

  useEffect(() => {
    if (
      !Capacitor.isNativePlatform() ||
      !activeUser ||
      !isAdmin ||
      !sessionReady ||
      viewMemoryReadyUser !== activeUser.uid
    ) return;
    setWizardOpen(false);
    setSalonOpen(false);
    setStep("admin");
  }, [activeUser, isAdmin, sessionReady, viewMemoryReadyUser]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !activeUser || !isAdmin || !calendarDataReady) return;
    const now = Date.now();
    const visits = allAdminAppointments
      .filter((appointment) =>
        !isClosedAppointmentStatus(appointment.status) &&
        getAppointmentEndDateTime(appointment).getTime() > now,
      )
      .sort((first, second) => getAppointmentSortValue(first).localeCompare(getAppointmentSortValue(second)))
      .slice(0, 3)
      .map((appointment) => {
        const barber = teamMembers.find((member) => member.id === appointment.barberId);
        const profile = barberProfiles[appointment.barberId];
        return {
          date: new Intl.DateTimeFormat("pl-PL", { day: "2-digit", month: "2-digit" })
            .format(dateFromKey(appointment.dateKey)),
          time: appointment.startTime,
          client: appointment.clientName,
          service: appointment.serviceName,
          barber: profile?.displayName || barber?.name || "Barber",
        };
      });
    void BnbAndroidWidget.updateUpcomingVisits({ visits }).catch(() => undefined);
  }, [activeUser, allAdminAppointments, barberProfiles, calendarDataReady, isAdmin, teamMembers]);

  useEffect(() => {
    persistViewMemory();
  }, [persistViewMemory]);

  useEffect(() => {
    window.addEventListener("pagehide", persistViewMemory);
    return () => window.removeEventListener("pagehide", persistViewMemory);
  }, [persistViewMemory]);

  useEffect(() => {
    if (!activeUser || !sessionContext) {
      setTeamMembers([]);
      return undefined;
    }

    if (!isOwner && sessionContext.role !== "barber") return undefined;

    const teamPath = isOwner ? "team/barbers" : `team/barbers/${sessionContext.barberId}`;
    const teamRef = ref(realtimeDb, teamPath);
    return onValue(teamRef, (snapshot) => {
      const snapshotValue = snapshot.val() as
        | Record<string, Partial<BarberProfile>>
        | Partial<BarberProfile>
        | null;
      const value = isOwner
        ? (snapshotValue as Record<string, Partial<BarberProfile>> | null)
        : snapshotValue
          ? { [sessionContext.barberId]: snapshotValue as Partial<BarberProfile> }
          : null;
      if (!value) {
        return;
      }

      const loadedMembers = orderTeamEntries(Object.entries(value)).map(([id, member], index) =>
        normalizeTeamMember(id, member, index),
      );
      setTeamMembers((current) =>
        isOwner
          ? loadedMembers
          : current.map((member) =>
              member.id === sessionContext.barberId ? loadedMembers[0] : member,
            ),
      );
      const signedInMember = loadedMembers.find(
        (member) => member.id === sessionContext.barberId,
      );
      if (
        sessionContext?.role === "barber" &&
        signedInMember?.active === false
      ) {
        setSessionContext({
          role: "client",
          assignedRole: "barber",
          active: false,
          isAdmin: false,
          isOwner: false,
          barberId: "",
          access: noBarberAccess,
        });
        setStep("booking");
      } else if (sessionContext.role === "barber" && signedInMember) {
        setSessionContext((current) =>
          current?.role === "barber" &&
          barberAdminSections.some(
            (section) => current.access[section] !== signedInMember.access[section],
          )
            ? { ...current, access: signedInMember.access }
            : current,
        );
      }
    }, () => {
      void refreshClientAppointmentData();
    });
  }, [activeUser, isOwner, refreshClientAppointmentData, sessionContext]);

  useEffect(() => {
    if (!activeUser) {
      setAppointments([]);
      setAllAdminAppointments([]);
      setOwnClientAppointments([]);
      setClientRecords([]);
      setClientWaitlistEntries([]);
      setAllAdminWaitlistEntries([]);
      setWaitlistDialogOpen(false);
      setPendingWaitlistSelection(null);
      return undefined;
    }

  }, [activeUser]);

  useEffect(() => {
    if (!activeUser) {
      setBarberProfiles({});
      return undefined;
    }

    setBarberProfiles({});
    const visibleProfiles = isBarber && step === "admin"
      ? teamMembers.filter((barber) => barber.id === signedInBarberId)
      : teamMembers;
    // The whole profile (with the barber's phone and e-mail) is for the owner and for the barber himself;
    // everyone else gets the public fields only, which is all the database allows them to read.
    const canReadWholeProfile = Boolean(isOwner) || (isBarber && step === "admin");
    const unsubscribeProfiles = visibleProfiles.map((barber) =>
      listenToBarberProfile(realtimeDb, barber.id, canReadWholeProfile, (profile) => {
        setBarberProfiles((current) => ({
          ...current,
          [barber.id]: normalizeBarberDetails(profile as Partial<BarberDetails> | null),
        }));
      }),
    );

    return () => unsubscribeProfiles.forEach((unsubscribe) => unsubscribe());
  }, [activeUser, isBarber, isOwner, signedInBarberId, step, teamMembers]);

  useEffect(() => {
    const defaultProfile = teamMembers.find((barber) => barber.id === activeBarberId);
    setProfileDraft({
      ...activeBarberProfile,
      displayName: activeBarberProfile.displayName || defaultProfile?.name || "",
      photoUrl: activeBarberProfile.photoUrl,
    });
    setProfileFeedback(null);
  }, [activeBarberId, activeBarberProfile, teamMembers]);

  useEffect(() => {
    if (!activeUser || !pendingNotificationAppointmentId) return;

    const adminAppointment = allAdminAppointments.find(
      (item) => item.id === pendingNotificationAppointmentId,
    );
    const clientAppointment = ownClientAppointments.find(
      (item) =>
        item.id === pendingNotificationAppointmentId && item.userId === activeUser.uid,
    );
    const appointment = adminAppointment ?? clientAppointment;
    if (!appointment) return;

    if (isAdmin && adminAppointment) {
      setSelectedBarberId(appointment.barberId);
      setAdminSection("schedule");
      setAdminWorkspaceTab("schedule");
      setAdminSelectedKey(appointment.dateKey);
      setAdminEditDraft({
        dateKey: appointment.dateKey,
        startTime: appointment.startTime,
        price: getAppointmentPriceInputValue(appointment),
      });
      setAdminEditAppointmentId(appointment.id);
      setStep("admin");
    } else {
      setClientAppointmentId(appointment.id);
    }
    setPendingNotificationAppointmentId("");
    const url = new URL(window.location.href);
    url.searchParams.delete("appointment");
    url.searchParams.delete("event");
    url.searchParams.delete("reminder");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [activeUser, allAdminAppointments, isAdmin, ownClientAppointments, pendingNotificationAppointmentId]);

  useEffect(() => {
    if (!activeUser || !pendingAdminWaitlistSelection || !sessionReady) return;

    const clearWaitlistUrl = () => {
      const url = new URL(window.location.href);
      ["waitlist", "barber", "event"].forEach((key) => url.searchParams.delete(key));
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    };

    if (!isAdmin) {
      setPendingAdminWaitlistSelection(null);
      clearWaitlistUrl();
      return;
    }

    setSelectedBarberId(pendingAdminWaitlistSelection.barberId);
    setAdminSection("schedule");
    setAdminWorkspaceTab("upcoming");
    setStep("admin");
    setPendingAdminWaitlistSelection(null);
    clearWaitlistUrl();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = document.getElementById("admin-waitlist-title");
        if (!target) return;
        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "start",
        });
      });
    });
  }, [activeUser, isAdmin, pendingAdminWaitlistSelection, sessionReady]);

  useEffect(() => {
    if (!activeUser || !pendingWaitlistSelection || !sessionReady) return;
    const entry = clientWaitlistEntries.find(
      (item) => item.id === pendingWaitlistSelection.waitlistId,
    );
    const clearWaitlistUrl = () => {
      const url = new URL(window.location.href);
      ["waitlist", "barber", "service", "date", "time", "event"].forEach((key) =>
        url.searchParams.delete(key),
      );
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    };

    const opensDay = pendingWaitlistSelection.startTime === "";
    if (!opensDay && (!entry?.offer || Number(entry.offer.expiresAt) <= currentDate.getTime())) {
      setWaitlistFeedback({
        kind: "error",
        message: "Ta oferta już wygasła. Nadal powiadomimy Cię o kolejnym pasującym terminie.",
      });
      setPendingWaitlistSelection(null);
      clearWaitlistUrl();
      return;
    }
    if (selectedBarberId !== pendingWaitlistSelection.barberId) {
      setSelectedBarberId(pendingWaitlistSelection.barberId);
      setSelectedServiceId("");
      setSelectedTime("");
      return;
    }
    if (!serviceCatalogReady) return;
    if (!services.some((service) => service.id === pendingWaitlistSelection.serviceId)) {
      setWaitlistFeedback({ kind: "error", message: "Wybrana usługa nie jest już dostępna." });
      setPendingWaitlistSelection(null);
      clearWaitlistUrl();
      return;
    }
    if (
      selectedServiceId !== pendingWaitlistSelection.serviceId ||
      selectedKey !== pendingWaitlistSelection.dateKey
    ) {
      const offerDate = dateFromKey(pendingWaitlistSelection.dateKey);
      setSelectedServiceId(pendingWaitlistSelection.serviceId);
      setVisibleMonth(new Date(offerDate.getFullYear(), offerDate.getMonth(), 1));
      setSelectedKey(pendingWaitlistSelection.dateKey);
      setSelectedTime("");
      return;
    }
    if (opensDay) {
      setWizardOpen(true);
      setSalonOpen(false);
      setBookingWizardStep(3);
      setPendingWaitlistSelection(null);
      clearWaitlistUrl();
      return;
    }
    if (!entry || !availableTimes.includes(pendingWaitlistSelection.startTime)) return;

    setSelectedTime(pendingWaitlistSelection.startTime);
    setForm({ fullName: entry.clientName, phone: entry.phone });
    setBookingWizardStep(5);
    setPendingWaitlistSelection(null);
    clearWaitlistUrl();
    window.requestAnimationFrame(() => {
      const target = bookingTimeRef.current;
      if (!target) return;
      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    });
  }, [
    activeUser,
    availableTimes,
    clientWaitlistEntries,
    currentDate,
    pendingWaitlistSelection,
    selectedBarberId,
    selectedKey,
    selectedServiceId,
    serviceCatalogReady,
    services,
    sessionReady,
  ]);

  useEffect(() => {
    if (!isSaving && calendarDataReady && serviceCatalogReady && selectedTime && !availableTimes.includes(selectedTime)) {
      setSelectedTime("");
    }
  }, [availableTimes, selectedTime, calendarDataReady, serviceCatalogReady, isSaving]);

  useEffect(() => {
    if (wizardOpen || isSaving || !calendarDataReady || !serviceCatalogReady) return;
    const currentSelection = days.find((day) => dayKey(day.date) === selectedKey);
    if (currentSelection?.freeSlots) return;

    const firstAvailableDay =
      days.find((day) => day.monthOffset === 0 && day.freeSlots > 0) ??
      days.find((day) => day.freeSlots > 0);
    if (firstAvailableDay) setSelectedKey(dayKey(firstAvailableDay.date));
  }, [days, selectedKey, calendarDataReady, serviceCatalogReady, wizardOpen, isSaving]);

  useEffect(() => {
    if (!serviceCatalogReady) return;
    if (!services.some((service) => service.id === selectedServiceId)) {
      setSelectedServiceId(services[0]?.id ?? "");
      setSelectedTime("");
    }

    if (!services.some((service) => service.id === manualBookingDraft.serviceId)) {
      setManualBookingDraft((current) => ({
        ...current,
        serviceId: services[0]?.id ?? "",
      }));
    }
  }, [manualBookingDraft.serviceId, selectedServiceId, services, serviceCatalogReady]);

  useEffect(() => {
    if (
      !repeatBookingIntent ||
      activeBarberId !== repeatBookingIntent.barberId ||
      !serviceCatalogReady
    ) {
      return;
    }

    const matchingService =
      services.find((service) => service.id === repeatBookingIntent.serviceId) ??
      services.find(
        (service) =>
          service.name.trim().toLocaleLowerCase("pl") ===
            repeatBookingIntent.serviceName.trim().toLocaleLowerCase("pl") &&
          service.durationMinutes === repeatBookingIntent.durationMinutes,
      );
    if (matchingService) {
      setSelectedServiceId(matchingService.id);
      setBookingWizardStep(2);
      setBookingError("");
    } else {
      setSelectedServiceId("");
      setBookingWizardStep(1);
      setBookingError("Poprzednia usługa nie jest już dostępna. Wybierz usługę z aktualnej oferty.");
    }
    setRepeatBookingIntent(null);
  }, [activeBarberId, repeatBookingIntent, serviceCatalogReady, services]);

  useEffect(() => {
    if (!reschedulingAppointment || reschedulingAppointment.barberId !== activeBarberId) return;

    const matchingService =
      services.find((service) => service.name === reschedulingAppointment.serviceName) ??
      services.find(
        (service) => service.durationMinutes === reschedulingAppointment.durationMinutes,
      );
    if (matchingService && matchingService.id !== selectedServiceId) {
      setSelectedServiceId(matchingService.id);
    }
  }, [activeBarberId, reschedulingAppointment, selectedServiceId, services]);

  useEffect(() => {
    if (step === "admin" && !isAdmin) {
      setStep("booking");
    }
  }, [isAdmin, step]);

  useEffect(() => {
    if (step !== "admin" || isOwner || !isBarber) return;
    if (adminSection === "schedule" && canAccessAdminWorkspace) {
      if (adminWorkspaceTab === "schedule" && !canAccessAdminSchedule) {
        setAdminWorkspaceTab("upcoming");
      } else if (adminWorkspaceTab === "clients" && !canAccessAdminClients) {
        setAdminWorkspaceTab("upcoming");
      }
      return;
    }
    if (adminSection === "work" && canAccessAdminWorkWorkspace) {
      if (workWorkspaceTab === "days" && !canAccessAdminWork) {
        setWorkWorkspaceTab("services");
      } else if (workWorkspaceTab === "services" && !canAccessAdminServices) {
        setWorkWorkspaceTab("days");
      }
      return;
    }
    if (
      adminSection !== "team" &&
      adminSection !== "schedule" &&
      signedInBarberAccess[adminSection]
    ) {
      return;
    }

    const firstAllowedSection: AdminSection | undefined = canAccessAdminWorkspace
      ? "schedule"
      : standaloneAdminSections.find((section) =>
          section === "work"
            ? signedInBarberAccess.work || signedInBarberAccess.services
            : signedInBarberAccess[section],
        );
    if (firstAllowedSection) {
      setAdminSection(firstAllowedSection);
      if (firstAllowedSection === "schedule") setAdminWorkspaceTab("upcoming");
      if (firstAllowedSection === "work") {
        setWorkWorkspaceTab(signedInBarberAccess.work ? "days" : "services");
      }
    } else {
      setStep("booking");
    }
  }, [
    adminSection,
    adminWorkspaceTab,
    canAccessAdminClients,
    canAccessAdminSchedule,
    canAccessAdminServices,
    canAccessAdminWork,
    canAccessAdminWorkWorkspace,
    canAccessAdminWorkspace,
    isBarber,
    isOwner,
    signedInBarberAccess,
    step,
    workWorkspaceTab,
  ]);

  useEffect(() => {
    if (visibleStep !== "success") return undefined;
    setSuccessReady(false);
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setSuccessReady(true), prefersReducedMotion ? 80 : 900);
    return () => window.clearTimeout(timer);
  }, [visibleStep]);

  useEffect(() => {
    if (visibleStep === "admin" || visibleStep === "booking") return;
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "auto" }));
  }, [visibleStep]);

  // The effect below depends on these flags, never on the objects themselves. Typing in a dialog
  // (or a background sync) replaces those objects, and re-running the effect would give focus back
  // to the opener, which closes the phone keyboard after every single character.
  const hasSelectedClientAppointment = Boolean(selectedClientAppointment);
  const hasPendingClientCancellation = Boolean(pendingClientCancellation);
  const hasSelectedAdminEditAppointment = Boolean(selectedAdminEditAppointment);
  const hasSelectedAdminClient = Boolean(selectedAdminClient);
  const hasClientDialog = Boolean(clientDialog);
  const hasSmsComposer = Boolean(smsComposer);

  useEffect(() => {
    const clientModalOpen =
      clientAppointmentsListOpen ||
      (hasSelectedClientAppointment && visibleStep !== "admin") ||
      hasPendingClientCancellation ||
      hasSelectedAdminEditAppointment ||
      hasSelectedAdminClient ||
      Boolean(pendingClientRemovalId) ||
      hasClientDialog ||
      hasSmsComposer ||
      waitlistDialogOpen;
    if (!clientModalOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    const focusableSelector =
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusTopOverlay = () => {
      const overlays = Array.from(
        document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]'),
      );
      const overlay = overlays.at(-1);
      overlay?.querySelector<HTMLElement>(focusableSelector)?.focus();
    };
    const focusFrame = window.requestAnimationFrame(focusTopOverlay);
    const closeTopOverlay = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        const overlays = Array.from(
          document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]'),
        );
        const overlay = overlays.at(-1);
        const focusable = overlay
          ? Array.from(overlay.querySelectorAll<HTMLElement>(focusableSelector)).filter(
              (element) => element.offsetParent !== null,
            )
          : [];
        if (focusable.length > 0) {
          const first = focusable[0];
          const last = focusable.at(-1)!;
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (event.key !== "Escape") return;

      if (waitlistDialogOpen) {
        setWaitlistDialogOpen(false);
      } else if (pendingClientRemovalId) {
        setPendingClientRemovalId(null);
      } else if (hasPendingClientCancellation) {
        setPendingClientCancellationId(null);
      } else if (hasSmsComposer) {
        setSmsComposer(null);
      } else if (hasSelectedAdminEditAppointment) {
        setAdminEditAppointmentId(null);
      } else if (hasClientDialog) {
        setClientDialog(null);
      } else if (hasSelectedAdminClient) {
        setSelectedAdminClientId(null);
      } else if (hasSelectedClientAppointment) {
        setClientAppointmentId(null);
      } else {
        setClientAppointmentsListOpen(false);
      }
    };

    window.addEventListener("keydown", closeTopOverlay);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeTopOverlay);
      previouslyFocused?.focus();
    };
  }, [
    clientAppointmentsListOpen,
    hasClientDialog,
    hasPendingClientCancellation,
    pendingClientRemovalId,
    hasSelectedAdminClient,
    hasSelectedAdminEditAppointment,
    hasSelectedClientAppointment,
    hasSmsComposer,
    visibleStep,
    waitlistDialogOpen,
  ]);

  const shiftMonth = (direction: -1 | 1) => {
    if (direction === -1 && !canShiftToPreviousMonth) return;
    setSelectedTime("");
    setVisibleMonth(
      (current) => new Date(current.getFullYear(), current.getMonth() + direction, 1),
    );
  };

  const scrollToBookingSection = (target: HTMLElement | null) => {
    if (!target) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
  };

  const beginCalendarGesture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    calendarGestureRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events do not always expose an active pointer to capture.
    }
  };

  const endCalendarGesture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = calendarGestureRef.current;
    calendarGestureRef.current = null;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - gesture.x;
    const deltaY = event.clientY - gesture.y;
    if (Math.abs(deltaX) < 52 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;

    calendarSwipeConsumedRef.current = true;
    shiftMonth(deltaX < 0 ? 1 : -1);
    window.setTimeout(() => {
      calendarSwipeConsumedRef.current = false;
    }, 0);
  };

  const beginSheetGesture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    sheetGestureRef.current = { pointerId: event.pointerId, y: event.clientY };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The gesture still works when pointer capture is unavailable.
    }
  };

  const endSheetGesture = (
    event: ReactPointerEvent<HTMLDivElement>,
    dismiss: () => void,
  ) => {
    const gesture = sheetGestureRef.current;
    sheetGestureRef.current = null;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (event.clientY - gesture.y >= 72) dismiss();
  };

  const selectNearestFreeSlot = () => {
    if (!nearestFreeSlot) return;

    setVisibleMonth(
      new Date(nearestFreeSlot.date.getFullYear(), nearestFreeSlot.date.getMonth(), 1),
    );
    setSelectedKey(nearestFreeSlot.dateKey);
    setSelectedTime(nearestFreeSlot.time);
    window.requestAnimationFrame(() => scrollToBookingSection(bookingTimeRef.current));
  };

  const updateForm = (field: keyof FormState, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: field === "phone" ? formatPhoneNumber(value) : value,
    }));
  };

  const updateAvailabilityDraft = (field: "startTime" | "endTime", value: string) => {
    setWorkFeedback(null);
    setPendingAvailabilityRemovalKey(null);
    setAvailabilityDraft((current) => {
      const nextDraft = { ...current, [field]: value };

      if (timeToMinutes(nextDraft.startTime) >= timeToMinutes(nextDraft.endTime)) {
        nextDraft.endTime = minutesToTime(
          Math.min(timeToMinutes(nextDraft.startTime) + 15, timeToMinutes("22:00")),
        );
      }

      return nextDraft;
    });
  };

  const changeAvailabilityDates = (dates: string[]) => {
    setWorkFeedback(null);
    setPendingAvailabilityRemovalKey(null);
    setAvailabilityDraft((current) => ({ ...current, dates }));
  };

  const resetAvailabilityEditor = () => {
    setEditingAvailabilityKey(null);
    setPendingAvailabilityRemovalKey(null);
    setAvailabilityDraft({
      dates: [],
      startTime: defaultAvailabilityTimes.startTime,
      endTime: defaultAvailabilityTimes.endTime,
    });
  };

  const addAvailabilityRange = async () => {
    if (!canSaveAvailability || isWorkSaving) return;

    const availabilityUpdates = Object.fromEntries(
      availabilityDraftKeys.map((key) => [
        key,
        {
          id: key,
          barberId: activeBarberId,
          dateKey: key,
          startTime: availabilityDraft.startTime,
          endTime: availabilityDraft.endTime,
        },
      ]),
    );

    try {
      setIsWorkSaving(true);
      setWorkFeedback(null);
      const nextAvailability = {
        ...workSettings.availability,
        ...availabilityUpdates,
      };
      if (editingAvailabilityKey && !availabilityDraftKeys.includes(editingAvailabilityKey)) {
        delete nextAvailability[editingAvailabilityKey];
      }
      setBarberWorkSettings((current) => ({ ...current, availability: nextAvailability }));
      showActionFeedback("save_availability", "pending", "Zapisuję dostępność…");
      await set(
        ref(realtimeDb, `barbers/${activeBarberId}/workSettings/availability`),
        nextAvailability,
      );
      setWorkFeedback({
        kind: "success",
        message:
          availabilityDraftKeys.length === 1
            ? "Dostępność została zapisana."
            : `Zapisano ${availabilityDraftKeys.length} dni dostępności.`,
      });
      showActionFeedback("save_availability", "success", "Dostępność została zapisana.");
      setEditingAvailabilityKey(null);
      setAvailabilityDraft((current) => ({ ...current, dates: [] }));
    } catch {
      setBarberWorkSettings((current) => ({
        ...current,
        availability: workSettings.availability,
      }));
      setWorkFeedback({ kind: "error", message: "Nie udało się zapisać dostępności." });
      showActionFeedback("save_availability", "error", "Nie udało się zapisać dostępności.");
    } finally {
      setIsWorkSaving(false);
    }
  };

  const beginAvailabilityEdit = (windowItem: AvailabilityWindow) => {
    setEditingAvailabilityKey(windowItem.dateKey);
    setPendingAvailabilityRemovalKey(null);
    setWorkFeedback(null);
    setAvailabilityDraft({
      dates: [windowItem.dateKey],
      startTime: windowItem.startTime,
      endTime: windowItem.endTime,
    });
    window.requestAnimationFrame(() => {
      document
        .getElementById("availability-maker")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const removeAvailabilityDate = async (dateKeyValue: string) => {
    if (pendingAvailabilityRemovalKey !== dateKeyValue) {
      setPendingAvailabilityRemovalKey(dateKeyValue);
      setWorkFeedback(null);
      return;
    }

    try {
      setIsWorkSaving(true);
      const nextAvailability = { ...workSettings.availability };
      delete nextAvailability[dateKeyValue];
      setBarberWorkSettings((current) => ({ ...current, availability: nextAvailability }));
      showActionFeedback("remove_availability", "pending", "Usuwam dzień dostępności…");
      await set(
        ref(realtimeDb, `barbers/${activeBarberId}/workSettings/availability`),
        nextAvailability,
      );
      if (editingAvailabilityKey === dateKeyValue) resetAvailabilityEditor();
      setPendingAvailabilityRemovalKey(null);
      setWorkFeedback({ kind: "success", message: "Dzień został usunięty z dostępności." });
      showActionFeedback("remove_availability", "success", "Dzień dostępności został usunięty.");
    } catch {
      setBarberWorkSettings((current) => ({
        ...current,
        availability: workSettings.availability,
      }));
      setWorkFeedback({ kind: "error", message: "Nie udało się usunąć tego dnia." });
      showActionFeedback("remove_availability", "error", "Nie udało się usunąć tego dnia.");
    } finally {
      setIsWorkSaving(false);
    }
  };

  const removeAvailabilityMonth = async (monthKey: string) => {
    if (isWorkSaving) return;
    const monthDateKeys = availabilityWindows
      .filter((windowItem) => windowItem.dateKey.startsWith(monthKey))
      .map((windowItem) => windowItem.dateKey);
    if (monthDateKeys.length === 0) return;

    if (!(await confirmAction({
      title: `Usunąć ${monthDateKeys.length} ${monthDateKeys.length === 1 ? "dzień" : "dni"} z tego miesiąca?`,
      message: "Klienci nie zobaczą już tych dni jako dostępnych. Umówione wizyty zostaną bez zmian.",
      confirmLabel: "Usuń dni", tone: "danger",
    }))) return;

    try {
      setIsWorkSaving(true);
      const nextAvailability = { ...workSettings.availability };
      monthDateKeys.forEach((key) => delete nextAvailability[key]);
      setBarberWorkSettings((current) => ({ ...current, availability: nextAvailability }));
      showActionFeedback("remove_availability", "pending", "Usuwam dni dostępności…");
      await set(
        ref(realtimeDb, `barbers/${activeBarberId}/workSettings/availability`),
        nextAvailability,
      );
      if (editingAvailabilityKey && monthDateKeys.includes(editingAvailabilityKey)) {
        resetAvailabilityEditor();
      }
      setPendingAvailabilityRemovalKey(null);
      setWorkFeedback({ kind: "success", message: "Dni z tego miesiąca zostały usunięte." });
      showActionFeedback("remove_availability", "success", "Dni z tego miesiąca zostały usunięte.");
    } catch {
      setBarberWorkSettings((current) => ({
        ...current,
        availability: workSettings.availability,
      }));
      setWorkFeedback({ kind: "error", message: "Nie udało się usunąć dni z tego miesiąca." });
      showActionFeedback("remove_availability", "error", "Nie udało się usunąć dni z tego miesiąca.");
    } finally {
      setIsWorkSaving(false);
    }
  };

  const openSelectedDayInWorkEditor = () => {
    setAvailabilityDraft((current) => ({ ...current, dates: [adminSelectedKey] }));
    setEditingAvailabilityKey(null);
    setWorkFeedback(null);
    setAdminSection("work");
    setWorkWorkspaceTab("days");
  };

  const updateServiceDraft = (field: "name" | "price" | "durationMinutes", value: string) => {
    setServiceDraft((current) => ({
      ...current,
      [field]: field === "durationMinutes" ? value.replace(/\D/g, "").slice(0, 3) : value,
    }));
  };

  const addServiceAddon = () => setServiceDraft((current) => ({
    ...current,
    addons: [...current.addons, { id: crypto.randomUUID(), name: "", price: "", durationMinutes: "10" }],
  }));
  const updateServiceAddon = (id: string, field: "name" | "price" | "durationMinutes", value: string) =>
    setServiceDraft((current) => ({
      ...current,
      addons: current.addons.map((addon) => addon.id === id
        ? { ...addon, [field]: field === "durationMinutes" ? value.replace(/\D/g, "").slice(0, 3) : value }
        : addon),
    }));
  const removeServiceAddon = (id: string) => setServiceDraft((current) => ({
    ...current,
    addons: current.addons.filter((addon) => addon.id !== id),
  }));
  const setAllowMultipleServiceAddons = (allow: boolean) =>
    setServiceDraft((current) => ({ ...current, allowMultipleAddons: allow }));

  const resetServiceDraft = () => {
    setEditingServiceId(null);
    setServiceDraft({
      name: "",
      price: "",
      durationMinutes: "60",
      addons: [],
      allowMultipleAddons: false,
    });
  };

  const editService = (service: Service) => {
    setEditingServiceId(service.id);
    setServiceDraft({
      name: service.name,
      price: String(getServicePriceValue(service.price) || ""),
      durationMinutes: String(service.durationMinutes),
      addons: (service.addons ?? []).map((addon) => ({ ...addon, durationMinutes: String(addon.durationMinutes) })),
      allowMultipleAddons: service.allowMultipleAddons === true,
    });
    setAdminSection("work");
    setWorkWorkspaceTab("services");
  };

  const saveService = async (): Promise<boolean> => {
    if (!canSaveService || isSaving) return false;

    const durationMinutes = Math.max(15, Math.round(Number(serviceDraft.durationMinutes) / 15) * 15);
    const serviceId = editingServiceId ?? createServiceId(serviceDraft.name);
    const nextService: Service = {
      id: serviceId,
      barberId: activeBarberId,
      name: serviceDraft.name.trim(),
      price: formatServicePrice(serviceDraft.price),
      durationMinutes,
      addons: serviceDraft.addons
        .filter((addon) => addon.name.trim() && getServicePriceValue(addon.price) > 0)
        .map((addon) => ({
          id: addon.id,
          name: addon.name.trim(),
          price: formatServicePrice(addon.price),
          durationMinutes: Math.max(0, Math.round(Number(addon.durationMinutes) / 5) * 5),
        })),
      allowMultipleAddons: serviceDraft.allowMultipleAddons,
      order: editingService?.order ?? services.length,
    };
    const nextServices = editingServiceId
      ? services.map((service) => (service.id === editingServiceId ? nextService : service))
      : [...services, nextService];

    try {
      setIsSaving(true);
      setWorkFeedback(null);
      setBarberServices(nextServices);
      showActionFeedback("save_service", "pending", "Zapisuję usługę…");
      await set(
        ref(realtimeDb, `barbers/${activeBarberId}/services`),
        servicesToRecord(nextServices, activeBarberId),
      );
      if (!editingServiceId) {
        setSelectedServiceId(serviceId);
      }
      resetServiceDraft();
      setWorkFeedback({ kind: "success", message: "Usługa została zapisana." });
      showActionFeedback("save_service", "success", "Usługa została zapisana.");
      return true;
    } catch {
      setBarberServices(barberServices);
      setWorkFeedback({ kind: "error", message: "Nie udało się zapisać usługi." });
      showActionFeedback("save_service", "error", "Nie udało się zapisać usługi.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const deleteService = async (serviceId: string) => {
    if (services.length <= 1 || isSaving) return;

    const service = services.find((item) => item.id === serviceId);
    if (!(await confirmAction({
      title: `Usunąć usługę ${service?.name ?? ""}?`,
      message: "Usługa zniknie z oferty. Wizyty, które już ją mają, pozostaną bez zmian.",
      confirmLabel: "Usuń usługę", tone: "danger",
    }))) return;

    const nextServices = services.filter((service) => service.id !== serviceId);

    try {
      setIsSaving(true);
      setWorkFeedback(null);
      setBarberServices(nextServices);
      showActionFeedback(`delete_service:${serviceId}`, "pending", "Usuwam usługę…");
      await set(
        ref(realtimeDb, `barbers/${activeBarberId}/services`),
        servicesToRecord(nextServices, activeBarberId),
      );
      if (selectedServiceId === serviceId) {
        setSelectedServiceId(nextServices[0]?.id ?? "");
        setSelectedAddonIds([]);
        setSelectedTime("");
      }
      if (editingServiceId === serviceId) {
        resetServiceDraft();
      }
      setWorkFeedback({ kind: "success", message: "Usługa została usunięta." });
      showActionFeedback(`delete_service:${serviceId}`, "success", "Usługa została usunięta.");
    } catch {
      setBarberServices(barberServices);
      setWorkFeedback({ kind: "error", message: "Nie udało się usunąć usługi." });
      showActionFeedback(`delete_service:${serviceId}`, "error", "Nie udało się usunąć usługi.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleProfilePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setProfileFeedback(null);
    if (!file.type.startsWith("image/")) {
      setProfileFeedback({ kind: "error", message: "Wybierz plik graficzny." });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setProfileFeedback({ kind: "error", message: "Zdjęcie może mieć maksymalnie 10 MB." });
      return;
    }
    // The barber picks the visible part of the photo in the cropper; the result lands in the draft.
    setCropFile(file);
  };

  const saveBarberProfile = async () => {
    if (profileDraft.instagram.trim() && !instagramUrl(profileDraft.instagram)) {
      setProfileFeedback({ kind: "error", message: "Wpisz nazwę konta lub poprawny link do profilu na Instagramie." });
      return;
    }
    const previousProfile = barberProfiles[activeBarberId] ?? emptyBarberDetails;
    const profile = normalizeBarberDetails({
      ...profileDraft,
      displayName:
        profileDraft.displayName ||
        teamMembers.find((barber) => barber.id === activeBarberId)?.name ||
        "Barber",
      phone: formatPhoneNumber(getPhoneDigits(profileDraft.phone)),
      email: profileDraft.email.toLocaleLowerCase("pl"),
      instagram: instagramUrl(profileDraft.instagram).replace("https://www.instagram.com/", "").replace(/\/$/, ""),
      updatedAt: Date.now(),
    });

    try {
      setIsProfileSaving(true);
      setProfileFeedback(null);
      setBarberProfiles((current) => ({ ...current, [activeBarberId]: profile }));
      showActionFeedback("save_profile", "pending", "Zapisuję profil…");
      await set(ref(realtimeDb, `barbers/${activeBarberId}/profile`), profile);
      setProfileFeedback({ kind: "success", message: "Profil został zapisany." });
      showActionFeedback("save_profile", "success", "Profil został zapisany.");
    } catch {
      setBarberProfiles((current) => ({ ...current, [activeBarberId]: previousProfile }));
      setProfileFeedback({ kind: "error", message: "Nie udało się zapisać profilu." });
      showActionFeedback("save_profile", "error", "Nie udało się zapisać profilu.");
    } finally {
      setIsProfileSaving(false);
    }
  };

  const openOwnerBarberPanel = (
    barberId: string,
    section: AdminSection = "schedule",
  ) => {
    setSelectedBarberId(barberId);
    setAdminSection(section);
    if (section === "schedule") {
      setAdminWorkspaceTab("upcoming");
    }
    setAdminSelectedKey(dayKey(today));
    setClientSearch("");
    setClientFilter("all");
    setClientFeedback(null);
    setWorkFeedback(null);
  };

  const returnFromAdminPanel = () => {
    if (isOwner && selectedBarberId) {
      setSelectedBarberId(null);
      return;
    }

    setStep("booking");
    setSalonOpen(true);
  };

  const openTeamMemberCreateDialog = () => {
    setTeamMemberDraft({ name: "", email: "" });
    setTeamFeedback(null);
    setTeamDialogMemberId(NEW_TEAM_MEMBER_ID);
  };

  // A barber who never signed in has nothing to lose: the card and its empty profile are simply removed.
  const removeTeamInvite = async (member: BarberProfile) => {
    if (!isOwner || isTeamSaving || member.userId) return;
    if (!(await confirmAction({
      title: `Usunąć zaproszenie dla ${member.name}?`,
      message: "Barber nie zalogował się jeszcze do panelu, więc nic nie zostanie utracone. Zaproszenie możesz dodać ponownie.",
      confirmLabel: "Usuń zaproszenie", cancelLabel: "Zostaw", tone: "danger",
    }))) return;
    try {
      setIsTeamSaving(true);
      setTeamFeedback(null);
      showActionFeedback("remove_team_invite", "pending", "Usuwam zaproszenie…");
      await update(ref(realtimeDb), {
        [`team/barbers/${member.id}`]: null,
        [`barbers/${member.id}/profile`]: null,
      });
      setTeamFeedback({ kind: "success", message: "Zaproszenie zostało usunięte." });
      showActionFeedback("remove_team_invite", "success", "Zaproszenie zostało usunięte.");
    } catch {
      setTeamFeedback({ kind: "error", message: "Nie udało się usunąć zaproszenia." });
      showActionFeedback("remove_team_invite", "error", "Nie udało się usunąć zaproszenia.");
    } finally {
      setIsTeamSaving(false);
    }
  };

  // Deleting a barber for good. The server refuses (and says why) when the barber has visits or waiting-list
  // entries: then the account is switched off instead, so the history stays.
  const deleteTeamMemberForGood = async (member: BarberProfile) => {
    if (!isOwner || isTeamSaving) return;
    try {
      setIsTeamSaving(true);
      setTeamFeedback(null);
      showActionFeedback("delete_team_member", "pending", "Usuwam barbera…");
      await deleteTeamMember(member.id);
      setSelectedBarberId((current) => (current === member.id ? null : current));
      setTeamFeedback({ kind: "success", message: `Usunięto: ${member.name}.` });
      showActionFeedback("delete_team_member", "success", `Usunięto: ${member.name}.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nie udało się usunąć barbera.";
      setTeamFeedback({ kind: "error", message });
      showActionFeedback("delete_team_member", "error", message);
    } finally {
      setIsTeamSaving(false);
    }
  };

  // The owner adds a barber by e-mail: a waiting card is saved, and the server links it to the Google account
  // the first time that person signs in with this address (see claimWaitingBarberCard).
  const createTeamMember = async () => {
    const name = teamMemberDraft.name.trim();
    const email = teamMemberDraft.email.trim().toLocaleLowerCase("pl");
    if (name.length < 2 || !isInviteEmail(email)) {
      setTeamFeedback({ kind: "error", message: "Podaj imię wyświetlane oraz poprawny adres e-mail, na który barber się zaloguje." });
      return;
    }
    if (teamMembers.some((member) => member.email === email)) {
      setTeamFeedback({ kind: "error", message: "Ten adres e-mail jest już przypisany do innego barbera." });
      return;
    }

    const now = Date.now();
    const id = makeBarberId(name, teamMembers.map((member) => member.id));
    const member = normalizeTeamMember(id, buildInvitedMember({ id, name, email, index: teamMembers.length, now }) as Partial<BarberProfile>, teamMembers.length);
    try {
      setIsTeamSaving(true);
      setTeamFeedback(null);
      showActionFeedback("save_team_member", "pending", "Dodaję barbera…");
      await update(ref(realtimeDb), {
        [`team/barbers/${id}`]: { ...member, invitedAt: now },
        [`barbers/${id}/profile/displayName`]: name,
        [`barbers/${id}/profile/email`]: email,
        [`barbers/${id}/profile/updatedAt`]: now,
      });
      setTeamDialogMemberId(null);
      const message = `Dodano: ${name}. Niech zaloguje się przez Google na ${email}, a potem włącz jego konto.`;
      setTeamFeedback({ kind: "success", message });
      showActionFeedback("save_team_member", "success", message);
    } catch {
      setTeamFeedback({ kind: "error", message: "Nie udało się dodać barbera." });
      showActionFeedback("save_team_member", "error", "Nie udało się dodać barbera.");
    } finally {
      setIsTeamSaving(false);
    }
  };

  const openTeamMemberEditDialog = (member: BarberProfile) => {
    setTeamMemberDraft({
      name: member.name,
      email: member.email,
    });
    setTeamFeedback(null);
    setTeamDialogMemberId(member.id);
  };

  const saveTeamMember = async () => {
    if (!isOwner || isTeamSaving) return;
    if (teamDialogMemberId === NEW_TEAM_MEMBER_ID) {
      await createTeamMember();
      return;
    }

    const name = teamMemberDraft.name.trim();
    const email = teamMemberDraft.email.trim().toLocaleLowerCase("pl");
    const existingMember = teamDialogMemberId
      ? teamMembers.find((member) => member.id === teamDialogMemberId) ?? null
      : null;

    if (!existingMember) {
      setTeamFeedback({ kind: "error", message: "Nie znaleziono konta barbera." });
      return;
    }

    if (name.length < 2 || (email && !isValidEmail(email))) {
      setTeamFeedback({
        kind: "error",
        message: "Podaj imię oraz poprawny adres e-mail albo pozostaw go pusty.",
      });
      return;
    }
    if (!existingMember.userId && !email) {
      setTeamFeedback({ kind: "error", message: "Ten barber jeszcze się nie zalogował, więc potrzebuje adresu e-mail." });
      return;
    }
    if (email && teamMembers.some((member) => member.id !== existingMember.id && member.email === email)) {
      setTeamFeedback({ kind: "error", message: "Ten adres e-mail jest już przypisany do innego barbera." });
      return;
    }

    const memberId = existingMember.id;
    const memberIndex = Math.max(0, teamMembers.findIndex((member) => member.id === memberId));
    const now = Date.now();
    const member = normalizeTeamMember(
      memberId,
      {
        ...existingMember,
        name,
        label: existingMember.label || `Barber ${memberIndex + 1}`,
        accent: existingMember.accent || (memberIndex % 2 === 0 ? "blue" : "mint"),
        email,
        active: existingMember.active,
        access: existingMember.access,
        createdAt: existingMember.createdAt ?? now,
        updatedAt: now,
      },
      memberIndex,
    );

    try {
      setIsTeamSaving(true);
      setTeamFeedback(null);
      setTeamMembers((current) =>
        current.map((currentMember) => (currentMember.id === memberId ? member : currentMember)),
      );
      showActionFeedback("save_team_member", "pending", "Zapisuję dane barbera…");
      const updates: Record<string, unknown> = {
        [`team/barbers/${memberId}`]: member,
      };
      updates[`barbers/${memberId}/profile/displayName`] = name;
      updates[`barbers/${memberId}/profile/email`] = email;
      updates[`barbers/${memberId}/profile/updatedAt`] = now;
      await update(ref(realtimeDb), updates);
      setTeamDialogMemberId(null);
      setTeamFeedback({ kind: "success", message: "Dane barbera zostały zapisane." });
      showActionFeedback("save_team_member", "success", "Dane barbera zostały zapisane.");
    } catch {
      setTeamMembers((current) =>
        current.map((currentMember) =>
          currentMember.id === memberId ? existingMember : currentMember,
        ),
      );
      setTeamFeedback({ kind: "error", message: "Nie udało się zapisać członka zespołu." });
      showActionFeedback("save_team_member", "error", "Nie udało się zapisać danych barbera.");
    } finally {
      setIsTeamSaving(false);
    }
  };

  // "Może pisać do klientów": off writes `broadcastBlocked: true`, on removes the field again.
  const updateTeamMemberBroadcast = async (member: BarberProfile, allowed: boolean) => {
    if (!isOwner || isTeamSaving) return;
    const change = (blocked: boolean) => setTeamMembers((current) =>
      current.map((currentMember) => {
        if (currentMember.id !== member.id) return currentMember;
        const next = { ...currentMember };
        if (blocked) next.broadcastBlocked = true;
        else delete next.broadcastBlocked;
        return next;
      }));
    try {
      setIsTeamSaving(true);
      setTeamFeedback(null);
      change(!allowed);
      await update(ref(realtimeDb, `team/barbers/${member.id}`), {
        broadcastBlocked: allowed ? null : true,
        updatedAt: serverTimestamp(),
      });
      const message = allowed ? `${member.name} może znowu pisać do klientów.` : `${member.name} nie może już pisać do klientów.`;
      setTeamFeedback({ kind: "success", message });
      showActionFeedback("toggle_team_member", "success", message);
    } catch {
      change(member.broadcastBlocked === true);
      setTeamFeedback({ kind: "error", message: "Nie udało się zmienić uprawnienia." });
      showActionFeedback("toggle_team_member", "error", "Nie udało się zmienić uprawnienia.");
    } finally {
      setIsTeamSaving(false);
    }
  };

  const updateTeamMemberBookingConfirmation = async (
    member: BarberProfile,
    bookingConfirmationMode: "automatic" | "manual",
  ) => {
    if (!isOwner || isTeamSaving || member.bookingConfirmationMode === bookingConfirmationMode) return;
    const previousMode = member.bookingConfirmationMode ?? "automatic";
    setTeamMembers((current) => current.map((item) => item.id === member.id ? { ...item, bookingConfirmationMode } : item));
    try {
      setIsTeamSaving(true);
      setTeamFeedback(null);
      await update(ref(realtimeDb, `team/barbers/${member.id}`), {
        bookingConfirmationMode,
        updatedAt: serverTimestamp(),
      });
      const message = bookingConfirmationMode === "manual"
        ? `Nowe wizyty u ${member.name} wymagają potwierdzenia.`
        : `Nowe wizyty u ${member.name} będą potwierdzane automatycznie.`;
      setTeamFeedback({ kind: "success", message });
      showActionFeedback("team_booking_confirmation", "success", message);
    } catch {
      setTeamMembers((current) => current.map((item) => item.id === member.id ? { ...item, bookingConfirmationMode: previousMode } : item));
      setTeamFeedback({ kind: "error", message: "Nie udało się zmienić sposobu potwierdzania wizyt." });
    } finally {
      setIsTeamSaving(false);
    }
  };

  const updateTeamMemberActive = async (member: BarberProfile, active: boolean) => {
    if (!isOwner || isTeamSaving) return;
    if (!active && !(await confirmAction({
      title: `Wyłączyć konto ${member.name}?`,
      message: "Barber nie zaloguje się do panelu i zniknie ze strony rezerwacji. Umówione wizyty zostaną bez zmian, a konto włączysz z powrotem w każdej chwili.",
      confirmLabel: "Wyłącz konto", cancelLabel: "Zostaw włączone", tone: "danger",
    }))) return;
    try {
      setIsTeamSaving(true);
      setTeamFeedback(null);
      setTeamMembers((current) =>
        current.map((currentMember) =>
          currentMember.id === member.id ? { ...currentMember, active } : currentMember,
        ),
      );
      showActionFeedback("toggle_team_member", "pending", "Aktualizuję konto barbera…");
      await update(ref(realtimeDb, `team/barbers/${member.id}`), {
        active,
        updatedAt: serverTimestamp(),
      });
      setTeamFeedback({ kind: "success", message: "Stan konta został zmieniony." });
      showActionFeedback("toggle_team_member", "success", "Stan konta został zmieniony.");
    } catch {
      setTeamMembers((current) =>
        current.map((currentMember) =>
          currentMember.id === member.id ? member : currentMember,
        ),
      );
      setTeamFeedback({ kind: "error", message: "Nie udało się zmienić stanu konta." });
      showActionFeedback("toggle_team_member", "error", "Nie udało się zmienić stanu konta.");
    } finally {
      setIsTeamSaving(false);
    }
  };

  const updateTeamMemberAccess = async (
    member: BarberProfile,
    section: BarberAdminSection,
    allowed: boolean,
  ) => {
    if (!isOwner || isTeamSaving) return;
    try {
      setIsTeamSaving(true);
      setTeamFeedback(null);
      setTeamMembers((current) =>
        current.map((currentMember) =>
          currentMember.id === member.id
            ? {
                ...currentMember,
                access: { ...currentMember.access, [section]: allowed },
              }
            : currentMember,
        ),
      );
      showActionFeedback("update_team_access", "pending", "Aktualizuję uprawnienia…");
      await update(ref(realtimeDb, `team/barbers/${member.id}`), {
        [`access/${section}`]: allowed,
        updatedAt: serverTimestamp(),
      });
      setTeamFeedback({ kind: "success", message: "Uprawnienia zostały zapisane." });
      showActionFeedback("update_team_access", "success", "Uprawnienia zostały zapisane.");
    } catch {
      setTeamMembers((current) =>
        current.map((currentMember) =>
          currentMember.id === member.id ? member : currentMember,
        ),
      );
      setTeamFeedback({ kind: "error", message: "Nie udało się zmienić zakresu dostępu." });
      showActionFeedback("update_team_access", "error", "Nie udało się zapisać uprawnień.");
    } finally {
      setIsTeamSaving(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      if (wizardOpen) sessionStorage.setItem("bnb-booking-intent", "open");
      if (wizardOpen && bookingBarberIntent) sessionStorage.setItem("bnb-booking-barber", bookingBarberIntent);
    }
    catch { /* Booking can still continue after popup sign-in. */ }
    setAuthError("");
    setIsSigningIn(true);

    try {
      const firebaseAuth = getAuth(firebaseApp);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });

      if (Capacitor.isNativePlatform()) {
        const result = await FirebaseAuthentication.signInWithGoogle();
        const idToken = result.credential?.idToken;
        if (!idToken) throw new Error("Nie udało się uzyskać tokenu logowania Google.");
        await signInWithCredential(firebaseAuth, GoogleAuthProvider.credential(idToken));
        return;
      }

      const useRedirect = shouldUseRedirectSignIn(window.navigator);

      if (useRedirect) {
        await signInWithGoogleRedirect(firebaseAuth, provider);
      } else {
        await signInWithPopup(firebaseAuth, provider);
      }
    } catch (error) {
      const errorCode = (error as { code?: string }).code;
      if (shouldFallbackToRedirect(errorCode)) {
        try {
          const firebaseAuth = getAuth(firebaseApp);
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: "select_account" });
          await signInWithGoogleRedirect(firebaseAuth, provider);
          return;
        } catch (redirectError) {
          setAuthError(
            getGoogleSignInErrorMessage((redirectError as { code?: string }).code),
          );
        }
      } else if (
        errorCode !== "auth/popup-closed-by-user" &&
        errorCode !== "auth/cancelled-popup-request"
      ) {
        setAuthError(getGoogleSignInErrorMessage(errorCode));
      }
    } finally {
      setIsSigningIn(false);
      try {
        sessionStorage.removeItem("bnb-booking-intent");
        sessionStorage.removeItem("bnb-booking-barber");
      } catch { /* Optional storage. */ }
    }
  };

  const handleSignOut = async () => {
    setAuthError("");
    setIsSigningOut(true);
    try {
      if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.signOut().catch(() => undefined);
      }
      if (currentUser) {
        setViewMemoryReadyUser("");
        clearViewMemory(currentUser.uid);
        clearOfflineAppointments(currentUser.uid);
      }
      if (currentUser) {
        await signOut(getAuth(firebaseApp));
      }
      setStep("booking");
      setSelectedTime("");
      setBookingSummary(null);
      setClientAppointmentId(null);
      setClientAppointmentsListOpen(false);
      setPendingClientCancellationId(null);
      setReschedulingAppointmentId(null);
      setWizardOpen(false);
      setBookingWizardStep(0);
      setForm({ fullName: "", phone: "" });
      setClientSearch("");
      setCalendarClientSearch("");
      setSalonOpen(true);
    } catch {
      showActionFeedback("sign_out", "error", "Nie udało się wylogować. Spróbuj ponownie.");
    } finally {
      setIsSigningOut(false);
    }
  };

  const selectBookingBarber = (barberId: string, scrollToServices = true) => {
    if (barberId === activeBarberId && selectedBarberId === barberId) return;

    setSelectedBarberId(barberId);
    setSelectedServiceId("");
    setSelectedAddonIds([]);
    setSelectedTime("");
    setVisibleMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedKey(dayKey(today));

    if (scrollToServices && window.matchMedia("(max-width: 767px)").matches) {
      window.requestAnimationFrame(() => scrollToBookingSection(bookingServiceRef.current));
    }
  };

  const openWaitlistDialog = () => {
    const startDate = selectedKey >= dayKey(today) ? selectedKey : dayKey(today);
    // A week from the day the client was looking at; the day picker lets them change it.
    setWaitlistDraft({
      dates: Array.from({ length: 7 }, (_, index) => shiftDateKey(startDate, index)),
      timePreference: "any",
      clientName: form.fullName || activeUser?.displayName || "",
      phone: form.phone,
    });
    setWaitlistFeedback(null);
    setWaitlistDialogOpen(true);
  };

  const joinClientWaitlist = async () => {
    if (!canJoinWaitlist || !activeUser || !selectedBarber || isWaitlistSaving) return;
    const pushPermissionRequest =
      typeof window !== "undefined" &&
      "Notification" in window &&
      "PushManager" in window &&
      Notification.permission === "default"
        ? Notification.requestPermission().catch(() => "denied" as NotificationPermission)
        : null;
    const waitlistId = `waitlist-${window.crypto?.randomUUID?.() ?? Date.now()}`;
    try {
      setIsWaitlistSaving(true);
      setWaitlistFeedback(null);
      await runAppointmentOperation(
        "join_waitlist",
        {
          waitlistEntry: {
            id: waitlistId,
            barberId: activeBarberId,
            serviceId: selectedService.id,
            clientName: waitlistDraft.clientName.trim(),
            phone: waitlistDraft.phone,
            dates: waitlistDraft.dates,
            timePreference: waitlistDraft.timePreference,
          },
        },
        {
          key: `join_waitlist:${activeBarberId}:${selectedService.id}`,
          expectedVersion: 0,
        },
      );
      setForm((current) => ({
        fullName: current.fullName || waitlistDraft.clientName.trim(),
        phone: current.phone || waitlistDraft.phone,
      }));
      setWaitlistDialogOpen(false);
      setWaitlistFeedback({
        kind: "success",
        message: "Gotowe. Powiadomimy Cię, gdy zwolni się pasujący termin.",
      });
      const requestedPermission = pushPermissionRequest
        ? await pushPermissionRequest
        : typeof Notification !== "undefined"
          ? Notification.permission
          : "denied";
      if (
        !pushDeviceEnabled &&
        pushDeviceStatus !== "unsupported" &&
        requestedPermission !== "denied"
      ) {
        await registerCurrentPushDevice();
      }
    } catch (error) {
      setWaitlistFeedback({
        kind: "error",
        message: error instanceof Error ? error.message : "Nie udało się zapisać na listę.",
      });
    } finally {
      setIsWaitlistSaving(false);
    }
  };

  const leaveClientWaitlist = async (entry: WaitlistEntry) => {
    if (isWaitlistSaving) return;
    try {
      setIsWaitlistSaving(true);
      setWaitlistFeedback(null);
      await runAppointmentOperation(
        "leave_waitlist",
        { waitlistId: entry.id },
        { key: `leave_waitlist:${entry.id}`, expectedVersion: entry.version },
      );
      setWaitlistFeedback({ kind: "success", message: "Usunięto zapis z listy rezerwowej." });
    } catch (error) {
      setWaitlistFeedback({
        kind: "error",
        message: error instanceof Error ? error.message : "Nie udało się usunąć zapisu.",
      });
    } finally {
      setIsWaitlistSaving(false);
    }
  };

  const removeAdminWaitlistEntry = async (entry: WaitlistEntry, { confirmed = false } = {}) => {
    if (isWaitlistSaving) return;
    if (!confirmed && !(await confirmAction({
      title: `Usunąć ${entry.clientName} z listy rezerwowej?`,
      message: "Klient nie dostanie już powiadomienia o wolnym terminie.",
      confirmLabel: "Usuń z listy", cancelLabel: "Zostaw", tone: "danger",
    }))) return;
    try {
      setIsWaitlistSaving(true);
      setBookingError("");
      await runAppointmentOperation(
        "remove_waitlist_admin",
        { waitlistId: entry.id },
        { key: `remove_waitlist_admin:${entry.id}`, expectedVersion: entry.version },
      );
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się usunąć zapisu.");
    } finally {
      setIsWaitlistSaving(false);
    }
  };

  const acceptWaitlistOffer = (entry: WaitlistEntry) => {
    if (!entry.offer) return;
    setPendingWaitlistSelection({
      waitlistId: entry.id,
      barberId: entry.barberId,
      serviceId: entry.serviceId,
      dateKey: entry.offer.dateKey,
      startTime: entry.offer.startTime,
    });
    setBookingWizardStep(3);
    setWizardOpen(true);
    setSalonOpen(false);
    setStep("booking");
    setWaitlistFeedback({
      kind: "success",
      message: "Termin czeka na Ciebie. Sprawdź wybór i potwierdź rezerwację.",
    });
  };

  const beginClientReschedule = (appointment: AdminAppointment) => {
    const appointmentDate = dateFromKey(appointment.dateKey);

    selectBookingBarber(appointment.barberId, false);
    setVisibleMonth(new Date(appointmentDate.getFullYear(), appointmentDate.getMonth(), 1));
    setSelectedKey(appointment.dateKey);
    setSelectedTime(appointment.startTime);
    setSelectedAddonIds(appointment.addonIds ?? []);
    setForm({ fullName: appointment.clientName, phone: appointment.phone ?? "" });
    closeClientAppointmentDetails();
    setClientAppointmentsListOpen(false);
    setReschedulingAppointmentId(appointment.id);
    setBookingWizardStep(2);
    setWizardOpen(true);
    setSalonOpen(false);
    setStep("booking");
    window.requestAnimationFrame(() => scrollToBookingSection(bookingCalendarRef.current));
  };

  const cancelClientAppointment = async (appointmentId: string) => {
    const appointment = ownClientAppointments.find((item) => item.id === appointmentId);

    setPendingClientCancellationId(null);
    closeClientAppointmentDetails();
    setClientAppointmentsListOpen(false);
    if (reschedulingAppointmentId === appointmentId) {
      setReschedulingAppointmentId(null);
      setSelectedTime("");
      setWizardOpen(false);
      setBookingWizardStep(0);
      setSalonOpen(true);
    }

    if (!appointment) return;
    try {
      setIsSaving(true);
      setBookingError("");
      await runAppointmentOperation(
        "cancel_client",
        { appointmentId },
        { key: `cancel_client:${appointmentId}`, expectedVersion: appointment.version ?? 1 },
      );
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się odwołać wizyty.");
    } finally {
      setIsSaving(false);
    }
  };

  const confirmClientRescheduledAppointment = async (appointmentId: string) => {
    if (isSaving) return;

    const confirmsAsAdmin = step === "admin";
    const appointment = confirmsAsAdmin
      ? adminAppointments.find((item) => item.id === appointmentId)
      : ownClientAppointments.find((item) => item.id === appointmentId);
    if (!appointment) return;

    try {
      setIsSaving(true);
      setBookingError("");
      await runAppointmentOperation(
        confirmsAsAdmin ? "confirm_admin" : "confirm_client",
        { appointmentId },
        {
          key: `${confirmsAsAdmin ? "confirm_admin" : "confirm_client"}:${appointmentId}`,
          expectedVersion: appointment.version ?? 1,
        },
      );
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się potwierdzić wizyty.");
    } finally {
      setIsSaving(false);
    }
  };

  // The barber refuses the new term a client picked: the visit goes back to its old term and the client is asked to pick another.
  const refuseClientRescheduledAppointment = async (appointment: AdminAppointment, { confirmed = false } = {}) => {
    if (isSaving || !appointment.previousDateKey) return;
    const oldTerm = `${dayFormatter.format(dateFromKey(appointment.previousDateKey))}, ${appointment.previousStartTime}`;
    if (!confirmed && !(await confirmAction({
      title: "Odmówić nowego terminu?",
      message: `Wizyta wróci do terminu ${oldTerm}, a ${appointment.clientName} dostanie prośbę o wybranie innego. Wizyta nie zostanie odwołana.`,
      confirmLabel: "Odmawiam",
      tone: "danger",
    }))) return;

    try {
      setIsSaving(true);
      setBookingError("");
      await runAppointmentOperation(
        "refuse_admin",
        { appointmentId: appointment.id },
        { key: `refuse_admin:${appointment.id}`, expectedVersion: appointment.version ?? 1 },
      );
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się odmówić nowego terminu.");
    } finally {
      setIsSaving(false);
    }
  };

  const confirmClientAttendance = async (appointmentId: string) => {
    if (isSaving) return;

    const appointment = ownClientAppointments.find((item) => item.id === appointmentId);
    if (!appointment || appointment.attendanceConfirmedAt) return;

    try {
      setIsSaving(true);
      setBookingError("");
      await runAppointmentOperation(
        "attend_client",
        { appointmentId },
        { key: `attend_client:${appointmentId}`, expectedVersion: appointment.version ?? 1 },
      );
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się potwierdzić obecności.");
    } finally {
      setIsSaving(false);
    }
  };

  useReminderAnswer({
    ready: sessionReady,
    uid: activeUserUid,
    visits: ownClientAppointments,
    onAttend: (appointmentId) => void confirmClientAttendance(appointmentId),
    onCancel: setPendingClientCancellationId,
  });

  const repeatClientAppointment = (appointment: AdminAppointment) => {
    const barberAvailable = clientBarberOptions.some(
      (barber) => barber.id === appointment.barberId,
    );
    salonScrollPositionRef.current = window.scrollY;
    viewScrollPositionsRef.current.salon = window.scrollY;
    closeClientAppointmentDetails();
    setClientAppointmentsListOpen(false);
    setReschedulingAppointmentId(null);
    setSelectedTime("");
    setVisibleMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedKey(dayKey(today));
    setForm({
      fullName: appointment.clientName || activeUser?.displayName || "",
      phone: appointment.phone ?? "",
    });
    setWizardOpen(true);
    setSalonOpen(false);
    setStep("booking");

    if (!barberAvailable) {
      setSelectedBarberId(null);
      setSelectedServiceId("");
      setRepeatBookingIntent(null);
      setBookingWizardStep(0);
      setBookingError("Poprzedni barber nie jest obecnie dostępny. Wybierz barbera z zespołu.");
      return;
    }

    setSelectedBarberId(appointment.barberId);
    setSelectedServiceId("");
    setRepeatBookingIntent({
      barberId: appointment.barberId,
      serviceId: appointment.serviceId ?? "",
      serviceName: appointment.serviceName,
      durationMinutes: appointment.durationMinutes,
    });
    setBookingWizardStep(1);
    setBookingError("");
  };

  const saveClientReschedule = async () => {
    if (!reschedulingAppointment || !selectedTime || isSaving) return;

    const appointmentId = reschedulingAppointment.id;
    try {
      setIsSaving(true);
      setBookingError("");
      const operation = runAppointmentOperation(
        "reschedule_client",
        {
          appointmentId,
          dateKey: selectedDayKey,
          startTime: selectedTime,
        },
        {
          key: `reschedule_client:${appointmentId}`,
          expectedVersion: reschedulingAppointment.version ?? 1,
        },
      );
      setReschedulingAppointmentId(null);
      setWizardOpen(false);
      setSalonOpen(true);
      await operation;
      setSelectedTime("");
      setBookingWizardStep(0);
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się przesunąć wizyty.");
      setReschedulingAppointmentId(appointmentId);
      setBookingWizardStep(5);
      setWizardOpen(true);
      setSalonOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const confirmBooking = async () => {
    if (!canConfirm || !selectedTime || isSaving || !activeUser || !selectedBarber) return;

    const appointmentId = window.crypto?.randomUUID?.() ?? `${Date.now()}`;
    const clientId = activeUser.uid;
    const appointmentColor = getNextAppointmentColor(
      selectedDayKey,
      allAdminAppointments.filter((appointment) => appointment.barberId === activeBarberId),
    );
    const adminAppointment: AdminAppointment = {
      id: appointmentId,
      barberId: activeBarberId,
      clientId,
      serviceId: selectedService.id,
      userId: activeUser.uid,
      dateKey: selectedDayKey,
      startTime: selectedTime,
      durationMinutes: selectedBookingService.durationMinutes,
      clientName: form.fullName.trim(),
      clientEmail: activeUser.email ?? "",
      clientPhotoUrl: activeUser.photoURL ?? "",
      phone: form.phone,
      serviceName: selectedBookingService.name,
      price: selectedBookingService.price,
      priceAmount: getServicePriceValue(selectedBookingService.price),
      addonIds: selectedAddonIds,
      color: appointmentColor,
      status: "confirmed",
    };

    setBookingSummary({
      barberId: activeBarberId,
      barberName: activeBarberName,
      barberPhotoUrl: activeBarberProfile.photoUrl,
      serviceName: selectedBookingService.name,
      servicePrice: selectedBookingService.price,
      durationMinutes: selectedBookingService.durationMinutes,
      date: selectedDay.date,
      time: selectedTime,
      fullName: form.fullName.trim(),
      phone: form.phone,
    });
    try {
      setIsSaving(true);
      setBookingError("");
      const name = splitClientName(form.fullName);
      const operation = runAppointmentOperation(
        "create_client",
        {
          appointment: adminAppointment,
          client: {
            firstName: name.firstName,
            lastName: name.lastName,
            phone: form.phone,
          },
        },
        {
          key: `create_client:${activeBarberId}:${selectedService.id}:${selectedDayKey}:${selectedTime}`,
          expectedVersion: 0,
        },
      );
      setWizardOpen(false);
      setSalonOpen(true);
      setStep("booking");
      await operation;
      setForm((current) => ({ fullName: "", phone: current.phone }));
      setSelectedTime("");
      setBookingWizardStep(0);
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się zapisać wizyty.");
      setBookingWizardStep(5);
      setWizardOpen(true);
      setSalonOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const openAdminAppointmentEdit = (appointment: AdminAppointment) => {
    setAdminEditAppointmentId(appointment.id);
    setAdminEditDraft({
      dateKey: appointment.dateKey,
      startTime: appointment.startTime,
      price: getAppointmentPriceInputValue(appointment),
    });
  };

  const saveAdminAppointmentEdit = async () => {
    if (!selectedAdminEditAppointment || isSaving) return;

    const appointmentId = selectedAdminEditAppointment.id;
    const priceAmount = parseAppointmentPriceInput(adminEditDraft.price);
    if (!isValidAppointmentPriceInput(adminEditDraft.price)) {
      setBookingError("Podaj cenę od 0 do 10 000 zł, maksymalnie z 2 miejscami po przecinku.");
      return;
    }
    const scheduleChanged =
      adminEditDraft.dateKey !== selectedAdminEditAppointment.dateKey ||
      adminEditDraft.startTime !== selectedAdminEditAppointment.startTime;
    const priceChanged =
      Math.round(priceAmount * 100) !==
      Math.round(getAppointmentEditablePriceValue(selectedAdminEditAppointment) * 100);
    if (!scheduleChanged && !priceChanged) {
      setAdminEditAppointmentId(null);
      return;
    }

    try {
      setIsSaving(true);
      setBookingError("");
      const operation = runAppointmentOperation(
        "update_admin",
        {
          appointmentId,
          dateKey: adminEditDraft.dateKey,
          startTime: adminEditDraft.startTime,
          priceAmount,
        },
        {
          key: `update_admin:${appointmentId}`,
          expectedVersion: selectedAdminEditAppointment.version ?? 1,
        },
      );
      setAdminSelectedKey(adminEditDraft.dateKey);
      setAdminEditAppointmentId(null);
      await operation;
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się zapisać zmian wizyty.");
      setAdminEditAppointmentId(appointmentId);
    } finally {
      setIsSaving(false);
    }
  };

  const declineAdminAppointment = async (appointmentId: string, { confirmed = false } = {}) => {
    const appointment = adminAppointments.find((item) => item.id === appointmentId);
    if (!confirmed && !(await confirmAction({
      title: `Odwołać wizytę ${appointment?.clientName ?? "klienta"}?`,
      message: "Termin zostanie zwolniony. Tej operacji nie można cofnąć.",
      confirmLabel: "Odwołaj wizytę", cancelLabel: "Zostaw", tone: "danger",
    }))) return;

    if (!appointment) return;
    try {
      await runAppointmentOperation(
        "cancel_admin",
        { appointmentId },
        { key: `cancel_admin:${appointmentId}`, expectedVersion: appointment.version ?? 1 },
      );
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się odwołać wizyty.");
    }
  };

  const footerLabel =
    visibleStep === "booking"
      ? !selectedBarber
        ? "Wybierz barbera"
        : reschedulingAppointment
        ? isSaving
          ? "Zapisywanie..."
          : "Zapisz nowy termin"
        : selectedTime
          ? "Dalej: potwierdzenie"
          : "Wybierz godzinę"
      : visibleStep === "confirm"
        ? isSaving
          ? "Zapisywanie..."
          : "Potwierdź wizytę"
        : "Wróć do panelu";
  const footerDisabled =
    visibleStep === "booking"
      ? !selectedBarber || !canContinue || isSaving
      : visibleStep === "confirm"
        ? !canConfirm || isSaving
        : !successReady;
  const footerClassName = `bottom-action ${
    (visibleStep === "confirm" && canConfirm) ||
    (visibleStep === "booking" && reschedulingAppointment && canContinue)
      ? "ready"
      : ""
  }`;
  const openSmsComposer = (client: AdminClientProfile, appointment: AdminAppointment) => {
    if (getPhoneDigits(client.phone).length !== 9) return;

    setSmsComposer({
      clientId: client.id,
      appointmentId: appointment.id,
      template: "confirmation",
      message: buildClientSmsMessage("confirmation", appointment),
    });
  };

  const resetManualBookingDraft = () => {
    const todayKey = dayKey(today);
    setManualBookingDraft({
      serviceId: serviceCatalogReady ? services[0]?.id ?? "" : "",
      dateKey: adminSelectedKey >= todayKey ? adminSelectedKey : todayKey,
      startTime: "18:00",
    });
  };

  const openClientCreator = (saveMode: ClientSaveMode = "record") => {
    setClientDraft({ firstName: "", lastName: "", email: "", phone: "" });
    setClientSaveMode(saveMode);
    setClientFeedback(null);
    resetManualBookingDraft();
    setClientDialog({ mode: "create" });
  };

  const openCalendarAppointmentCreator = () => {
    setCalendarClientSearch("");
    setCalendarClientPickerOpen(true);
  };

  const openNewCalendarClientBooking = () => {
    setCalendarClientPickerOpen(false);
    openClientCreator("booking");
  };

  const openManualClientBooking = (client: AdminClientProfile) => {
    setCalendarClientPickerOpen(false);
    setSelectedAdminClientId(null);
    setClientFeedback(null);
    resetManualBookingDraft();
    setClientDialog({ mode: "book", clientId: client.id });
  };

  const openWaitlistBooking = (entry: WaitlistEntry, chosenDateKey?: string) => {
    const phoneDigits = getPhoneDigits(entry.phone);
    const normalizedEmail = entry.clientEmail.trim().toLocaleLowerCase("pl");
    const matchingClient = adminClientProfiles.find((client) => {
      const sameUser = client.appointments.some(
        (appointment) => appointment.userId === entry.userId,
      );
      const samePhone =
        phoneDigits.length === 9 && getPhoneDigits(client.phone) === phoneDigits;
      const sameEmail =
        Boolean(normalizedEmail) &&
        client.email.trim().toLocaleLowerCase("pl") === normalizedEmail;
      return sameUser || samePhone || sameEmail;
    });
    const todayKey = dayKey(today);
    const suggestedTime =
      entry.offer?.startTime ??
      ({ any: "18:00", morning: "09:00", afternoon: "13:00", evening: "18:00" } as const)[
        entry.timePreference
      ];

    setCalendarClientPickerOpen(false);
    setSelectedAdminClientId(null);
    setClientFeedback(null);
    setManualBookingDraft({
      serviceId: services.some((service) => service.id === entry.serviceId)
        ? entry.serviceId
        : services[0]?.id ?? "",
      dateKey:
        chosenDateKey ??
        entry.offer?.dateKey ??
        (entry.dates?.find((key) => key >= todayKey) ?? (entry.dateFrom >= todayKey ? entry.dateFrom : todayKey)),
      startTime: suggestedTime,
    });

    if (matchingClient) {
      setClientDialog({
        mode: "book",
        clientId: matchingClient.id,
        waitlistEntryId: entry.id,
      });
      return;
    }

    const name = splitClientName(entry.clientName);
    setClientDraft({
      firstName: name.firstName,
      lastName: name.lastName,
      email: entry.clientEmail,
      phone: formatPhoneNumber(phoneDigits),
    });
    setClientSaveMode("booking");
    setClientDialog({ mode: "create", waitlistEntryId: entry.id });
  };

  const handleSaveClientFromDialog = async () => {
    if (!clientDialog || !isAdmin || isClientSaving) return;

    const isCreating = clientDialog.mode === "create";
    const shouldBook = clientDialog.mode === "book" || clientSaveMode === "booking";
    if (isCreating && !canAccessAdminClients) {
      setClientFeedback({
        kind: "error",
        message: "Nie masz uprawnień do tworzenia nowych kart klientów.",
      });
      return;
    }
    const phoneDigits = getPhoneDigits(isCreating ? clientDraft.phone : manualBookingClient?.phone ?? "");
    const email = (isCreating ? clientDraft.email : manualBookingClient?.email ?? "").trim().toLowerCase();
    const fullName = isCreating
      ? `${clientDraft.firstName.trim()} ${clientDraft.lastName.trim()}`.trim()
      : manualBookingClient?.name ?? "";

    if (isCreating && (!clientDraft.firstName.trim() || !clientDraft.lastName.trim())) {
      setClientFeedback({ kind: "error", message: "Uzupełnij imię i nazwisko klienta." });
      return;
    }
    if (isCreating && phoneDigits.length !== 9) {
      setClientFeedback({ kind: "error", message: "Podaj poprawny, 9-cyfrowy numer telefonu." });
      return;
    }
    if (!isValidEmail(email)) {
      setClientFeedback({ kind: "error", message: "Sprawdź poprawność adresu e-mail." });
      return;
    }
    if (shouldBook && !serviceCatalogReady) {
      setClientFeedback({
        kind: "error",
        message: barberServicesError || "Poczekaj na pobranie usług wybranego barbera.",
      });
      return;
    }
    if (shouldBook && services.length === 0) {
      setClientFeedback({
        kind: "error",
        message: "Najpierw dodaj aktywną usługę w sekcji Usługi.",
      });
      return;
    }
    if (shouldBook && (!manualBookingService || !manualBookingDraft.dateKey || !manualBookingDraft.startTime)) {
      setClientFeedback({ kind: "error", message: "Wybierz usługę, datę i godzinę wizyty." });
      return;
    }

    const hasConflict = shouldBook && manualBookingService
      ? adminAppointments.some(
          (appointment) =>
            appointment.dateKey === manualBookingDraft.dateKey &&
            rangesOverlap(
              timeToMinutes(manualBookingDraft.startTime),
              manualBookingService.durationMinutes,
              timeToMinutes(appointment.startTime),
              appointment.durationMinutes,
            ),
        )
      : false;

    if (hasConflict) {
      setClientFeedback({
        kind: "error",
        message: "Ten termin nakłada się na inną wizytę. Wybierz inną godzinę.",
      });
      return;
    }

    const matchingClient = isCreating
      ? adminClientProfiles.find((client) => {
          const samePhone = phoneDigits.length === 9 && getPhoneDigits(client.phone) === phoneDigits;
          const sameEmail = email && client.email.trim().toLowerCase() === email;
          return samePhone || sameEmail;
        }) ?? null
      : manualBookingClient;
    const hasStoredRecord = matchingClient
      ? clientRecords.some((record) => record.id === matchingClient.id)
      : false;
    const generatedClientId = createEntityId("client");
    const clientId = matchingClient
      ? hasStoredRecord || isFirebaseKeySafe(matchingClient.id)
        ? matchingClient.id
        : generatedClientId
      : generatedClientId;
    const linkedUserId =
      clientRecords.find((record) => record.id === matchingClient?.id)?.userId ||
      matchingClient?.appointments.find((appointment) => appointment.userId)?.userId ||
      manualBookingWaitlistEntry?.userId ||
      undefined;
    const name = splitClientName(fullName);
    const now = getTimestamp();
    const existingRecord = clientRecords.find((record) => record.id === clientId);
    const clientRecord = {
      id: clientId,
      firstName: isCreating ? clientDraft.firstName.trim() : name.firstName,
      lastName: isCreating ? clientDraft.lastName.trim() : name.lastName,
      email,
      phone: phoneDigits,
      photoUrl: matchingClient?.photoUrl ?? "",
      ...(linkedUserId ? { userId: linkedUserId } : {}),
      barberIds: {
        ...(existingRecord?.barberIds ?? {}),
        [activeBarberId]: true,
      },
      hiddenFor: {
        ...(existingRecord?.hiddenFor ?? {}),
        [activeBarberId]: false,
      },
      createdAt: existingRecord?.createdAt ?? now,
      updatedAt: now,
    } satisfies ClientRecord;
    const appointmentIds =
      matchingClient && matchingClient.id !== clientId
        ? matchingClient.appointments.map((appointment) => appointment.id)
        : [];

    let manualAppointment: AdminAppointment | null = null;
    if (shouldBook && manualBookingService) {
      const appointmentId = createEntityId("appointment");
      manualAppointment = {
        id: appointmentId,
        barberId: activeBarberId,
        clientId,
        serviceId: manualBookingService.id,
        ...(linkedUserId ? { userId: linkedUserId } : {}),
        dateKey: manualBookingDraft.dateKey,
        startTime: manualBookingDraft.startTime,
        durationMinutes: manualBookingService.durationMinutes,
        clientName: fullName,
        clientEmail: email,
        clientPhotoUrl: matchingClient?.photoUrl ?? "",
        phone: phoneDigits,
        serviceName: manualBookingService.name,
        price: manualBookingService.price,
        priceAmount: getServicePriceValue(manualBookingService.price),
        color: getNextAppointmentColor(manualBookingDraft.dateKey, adminAppointments),
        status: "confirmed",
      };
    }

    try {
      setIsClientSaving(true);
      const result =
        !canAccessAdminClients && manualAppointment
          ? await runAppointmentOperation(
              "create_admin",
              { appointment: manualAppointment },
              { key: `create_admin:${manualAppointment.id}`, expectedVersion: 0 },
            )
          : await runAppointmentOperation(
              "upsert_admin_client",
              {
                barberId: activeBarberId,
                client: clientRecord,
                appointmentIds,
                ...(manualAppointment ? { appointment: manualAppointment } : {}),
              },
              { key: `upsert_admin_client:${clientId}`, expectedVersion: 0 },
            );
      if (manualAppointment) {
        const savedAppointment = result.appointment ?? manualAppointment;
        setAdminSelectedKey(savedAppointment.dateKey);
      }
      setClientDialog(null);
      setClientFeedback({
        kind: "success",
        message: manualAppointment
          ? `Wizyta zapisana: ${adminClientDateFormatter.format(
              dateFromKey(manualAppointment.dateKey),
            )}, ${manualAppointment.startTime}.`
          : matchingClient
            ? "Dane klienta zostały połączone z istniejącą kartą."
            : "Klient został dodany do bazy.",
      });
    } catch (error) {
      setClientFeedback({
        kind: "error",
        message: error instanceof Error ? error.message : "Nie udało się zapisać wizyty.",
      });
    } finally {
      setIsClientSaving(false);
    }
  };

  const removeClientFromDirectory = async () => {
    if (!pendingClientRemovalId || !isAdmin || isClientSaving) return;

    try {
      setIsClientSaving(true);
      await runAppointmentOperation(
        "delete_admin_client",
        { clientId: pendingClientRemovalId, barberId: activeBarberId },
        { key: `delete_admin_client:${pendingClientRemovalId}`, expectedVersion: 0 },
      );
      setPendingClientRemovalId(null);
      setSelectedAdminClientId(null);
      setClientFeedback({
        kind: "success",
        message: "Klient i jego historia wizyt zostały trwale usunięte z bazy.",
      });
    } catch {
      setClientFeedback({ kind: "error", message: "Nie udało się usunąć klienta z kartoteki." });
    } finally {
      setIsClientSaving(false);
    }
  };

  const settleAdminAppointment = async (appointment: AdminAppointment) => {
    if (
      !isAdmin ||
      settlingAppointmentId ||
      !canSettleAppointment(appointment, currentDate)
    ) {
      return;
    }

    try {
      setSettlingAppointmentId(appointment.id);
      const settledAmount = getAppointmentPriceValue(appointment);
      await runAppointmentOperation(
        "settle_admin",
        { appointmentId: appointment.id, amount: settledAmount },
        {
          key: `settle_admin:${appointment.id}`,
          expectedVersion: appointment.version ?? 1,
        },
      );
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się rozliczyć wizyty.");
    } finally {
      setSettlingAppointmentId(null);
    }
  };

  const markAdminAppointmentNoShow = async (appointment: AdminAppointment, { confirmed = false } = {}) => {
    if (!isAdmin || isSaving || !isPotentialNoShow(appointment, currentDate)) return;
    if (!confirmed && !(await confirmAction({
      title: `Oznaczyć nieobecność klienta ${appointment.clientName}?`,
      message: "Wizyta zostanie zapisana jako nieodbyta.",
      confirmLabel: "Oznacz nieobecność", tone: "danger",
    }))) return;

    try {
      setIsSaving(true);
      await runAppointmentOperation(
        "mark_no_show_admin",
        { appointmentId: appointment.id },
        {
          key: `mark_no_show_admin:${appointment.id}`,
          expectedVersion: appointment.version ?? 1,
        },
      );
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Nie udało się zapisać nieobecności.");
    } finally {
      setIsSaving(false);
    }
  };

  const selectSmsTemplate = (template: SmsTemplate) => {
    if (!smsAppointment) return;

    setSmsComposer((current) =>
      current
        ? {
            ...current,
            template,
            message: buildClientSmsMessage(template, smsAppointment),
          }
        : current,
    );
  };
  const selectSmsAppointment = (appointmentId: string) => {
    const appointment = smsClient?.appointments.find((item) => item.id === appointmentId);
    if (!appointment) return;

    setSmsComposer((current) =>
      current
        ? {
            ...current,
            appointmentId,
            message:
              current.template === "custom"
                ? current.message
                : buildClientSmsMessage(current.template, appointment),
          }
        : current,
    );
  };
  const renderAdminWorkspaceTabs = () => (
    <nav className="admin-workspace-tabs" role="tablist" aria-label="Widok terminów i klientów">
      <button
        className={adminWorkspaceTab !== "clients" ? "active" : ""}
        type="button"
        role="tab"
        aria-selected={adminWorkspaceTab !== "clients"}
        onClick={() => setAdminWorkspaceTab("schedule")}
      >
        <Calendar className="workspace-tab-icon schedule" aria-hidden="true" strokeWidth={2.1} />
        <span>Kalendarz</span>
        <small>{Math.min(4, upcomingAdminAppointments.length)}</small>
      </button>
      {canAccessAdminClients ? (
        <button
          className={adminWorkspaceTab === "clients" ? "active" : ""}
          type="button"
          role="tab"
          aria-selected={adminWorkspaceTab === "clients"}
          onClick={() => setAdminWorkspaceTab("clients")}
        >
          <Users className="workspace-tab-icon clients" aria-hidden="true" strokeWidth={2.1} />
          <span>Klienci</span>
        </button>
      ) : null}
    </nav>
  );
  const renderWorkWorkspaceTabs = () => (
    <nav className="admin-workspace-tabs" role="tablist" aria-label="Widok dni pracy i usług">
      {canAccessAdminWork ? (
        <button
          className={workWorkspaceTab === "days" ? "active" : ""}
          type="button"
          role="tab"
          aria-selected={workWorkspaceTab === "days"}
          onClick={() => setWorkWorkspaceTab("days")}
        >
          <CalendarDays className="workspace-tab-icon" aria-hidden="true" strokeWidth={2.1} />
          <span>Dni</span>
          <small>{availabilityWindows.length}</small>
        </button>
      ) : null}
      {canAccessAdminServices ? (
        <button
          className={workWorkspaceTab === "services" ? "active" : ""}
          type="button"
          role="tab"
          aria-selected={workWorkspaceTab === "services"}
          onClick={() => setWorkWorkspaceTab("services")}
        >
          <Scissors className="workspace-tab-icon" aria-hidden="true" strokeWidth={2.1} />
          <span>Usługi</span>
          <small>{services.length}</small>
        </button>
      ) : null}
    </nav>
  );
  // End of day window "Nierozliczeni" (see use-end-of-day-prompt.tsx).
  const endOfDay = useEndOfDayPrompt({
    barberId: signedInBarberId,
    appointments: barberAllAppointments,
    workEnd: workSettings.availability[dayKey(currentDate)]?.endTime,
    now: currentDate,
    ready: step === "admin" && calendarDataReady,
    settlingId: settlingAppointmentId,
    busy: isSaving,
    settle: settleAdminAppointment,
    noShow: markAdminAppointmentNoShow,
  });
  // The newest phone number from earlier visits fills the booking and waitlist forms (see use-known-phone.ts).
  useKnownPhone(activeUser?.uid, ownClientAppointments, (phone) => {
    const fill = <T extends { phone: string }>(c: T): T => (getPhoneDigits(c.phone).length === 9 ? c : { ...c, phone });
    setForm(fill); setWaitlistDraft(fill);
  });
  usePushLinkActions({
    ready: Boolean(activeUser) && sessionReady,
    isBarber,
    isAdmin,
    onUnsettled: () => {
      withViewTransition(() => { setWizardOpen(false); setSalonOpen(false); setStep("admin"); });
      endOfDay.openNow();
    },
    onRebook: (barberId) => {
      setBookingBarberIntent(barberId);
      setReschedulingAppointmentId(null);
      setWizardOpen(true);
      setSalonOpen(false);
    },
  });
  // Apply the barber chosen on the salon page once the session and the team are ready (also after login).
  useEffect(() => {
    if (!bookingBarberIntent) return;
    if (!wizardOpen) { setBookingBarberIntent(null); return; }
    if (!activeUser || !sessionReady || viewMemoryReadyUser !== activeUser.uid) return;
    if (clientBarberOptions.length === 0) return;
    if (clientBarberOptions.some((barber) => barber.id === bookingBarberIntent)) {
      setSelectedBarberId(bookingBarberIntent);
      setBookingWizardStep(1);
    }
    setBookingBarberIntent(null);
  }, [activeUser, bookingBarberIntent, clientBarberOptions, sessionReady, viewMemoryReadyUser, wizardOpen]);

  useEffect(() => { adminBackStackRef.current = adminBackStack; }, [adminBackStack]);
  // Leaving the admin area, or switching to another barber, starts a fresh trail.
  useEffect(() => {
    if (visibleStep !== "admin" || adminBackStackRef.current.length > 0) setAdminBackStack([]);
  }, [visibleStep, selectedBarberId]);

  // Opening a section from the bottom navigation adds the section left behind to the trail.
  const goToAdminSection = (section: AdminSection) => {
    if (section === adminSection) return;
    setAdminBackStack((stack) => [...stack, adminSection].slice(-ADMIN_BACK_LIMIT));
    setAdminSection(section);
  };
  // Back from a section returns to the one before it (skipping any that are no longer available).
  const goBackAdminSection = () => {
    const stack = [...adminBackStackRef.current];
    let previous: AdminSection | undefined;
    while (stack.length > 0 && !previous) {
      const candidate = stack.pop();
      if (candidate && visibleAdminSections.includes(candidate)) previous = candidate;
    }
    adminBackStackRef.current = stack;
    setAdminBackStack(stack);
    if (previous) setAdminSection(previous);
  };

  // The phone's system Back button closes the innermost open dialog or screen, one step at a time,
  // before it leaves the app. The booking wizard manages its own history entry (see booking-wizard.tsx).
  const wizardMounted = Boolean(activeUser) && sessionReady && visibleStep === "booking" && wizardOpen;
  useBackNavigation([
    { active: cropFile !== null, close: () => setCropFile(null) },
    { active: endOfDay.open && visibleStep === "admin", close: endOfDay.close },
    { active: Boolean(smsComposer && smsClient && smsAppointment && visibleStep === "admin"), close: () => setSmsComposer(null) },
    { active: Boolean(pendingClientRemoval && visibleStep === "admin"), close: () => setPendingClientRemovalId(null) },
    { active: Boolean(pendingClientCancellation && visibleStep !== "admin"), close: () => setPendingClientCancellationId(null) },
    {
      active: Boolean(teamDialogMemberId && editingTeamMember && isOwner && visibleStep === "admin"),
      close: () => { if (!isTeamSaving) { setTeamDialogMemberId(null); setTeamFeedback(null); } },
    },
    { active: Boolean(clientDialog && visibleStep === "admin"), close: () => setClientDialog(null) },
    { active: Boolean(calendarClientPickerOpen && visibleStep === "admin"), close: () => setCalendarClientPickerOpen(false) },
    { active: Boolean(broadcastOpen && visibleStep === "admin"), close: () => setBroadcastOpen(false) },
    { active: Boolean(selectedAdminEditAppointment && visibleStep === "admin"), close: () => setAdminEditAppointmentId(null) },
    { active: Boolean(selectedAdminClient && visibleStep === "admin"), close: () => setSelectedAdminClientId(null) },
    { active: Boolean(selectedClientAppointment && visibleStep !== "admin"), close: () => setClientAppointmentId(null) },
    { active: Boolean(waitlistDialogOpen && selectedBarber && visibleStep === "booking"), close: () => { if (!isWaitlistSaving) setWaitlistDialogOpen(false); } },
    { active: Boolean(clientAppointmentsListOpen && visibleStep !== "admin"), close: () => setClientAppointmentsListOpen(false) },
    // One level per section left behind: Back from "Praca" goes to "Analiza", then to the first section.
    ...adminBackStack.map(() => ({ active: visibleStep === "admin", close: goBackAdminSection })),
    // The owner opened one barber's panel from the list of barbers: Back returns to that list.
    { active: Boolean(isOwner && selectedBarber && visibleStep === "admin"), close: () => setSelectedBarberId(null) },
    {
      active: visibleStep === "admin",
      close: () => withViewTransition(() => { setStep("booking"); setSalonOpen(true); }),
    },
    { active: authReady && !activeUser && !salonOpen, close: () => { setWizardOpen(false); setSalonOpen(true); } },
  ], wizardMounted);
  const pwaUpdateNotice = (
    <PwaUpdateNotice
      visible={isPwaUpdateReady}
      refreshing={isPwaUpdateRefreshing}
      onRefresh={refreshPwaUpdate}
      onDismiss={() => setIsPwaUpdateReady(false)}
    />
  );
  const salonHomeView = <>
    {pwaUpdateNotice}
    <SalonHome
      busy={!authReady || isSigningIn || Boolean(activeUser && !sessionReady)}
      signedIn={Boolean(activeUser)} admin={isAdmin} error={authError}
      account={activeUser ? (isBarber
        ? { name: signedInBarberName, photoUrl: signedInBarberProfile.photoUrl || clientAccount.photoUrl }
        : { name: clientAccount.name, photoUrl: clientAccount.photoUrl }) : null}
      // Owner and barbers edit their picture and name in "Profil", so only clients get "Moje konto".
      accountPanel={activeUser && !isAdmin ? {
        email: activeUser.email ?? "",
        authName: activeUser.displayName ?? activeUser.email ?? "",
        authPhotoUrl: activeUser.photoURL,
        profile: clientAccount.profile,
        stats: clientAccount.stats,
        onSave: (profile) => saveClientProfile(activeUser.uid, profile),
      } : null}
      notification={activeUser && (!isOwner || Capacitor.isNativePlatform()) ? {
        label: pushDeviceLabel,
        enabled: pushDeviceEnabled,
        status: pushDeviceStatus,
        busy: isPushDeviceUpdating,
      } : null}
      notice={actionFeedback?.kind === "pending" ? {
        kind: actionFeedback.kind,
        message: actionFeedback.message,
      } : pushDeviceFeedback ?? (actionFeedback ? {
        kind: actionFeedback.kind,
        message: actionFeedback.message,
      } : null)}
      signingOut={isSigningOut}
      visitsBadge={clientVisitsBadgeCount}
      reviewPrompt={pendingReview}
      onReviewed={(barberId) => setReviewedBarberIds((ids) => (ids ? [...ids, barberId] : [barberId]))}
      onBook={(barberId) => {
        salonScrollPositionRef.current = window.scrollY;
        viewScrollPositionsRef.current.salon = window.scrollY;
        withViewTransition(() => {
          if (barberId) {
            setBookingBarberIntent(barberId);
            // Already signed in: go straight to that barber's services, no flash of the barber step.
            if (activeUser && sessionReady) {
              selectBookingBarber(barberId, false);
              setBookingWizardStep(1);
            }
          }
          setWizardOpen(true);
          setSalonOpen(false);
          setReschedulingAppointmentId(null);
        });
      }}
      onLogin={() => {
        // Plain sign-in must land on the salon home, never inside the booking wizard.
        salonScrollPositionRef.current = window.scrollY;
        viewScrollPositionsRef.current.salon = window.scrollY;
        withViewTransition(() => {
          setWizardOpen(false);
          setSalonOpen(false);
          setReschedulingAppointmentId(null);
        });
      }}
      onPanel={() => withViewTransition(() => { setSalonOpen(false); setStep("admin"); })}
      onVisits={() => withViewTransition(() => { setWizardOpen(false); setSalonOpen(false); setClientAppointmentsListOpen(true); })}
      onNotifications={() => void handlePushDeviceToggle()}
      onSignOut={() => void handleSignOut()}
      installed={isPwaInstalled}
      installing={isInstallPrompting}
      onInstall={() => void handleInstallApp()}
    />
    {installGuideOpen && <InstallGuideDialog onClose={closeInstallGuide} initialPlatform={installGuidePlatform} />}
  </>;
  if (salonOpen && (!activeUser || !sessionReady) && !pendingNotificationAppointmentId && !pendingAdminWaitlistSelection && !pendingWaitlistSelection && !clientAppointmentId && !adminEditAppointmentId && step === "booking") {
    return salonHomeView;
  }

  if (!authReady || (activeUser && !sessionReady)) {
    // The salon page is public: keep showing it (with disabled actions) while the
    // session is verified instead of replacing it with a blocking loader.
    if (!wizardOpen && step === "booking" && !pendingNotificationAppointmentId && !pendingAdminWaitlistSelection && !pendingWaitlistSelection && !clientAppointmentId && !adminEditAppointmentId) {
      return salonHomeView;
    }
    return <>{pwaUpdateNotice}<SessionCheckScreen /></>;
  }

  if (!activeUser) {
    return (
      <>
        {pwaUpdateNotice}
        <LoginScreen
          signingIn={isSigningIn}
          error={authError}
          onGoogleSignIn={() => { void handleGoogleSignIn(); }}
          onBackToSalon={() => { setWizardOpen(false); setSalonOpen(true); }}
        />
        {installGuideOpen ? (
          <InstallGuideDialog onClose={closeInstallGuide} initialPlatform={installGuidePlatform} />
        ) : null}
      </>
    );
  }

  return (
    <>
      {pwaUpdateNotice}
      {notificationNudge.open && notificationNudge.kind && <NotificationNudge kind={notificationNudge.kind} welcome={notificationNudge.welcome} enabled={pushDeviceEnabled} busy={isPushDeviceUpdating}
        onEnable={() => void handlePushDeviceToggle()} onInstall={() => { notificationNudge.dismiss(); void handleInstallApp(); }} onClose={notificationNudge.dismiss} />}
      <main
        className={`app-shell ${
          visibleStep === "confirm" || visibleStep === "success" ? "confirm-page" : ""
        } ${
          visibleStep === "admin" ? "admin-page" : ""
        }`}
      >
      <OfflineBanner
        online={online}
        pendingCount={offlineQueue.pendingCount}
        showingSavedData={showingSavedAppointments}
        notice={offlineQueue.notice}
        onDismissNotice={offlineQueue.dismissNotice}
      />
      {actionFeedback && visibleStep !== "booking" ? (
        <div
          className={`action-feedback-toast ${actionFeedback.kind}`}
          role={actionFeedback.kind === "error" ? "alert" : "status"}
          aria-live={actionFeedback.kind === "error" ? "assertive" : "polite"}
        >
          <span className="action-feedback-icon" aria-hidden="true">
            {actionFeedback.kind === "pending" ? (
              <span className="action-spinner" />
            ) : actionFeedback.kind === "success" ? (
              <CheckCircle2 />
            ) : (
              <X />
            )}
          </span>
          <span>{actionFeedback.message}</span>
        </div>
      ) : null}
      <div
        className={`salon-persistent-view${visibleStep !== "booking" || wizardOpen ? " is-hidden" : ""}`}
        aria-hidden={visibleStep !== "booking" || wizardOpen ? true : undefined}
      >
        {salonHomeView}
      </div>
      {visibleStep === "admin" ? (
        <section className="admin-view" aria-label="Panel admina">
          <div className="admin-topbar">
            <button
              className="back-button"
              type="button"
              onClick={() => withViewTransition(returnFromAdminPanel)}
            >
              ‹ Wróć
            </button>
            <div>
              <p className="eyebrow">{isOwner ? "Właściciel" : "Barber"}</p>
              <h1>{selectedBarber ? adminSectionLabels[adminSection] : "Panel właściciela"}</h1>
            </div>
            <span className="owner-topbar-spacer" />
          </div>

          {isOwner && !selectedBarber ? (
            <div className="owner-admin-home">
              <nav className="owner-panel-tabs" aria-label="Sekcje panelu właściciela">
                <button
                  className={ownerPanelTab === "photos" ? "active" : ""}
                  type="button"
                  aria-pressed={ownerPanelTab === "photos"}
                  onClick={() => setOwnerPanelTab("photos")}
                >
                  Zdjęcia
                </button>
                <button
                  className={ownerPanelTab === "barbers" ? "active" : ""}
                  type="button"
                  aria-pressed={ownerPanelTab === "barbers"}
                  onClick={() => setOwnerPanelTab("barbers")}
                >
                  Barberzy
                </button>
                <button
                  className={ownerPanelTab === "history" ? "active" : ""}
                  type="button"
                  aria-pressed={ownerPanelTab === "history"}
                  onClick={() => setOwnerPanelTab("history")}
                >
                  Historia
                </button>
                <button
                  className={ownerPanelTab === "errors" ? "active" : ""}
                  type="button"
                  aria-pressed={ownerPanelTab === "errors"}
                  onClick={() => setOwnerPanelTab("errors")}
                >
                  Błędy
                </button>
              </nav>

              {ownerPanelTab === "photos" ? (
                <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie zarządzania stroną" />}>
                  <SalonManager />
                </Suspense>
              ) : ownerPanelTab === "errors" ? (
                <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie monitoringu błędów" />}>
                  <ErrorMonitoringPanel />
                </Suspense>
              ) : ownerPanelTab === "history" ? (
                <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie historii działań" />}>
                  <AppointmentHistoryPanel />
                </Suspense>
              ) : (
                <div className="owner-barber-select" aria-label="Wybór barbera">
              <header className="owner-barber-heading">
                <p className="eyebrow">Panel zespołu</p>
                <h2>Czyj panel chcesz otworzyć?</h2>
                <span>Każdy barber ma osobne terminy, analizę, pracę, usługi i profil.</span>
                <button
                  className="owner-team-button"
                  type="button"
                  onClick={() => {
                    const firstBarberId = teamMembers[0]?.id;
                    if (firstBarberId) openOwnerBarberPanel(firstBarberId, "team");
                  }}
                  disabled={teamMembers.length === 0}
                >
                  <span className="team-icon" aria-hidden="true" />
                  Zarządzaj zespołem
                </button>
                <button className="owner-broadcast-button" type="button" onClick={() => setBroadcastOpen(true)}>
                  <Megaphone aria-hidden="true" />
                  Napisz do klientów
                </button>
              </header>

              <div className="owner-barber-grid">
                {ownerBarberSummaries.map((barber) => (
                  <button
                    className={`owner-barber-card ${barber.accent}`}
                    type="button"
                    key={barber.id}
                    onClick={() => openOwnerBarberPanel(barber.id)}
                    aria-label={`Otwórz pełny panel barbera ${barber.name}`}
                  >
                    <ProfileAvatar
                      className="owner-barber-avatar"
                      name={barber.name}
                      photoUrl={barber.photoUrl}
                    />
                    <span className="owner-barber-main">
                      <small>
                        {barber.label} · {barber.active ? "aktywne" : "wyłączone"}
                      </small>
                      <strong>{barber.name}</strong>
                      <em>
                        {barber.nextAppointment
                          ? `Następna: ${adminClientDateFormatter.format(
                              dateFromKey(barber.nextAppointment.dateKey),
                            )}, ${barber.nextAppointment.startTime}`
                          : "Brak nadchodzących wizyt"}
                      </em>
                    </span>
                    <span className="owner-barber-metrics">
                      <span>
                        <strong>{barber.today}</strong>
                        dzisiaj
                      </span>
                      <span>
                        <strong>{barber.clients}</strong>
                        klientów
                      </span>
                    </span>
                    <i aria-hidden="true">›</i>
                  </button>
                ))}
              </div>
                </div>
              )}
            </div>
          ) : (
            <>
              {adminSection !== "team" ? (
                <div className="selected-barber-context" aria-label="Wybrany barber">
                <ProfileAvatar
                  className={`selected-barber-avatar ${activeClientBarber.accent}`}
                  name={activeBarberName}
                  photoUrl={activeBarberProfile.photoUrl}
                />
                <span>
                  <small>{isOwner ? "Przeglądasz panel" : "Twój panel"}</small>
                  <strong>{activeBarberName}</strong>
                </span>
                {isOwner ? (
                  <button type="button" onClick={returnFromAdminPanel}>
                    Zmień
                  </button>
                ) : null}
                </div>
              ) : null}

              <div className="admin-content-frame">
            {adminSection === "schedule" && adminWorkspaceTab !== "clients" ? (
              <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie kalendarza" />}>
                <AdminCalendarScreen
                  mode="agenda"
                  workspaceTabs={renderAdminWorkspaceTabs()}
                  selectedDateKey={adminSelectedKey}
                  dayAppointments={adminDayAppointments}
                  dayAvailability={adminDayAvailability}
                  scheduleDays={adminScheduleDays}
                  allAppointments={adminAppointments}
                  nearestAppointments={nearestAdminAppointments}
                  clients={adminClientProfiles}
                  waitlistEntries={adminWaitlistEntries}
                  today={today}
                  currentDate={currentDate}
                  canManageSchedule={canAccessAdminSchedule}
                  canResolvePendingBookings={canAccessAdminSchedule && !isOwner}
                  canManageClients={canAccessAdminClients}
                  settlingAppointmentId={settlingAppointmentId}
                  isWaitlistSaving={isWaitlistSaving}
                  isActionPending={isActionPending}
                  onSelectDate={setAdminSelectedKey}
                  onCreateAppointment={openCalendarAppointmentCreator}
                  onOpenWorkEditor={openSelectedDayInWorkEditor}
                  onSettleAppointment={(appointment) => void settleAdminAppointment(appointment)}
                  onEditAppointment={openAdminAppointmentEdit}
                  onOpenClient={setSelectedAdminClientId}
                  onOpenSms={openSmsComposer}
                  // The agenda's buttons ask "Na pewno?" themselves (a second tap), so no dialog on top.
                  onCancelAppointment={(appointmentId) => void declineAdminAppointment(appointmentId, { confirmed: true })}
                  onConfirmAppointment={(appointment) => void confirmClientRescheduledAppointment(appointment.id)}
                  onRefuseAppointment={(appointment) => void refuseClientRescheduledAppointment(appointment, { confirmed: true })}
                  onBookWaitlist={openWaitlistBooking}
                  onRemoveWaitlist={(entry) => void removeAdminWaitlistEntry(entry, { confirmed: true })}
                />
              </Suspense>
            ) : null}

            {adminSection === "schedule" && adminWorkspaceTab === "clients" ? (
              <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie klientów" />}>
                <AdminClientsScreen
                  workspaceTabs={renderAdminWorkspaceTabs()}
                  canManageClients={canAccessAdminClients}
                  canManageSchedule={canAccessAdminSchedule}
                  directoryClients={directoryAdminClientProfiles}
                  filteredClients={filteredAdminClients}
                  feedback={clientFeedback}
                  search={clientSearch}
                  filter={clientFilter}
                  currentDate={currentDate}
                  onCreateClient={() => openClientCreator()}
                  onBroadcast={canWriteToClients ? () => setBroadcastOpen(true) : undefined}
                  onSearchChange={setClientSearch}
                  onFilterChange={setClientFilter}
                  onOpenClient={setSelectedAdminClientId}
                  canSettleAppointment={canSettleAppointment}
                  isPotentialNoShow={isPotentialNoShow}
                />
              </Suspense>
            ) : null}


            {adminSection === "analytics" ? (
              <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie analityki" />}>
                <AdminAnalyticsScreen
                  appointments={adminAppointments}
                  currentDate={currentDate}
                  workSettings={workSettings}
                  period={analyticsPeriod}
                  onPeriodChange={setAnalyticsPeriod}
                />
              </Suspense>
            ) : null}

            {adminSection === "work" ? (
              <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie ustawień pracy" />}>
                <AdminSettingsScreen
                  mode="work"
                  workspaceTabs={renderWorkWorkspaceTabs()}
                  workspaceTab={workWorkspaceTab}
                  canManageDays={canAccessAdminWork}
                  canManageServices={canAccessAdminServices}
                  availabilityWindows={availabilityWindows}
                  nearestAvailability={nearestAvailability}
                  editingAvailabilityKey={editingAvailabilityKey}
                  availabilityDraft={availabilityDraft}
                  availabilityDraftDays={availabilityDraftKeys.length}
                  availabilityDraftDuration={availabilityDraftDuration}
                  availabilityOverwriteCount={availabilityOverwriteCount}
                  canSaveAvailability={canSaveAvailability}
                  isWorkSaving={isWorkSaving}
                  feedback={workFeedback}
                  today={today}
                  timeOptions={workTimeOptions}
                  availability={workSettings.availability}
                  availabilityMonthGroups={availabilityMonthGroups}
                  expandedAvailabilityMonth={expandedAvailabilityMonth}
                  pendingAvailabilityRemovalKey={pendingAvailabilityRemovalKey}
                  services={services}
                  editingService={editingService}
                  serviceDraft={serviceDraft}
                  canSaveService={canSaveService}
                  isSavingService={isSaving}
                  isActionPending={isDirectActionPending}
                  onResetAvailability={resetAvailabilityEditor}
                  onChangeAvailabilityDates={changeAvailabilityDates}
                  onUpdateAvailability={updateAvailabilityDraft}
                  onSaveAvailability={() => void addAvailabilityRange()}
                  onToggleAvailabilityMonth={setExpandedAvailabilityMonth}
                  onEditAvailability={beginAvailabilityEdit}
                  onRemoveAvailability={(dateKeyValue) => void removeAvailabilityDate(dateKeyValue)}
                  onRemoveAvailabilityMonth={(monthKey) => void removeAvailabilityMonth(monthKey)}
                  onResetService={resetServiceDraft}
                  onUpdateService={updateServiceDraft}
                  onAddServiceAddon={addServiceAddon}
                  onUpdateServiceAddon={updateServiceAddon}
                  onRemoveServiceAddon={removeServiceAddon}
                  onSetAllowMultipleServiceAddons={setAllowMultipleServiceAddons}
                  onSaveService={saveService}
                  onEditService={editService}
                  onDeleteService={(serviceId) => void deleteService(serviceId)}
                />
              </Suspense>
            ) : null}

            {!isOwner && signedInBarberId && adminSection === "gallery" ? (
              <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie galerii" />}>
                <BarberGallery barberId={signedInBarberId} />
              </Suspense>
            ) : null}

            {isOwner && adminSection === "team" ? (
              <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie zespołu" />}>
                <AdminSettingsScreen
                  mode="team"
                  members={teamMembers}
                  activeMembersCount={activeTeamMembersCount}
                  profiles={barberProfiles}
                  feedback={teamFeedback}
                  editedMemberId={teamDialogMemberId}
                  isSaving={isTeamSaving}
                  adminSections={barberAdminSections}
                  accessLabels={teamAccessLabels}
                  onActiveChange={(member, active) => void updateTeamMemberActive(member, active)}
                  onBroadcastChange={(member, allowed) => void updateTeamMemberBroadcast(member, allowed)}
                  onBookingConfirmationChange={(member, mode) => void updateTeamMemberBookingConfirmation(member, mode)}
                  onEditMember={openTeamMemberEditDialog}
                  onAddMember={openTeamMemberCreateDialog}
                  onRemoveInvite={(member) => void removeTeamInvite(member)}
                  onDeleteMember={(member) => void deleteTeamMemberForGood(member)}
                  onOpenBarberPanel={openOwnerBarberPanel}
                  onAccessChange={(member, section, enabled) =>
                    void updateTeamMemberAccess(member, section, enabled)
                  }
                />
              </Suspense>
            ) : null}

            {adminSection === "profile" ? (
              <Suspense fallback={<div className="admin-panel-loading" role="status" aria-label="Ładowanie profilu" />}>
                <AdminSettingsScreen
                  mode="profile"
                  barberName={activeBarberName}
                  barber={activeClientBarber}
                  draft={profileDraft}
                  feedback={profileFeedback}
                  isSaving={isProfileSaving}
                  isPhotoProcessing={cropFile !== null}
                  isSaveActionPending={isDirectActionPending("save_profile")}
                  onPhotoChange={(event) => void handleProfilePhotoChange(event)}
                  onChange={(field, value) =>
                    setProfileDraft((current) => ({ ...current, [field]: value }))
                  }
                  onSave={() => void saveBarberProfile()}
                />
              </Suspense>
            ) : null}
          </div>

          <nav
            className={`admin-bottom-nav ${isOwner ? "owner-nav" : ""}`}
            style={
              {
                "--admin-nav-items": visibleAdminSections.length,
                "--admin-nav-index": activeAdminNavIndex,
              } as CSSProperties
            }
            aria-label="Sekcje admina"
          >
            <span className="admin-nav-pill" aria-hidden="true" />
            {visibleAdminSections.map((section) => {
              const NavigationIcon = adminNavigationIcons[section];
              return (
                <button
                  className={adminSection === section ? "active" : ""}
                  key={section}
                  type="button"
                  onClick={() => goToAdminSection(section)}
                >
                  <NavigationIcon
                    className="admin-nav-icon"
                    aria-hidden="true"
                    strokeWidth={1.9}
                  />
                  <span>{adminNavigationLabels[section]}</span>
                </button>
              );
            })}
          </nav>
            </>
          )}
        </section>
      ) : visibleStep === "booking" ? (
        wizardOpen ? (
            <BookingWizard
              barbers={clientBarberOptions} barberId={selectedBarberId}
              services={services} serviceId={selectedServiceId}
              selectedAddonIds={selectedAddonIds}
              effectiveService={selectedBookingService}
              onToggleAddon={(id) => {
                if (reschedulingAppointment) return;
                setSelectedAddonIds((current) => {
                  if (current.includes(id)) return current.filter((item) => item !== id);
                  return selectedService.allowMultipleAddons ? [...current, id] : [id];
                });
                setSelectedTime("");
              }}
              days={days} dateKey={selectedKey} month={visibleMonth}
              times={selectedKey === selectedDayKey ? availableTimes : []} time={selectedTime} form={form}
              catalogReady={serviceCatalogReady} calendarReady={calendarDataReady}
              canPreviousMonth={canShiftToPreviousMonth}
              canConfirm={canConfirm && canContinue} busy={isSaving}
              step={bookingWizardStep}
              initialStep={reschedulingAppointment ? 2 : bookingWizardStep}
              rescheduling={Boolean(reschedulingAppointment)}
              price={reschedulingAppointment?.price}
              refreshing={isRetryingData} error={bookingError || dataError || barberServicesError || workSettingsError}
              nearest={nearestFreeSlot}
              onBarber={(id) => selectBookingBarber(id, false)}
              onService={(id) => { if (id !== selectedServiceId) { setSelectedServiceId(id); setSelectedAddonIds([]); setSelectedTime(""); } }}
              onDay={(key) => { if (key !== selectedKey) { setSelectedKey(key); setSelectedTime(""); } }}
              onTime={setSelectedTime} onMonth={shiftMonth} onForm={updateForm}
              onConfirm={reschedulingAppointment ? saveClientReschedule : confirmBooking} onRetry={async () => { retryCatalog(); await retryClientAppointmentData(); }}
              onNearest={selectNearestFreeSlot} onWaitlist={openWaitlistDialog}
              onStepChange={setBookingWizardStep}
              overlayOpen={waitlistDialogOpen} onOverlayBack={() => { if (!isWaitlistSaving) setWaitlistDialogOpen(false); }}
              onClose={() => {
                withViewTransition(() => {
                  setWizardOpen(false);
                  setSalonOpen(true);
                  setReschedulingAppointmentId(null);
                  setRepeatBookingIntent(null);
                  setBookingError("");
                });
                window.requestAnimationFrame(() => {
                  window.scrollTo({ top: salonScrollPositionRef.current, behavior: "instant" });
                });
              }}
            />
          ) : null
      ) : activeUser && String(visibleStep) === "booking" ? (
        <ClientScreen>
          <BookingHero />
          <section className="booking-panel" aria-label="Kalendarz rezerwacji">
            <div className="topbar">
              <div className="topbar-title">
                <img className="topbar-logo-mark" src="/brand/bnb-mark.png" alt="" aria-hidden="true" />
                <div>
                  <p className="eyebrow">BNB Barbershop</p>
                  <h1>Twój panel</h1>
                </div>
              </div>
              <div className="session-actions">
                <div className="session-pill">
                  <ProfileAvatar
                    className="session-avatar"
                    name={clientAccount.name}
                    photoUrl={clientAccount.photoUrl}
                  />
                  <strong>{clientAccount.name}</strong>
                  <button
                    type="button"
                    disabled={isSigningOut}
                    aria-busy={isSigningOut}
                    onClick={() => {
                      void handleSignOut();
                    }}
                  >
                    {isSigningOut ? "Wylogowuję…" : "Wyloguj"}
                  </button>
                </div>
                {!isOwner || Capacitor.isNativePlatform() ? (
                  <button
                    className={`push-toggle-button ${pushDeviceStatus} ${isPushDeviceUpdating ? "updating" : ""}`}
                    type="button"
                    aria-label={pushDeviceLabel}
                    aria-pressed={pushDeviceEnabled}
                    aria-busy={isPushDeviceUpdating}
                    title={pushDeviceLabel}
                    disabled={isPushDeviceUpdating || pushDeviceStatus === "checking"}
                    onClick={() => void handlePushDeviceToggle()}
                  >
                    <Bell size={18} strokeWidth={2.15} aria-hidden="true" />
                    <span className="push-toggle-status-dot" aria-hidden="true" />
                  </button>
                ) : null}
                {pushDeviceFeedback ? (
                  <span
                    className={`push-device-feedback ${pushDeviceFeedback.kind}`}
                    role="status"
                  >
                    {pushDeviceFeedback.message}
                  </span>
                ) : null}
              </div>
              {isAdmin ? (
                <button
                  className="avatar-button"
                  type="button"
                  onClick={() => setStep("admin")}
                  aria-label="Otwórz profil admina"
                >
                  <ProfileAvatar
                    className="admin-user-avatar"
                    name={isBarber ? signedInBarberName : activeUser.displayName ?? activeUser.email ?? "Admin"}
                    photoUrl={isBarber ? signedInBarberProfile.photoUrl : activeUser.photoURL}
                  />
                </button>
              ) : null}
            </div>

            <section className="client-dashboard" aria-labelledby="client-dashboard-title">
              <div className="client-dashboard-heading">
                <div>
                  <p className="eyebrow">Dzień dobry, {clientFirstName}</p>
                  <h2 id="client-dashboard-title">Twoja najbliższa wizyta</h2>
                </div>
                {clientAppointments.length > 1 ? (
                  <button type="button" onClick={() => setClientAppointmentsListOpen(true)}>
                    Wszystkie wizyty <span>{clientAppointments.length}</span>
                  </button>
                ) : null}
              </div>

              {reschedulingAppointment ? (
                <div className="client-visit-card editing">
                  <div className="client-visit-date" aria-hidden="true">
                    <strong>{dateFromKey(reschedulingAppointment.dateKey).getDate()}</strong>
                    <span>{clientMonthFormatter.format(dateFromKey(reschedulingAppointment.dateKey))}</span>
                  </div>
                  <div className="client-visit-content">
                    <em>Zmiana terminu</em>
                    <strong>{reschedulingAppointment.serviceName}</strong>
                    {reschedulingClientBarber ? (
                      <span className="client-visit-barber">
                        <ProfileAvatar
                          className={`client-visit-barber-avatar ${reschedulingClientBarber.accent}`}
                          name={reschedulingClientBarber.name}
                          photoUrl={reschedulingClientBarber.photoUrl}
                        />
                        <span>{reschedulingClientBarber.name}</span>
                      </span>
                    ) : null}
                    <small>Wybierz poniżej nowy dzień i godzinę.</small>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReschedulingAppointmentId(null);
                      setSelectedTime("");
                    }}
                  >
                    Anuluj
                  </button>
                </div>
              ) : nearestClientAppointment ? (
                <button
                  className="client-visit-card"
                  type="button"
                  onClick={() => setClientAppointmentId(nearestClientAppointment.id)}
                  aria-label={`Otwórz szczegóły wizyty: ${nearestClientAppointment.serviceName}`}
                >
                  <span className="client-visit-date" aria-hidden="true">
                    <strong>{dateFromKey(nearestClientAppointment.dateKey).getDate()}</strong>
                    <span>{clientMonthFormatter.format(dateFromKey(nearestClientAppointment.dateKey))}</span>
                  </span>
                  <span className="client-visit-content">
                    <em>{getAppointmentDistanceLabel(nearestClientAppointment.dateKey, today)}</em>
                    <strong>{nearestClientAppointment.serviceName}</strong>
                    {nearestClientAppointmentBarber ? (
                      <span className="client-visit-barber">
                        <ProfileAvatar
                          className={`client-visit-barber-avatar ${nearestClientAppointmentBarber.accent}`}
                          name={nearestClientAppointmentBarber.name}
                          photoUrl={nearestClientAppointmentBarber.photoUrl}
                        />
                        <span>{nearestClientAppointmentBarber.name}</span>
                      </span>
                    ) : null}
                    <small>
                      {nearestClientAppointment.startTime} -{" "}
                      {addMinutesToTime(
                        nearestClientAppointment.startTime,
                        nearestClientAppointment.durationMinutes,
                      )} · {nearestClientAppointment.price}
                    </small>
                  </span>
                  <span className="client-visit-meta">
                    <em className={`appointment-status ${normalizeAppointmentStatus(nearestClientAppointment.status)}`}>
                      {appointmentStatusLabels[normalizeAppointmentStatus(nearestClientAppointment.status)]}
                    </em>
                    <i aria-hidden="true">›</i>
                  </span>
                </button>
              ) : (
                <div className="client-visit-empty">
                  <span className="client-empty-icon" aria-hidden="true" />
                  <span>
                    <strong>Masz wolny kalendarz</strong>
                    <span>Nową wizytę umówisz poniżej w czterech krótkich krokach.</span>
                  </span>
                </div>
              )}
            </section>

            <div className="booking-section-heading">
              <div>
                <p className="section-label">Nowa rezerwacja</p>
                <h2>Umów wizytę</h2>
              </div>
              <ol className="booking-progress" aria-label="Postęp rezerwacji">
                <li className={selectedBarber ? "complete" : "active"}>
                  <button
                    type="button"
                    onClick={() => scrollToBookingSection(bookingBarberRef.current)}
                  >
                    <span>1</span> Barber
                  </button>
                </li>
                <li className={selectedBarber ? "complete" : ""}>
                  <button
                    type="button"
                    disabled={!selectedBarber}
                    onClick={() => scrollToBookingSection(bookingServiceRef.current)}
                  >
                    <span>2</span> Usługa
                  </button>
                </li>
                <li className={hasSelectedDay && selectedBarber ? "complete" : selectedBarber ? "active" : ""}>
                  <button
                    type="button"
                    disabled={!selectedBarber}
                    onClick={() => scrollToBookingSection(bookingCalendarRef.current)}
                  >
                    <span>3</span> Dzień
                  </button>
                </li>
                <li className={selectedTime ? "complete active" : hasSelectedDay ? "active" : ""}>
                  <button
                    type="button"
                    disabled={!hasSelectedDay}
                    onClick={() => scrollToBookingSection(bookingTimeRef.current)}
                  >
                    <span>4</span> Godzina
                  </button>
                </li>
              </ol>
            </div>

            <div className="client-barber-picker booking-scroll-target" ref={bookingBarberRef}>
              <p className="section-label">Wybierz barbera</p>
              <div className="client-barber-list">
                {clientBarberOptions.map((barber) => {
                  const isSelected = selectedBarber?.id === barber.id;
                  return (
                    <button
                      className={`client-barber-card ${barber.accent} ${isSelected ? "selected" : ""}`}
                      key={barber.id}
                      type="button"
                      disabled={Boolean(reschedulingAppointment)}
                      onClick={() => selectBookingBarber(barber.id)}
                      aria-pressed={isSelected}
                    >
                      <ProfileAvatar
                        className={`client-barber-avatar ${barber.accent}`}
                        name={barber.name}
                        photoUrl={barber.photoUrl}
                      />
                      <span className="client-barber-copy">
                        <small>{barber.label}</small>
                        <strong>{barber.name}</strong>
                        <span>
                          {barber.bio || (barber.instagram ? `@${barber.instagram}` : "BNB Barbershop")}
                        </span>
                      </span>
                      <i aria-hidden="true">{isSelected ? "✓" : "›"}</i>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedBarber ? (
              <>
            <div className="client-service-picker booking-scroll-target" ref={bookingServiceRef}>
              <p className="section-label">Wybierz usługę</p>
              <div className="service-list">
                {services.map((item) => (
                  <button
                    className={`service-card ${selectedServiceId === item.id ? "selected" : ""}`}
                    key={item.id}
                    type="button"
                    disabled={Boolean(reschedulingAppointment)}
                    onClick={() => {
                      if (item.id !== selectedServiceId) {
                        setSelectedServiceId(item.id);
                        setSelectedAddonIds([]);
                        setSelectedTime("");
                      }
                      if (window.matchMedia("(max-width: 767px)").matches) {
                        window.requestAnimationFrame(() =>
                          scrollToBookingSection(bookingCalendarRef.current),
                        );
                      }
                    }}
                    aria-pressed={selectedServiceId === item.id}
                  >
                    <span>
                      <strong>{item.name}</strong>
                      <small>{formatDuration(item.durationMinutes)}</small>
                    </span>
                    <b>{item.price}</b>
                  </button>
                ))}
              </div>
              {selectedService.addons?.length ? (
                <section className="client-addon-panel" aria-label="Dodatki opcjonalne">
                  <div className="client-addon-heading">
                    <span><strong>Dodaj coś ekstra</strong><small>Opcjonalnie · cena i czas zostaną doliczone</small></span>
                    <b>{selectedAddonIds.length ? `+${selectedAddonIds.length}` : "Opcjonalnie"}</b>
                  </div>
                  <div className="client-addon-list">
                    {selectedService.addons.map((addon) => {
                      const chosen = selectedAddonIds.includes(addon.id);
                      const disabled = Boolean(reschedulingAppointment) || (!selectedService.allowMultipleAddons && !chosen && selectedAddonIds.length > 0);
                      return (
                        <button
                          key={addon.id}
                          className={`client-addon-option ${chosen ? "selected" : ""}`}
                          type="button"
                          aria-pressed={chosen}
                          disabled={disabled}
                          onClick={() => {
                            setSelectedAddonIds((current) => chosen ? current.filter((id) => id !== addon.id) : selectedService.allowMultipleAddons ? [...current, addon.id] : [addon.id]);
                            setSelectedTime("");
                          }}
                        >
                          <span className="client-addon-check" aria-hidden="true">{chosen ? "✓" : "+"}</span>
                          <span className="client-addon-copy"><strong>{addon.name}</strong><small>+{addon.durationMinutes} min</small></span>
                          <b>+{addon.price}</b>
                        </button>
                      );
                    })}
                  </div>
                  {selectedService.allowMultipleAddons ? <small className="client-addon-note">Możesz wybrać kilka dodatków.</small> : null}
                </section>
              ) : null}
            </div>

            <div
              className="client-calendar booking-scroll-target"
              ref={bookingCalendarRef}
              onPointerDown={beginCalendarGesture}
              onPointerUp={endCalendarGesture}
              onPointerCancel={() => {
                calendarGestureRef.current = null;
              }}
              onClickCapture={(event) => {
                if (!calendarSwipeConsumedRef.current) return;
                event.preventDefault();
                event.stopPropagation();
              }}
            >
            <div className="calendar-header">
              <div>
                <p className="section-label">Kalendarz</p>
                <h2 aria-live="polite">{monthFormatter.format(visibleMonth)}</h2>
              </div>
              <div className="month-controls" aria-label="Zmiana miesiąca">
                <button
                  type="button"
                  disabled={!canShiftToPreviousMonth}
                  onClick={() => shiftMonth(-1)}
                  aria-label="Poprzedni miesiąc"
                >
                  ‹
                </button>
                <button type="button" onClick={() => shiftMonth(1)} aria-label="Następny miesiąc">
                  ›
                </button>
              </div>
            </div>

            <div className="weekday-row" aria-hidden="true">
              {["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>

            <div className="calendar-grid">
              {days.map((day) => {
                const key = dayKey(day.date);
                const isSelected = key === selectedDayKey;
                const isToday = key === dayKey(today);
                const progress = day.totalSlots
                  ? Math.min(100, (day.freeSlots / day.totalSlots) * 100)
                  : 0;

                return (
                  <button
                    className={`day-tile ${day.availability} ${
                      day.monthOffset === 0 ? "" : "outside-month"
                    } ${isSelected ? "selected" : ""} ${isToday ? "today" : ""}`}
                    disabled={day.freeSlots === 0}
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedKey(key);
                      setSelectedTime("");
                      if (window.matchMedia("(max-width: 767px)").matches) {
                        window.requestAnimationFrame(() =>
                          scrollToBookingSection(bookingTimeRef.current),
                        );
                      }
                    }}
                    aria-label={`${day.day}, ${availabilityLabel[day.availability]}`}
                  >
                    <span className="day-number">{day.day}</span>
                    {isToday ? <span className="today-dot" aria-label="Dzisiaj" /> : null}
                    <span className="availability-bar">
                      <span style={{ width: `${progress}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>
            </div>

              </>
            ) : (
              <div className="client-booking-empty" aria-live="polite">
                <span className="client-booking-empty-icon" aria-hidden="true" />
                <strong>Wybierz barbera</strong>
                <span>Usługi i wolne terminy pojawią się po wyborze.</span>
              </div>
            )}

          </section>

          <aside className="day-summary" aria-label="Szczegóły rezerwacji">
            {selectedBarber ? (
              <>
            <div className="client-selected-barber-summary">
              <ProfileAvatar
                className={`client-selected-barber-avatar ${activeClientBarber.accent}`}
                name={activeBarberName}
                photoUrl={activeBarberProfile.photoUrl}
              />
              <span>
                <small>Twój barber</small>
                <strong>{activeBarberName}</strong>
              </span>
              {!reschedulingAppointment ? (
                <button
                  type="button"
                  onClick={() => scrollToBookingSection(bookingBarberRef.current)}
                >
                  Zmień
                </button>
              ) : null}
            </div>
            <div className="summary-block nearest-slot-block">
              <p className="section-label">Szybki wybór</p>
              <button
                className="nearest-slot-button"
                type="button"
                disabled={!nearestFreeSlot}
                onClick={selectNearestFreeSlot}
              >
                <span>Najbliższy wolny termin</span>
                <strong>
                  {nearestFreeSlot
                    ? `${dayFormatter.format(nearestFreeSlot.date)}, ${nearestFreeSlot.time}`
                    : "Brak wolnych terminów"}
                </strong>
              </button>
            </div>

            <div className="summary-heading booking-scroll-target" ref={bookingTimeRef}>
              <p className="section-label">Wybrany dzień</p>
              <h2>{selectedDayFormatter.format(selectedDay.date)}</h2>
            </div>

            <div className="summary-block">
              <p className="section-label">Wybierz godzinę</p>
              <div className="time-list">
                {availableTimes.length > 0 ? (
                  availableTimes.map((time) => (
                    <button
                      className={selectedTime === time ? "selected" : ""}
                      key={time}
                      type="button"
                      onClick={() => setSelectedTime(time)}
                      aria-pressed={selectedTime === time}
                    >
                      {time}
                    </button>
                  ))
                ) : (
                  <p className="empty-state">Brak wolnych godzin dla tej usługi.</p>
                )}
              </div>
            </div>

            <div className={`waitlist-callout ${activeClientWaitlistEntry?.status ?? "available"}`}>
              <span className="waitlist-callout-icon" aria-hidden="true">
                {activeClientWaitlistEntry?.status === "offered" ? (
                  <CalendarClock />
                ) : (
                  <BellRing />
                )}
              </span>
              {activeClientWaitlistEntry ? (
                <div className="waitlist-callout-copy">
                  <small>
                    {activeClientWaitlistEntry.status === "offered"
                      ? "Termin czeka na Ciebie"
                      : "Jesteś na liście rezerwowej"}
                  </small>
                  <strong>
                    {activeClientWaitlistEntry.offer
                      ? `${dayFormatter.format(
                          dateFromKey(activeClientWaitlistEntry.offer.dateKey),
                        )}, ${activeClientWaitlistEntry.offer.startTime}`
                      : `${dayFormatter.format(
                          dateFromKey(activeClientWaitlistEntry.dateFrom),
                        )} – ${dayFormatter.format(
                          dateFromKey(activeClientWaitlistEntry.dateTo),
                        )}`}
                  </strong>
                  <span>
                    {activeClientWaitlistEntry.offer
                      ? `Masz jeszcze ${Math.max(
                          0,
                          Math.ceil(
                            (Number(activeClientWaitlistEntry.offer.expiresAt) -
                              currentDate.getTime()) /
                              60000,
                          ),
                        )} min na rezerwację.`
                      : waitlistTimePreferenceLabels[activeClientWaitlistEntry.timePreference]}
                  </span>
                </div>
              ) : (
                <div className="waitlist-callout-copy">
                  <small>Nie pasują dostępne godziny?</small>
                  <strong>Powiadom mnie o wolnym terminie</strong>
                  <span>Gdy ktoś odwoła wizytę, dostaniesz pierwszeństwo rezerwacji.</span>
                </div>
              )}
              <div className="waitlist-callout-actions">
                {activeClientWaitlistEntry?.status === "offered" ? (
                  <button type="button" onClick={() => acceptWaitlistOffer(activeClientWaitlistEntry)}>
                    Rezerwuję
                  </button>
                ) : activeClientWaitlistEntry ? (
                  <ConfirmButton
                    className="secondary"
                    disabled={isWaitlistSaving}
                    aria-busy={isActionPending(`leave_waitlist:${activeClientWaitlistEntry.id}`)}
                    confirmLabel="Na pewno wypisać?"
                    onConfirm={() => void leaveClientWaitlist(activeClientWaitlistEntry)}
                  >
                    Wypisz mnie
                  </ConfirmButton>
                ) : (
                  <button type="button" onClick={openWaitlistDialog}>
                    Dołącz
                  </button>
                )}
              </div>
            </div>
            {waitlistFeedback ? (
              <p className={`waitlist-feedback ${waitlistFeedback.kind}`} role="status">
                {waitlistFeedback.message}
              </p>
            ) : null}
              </>
            ) : (
              <div className="day-summary-empty">
                <span className="client-booking-empty-icon" aria-hidden="true" />
                <strong>Wybierz barbera</strong>
                <span>Każdy barber ma własny terminarz i dostępne godziny.</span>
              </div>
            )}
          </aside>
        </ClientScreen>
      ) : visibleStep === "confirm" ? (
        <section className="confirm-view" aria-label="Wypełnij i potwierdź">
          <button className="back-button" type="button" onClick={() => setStep("booking")}>
            ‹ Wróć
          </button>

          <div className="confirm-title">
            <p className="eyebrow">Krok 2 z 2</p>
            <h1>Potwierdź wizytę</h1>
          </div>

          <div className="booking-recap" aria-label="Podsumowanie wyboru">
            <span className="booking-recap-barber">
              <ProfileAvatar
                className={`booking-recap-barber-avatar ${activeClientBarber.accent}`}
                name={activeBarberName}
                photoUrl={activeBarberProfile.photoUrl}
              />
              <span>
                <small>Barber</small>
                <strong>{activeBarberName}</strong>
              </span>
            </span>
            <span className="booking-recap-service">
              <small>Usługa</small>
              <strong>{selectedBookingService.name}</strong>
              <em>{formatDuration(selectedBookingService.durationMinutes)}</em>
            </span>
            <strong className="booking-recap-price">{selectedBookingService.price}</strong>
            <span className="booking-recap-date">
              <small>Termin</small>
              <strong>{dayFormatter.format(selectedDay.date)}, {selectedTime}</strong>
            </span>
          </div>

          <form
            className="confirm-form"
            aria-label="Dane do rezerwacji"
            onSubmit={(event) => {
              event.preventDefault();
              if (canConfirm) {
                void confirmBooking();
              }
            }}
          >
            <label>
              Imię i nazwisko
              <input
                type="text"
                value={form.fullName}
                onChange={(event) => updateForm("fullName", event.target.value)}
                autoComplete="name"
                enterKeyHint="next"
                required
                aria-invalid={form.fullName.length > 0 && form.fullName.trim().length < 3}
              />
            </label>
            <label>
              Numer telefonu
              <input
                type="tel"
                inputMode="numeric"
                maxLength={11}
                pattern="[0-9 ]{11}"
                value={form.phone}
                onChange={(event) => updateForm("phone", event.target.value)}
                autoComplete="tel"
                enterKeyHint="done"
                required
                aria-invalid={form.phone.length > 0 && getPhoneDigits(form.phone).length !== 9}
              />
            </label>
            {bookingError ? (
              <p className="booking-error" role="alert">
                {bookingError}
              </p>
            ) : null}
          </form>
        </section>
      ) : (
        <SuccessScreen summary={bookingSummary} ready={successReady} push={{ status: pushDeviceStatus, busy: isPushDeviceUpdating, onEnable: () => void handlePushDeviceToggle() }} />
      )}

      {cropFile ? (
        <PhotoCropDialog
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={(photoUrl) => { setProfileDraft((current) => ({ ...current, photoUrl })); setCropFile(null); }}
          onError={(message) => { setProfileFeedback({ kind: "error", message }); setCropFile(null); }}
        />
      ) : null}

      <ModalPresence>
      {teamDialogMemberId && editingTeamMember && isOwner && visibleStep === "admin" ? (
        <div
          className="client-modal-backdrop team-member-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isTeamSaving) {
              setTeamDialogMemberId(null);
              setTeamFeedback(null);
            }
          }}
        >
          <section
            className="client-appointment-modal team-member-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-member-dialog-title"
          >
            <button
              className="modal-close-button"
              type="button"
              disabled={isTeamSaving}
              onClick={() => {
                setTeamDialogMemberId(null);
                setTeamFeedback(null);
              }}
              aria-label="Zamknij"
            >
              ×
            </button>

            <div className="team-member-dialog-heading">
              <span className="team-dialog-icon" aria-hidden="true">
                <span className="team-icon" />
              </span>
              <div>
                <p className="eyebrow">{addingTeamMember ? "Nowy barber" : "Edycja konta"}</p>
                <h2 id="team-member-dialog-title">{addingTeamMember ? "Dodaj barbera" : editingTeamMember.name}</h2>
              </div>
            </div>

            <form
              className="team-member-form"
              onSubmit={(event) => {
                event.preventDefault();
                void saveTeamMember();
              }}
            >
              <label>
                Imię wyświetlane
                <input
                  type="text"
                  maxLength={50}
                  value={teamMemberDraft.name}
                  onChange={(event) =>
                    setTeamMemberDraft((current) => ({ ...current, name: event.target.value }))
                  }
                  autoComplete="name"
                  required
                />
              </label>
              <label>
                E-mail
                <input
                  type="email"
                  maxLength={100}
                  value={teamMemberDraft.email}
                  onChange={(event) =>
                    setTeamMemberDraft((current) => ({ ...current, email: event.target.value }))
                  }
                  autoComplete="email"
                  placeholder="barber@gmail.com"
                  required={addingTeamMember || !editingTeamMember.userId}
                />
              </label>
              <p className="team-account-help">
                {addingTeamMember || !editingTeamMember.userId
                  ? "Barber ma zalogować się przez Google na ten adres. Po pierwszym logowaniu konto połączy się samo, ale zostanie wyłączone, dopóki go nie włączysz w Zespole. Dopiero wtedy dostanie panel (na początku tylko swój profil) i pojawi się u klientów."
                  : "E-mail służy do powiadomień o wizytach. Dostęp Google jest przypisany na stałe."}
              </p>

              {teamFeedback ? (
                <p className={`work-feedback ${teamFeedback.kind}`}>{teamFeedback.message}</p>
              ) : null}

              <div className="team-member-dialog-actions">
                <button
                  type="button"
                  disabled={isTeamSaving}
                  onClick={() => setTeamDialogMemberId(null)}
                >
                  Anuluj
                </button>
                <button
                  className="primary"
                  type="submit"
                  disabled={isTeamSaving}
                  aria-busy={isDirectActionPending("save_team_member")}
                >
                  {isTeamSaving ? "Zapisywanie..." : addingTeamMember ? "Dodaj barbera" : "Zapisz zmiany"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {broadcastOpen && canWriteToClients && visibleStep === "admin" ? (
        <Suspense fallback={null}>
          <ClientBroadcast
            senderName={isOwner ? "BNB Barbershop" : signedInBarberName}
            senderPhotoUrl={isOwner ? null : signedInBarberProfile.photoUrl}
            asCompany={isOwner}
            onClose={() => setBroadcastOpen(false)}
          />
        </Suspense>
      ) : null}

      {calendarClientPickerOpen && visibleStep === "admin" ? (
        <div
          className="client-modal-backdrop calendar-client-picker-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCalendarClientPickerOpen(false);
          }}
        >
          <section
            className="client-appointment-modal calendar-client-picker"
            role="dialog"
            aria-modal="true"
            aria-label="Wybierz klienta do nowej wizyty"
          >
            <button
              className="modal-close-button"
              type="button"
              onClick={() => setCalendarClientPickerOpen(false)}
              aria-label="Zamknij"
            >
              ×
            </button>
            <header className="client-creator-header">
              <span className="client-creator-icon" aria-hidden="true">
                <Calendar className="small-calendar-icon" strokeWidth={2.1} />
              </span>
              <div>
                <p className="eyebrow">Nowa wizyta</p>
                <h2>Wybierz klienta</h2>
              </div>
            </header>
            <label className="calendar-client-search">
              <span className="search-icon" aria-hidden="true" />
              <input
                type="search"
                autoFocus
                value={calendarClientSearch}
                onChange={(event) => setCalendarClientSearch(event.target.value)}
                placeholder="Imię, telefon lub e-mail"
              />
            </label>
            {canAccessAdminClients ? (
              <button
                className="calendar-new-client-button"
                type="button"
                onClick={openNewCalendarClientBooking}
              >
                <span aria-hidden="true">+</span>
                <strong>Nowy klient</strong>
                <small>Dodaj dane i od razu umów wizytę</small>
              </button>
            ) : null}
            <div className="calendar-client-list" aria-label="Klienci">
              {calendarBookingClients.length > 0 ? (
                calendarBookingClients.map((client) => (
                  <button
                    type="button"
                    key={client.id}
                    onClick={() => openManualClientBooking(client)}
                  >
                    <ProfileAvatar
                      className="calendar-client-avatar"
                      name={client.name}
                      photoUrl={client.photoUrl}
                    />
                    <span>
                      <strong>{client.name}</strong>
                      <small>
                        {formatPhoneNumber(getPhoneDigits(client.phone)) || client.email || "Klient z historii wizyt"}
                      </small>
                    </span>
                    <i aria-hidden="true">›</i>
                  </button>
                ))
              ) : (
                <div className="calendar-client-empty">
                  <strong>Nie znaleziono klienta</strong>
                  <span>
                    {canAccessAdminClients
                      ? "Dodaj nowego klienta powyżej."
                      : "Poproś właściciela o dostęp do Bazy klientów, aby tworzyć nowe kontakty."}
                  </span>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {clientDialog &&
      (clientDialog.mode === "create" || manualBookingClient) &&
      visibleStep === "admin" ? (
        <div
          className="client-modal-backdrop client-creator-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isClientSaving) {
              setClientDialog(null);
              setClientFeedback(null);
            }
          }}
        >
          <section
            className="client-appointment-modal client-creator-modal"
            role="dialog"
            aria-modal="true"
            aria-label={clientDialog.mode === "create" ? "Dodaj klienta" : "Umów klienta"}
          >
            <button
              className="modal-close-button"
              type="button"
              disabled={isClientSaving}
              onClick={() => {
                setClientDialog(null);
                setClientFeedback(null);
              }}
              aria-label="Zamknij"
            >
              ×
            </button>

            <header className="client-creator-header">
              <span className="client-creator-icon" aria-hidden="true">
                {clientDialog.mode === "create" ? "+" : <Calendar className="small-calendar-icon" strokeWidth={2.1} />}
              </span>
              <div>
                <p className="eyebrow">
                  {clientDialog.mode === "create" ? "Nowy kontakt" : "Ręczna rezerwacja"}
                </p>
                <h2>
                  {clientDialog.mode === "create" ? "Dodaj klienta" : manualBookingClient?.name}
                </h2>
              </div>
            </header>

            {clientDialog.mode === "create" ? (
              <>
                {canAccessAdminSchedule ? (
                  <div className="client-save-mode" aria-label="Sposób zapisu">
                    <button
                      className={clientSaveMode === "record" ? "active" : ""}
                      type="button"
                      onClick={() => {
                        setClientSaveMode("record");
                        setClientFeedback(null);
                      }}
                    >
                      Tylko zapisz
                    </button>
                    <button
                      className={clientSaveMode === "booking" ? "active" : ""}
                      type="button"
                      onClick={() => {
                        setClientSaveMode("booking");
                        setClientFeedback(null);
                      }}
                    >
                      Zapisz i umów
                    </button>
                  </div>
                ) : null}

                <div className="client-form-grid">
                  <label>
                    <span>Imię</span>
                    <input
                      type="text"
                      autoComplete="given-name"
                      value={clientDraft.firstName}
                      onChange={(event) =>
                        setClientDraft((current) => ({ ...current, firstName: event.target.value }))
                      }
                      placeholder="Jan"
                    />
                  </label>
                  <label>
                    <span>Nazwisko</span>
                    <input
                      type="text"
                      autoComplete="family-name"
                      value={clientDraft.lastName}
                      onChange={(event) =>
                        setClientDraft((current) => ({ ...current, lastName: event.target.value }))
                      }
                      placeholder="Kowalski"
                    />
                  </label>
                  <label>
                    <span>E-mail <small>łączy konto Google</small></span>
                    <input
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      required
                      value={clientDraft.email}
                      onChange={(event) =>
                        setClientDraft((current) => ({ ...current, email: event.target.value }))
                      }
                      placeholder="jan@gmail.com"
                    />
                  </label>
                  <label>
                    <span>Numer telefonu</span>
                    <input
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      value={clientDraft.phone}
                      onChange={(event) =>
                        setClientDraft((current) => ({
                          ...current,
                          phone: formatPhoneNumber(getPhoneDigits(event.target.value)),
                        }))
                      }
                      placeholder="500 000 000"
                    />
                  </label>
                  <p className="client-account-link-hint">
                    Po pierwszym logowaniu tym adresem Google klient zobaczy wspólną historię
                    wizyt, a kolejne powiadomienia trafią do jego konta.
                  </p>
                </div>
              </>
            ) : (
              <div className="manual-client-recap">
                <span>{formatPhoneNumber(getPhoneDigits(manualBookingClient?.phone ?? ""))}</span>
                {manualBookingClient?.email ? <span>{manualBookingClient.email}</span> : null}
              </div>
            )}

            {canAccessAdminSchedule &&
            (clientDialog.mode === "book" || clientSaveMode === "booking") ? (
              <div className="manual-booking-section">
                <div className="manual-booking-heading">
                  <div>
                    <p className="section-label">Termin wizyty</p>
                    <strong>Dowolny dzień w kalendarzu</strong>
                  </div>
                  <span>Poza grafikiem</span>
                </div>
                <div className="manual-booking-grid">
                  <label className="service-field">
                    <span>Usługa</span>
                    <select
                      value={manualBookingDraft.serviceId}
                      disabled={!serviceCatalogReady || services.length === 0}
                      onChange={(event) =>
                        setManualBookingDraft((current) => ({
                          ...current,
                          serviceId: event.target.value,
                        }))
                      }
                    >
                      {!serviceCatalogReady || services.length === 0 ? (
                        <option value="">
                          {areBarberServicesLoading || loadedServicesBarberId !== activeBarberId
                            ? "Ładowanie usług..."
                            : barberServicesError
                              ? "Nie udało się pobrać usług"
                              : "Brak aktywnych usług"}
                        </option>
                      ) : (
                        services.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name} · {service.price} · {service.durationMinutes} min
                          </option>
                        ))
                      )}
                    </select>
                  </label>
                  <label>
                    <span>Data</span>
                    <input
                      type="date"
                      min={dayKey(today)}
                      value={manualBookingDraft.dateKey}
                      onChange={(event) =>
                        setManualBookingDraft((current) => ({
                          ...current,
                          dateKey: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    <span>Godzina</span>
                    <input
                      type="time"
                      step="900"
                      value={manualBookingDraft.startTime}
                      onChange={(event) =>
                        setManualBookingDraft((current) => ({
                          ...current,
                          startTime: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
                <div className={`manual-booking-status ${manualBookingStatus.kind}`}>
                  <span aria-hidden="true" />
                  {manualBookingStatus.message}
                </div>
              </div>
            ) : null}

            {clientFeedback ? (
              <div className={`client-dialog-feedback ${clientFeedback.kind}`} role="alert">
                {clientFeedback.message}
              </div>
            ) : null}

            <footer className="client-creator-footer">
              <button
                type="button"
                disabled={isClientSaving}
                onClick={() => {
                  setClientDialog(null);
                  setClientFeedback(null);
                }}
              >
                Anuluj
              </button>
              <button
                className="primary"
                type="button"
                disabled={
                  isClientSaving ||
                  (clientDialog.mode === "create" && !clientDraftIsValid) ||
                  ((clientDialog.mode === "book" || clientSaveMode === "booking") &&
                    (!serviceCatalogReady || !manualBookingService || manualBookingHasConflict))
                }
                aria-busy={isClientSaving}
                onClick={() => void handleSaveClientFromDialog()}
              >
                {isClientSaving
                  ? "Zapisywanie..."
                  : clientDialog.mode === "book" || clientSaveMode === "booking"
                    ? "Zapisz wizytę"
                    : "Dodaj do bazy"}
              </button>
            </footer>
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {selectedAdminClient && visibleStep === "admin" ? (
        <div
          className="client-modal-backdrop admin-client-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedAdminClientId(null);
          }}
        >
          <section
            className={`client-appointment-modal admin-client-profile-modal${
              canAccessAdminClients && canAccessAdminSchedule ? " has-merge-panel" : ""
            }`}
            role="dialog"
            aria-modal="true"
            aria-label={`Karta klienta ${selectedAdminClient.name}`}
          >
            <button
              className="modal-close-button"
              type="button"
              onClick={() => setSelectedAdminClientId(null)}
              aria-label="Zamknij kartę klienta"
            >
              ×
            </button>

            <header className="client-profile-header">
              <ProfileAvatar
                className="client-profile-avatar"
                name={selectedAdminClient.name}
                photoUrl={selectedAdminClient.photoUrl}
              />
              <div>
                <p className="eyebrow">Karta klienta</p>
                <h2>{selectedAdminClient.name}</h2>
                <span>
                  {selectedAdminClient.appointments.length} wizyt ·{" "}
                  {selectedAdminClient.nextAppointment
                    ? "ma kolejny termin"
                    : selectedAdminClient.appointments.length > 0
                      ? "tylko historia"
                      : "gotowy do umówienia"}
                </span>
              </div>
            </header>

            <div className="client-profile-contact">
              <div>
                <small>Telefon</small>
                <strong>
                  {getPhoneDigits(selectedAdminClient.phone).length === 9
                    ? formatPhoneNumber(getPhoneDigits(selectedAdminClient.phone))
                    : "Brak numeru"}
                </strong>
              </div>
              <div>
                <small>E-mail</small>
                <strong>{selectedAdminClient.email || "Brak adresu"}</strong>
              </div>
              <div className="client-profile-contact-actions">
                {canAccessAdminSchedule ? (
                  <button
                    className="book"
                    type="button"
                    onClick={() => openManualClientBooking(selectedAdminClient)}
                  >
                    <Calendar className="small-calendar-icon" aria-hidden="true" strokeWidth={2.1} />
                    Umów
                  </button>
                ) : null}
                {getPhoneDigits(selectedAdminClient.phone).length === 9 ? (
                  <a className="call" href={`tel:+48${getPhoneDigits(selectedAdminClient.phone)}`}>
                    <Phone className="phone-icon" aria-hidden="true" strokeWidth={2.1} />
                    Zadzwoń
                  </a>
                ) : null}
                {getPhoneDigits(selectedAdminClient.phone).length === 9 ? (
                  selectedAdminClient.appointments.length > 0 ? (
                    <button
                      className="sms-button"
                      type="button"
                      onClick={() => {
                        const appointment =
                          selectedAdminClient.nextAppointment ?? selectedAdminClient.appointments.at(-1);
                        if (appointment) openSmsComposer(selectedAdminClient, appointment);
                      }}
                    >
                      <MessageSquare className="sms-icon" aria-hidden="true" strokeWidth={2.1} />
                      SMS
                    </button>
                  ) : (
                    <a href={`sms:+48${getPhoneDigits(selectedAdminClient.phone)}`}>
                      <MessageSquare className="sms-icon" aria-hidden="true" strokeWidth={2.1} />
                      SMS
                    </a>
                  )
                ) : null}
                {selectedAdminClient.email ? (
                  <a
                    href={`mailto:${selectedAdminClient.email}?subject=${encodeURIComponent("BNB Barbershop - Twoja wizyta")}`}
                  >
                    <Mail className="email-icon" aria-hidden="true" strokeWidth={2.1} />
                    E-mail
                  </a>
                ) : null}
              </div>
            </div>

            {canAccessAdminClients && canAccessAdminSchedule ? (
              <ClientMergePanel
                key={selectedAdminClient.id}
                current={selectedAdminClient}
                clients={adminClientProfiles.filter(profile => clientRecords.some(record => record.id === profile.id))}
                onMerge={async preview => {
                  await runAppointmentOperation("merge_admin_clients", {
                    sourceClientId: preview.source.id,
                    targetClientId: preview.target.id,
                    previewToken: preview.token,
                    confirmed: true,
                  }, { key: `merge_admin_clients:${preview.source.id}:${preview.target.id}:${preview.token}`, expectedVersion: 0 });
                  setSelectedAdminClientId(preview.target.id);
                }}
              />
            ) : null}

            <div className="client-history-heading">
              <div>
                <p className="section-label">Historia wizyt</p>
                <strong>Od najnowszej</strong>
              </div>
              {selectedAdminClient.rescheduledCount > 0 ? (
                <span>{selectedAdminClient.rescheduledCount} do potwierdzenia</span>
              ) : null}
            </div>

            <div className="client-history-list">
              {selectedAdminClient.appointments.length === 0 ? (
                <div className="client-profile-empty-history">
                  <strong>Brak wizyt w historii</strong>
                  <span>
                    {canAccessAdminSchedule
                      ? "Klient jest już w bazie i możesz umówić jego pierwszy termin."
                      : "Klient jest już zapisany w bazie."}
                  </span>
                  {canAccessAdminSchedule ? (
                    <button type="button" onClick={() => openManualClientBooking(selectedAdminClient)}>
                      Umów pierwszą wizytę
                    </button>
                  ) : null}
                </div>
              ) : [...selectedAdminClient.appointments].reverse().map((appointment) => {
                const isPast = getAppointmentEndDateTime(appointment).getTime() <= currentDate.getTime();
                const isRescheduled =
                  normalizeAppointmentStatus(appointment.status) === "rescheduled";
                const awaitsClientConfirmation =
                  isRescheduled && appointment.rescheduledBy === "admin";
                const awaitsAdminConfirmation =
                  (isRescheduled && appointment.rescheduledBy !== "admin") ||
                  normalizeAppointmentStatus(appointment.status) === "awaiting_barber";
                const isCompleted =
                  normalizeAppointmentStatus(appointment.status) === "completed";
                const isCancelled =
                  normalizeAppointmentStatus(appointment.status) === "cancelled";
                const isNoShow =
                  normalizeAppointmentStatus(appointment.status) === "no_show";
                const settlementAvailable = canSettleAppointment(appointment, currentDate);
                const potentialNoShow = isPotentialNoShow(appointment, currentDate);

                return (
                  <article className="client-history-row" key={appointment.id}>
                    <div className="client-history-date">
                      <strong>{dateFromKey(appointment.dateKey).getDate()}</strong>
                      <span>{clientMonthFormatter.format(dateFromKey(appointment.dateKey))}</span>
                    </div>
                    <div className="client-history-main">
                      <strong>{appointment.serviceName}</strong>
                      <span>
                        {appointment.startTime} -{" "}
                        {addMinutesToTime(appointment.startTime, appointment.durationMinutes)} ·{" "}
                        {getAppointmentDisplayPrice(appointment)}
                      </span>
                      <small>
                        {awaitsClientConfirmation
                          ? "Czeka na potwierdzenie klienta"
                        : awaitsAdminConfirmation
                            ? normalizeAppointmentStatus(appointment.status) === "awaiting_barber"
                              ? "Nowa rezerwacja czeka na potwierdzenie barbera"
                              : "Klient czeka na Twoje potwierdzenie"
                            : isCancelled
                              ? "Wizyta została odwołana"
                              : isNoShow
                                ? "Klient nie pojawił się na wizycie"
                              : isCompleted
                                ? "Wizyta rozliczona"
                                : potentialNoShow
                                  ? "Minęła bez rozliczenia"
                                  : settlementAvailable
                                    ? "Możesz już rozliczyć"
                                    : "Nadchodząca wizyta"}
                      </small>
                    </div>
                    <em
                      className={`appointment-status ${
                        potentialNoShow ? "missed" : normalizeAppointmentStatus(appointment.status)
                      }`}
                    >
                      {potentialNoShow
                        ? "Nierozliczona"
                        : appointmentStatusLabels[normalizeAppointmentStatus(appointment.status)]}
                    </em>
                    <div className="client-history-actions">
                      {canAccessAdminSchedule && settlementAvailable ? (
                        <button
                          className="settle"
                          type="button"
                          disabled={Boolean(settlingAppointmentId)}
                          aria-busy={isActionPending(`settle_admin:${appointment.id}`)}
                          onClick={() => void settleAdminAppointment(appointment)}
                        >
                          {settlingAppointmentId === appointment.id ? "Zapisywanie..." : "Rozlicz"}
                        </button>
                      ) : null}
                      {canAccessAdminSchedule && potentialNoShow ? (
                        <ConfirmButton
                          className="no-show"
                          disabled={isSaving || isActionPending(`mark_no_show_admin:${appointment.id}`)}
                          aria-busy={isActionPending(`mark_no_show_admin:${appointment.id}`)}
                          confirmLabel="Na pewno?"
                          onConfirm={() => void markAdminAppointmentNoShow(appointment, { confirmed: true })}
                        >
                          Nieobecność
                        </ConfirmButton>
                      ) : null}
                      {getPhoneDigits(selectedAdminClient.phone).length === 9 ? (
                        <button
                          type="button"
                          onClick={() => openSmsComposer(selectedAdminClient, appointment)}
                        >
                          SMS
                        </button>
                      ) : null}
                      {canAccessAdminSchedule &&
                      (isCompleted ||
                        (!isPast && !isClosedAppointmentStatus(appointment.status) &&
                          (appointment.bookingApprovalFlow !== true ||
                            normalizeAppointmentStatus(appointment.status) === "confirmed" ||
                            !isOwner))) ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAdminClientId(null);
                            openAdminAppointmentEdit(appointment);
                          }}
                        >
                          {isCompleted ? "Edytuj cenę" : "Edytuj"}
                        </button>
                      ) : null}
                      {canAccessAdminSchedule && !isOwner && awaitsAdminConfirmation ? (
                        <button
                          className="confirm"
                          type="button"
                          disabled={isSaving || isActionPending(`confirm_admin:${appointment.id}`)}
                          aria-busy={isActionPending(`confirm_admin:${appointment.id}`)}
                          onClick={() => {
                            void confirmClientRescheduledAppointment(appointment.id);
                          }}
                        >
                          Potwierdź
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
            {canAccessAdminClients ? (
              <footer className="client-profile-footer">
                <button
                  className="remove-client-button"
                  type="button"
                  onClick={() => setPendingClientRemovalId(selectedAdminClient.id)}
                >
                  <span className="trash-icon" aria-hidden="true" />
                  Usuń klienta
                </button>
              </footer>
            ) : null}
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {pendingClientRemoval && visibleStep === "admin" ? (
        <div
          className="client-modal-backdrop cancellation-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isClientSaving) {
              setPendingClientRemovalId(null);
            }
          }}
        >
          <section
            className="client-appointment-modal cancellation-sheet client-removal-sheet"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="client-removal-title"
            aria-describedby="client-removal-description"
          >
            <button
              className="modal-close-button"
              type="button"
              disabled={isClientSaving}
              onClick={() => setPendingClientRemovalId(null)}
              aria-label="Wróć bez usuwania klienta"
            >
              ×
            </button>
            <div className="modal-title">
              <p className="eyebrow">Kartoteka klientów</p>
              <h2 id="client-removal-title">Usunąć klienta?</h2>
            </div>
            <p className="cancellation-copy" id="client-removal-description">
              {pendingClientRemoval.name} oraz wszystkie powiązane wizyty zostaną trwale usunięte
              z bazy. Tej operacji nie można cofnąć.
            </p>
            <div className="modal-actions cancellation-actions">
              <button
                type="button"
                disabled={isClientSaving}
                onClick={() => setPendingClientRemovalId(null)}
              >
                Anuluj
              </button>
              <button
                className="danger"
                type="button"
                disabled={isClientSaving}
                aria-busy={isActionPending(`delete_admin_client:${pendingClientRemoval.id}`)}
                onClick={() => void removeClientFromDirectory()}
              >
                {isClientSaving ? "Usuwanie..." : "Usuń na zawsze"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {smsComposer && smsClient && smsAppointment && visibleStep === "admin" ? (
        <div
          className="client-modal-backdrop sms-composer-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSmsComposer(null);
          }}
        >
          <section
            className="client-appointment-modal sms-composer-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Nowa wiadomość SMS do ${smsClient.name}`}
          >
            <button
              className="modal-close-button"
              type="button"
              onClick={() => setSmsComposer(null)}
              aria-label="Zamknij wiadomość SMS"
            >
              ×
            </button>
            <div className="sms-composer-heading">
              <span className="sms-composer-icon" aria-hidden="true">
                <MessageSquare className="sms-icon" strokeWidth={2.1} />
              </span>
              <div>
                <p className="eyebrow">Nowa wiadomość</p>
                <h2>{smsClient.name}</h2>
                <span>{formatPhoneNumber(getPhoneDigits(smsClient.phone))}</span>
              </div>
            </div>

            <label className="sms-appointment-select">
              <span>Wizyta</span>
              <select
                value={smsComposer.appointmentId}
                onChange={(event) => selectSmsAppointment(event.target.value)}
              >
                {[...smsClient.appointments].reverse().map((appointment) => (
                  <option key={appointment.id} value={appointment.id}>
                    {adminClientDateFormatter.format(dateFromKey(appointment.dateKey))},{" "}
                    {appointment.startTime} · {appointment.serviceName}
                  </option>
                ))}
              </select>
            </label>

            <div className="sms-template-picker" aria-label="Szablon wiadomości">
              {smsTemplates.map((template) => (
                <button
                  className={smsComposer.template === template ? "active" : ""}
                  key={template}
                  type="button"
                  onClick={() => selectSmsTemplate(template)}
                  aria-pressed={smsComposer.template === template}
                >
                  {smsTemplateLabels[template]}
                </button>
              ))}
            </div>

            <label className="sms-message-field">
              <span>Treść wiadomości</span>
              <textarea
                ref={smsMessageRef}
                value={smsComposer.message}
                maxLength={480}
                autoFocus
                onChange={(event) =>
                  setSmsComposer((current) =>
                    current ? { ...current, message: event.target.value } : current,
                  )
                }
              />
            </label>

            <div className="sms-composer-footer">
              <span>{smsComposer.message.length}/480 znaków</span>
              <a
                className={smsComposer.message.trim() ? "" : "disabled"}
                href={buildSmsHref(
                  getPhoneDigits(smsClient.phone),
                  smsComposer.message,
                )}
                aria-disabled={!smsComposer.message.trim()}
                onClick={(event) => {
                  if (!smsComposer.message.trim()) event.preventDefault();
                }}
              >
                Otwórz aplikację SMS
              </a>
            </div>
          </section>
        </div>
      ) : null}
      </ModalPresence>

      {visibleStep === "admin" ? endOfDay.dialog : null}

      <ModalPresence>
      {selectedAdminEditAppointment && visibleStep === "admin" ? (
        <div
          className="client-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAdminEditAppointmentId(null);
          }}
        >
          <section
            className="client-appointment-modal admin-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-label={
              selectedAdminEditAppointmentIsCompleted
                ? "Skoryguj cenę rozliczonej wizyty"
                : selectedAdminEditAppointmentIsReadOnly
                  ? "Szczegóły wizyty klienta"
                  : "Edytuj wizytę klienta"
            }
          >
            <button
              className="modal-close-button"
              type="button"
              onClick={() => setAdminEditAppointmentId(null)}
              aria-label="Zamknij edycję wizyty"
            >
              ×
            </button>
            <div className="modal-title">
              <p className="eyebrow">
                {selectedAdminEditAppointmentIsCompleted
                  ? "Korekta rozliczenia"
                  : selectedAdminEditAppointmentIsReadOnly
                    ? "Szczegóły wizyty"
                    : "Edycja wizyty"}
              </p>
              <h2>{selectedAdminEditAppointment.clientName}</h2>
            </div>

            <div className="admin-edit-recap">
              <span>
                {selectedAdminEditAppointment.serviceName} · {getAppointmentDisplayPrice(selectedAdminEditAppointment)}
              </span>
              <strong>
                {adminClientDateFormatter.format(dateFromKey(selectedAdminEditAppointment.dateKey))},{" "}
                {selectedAdminEditAppointment.startTime}
              </strong>
            </div>

            {selectedAdminEditAppointmentIsReadOnly ? (
              <div className="modal-client-note">
                <strong>
                  {normalizeAppointmentStatus(selectedAdminEditAppointment.status) === "cancelled"
                    ? "Wizyta została odwołana"
                    : normalizeAppointmentStatus(selectedAdminEditAppointment.status) === "no_show"
                      ? "Klient nie pojawił się na wizycie"
                      : "Wizyta została rozliczona"}
                </strong>
                <span>To jest zapis zakończonej operacji i nie można go już edytować.</span>
              </div>
            ) : (
              <>
                <div className="admin-edit-form">
                  {!selectedAdminEditAppointmentIsCompleted ? (
                    <>
                      <label>
                        Dzień
                        <input
                          type="date"
                          min={dayKey(today)}
                          value={adminEditDraft.dateKey}
                          onChange={(event) =>
                            setAdminEditDraft((current) => ({
                              ...current,
                              dateKey: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <label>
                        Godzina
                        <select
                          value={adminEditDraft.startTime}
                          onChange={(event) =>
                            setAdminEditDraft((current) => ({
                              ...current,
                              startTime: event.target.value,
                            }))
                          }
                        >
                          {workTimeOptions.slice(0, -1).map((time) => (
                            <option key={time} value={time}>
                              {time}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  ) : null}
                  <label className="admin-edit-price-field">
                    Cena tej wizyty (zł)
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="10000"
                      step="0.01"
                      value={adminEditDraft.price}
                      onChange={(event) =>
                        setAdminEditDraft((current) => ({
                          ...current,
                          price: event.target.value,
                        }))
                      }
                      aria-invalid={!isValidAppointmentPriceInput(adminEditDraft.price)}
                    />
                  </label>
                </div>

                <div className="modal-client-note">
                  <strong>
                    {selectedAdminEditAppointmentIsCompleted
                      ? "Korekta przychodu"
                      : "Zmiana tylko dla tej wizyty"}
                  </strong>
                  <span>
                    {selectedAdminEditAppointmentIsCompleted
                      ? "Nowa kwota od razu przeliczy analizę, a klient dostanie informację o korekcie. Cena pozostałych wizyt nie zmieni się."
                      : "Cena usługi dla innych klientów pozostanie bez zmian. Klient dostanie powiadomienie o nowej kwocie, a po rozliczeniu właśnie ta cena trafi do analizy."}
                  </span>
                </div>

                <div className="modal-actions">
                  <button
                    className="primary"
                    type="button"
                    disabled={
                      isSaving ||
                      !adminEditDraft.dateKey ||
                      !adminEditDraft.startTime ||
                      !isValidAppointmentPriceInput(adminEditDraft.price)
                    }
                    aria-busy={isActionPending(
                      `update_admin:${selectedAdminEditAppointment.id}`,
                    )}
                    onClick={() => {
                      void saveAdminAppointmentEdit();
                    }}
                  >
                    {selectedAdminEditAppointmentIsCompleted ? "Zapisz korektę" : "Zapisz zmianę"}
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={isSaving}
                    onClick={() => setAdminEditAppointmentId(null)}
                  >
                    Anuluj
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {waitlistDialogOpen && selectedBarber && visibleStep === "booking" ? (
        <div
          className="client-modal-backdrop waitlist-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setWaitlistDialogOpen(false);
          }}
        >
          <section
            className="client-appointment-modal client-bottom-sheet waitlist-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="waitlist-modal-title"
          >
            <div className="sheet-grabber" aria-hidden="true" />
            <button
              className="modal-close-button"
              type="button"
              onClick={() => setWaitlistDialogOpen(false)}
              aria-label="Zamknij listę rezerwową"
            >
              <X aria-hidden="true" />
            </button>
            <div className="waitlist-modal-heading">
              <span aria-hidden="true">
                <BellRing />
              </span>
              <div>
                <p className="eyebrow">Lista rezerwowa</p>
                <h2 id="waitlist-modal-title">Powiadom mnie o terminie</h2>
              </div>
            </div>
            <p className="waitlist-modal-lead">Wybierz dni, w które możesz przyjść. Gdy barber doda wolny termin, od razu dostaniesz powiadomienie. Termin będzie widoczny dla wszystkich, więc warto szybko zarezerwować.</p>
            <div className="waitlist-modal-summary">
              <ProfileAvatar
                className={`waitlist-modal-avatar ${activeClientBarber.accent}`}
                name={activeBarberName}
                photoUrl={activeBarberProfile.photoUrl}
              />
              <span>
                <small>{activeBarberName}</small>
                <strong>{selectedService.name}</strong>
                <em>{formatDuration(selectedService.durationMinutes)}</em>
              </span>
              <b>{selectedService.price}</b>
            </div>
            <form
              className="waitlist-form"
              onSubmit={(event) => {
                event.preventDefault();
                void joinClientWaitlist();
              }}
            >
              <div className="work-editor-card waitlist-planner">
                <div className="wk-block">
                  <h3 className="wk-step-title"><b>1</b>Wybierz dni</h3>
                  <DayPicker
                    selected={waitlistDraft.dates}
                    onChange={(dates) => setWaitlistDraft((current) => ({ ...current, dates }))}
                    today={today}
                    lastKey={shiftDateKey(dayKey(today), 60)}
                  />
                </div>
                <div className="wk-block">
                  <h3 className="wk-step-title"><b>2</b>Wybierz porę dnia</h3>
                  <div className="work-preset-grid wk-presets-four" role="group" aria-label="Pora dnia">
                    {waitlistTimeChoices.map((choice) => (
                      <button
                        className={waitlistDraft.timePreference === choice.id ? "active" : ""}
                        type="button"
                        key={choice.id}
                        aria-pressed={waitlistDraft.timePreference === choice.id}
                        onClick={() => setWaitlistDraft((current) => ({ ...current, timePreference: choice.id }))}
                      >
                        <strong>{choice.label}</strong>
                        <span>{choice.hours}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="wk-block">
                  <h3 className="wk-step-title"><b>3</b>Twoje dane</h3>              <div className="waitlist-contact-fields">
                <label>
                  Imię i nazwisko
                  <input
                    type="text"
                    autoComplete="name"
                    value={waitlistDraft.clientName}
                    onChange={(event) =>
                      setWaitlistDraft((current) => ({
                        ...current,
                        clientName: event.target.value,
                      }))
                    }
                    required
                  />
                </label>
                <label>
                  Numer telefonu
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={waitlistDraft.phone}
                    onChange={(event) =>
                      setWaitlistDraft((current) => ({ ...current, phone: event.target.value }))
                    }
                    required
                  />
                </label>
              </div>
                </div>
              </div>
              {waitlistFeedback?.kind === "error" ? (
                <p className="waitlist-form-error" role="alert">
                  {waitlistFeedback.message}
                </p>
              ) : null}
              <div className="waitlist-form-actions">
                <button
                  className="secondary"
                  type="button"
                  disabled={isWaitlistSaving}
                  onClick={() => setWaitlistDialogOpen(false)}
                >
                  Wróć
                </button>
                <button
                  type="submit"
                  disabled={!canJoinWaitlist || isWaitlistSaving}
                  aria-busy={isActionPending(
                    `join_waitlist:${activeBarberId}:${selectedService.id}`,
                  )}
                >
                  <BellRing aria-hidden="true" />
                  {isWaitlistSaving ? "Zapisywanie..." : `Powiadom mnie · ${waitlistDraft.dates.length} ${waitlistDraft.dates.length === 1 ? "dzień" : "dni"}`}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {clientAppointmentsListOpen && visibleStep !== "admin" ? (
        <div
          className="client-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setClientAppointmentsListOpen(false);
          }}
        >
          <section
            className="client-appointment-modal client-bottom-sheet appointment-list-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Wybierz swoją wizytę"
          >
            <header className="visits-screen-header">
              <span className="salon-brand visits-screen-brand"><img src="/brand/bnb-mark.png" alt="B'n'B Barbershop" /></span>
            </header>
            <div
              className="sheet-grabber"
              aria-hidden="true"
              onPointerDown={beginSheetGesture}
              onPointerUp={(event) =>
                endSheetGesture(event, () => setClientAppointmentsListOpen(false))
              }
              onPointerCancel={() => {
                sheetGestureRef.current = null;
              }}
            />
            <button
              className="modal-close-button"
              type="button"
              onClick={() => setClientAppointmentsListOpen(false)}
              aria-label="Zamknij listę wizyt"
            >
              ×
            </button>
            <div className="modal-title">
                <p className="eyebrow">Twoje konto</p>
                <h2>Moje wizyty</h2>
                <p className="client-visits-intro">Nadchodzące terminy i historia wizyt w B&apos;n&apos;B.</p>
            </div>

            <div className="client-appointment-list">
              <h3 className="client-visits-section-title">Nadchodzące <span>{clientAppointments.length}</span></h3>
              {clientAppointments.map((appointment) => (
                <button
                  className="client-appointment-option client-visit-history-card"
                  key={appointment.id}
                  type="button"
                  onClick={() => {
                    setClientAppointmentId(appointment.id);
                    setNotificationConfirmationAppointmentId("");
                  }}
                >
                  <span>
                    <strong>{appointment.serviceName}</strong>
                    <small>
                      {dayFormatter.format(dateFromKey(appointment.dateKey))},{" "}
                      {appointment.startTime} -{" "}
                      {addMinutesToTime(appointment.startTime, appointment.durationMinutes)}
                      {" · "}
                      {clientBarberOptions.find((barber) => barber.id === appointment.barberId)
                        ?.name ?? "Barber"}
                    </small>
                    <em className={`appointment-status ${normalizeAppointmentStatus(appointment.status)}`}>
                      {appointmentStatusLabels[normalizeAppointmentStatus(appointment.status)]}
                    </em>
                  </span>
                  <b>{appointment.price}</b>
                </button>
              ))}
              {!clientAppointments.length ? (
                <div className="client-appointment-empty"><strong>Nie masz teraz zaplanowanej wizyty.</strong><p>Gdy zarezerwujesz termin, pojawi się tutaj.</p></div>
              ) : null}
              <h3 className="client-visits-section-title client-visits-history-title">Poprzednie wizyty <span>{ownClientAppointments.filter((appointment) => appointment.userId === activeUser?.uid && getAppointmentEndDateTime(appointment).getTime() <= currentDate.getTime()).length}</span></h3>
              {[...ownClientAppointments]
                .filter((appointment) => appointment.userId === activeUser?.uid && getAppointmentEndDateTime(appointment).getTime() <= currentDate.getTime())
                .sort((a, b) => getAppointmentDateTime(b).getTime() - getAppointmentDateTime(a).getTime())
                .slice(0, showAllPastClientVisits ? undefined : 5)
                .map((appointment) => (
                  <button className="client-appointment-option client-visit-history-card" key={appointment.id} type="button" onClick={() => { setClientAppointmentId(appointment.id); setNotificationConfirmationAppointmentId(""); }}>
                    <span><strong>{appointment.serviceName}</strong><small>{dayFormatter.format(dateFromKey(appointment.dateKey))}, {appointment.startTime} · {clientBarberOptions.find((barber) => barber.id === appointment.barberId)?.name ?? "Barber B'n'B"}</small><em className={`appointment-status ${normalizeAppointmentStatus(appointment.status)}`}>{appointmentStatusLabels[normalizeAppointmentStatus(appointment.status)]}</em></span><b>{appointment.price}</b>
                  </button>
                ))}
              {ownClientAppointments.filter((appointment) => appointment.userId === activeUser?.uid && getAppointmentEndDateTime(appointment).getTime() <= currentDate.getTime()).length > 5 && !showAllPastClientVisits ? <button className="client-visits-show-more" type="button" onClick={() => setShowAllPastClientVisits(true)}>Pokaż wszystkie poprzednie wizyty</button> : null}
            </div>
            {lastCompletedClientAppointment ? (
              <section className="client-repeat-visit" aria-labelledby="client-repeat-title">
                <span className="eyebrow">Ostatnia wizyta</span>
                <h3 id="client-repeat-title">Czas na kolejne cięcie?</h3>
                <p>
                  {lastCompletedClientAppointment.serviceName} · {dayFormatter.format(dateFromKey(lastCompletedClientAppointment.dateKey))} ·{" "}
                  {lastCompletedClientAppointmentBarber?.name ?? "Barber B'n'B"}
                </p>
                <button
                  type="button"
                  onClick={() => repeatClientAppointment(lastCompletedClientAppointment)}
                >
                  Umów ponownie
                  <ChevronRight aria-hidden="true" />
                </button>
              </section>
            ) : null}
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {selectedClientAppointment && visibleStep !== "admin" ? (
        <div
          className={`client-modal-backdrop ${
            selectedClientOpenedFromConfirmationNotification
              ? "notification-confirmation-backdrop"
              : ""
          }`}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeClientAppointmentDetails();
          }}
        >
          <section
            className={`client-appointment-modal client-bottom-sheet appointment-detail-sheet ${
              selectedClientOpenedFromConfirmationNotification
                ? "notification-confirmation-modal"
                : ""
            }`}
            role={selectedClientNeedsConfirmation ? "alertdialog" : "dialog"}
            aria-modal="true"
            aria-labelledby="client-appointment-detail-title"
            aria-describedby={
              selectedClientOpenedFromConfirmationNotification
                ? "notification-confirmation-description"
                : undefined
            }
          >
            <div
              className="sheet-grabber"
              aria-hidden="true"
              onPointerDown={beginSheetGesture}
              onPointerUp={(event) => endSheetGesture(event, closeClientAppointmentDetails)}
              onPointerCancel={() => {
                sheetGestureRef.current = null;
              }}
            />
            <button
              className="modal-close-button"
              type="button"
              onClick={closeClientAppointmentDetails}
              aria-label="Zamknij szczegóły wizyty"
            >
              ×
            </button>
            <div className="modal-title">
              <p className="eyebrow">
                {selectedClientOpenedFromConfirmationNotification && selectedClientNeedsConfirmation
                  ? "Odpowiedź wymagana"
                  : selectedClientAppointmentIsRescheduled
                  ? "Zmiana terminu"
                  : "Twoja wizyta"}
              </p>
              <h2 id="client-appointment-detail-title">
                {selectedClientAwaitingBarber
                  ? "Termin czeka na potwierdzenie"
                  : selectedClientOpenedFromConfirmationNotification && selectedClientNeedsConfirmation
                  ? "Potwierdź nowy termin"
                  : selectedClientAppointment.serviceName}
              </h2>
            </div>

            {selectedClientOpenedFromConfirmationNotification ? (
              <div className="notification-confirmation-intro">
                <span aria-hidden="true">✓</span>
                <p id="notification-confirmation-description">
                {selectedClientAwaitingBarber
                    ? "Czekamy na potwierdzenie barbera. Termin jest wstępnie zarezerwowany."
                    : selectedClientNeedsConfirmation
                    ? "Barber zaproponował zmianę Twojej wizyty. Sprawdź nowy termin i wybierz jedną z dwóch odpowiedzi."
                    : "Dziękujemy — odpowiedź została zapisana i barber już ją widzi."}
                </p>
              </div>
            ) : null}

            {selectedClientAppointmentBarber ? (
              <div className="appointment-barber-row">
                <ProfileAvatar
                  className={`appointment-barber-avatar ${selectedClientAppointmentBarber.accent}`}
                  name={selectedClientAppointmentBarber.name}
                  photoUrl={selectedClientAppointmentBarber.photoUrl}
                />
                <span>
                  <small>Barber</small>
                  <strong>{selectedClientAppointmentBarber.name}</strong>
                </span>
              </div>
            ) : null}

            <div className="modal-details">
              <span>
                <small>Dzień</small>
                <strong>{dayFormatter.format(dateFromKey(selectedClientAppointment.dateKey))}</strong>
              </span>
              <span>
                <small>Godzina</small>
                <strong>
                  {selectedClientAppointment.startTime} -{" "}
                  {addMinutesToTime(
                    selectedClientAppointment.startTime,
                    selectedClientAppointment.durationMinutes,
                  )}
                </strong>
              </span>
              <span>
                <small>Czas trwania</small>
                <strong>{formatDuration(selectedClientAppointment.durationMinutes)}</strong>
              </span>
              <span>
                <small>Cena</small>
                <strong>{selectedClientAppointment.price}</strong>
              </span>
              <span>
                <small>Status</small>
                <strong>
                  {appointmentStatusLabels[normalizeAppointmentStatus(selectedClientAppointment.status)]}
                </strong>
              </span>
            </div>

            <div className="modal-client-note">
              <strong>
                {selectedClientAppointmentIsClosed
                  ? normalizeAppointmentStatus(selectedClientAppointment.status) === "cancelled"
                    ? "Wizyta została odwołana"
                    : normalizeAppointmentStatus(selectedClientAppointment.status) === "no_show"
                      ? "Wizyta została oznaczona jako nieobecność"
                      : "Wizyta została zakończona"
                  : selectedClientAwaitingBarber
                    ? "Czekamy na potwierdzenie barbera"
                  : selectedClientNeedsConfirmation
                  ? "Czy nowy termin Ci odpowiada?"
                  : selectedClientAppointmentIsRescheduled
                    ? "Czekamy na potwierdzenie barbera"
                    : selectedClientAppointment.rescheduleRefusedFrom
                      ? "Nowy termin nie pasuje barberowi"
                    : selectedClientAppointment.attendanceConfirmedAt
                      ? "Obecność potwierdzona"
                      : selectedClientAppointment.confirmedBy === "client"
                      ? "Termin potwierdzony"
                      : selectedClientAppointment.clientName}
              </strong>
              <span>
                {selectedClientAppointmentIsClosed
                  ? "To podsumowanie pozostaje dostępne po otwarciu powiadomienia."
                  : selectedClientAwaitingBarber
                    ? "Wybrany termin jest zarezerwowany. Barber potwierdzi wizytę albo zaproponuje inną godzinę."
                  : selectedClientNeedsConfirmation
                  ? "Sprawdź datę i godzinę powyżej. Jeśli wszystko się zgadza, potwierdź nowy termin."
                  : selectedClientAppointmentIsRescheduled
                    ? "Twoja propozycja zmiany została zapisana. Barber może ją teraz potwierdzić."
                    : selectedClientAppointment.rescheduleRefusedFrom
                      ? `Termin ${dayFormatter.format(dateFromKey(selectedClientAppointment.rescheduleRefusedFrom.dateKey))}, ${selectedClientAppointment.rescheduleRefusedFrom.startTime} nie pasuje. Wizyta zostaje w dawnym terminie. Wybierz inny przyciskiem „Zmień”.`
                    : selectedClientAppointment.attendanceConfirmedAt
                      ? "Dziękujemy. Barber widzi, że będziesz. W razie zmiany planów odwołaj wizytę, żeby ktoś inny mógł skorzystać z terminu."
                      : selectedClientAppointment.confirmedBy === "client"
                      ? "Dziękujemy. Barber widzi już Twoje potwierdzenie."
                      : "W razie zmiany planów możesz przesunąć termin albo odwołać wizytę."}
              </span>
            </div>

            {normalizeAppointmentStatus(selectedClientAppointment.status) === "completed" &&
            selectedClientAppointment.userId === activeUser?.uid ? (
              <ReviewPrompt
                key={selectedClientAppointment.id}
                appointmentId={selectedClientAppointment.id}
                barberName={selectedClientAppointmentBarber?.name ?? ""}
                onSubmitted={() =>
                  setReviewedBarberIds((ids) =>
                    ids ? [...ids, selectedClientAppointment.barberId] : [selectedClientAppointment.barberId],
                  )
                }
              />
            ) : null}

            {bookingError ? <p className="modal-operation-error" role="alert">{bookingError}</p> : null}

            {!selectedClientAppointmentIsClosed ? <CalendarButton summary={appointmentToBookingSummary(selectedClientAppointment, selectedClientAppointmentBarber?.name)} /> : null}

            {!selectedClientAppointmentIsClosed ? (
              <div
                className={`modal-actions ${
                  selectedClientNeedsConfirmation || selectedClientCanConfirmAttendance ? "with-confirmation" : ""
                } ${selectedClientOpenedFromConfirmationNotification ? "notification-confirmation-actions" : ""}`}
              >
                {selectedClientNeedsConfirmation ? (
                  <button
                    className="confirm"
                    type="button"
                    autoFocus={selectedClientOpenedFromConfirmationNotification}
                    disabled={isSaving || isActionPending(`confirm_client:${selectedClientAppointment.id}`)}
                    aria-busy={isActionPending(`confirm_client:${selectedClientAppointment.id}`)}
                    onClick={() => confirmClientRescheduledAppointment(selectedClientAppointment.id)}
                  >
                    {isSaving ? "Potwierdzanie..." : "Potwierdzam nowy termin"}
                  </button>
                ) : null}
                {selectedClientCanConfirmAttendance && !selectedClientOpenedFromConfirmationNotification ? (
                  <button
                    className="confirm"
                    type="button"
                    disabled={isSaving || isActionPending(`attend_client:${selectedClientAppointment.id}`)}
                    aria-busy={isActionPending(`attend_client:${selectedClientAppointment.id}`)}
                    onClick={() => void confirmClientAttendance(selectedClientAppointment.id)}
                  >
                    Będę na wizycie
                  </button>
                ) : null}
                {selectedClientOpenedFromConfirmationNotification && !selectedClientNeedsConfirmation ? (
                  <button className="confirm" type="button" onClick={closeClientAppointmentDetails}>
                    Gotowe — zamknij
                  </button>
                ) : (
                  <>
                    <button
                      className={selectedClientOpenedFromConfirmationNotification ? "alternative" : ""}
                      type="button"
                      disabled={isSaving}
                      onClick={() => beginClientReschedule(selectedClientAppointment)}
                    >
                      {selectedClientOpenedFromConfirmationNotification
                        ? "Termin mi nie pasuje"
                        : "Zmień"}
                    </button>
                    {!selectedClientOpenedFromConfirmationNotification ? (
                      <ConfirmButton
                  className="danger"
                  disabled={isSaving}
                  confirmLabel="Na pewno odwołać?"
                  onConfirm={() => void cancelClientAppointment(selectedClientAppointment.id)}
                >
                  Odwołaj wizytę
                </ConfirmButton>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
      </ModalPresence>

      <ModalPresence>
      {pendingClientCancellation && visibleStep !== "admin" ? (
        <div
          className="client-modal-backdrop cancellation-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPendingClientCancellationId(null);
          }}
        >
          <section
            className="client-appointment-modal client-bottom-sheet cancellation-sheet"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cancellation-title"
            aria-describedby="cancellation-description"
          >
            <div
              className="sheet-grabber"
              aria-hidden="true"
              onPointerDown={beginSheetGesture}
              onPointerUp={(event) =>
                endSheetGesture(event, () => setPendingClientCancellationId(null))
              }
              onPointerCancel={() => {
                sheetGestureRef.current = null;
              }}
            />
            <button
              className="modal-close-button"
              type="button"
              onClick={() => setPendingClientCancellationId(null)}
              aria-label="Wróć bez odwoływania wizyty"
            >
              ×
            </button>
            <div className="modal-title">
              <p className="eyebrow">Potwierdzenie</p>
              <h2 id="cancellation-title">Odwołać wizytę?</h2>
            </div>
            <p className="cancellation-copy" id="cancellation-description">
              {pendingClientCancellation.serviceName}, {dayFormatter.format(
                dateFromKey(pendingClientCancellation.dateKey),
              )} o {pendingClientCancellation.startTime}. Tej operacji nie można cofnąć.
            </p>
            <div className="modal-actions cancellation-actions">
              <button type="button" onClick={() => setPendingClientCancellationId(null)}>
                Wróć
              </button>
              <button
                className="danger"
                type="button"
                disabled={isSaving}
                aria-busy={isActionPending(`cancel_client:${pendingClientCancellation.id}`)}
                onClick={() => cancelClientAppointment(pendingClientCancellation.id)}
              >
                Odwołaj wizytę
              </button>
            </div>
          </section>
        </div>
      ) : null}
      </ModalPresence>

      {(bookingError || dataError) && visibleStep !== "confirm" && !(wizardOpen && visibleStep === "booking") ? (
        <div
          className={`booking-operation-error${!bookingError && dataError ? " has-action" : ""}`}
          role="alert"
        >
          <span>{bookingError || dataError}</span>
          {!bookingError && dataError ? (
            <button
              type="button"
              disabled={isRetryingData}
              aria-busy={isRetryingData}
              onClick={() => void retryClientAppointmentData()}
            >
              {isRetryingData ? "Odświeżam..." : "Spróbuj ponownie"}
            </button>
          ) : null}
        </div>
      ) : null}

      {visibleStep !== "admin" && visibleStep !== "booking" ? (
        <footer className="bottom-footer" aria-label="Akcja rezerwacji">
          <button
            className={footerClassName}
            type="button"
            disabled={footerDisabled}
            aria-busy={
              visibleStep === "confirm"
                ? isActionPending("create_client:booking")
                : false
            }
            onClick={() => {
              if (visibleStep === "confirm") {
                void confirmBooking();
                return;
              }

              setSelectedTime("");
              setBookingSummary(null);
              setWizardOpen(false);
              setSalonOpen(true);
              setStep("booking");
            }}
          >
            {footerLabel}
          </button>
        </footer>
      ) : null}
      </main>
    </>
  );
}
