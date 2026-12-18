export const en = {
  // Common
  "common.retry": "Retry",
  "common.cancel": "Cancel",
  "common.remove": "Remove",
  "common.refresh": "Refresh",
  "common.signIn": "Sign in",
  "common.syncing": "Syncing…",
  "common.none": "None",
  "common.attached": "Attached",
  "common.notes": "Notes",
  "common.optional": "Optional",
  "common.dismiss": "Dismiss",
  "common.loadErrorDesc": "Check your connection and try again.",

  // Theme & language toggles
  "theme.switchToLight": "Switch to light theme",
  "theme.switchToDark": "Switch to dark theme",
  "language.switchToArabic": "Switch language to Arabic",
  "language.switchToEnglish": "Switch language to English",
  "language.shortArabic": "ع",
  "language.shortEnglish": "EN",

  // Brand
  "brand.title": "Cleaning Management",
  "brand.subtitle": "Staff App",

  // Validation
  "validation.emailRequired": "Email is required",
  "validation.emailTooLong": "Email must not exceed {max} characters",
  "validation.emailInvalid": "Enter a valid email address",
  "validation.passwordRequired": "Password is required",
  "validation.nameRequired": "Name is required",
  "validation.nameTooLong": "Name must not exceed {max} characters",
  "validation.passwordTooShort":
    "Password must be at least {min} characters",
  "validation.passwordTooLong":
    "Password must not exceed {max} characters",
  "validation.passwordComplexity":
    "Password must include uppercase, lowercase, and a number",

  // Sign in
  "signIn.title": "Sign in",
  "signIn.description": "Staff sign in for Cleaning Management",
  "signIn.registeredNotice":
    "Account created. Sign in with your new credentials.",
  "signIn.emailLabel": "Email",
  "signIn.emailPlaceholder": "you@example.com",
  "signIn.passwordLabel": "Password",
  "signIn.forgotLink": "Forgot password?",
  "signIn.passwordPlaceholder": "Enter your password",
  "signIn.showPassword": "Show password",
  "signIn.hidePassword": "Hide password",
  "signIn.signingIn": "Signing in...",
  "signIn.submit": "Sign in",
  "signIn.footerPrompt": "Don't have an account?",
  "signIn.footerLink": "Create account",

  // Sign up
  "signUp.backA11y": "Back to sign in",
  "signUp.title": "Create account",
  "signUp.description": "Register as staff for Cleaning Management",
  "signUp.nameLabel": "Name",
  "signUp.namePlaceholder": "Jane Doe",
  "signUp.emailLabel": "Email",
  "signUp.emailPlaceholder": "you@example.com",
  "signUp.passwordLabel": "Password",
  "signUp.passwordPlaceholder": "Create a password",
  "signUp.showPassword": "Show password",
  "signUp.hidePassword": "Hide password",
  "signUp.check.length": "8+ chars",
  "signUp.check.upper": "Uppercase",
  "signUp.check.lower": "Lowercase",
  "signUp.check.number": "Number",
  "signUp.creating": "Creating account...",
  "signUp.submit": "Create account",
  "signUp.footerPrompt": "Already have an account?",
  "signUp.footerLink": "Sign in",

  // Forgot password
  "forgot.backA11y": "Back to sign in",
  "forgot.title": "Forgot password",
  "forgot.description":
    "Enter your email address and we'll send you password reset instructions.",
  "forgot.emailLabel": "Email",
  "forgot.emailPlaceholder": "you@example.com",
  "forgot.sending": "Sending instructions...",
  "forgot.submit": "Send reset instructions",
  "forgot.footerPrompt": "Remembered your password?",
  "forgot.sentTitle": "Check your email",
  "forgot.fallbackSuccess":
    "If an account exists for that email address, password reset instructions have been sent.",
  "forgot.resentNotice": "Password reset instructions requested again.",
  "forgot.helper":
    "Don't see the email? Check your spam or junk folder, or request another link once the timer ends.",
  "forgot.backToSignIn": "Back to sign in",
  "forgot.resending": "Resending...",
  "forgot.resendIn": "Resend in {seconds}s",
  "forgot.resend": "Resend instructions",
  "forgot.useDifferentEmail": "Use a different email",

  // Tabs
  "tabs.rooms": "Rooms",
  "tabs.scan": "Scan",
  "tabs.history": "History",
  "tabs.profile": "Profile",
  "tabs.roomsA11y": "Rooms tab",
  "tabs.scanA11y": "Scan tab",
  "tabs.historyA11y": "History tab",
  "tabs.historyPendingA11y": "History tab, {count} pending sync",
  "tabs.profileA11y": "Profile tab",

  // Rooms library / statuses / frequencies
  "frequency.daily": "Daily",
  "frequency.weekdays": "Mon–Fri",
  "frequency.weekends": "Weekends",
  "frequency.weekly": "Weekly",
  "frequency.biweekly": "Every 2 weeks",
  "frequency.monthly": "Monthly",
  "status.due": "Due",
  "status.completed": "Done",
  "status.overdue": "Overdue",
  "status.not_due": "Not due",
  "rooms.noTimeWindow": "No time window",

  // Rooms screen
  "rooms.title": "Rooms",
  "rooms.subtitle.default": "Assigned cleaning rooms",
  "rooms.subtitle.count.one": "{count} room",
  "rooms.subtitle.count.other": "{count} rooms",
  "rooms.subtitle.overdue": "{count} overdue",
  "rooms.subtitle.due": "{count} due",
  "rooms.subtitle.allDone": "all done today",
  "rooms.loadingA11y": "Loading assigned rooms",
  "rooms.retryA11y": "Retry loading rooms",
  "rooms.errorTitle": "Couldn't load rooms",
  "rooms.tryAgain": "Try again",
  "rooms.noResultsTitle": "No matching rooms",
  "rooms.noResultsDesc":
    "Try adjusting your search query, status tab, or floor filter to see more assigned rooms.",
  "rooms.clearFilters": "Clear filters",
  "rooms.noRoomsTitle": "No rooms assigned",
  "rooms.noRoomsDesc":
    "Rooms assigned to your cleaning schedule will appear here. Pull down anytime to check for updates.",
  "rooms.scanRoomQr": "Scan Room QR",

  // Rooms filter bar
  "roomsFilter.searchPlaceholder": "Search rooms, floors, or times...",
  "roomsFilter.searchA11y": "Search assigned rooms",
  "roomsFilter.clearSearchA11y": "Clear search",
  "roomsFilter.tab.all": "All",
  "roomsFilter.tab.due": "Due",
  "roomsFilter.tab.completed": "Done",
  "roomsFilter.tab.overdue": "Overdue",
  "roomsFilter.tab.not_due": "Not due",
  "roomsFilter.statusA11y": "{label} rooms, {count}",
  "roomsFilter.allFloors": "All floors",
  "roomsFilter.byFloor": "Filter by {floor}",

  // Room card
  "roomCard.a11y":
    "{name}, {floor}, {timeWindow}, status {status}",
  "roomCard.assigned": "Assigned",
  "roomCard.windowsToday.one": " · {count} window today",
  "roomCard.windowsToday.other": " · {count} windows today",
  "roomCard.scanQrA11y": "Scan QR for {name}",
  "roomCard.scanQr": "Scan QR",
  "roomCard.completedToday": "Completed today",
  "roomCard.offToday": "Off today",

  // Pending sync banner
  "syncBanner.issue.one": "{count} sync issue",
  "syncBanner.issue.other": "{count} sync issues",
  "syncBanner.pending.one": "{count} pending sync",
  "syncBanner.pending.other": "{count} pending sync",
  "syncBanner.descSyncing":
    "Uploading queued scans safely (duplicates prevented by scan ID).",
  "syncBanner.descFailed":
    "Review failed scans in History to retry or remove.",
  "syncBanner.descOnline":
    "Queued offline scans will auto-sync — tap Sync now to retry immediately.",
  "syncBanner.descOffline":
    "No network connection — queued locally and will auto-sync when back online.",
  "syncBanner.syncNowA11y": "Sync queued scans now",
  "syncBanner.syncNow": "Sync",

  // Scan screen
  "scan.title": "Scan",
  "scan.subtitle.scanner": "Scan room QR on entry",
  "scan.subtitle.review": "Optional checklist & photo",
  "scan.subtitle.queued": "Queued offline · pending sync",
  "scan.subtitle.confirmed": "Cleaning confirmed",
  "scan.subtitle.synced": "Synced automatically",

  // QR camera scanner
  "scanner.invalidQr":
    "This QR code is not a valid room code. Point your camera at the room entry QR code.",
  "scanner.checkingPermission": "Checking camera permission…",
  "scanner.permissionTitle": "Camera Access Required",
  "scanner.permissionDesc":
    "Every room cleaning must be verified by scanning the room QR code on entry. Manual checkoff is disabled.",
  "scanner.allowCameraA11y": "Allow camera access",
  "scanner.openSettingsA11y": "Open device settings",
  "scanner.allowCamera": "Allow Camera Access",
  "scanner.openSettings": "Open Settings",
  "scanner.mountErrorFallback":
    "Unable to start camera preview on this device.",
  "scanner.cameraUnavailable": "Camera Unavailable",
  "scanner.retryCamera": "Retry Camera",
  "scanner.policyPill": "QR Entry Required · No Manual Checkoff",
  "scanner.torchOffA11y": "Turn flashlight off",
  "scanner.torchOnA11y": "Turn flashlight on",
  "scanner.viewfinderHint": "Align the room QR code inside the frame",
  "scanner.scanAgain": "Scan Again",
  "scanner.infoBar":
    "Scan the room QR on entry. Next, you can add an optional checklist and proof photo before confirming.",

  // Scan checklist review
  "review.photoTooLarge":
    "Photo exceeds the 5 MB limit. Try taking a new photo.",
  "review.photoFormat":
    "Unsupported photo format. Please use JPEG, PNG, or WebP.",
  "review.cameraPermTitle": "Camera permission needed",
  "review.cameraPermMsg":
    "Allow camera access to take a cleaning proof photo.",
  "review.libraryPermTitle": "Photo library permission needed",
  "review.libraryPermMsg":
    "Allow photo library access to choose a proof photo.",
  "review.roomScanned": "Room QR Scanned",
  "review.entryMeta": "Entry {time} · {token}",
  "review.rescanA11y": "Rescan QR code",
  "review.rescan": "Rescan",
  "review.errorTitle": "Unable to record cleaning",
  "review.checklistTitle": "Cleaning Checklist",
  "review.checklistSelected.one":
    "{count} of {total} selected",
  "review.checklistSelected.other":
    "{count} of {total} selected",
  "review.checklistOptionalHint": "Optional · tap completed tasks",
  "review.notesLabel": "Notes (optional)",
  "review.notesPlaceholder": "Add any maintenance or cleaning notes…",
  "review.proofPhoto": "Proof Photo",
  "review.proofPhotoDesc":
    "Attach a photo of the cleaned room (max 5 MB)",
  "review.photoPreviewA11y": "Selected proof photo preview",
  "review.retake": "Retake",
  "review.remove": "Remove",
  "review.takePhotoA11y": "Take proof photo with camera",
  "review.takePhoto": "Take Photo",
  "review.choosePhotoA11y": "Choose proof photo from library",
  "review.choosePhoto": "Choose Photo",
  "review.confirmA11y": "Confirm cleaning",
  "review.submittingPhoto": "Submitting & Uploading Photo…",
  "review.recording": "Recording Cleaning…",
  "review.confirm": "Confirm Cleaning",
  "review.cancelRescan": "Cancel & Scan Different Room",

  // Checklist items
  "checklist.surfaces_sanitized.label": "Surfaces wiped & sanitized",
  "checklist.surfaces_sanitized.description":
    "Desks, counters, handles, and high-touch points",
  "checklist.floor_cleaned.label": "Floor swept & mopped",
  "checklist.floor_cleaned.description":
    "Vacuumed, swept, or wet-mopped clear of debris",
  "checklist.trash_emptied.label": "Trash bins emptied",
  "checklist.trash_emptied.description":
    "Waste removed and fresh liners installed",
  "checklist.restroom_restocked.label": "Supplies & restroom restocked",
  "checklist.restroom_restocked.description":
    "Soap, paper towels, and essentials replenished",
  "checklist.glass_mirrors_cleaned.label": "Glass & mirrors cleaned",
  "checklist.glass_mirrors_cleaned.description":
    "Streak-free mirrors, partitions, and entry glass",

  // Scan confirmation view
  "confirm.duplicateTitle": "Cleaning Already Recorded",
  "confirm.title": "Cleaning Confirmed",
  "confirm.subtitle":
    "QR entry verified and logged to your audit trail.",
  "confirm.photoUploadFailed": "Proof photo didn't upload",
  "confirm.photoUploadFailedDesc":
    "Your cleaning is already recorded. {error}",
  "confirm.uploadingPhoto": "Uploading Photo…",
  "confirm.retryPhotoUpload": "Retry Photo Upload",
  "confirm.verificationSummary": "Verification Summary",
  "confirm.entryScanned": "Entry Scanned",
  "confirm.recorded": "Recorded",
  "confirm.scanId": "Scan ID",
  "confirm.proofPhoto": "Proof Photo",
  "confirm.attached": "Attached",
  "confirm.uploadPending": "Upload pending",
  "confirm.none": "None",
  "confirm.photoA11y": "Uploaded cleaning proof photo",
  "confirm.checklist": "Checklist ({count})",
  "confirm.scanNextA11y": "Scan next room",
  "confirm.scanNext": "Scan Next Room",
  "confirm.backToRoomsA11y": "Back to assigned rooms",
  "confirm.backToRooms": "Back to Rooms",

  // Scan queued view
  "queued.synced": "Synced",
  "queued.pendingSync": "Pending Sync",
  "queued.titleSynced": "Scan Synced Automatically",
  "queued.titlePhotoQueued": "Proof Photo Queued Offline",
  "queued.titleLocal": "Scan Saved Locally",
  "queued.subtitleSynced":
    "Connection restored — your queued scan has been safely synced with no duplicates.",
  "queued.subtitlePhoto":
    "Your room cleaning is recorded. The proof photo is saved locally and will auto-upload when back online.",
  "queued.subtitleLocal":
    "No network connection right now. Your scan ID and timestamp are queued locally and will auto-sync safely when back online — no duplicate cleanings.",
  "queued.detailsTitle": "Queued Scan Details",
  "queued.syncStatus": "Sync Status",
  "queued.pendingSyncLower": "Pending sync",
  "queued.entryScanned": "Entry Scanned",
  "queued.clientScanId": "Client Scan ID",
  "queued.qrToken": "QR Token",
  "queued.proofPhoto": "Proof Photo",
  "queued.savedLocallyPending": "Saved locally (pending)",
  "queued.none": "None",
  "queued.photoA11y": "Queued cleaning proof photo",
  "queued.checklist": "Checklist ({count})",
  "queued.scanNextA11y": "Scan next room",
  "queued.scanNext": "Scan Next Room",
  "queued.retrySyncA11y": "Retry syncing queued scans now",
  "queued.retrySync": "Retry Sync",
  "queued.viewSyncedHistoryA11y": "View synced scan in history",
  "queued.viewPendingHistoryA11y": "View pending scans in history",
  "queued.viewHistory": "View History",
  "queued.viewQueue": "View Queue",

  // History screen
  "history.title": "History",
  "history.subtitle.completed": "Completed cleanings",
  "history.subtitle.pendingSuffix": " · {count} pending sync",
  "history.subtitle.pending.one": "{count} scan pending sync",
  "history.subtitle.pending.other": "{count} scans pending sync",
  "history.subtitle.noneMatching": "No matching scans",
  "history.subtitle.matching.one": "{count} matching scan",
  "history.subtitle.matching.other": "{count} matching scans",
  "history.subtitle.completedCount.one": "{count} completed scan",
  "history.subtitle.completedCount.other": "{count} completed scans",
  "history.loadingA11y": "Loading scan history",
  "history.discardTitle": "Remove failed scan?",
  "history.discardMessage":
    "This scan could not be accepted by the server and will be removed from your local queue.",
  "history.offlineQueue": "Offline Queue",
  "history.pendingCount.one": "{count} pending",
  "history.pendingCount.other": "{count} pending",
  "history.syncAllA11y": "Sync all queued scans now",
  "history.syncAll": "Sync all",
  "history.syncedHistory": "Synced History",
  "history.loadingMore": "Loading more scans…",
  "history.retryLoadMoreA11y": "Retry loading more scans",
  "history.loadMoreA11y": "Load more scan history",
  "history.loadMore": "Load more",
  "history.retryLoadingA11y": "Retry loading scan history",

  // History filter bar
  "historyFilter.allTime": "All time",
  "historyFilter.today": "Today",
  "historyFilter.last7": "Last 7 days",
  "historyFilter.last30": "Last 30 days",
  "historyFilter.allScans": "All scans",
  "historyFilter.withPhoto": "With photo",
  "historyFilter.noPhoto": "No photo",
  "historyFilter.byDateA11y": "Filter by {label}",
  "historyFilter.photoA11y": "Filter: {label}",

  // History empty state
  "historyEmpty.errorTitle": "Couldn't load history",
  "historyEmpty.tryAgain": "Try again",
  "historyEmpty.noResultsTitle": "No matching scans",
  "historyEmpty.noResultsDesc":
    "No scan logs match your selected date range or photo filter.",
  "historyEmpty.clearFilters": "Clear filters",
  "historyEmpty.noScansTitle": "No scan history yet",
  "historyEmpty.noScansDesc":
    "Your completed room cleanings and verified QR scan logs will appear here.",
  "historyEmpty.scanQr": "Scan Room QR",
  "historyEmpty.refresh": "Refresh",

  // History scan card
  "card.taskChecked.one": "{count} task checked",
  "card.taskChecked.other": "{count} tasks checked",
  "card.notesAdded": "Notes added",
  "card.qrVerified": "QR verified",
  "card.a11y": "{room}, {floor}, scanned {relativeDay} at {time}",
  "card.verified": "Verified",
  "card.previewPhotoA11y": "Preview proof photo for {room}",
  "card.thumbA11y": "Proof photo thumbnail for {room}",
  "card.photo": "Photo",
  "card.scanned": "Scanned",
  "card.synced": "Synced",
  "card.proofPhoto": "Proof photo",
  "card.attached": "Attached",
  "card.none": "None",
  "card.scanId": "Scan ID",
  "card.checklist": "Checklist ({count})",
  "card.notes": "Notes",

  // Photo preview modal
  "photoPreview.closeA11y": "Close proof photo preview",
  "photoPreview.photoA11y": "Proof photo for {room}",
  "photoPreview.cleaningPhotoA11y": "Cleaning proof photo",
  "photoPreview.unable": "Unable to load photo",
  "photoPreview.unableDesc":
    "Pull to refresh history to fetch a fresh photo link.",

  // Pending scan card
  "pendingScan.syncFailed": "Sync failed",
  "pendingScan.pendingSync": "Pending sync",
  "pendingScan.queuedQr": "Queued QR ({token})",
  "pendingScan.photoPendingUpload": "Photo pending upload",
  "pendingScan.roomResolvesOnSync": "Room resolves on sync",
  "pendingScan.a11y":
    "{title}, {status}, scanned {relativeDay} at {time}",
  "pendingScan.photoPreviewA11y": "Queued proof photo preview",
  "pendingScan.id": "ID {id}…",
  "pendingScan.photoQueued": "Photo queued",
  "pendingScan.retryA11y": "Retry syncing this scan",
  "pendingScan.retry": "Retry",
  "pendingScan.removeA11y": "Remove failed scan from queue",
  "pendingScan.remove": "Remove",
  "pendingScan.scanned": "Scanned",
  "pendingScan.clientScanId": "Client Scan ID",
  "pendingScan.qrToken": "QR Token",
  "pendingScan.checklist": "Checklist ({count})",

  // Profile
  "profile.title": "Profile",
  "profile.subtitle": "Staff account",
  "profile.signedInAs": "Signed in as",
  "profile.staffMember": "Staff member",
  "profile.staff": "staff",
  "profile.signOut": "Sign out",

  // Dates
  "date.today": "Today",
  "date.yesterday": "Yesterday",

  // API & auth errors
  "api.timeout": "Request timed out. Check your connection and try again.",
  "api.unreachable":
    "Unable to reach the server. Check your connection and try again.",
  "api.requestFailed": "Request failed ({status})",
  "api.unknown": "Unknown error",
  "auth.staffOnly":
    "Access denied. Only staff accounts can sign in to this app.",
} as const;

export type TranslationKey = keyof typeof en;
