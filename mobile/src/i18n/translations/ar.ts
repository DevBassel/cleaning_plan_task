import type { TranslationKey } from "./en";

const arMessages = {
  // Common
  "common.retry": "إعادة المحاولة",
  "common.cancel": "إلغاء",
  "common.remove": "إزالة",
  "common.refresh": "تحديث",
  "common.signIn": "تسجيل الدخول",
  "common.syncing": "جارٍ المزامنة…",
  "common.none": "لا يوجد",
  "common.attached": "مرفقة",
  "common.notes": "ملاحظات",
  "common.optional": "اختياري",
  "common.dismiss": "إغلاق",
  "common.loadErrorDesc": "تحقق من اتصالك وحاول مرة أخرى.",

  // Theme & language toggles
  "theme.switchToLight": "التبديل إلى المظهر الفاتح",
  "theme.switchToDark": "التبديل إلى المظهر الداكن",
  "language.switchToArabic": "التبديل إلى اللغة العربية",
  "language.switchToEnglish": "التبديل إلى اللغة الإنجليزية",
  "language.shortArabic": "ع",
  "language.shortEnglish": "EN",

  // Brand
  "brand.title": "إدارة التنظيف",
  "brand.subtitle": "تطبيق الموظفين",

  // Validation
  "validation.emailRequired": "البريد الإلكتروني مطلوب",
  "validation.emailTooLong":
    "يجب ألا يتجاوز البريد الإلكتروني {max} حرفًا",
  "validation.emailInvalid": "أدخل عنوان بريد إلكتروني صالحًا",
  "validation.passwordRequired": "كلمة المرور مطلوبة",
  "validation.nameRequired": "الاسم مطلوب",
  "validation.nameTooLong": "يجب ألا يتجاوز الاسم {max} حرفًا",
  "validation.passwordTooShort":
    "يجب أن تكون كلمة المرور {min} أحرف على الأقل",
  "validation.passwordTooLong":
    "يجب ألا تتجاوز كلمة المرور {max} حرفًا",
  "validation.passwordComplexity":
    "يجب أن تتضمن كلمة المرور حرفًا كبيرًا وحرفًا صغيرًا ورقمًا",

  // Sign in
  "signIn.title": "تسجيل الدخول",
  "signIn.description": "تسجيل دخول الموظفين إلى إدارة التنظيف",
  "signIn.registeredNotice":
    "تم إنشاء الحساب. سجّل الدخول باستخدام بيانات الاعتماد الجديدة.",
  "signIn.emailLabel": "البريد الإلكتروني",
  "signIn.emailPlaceholder": "you@example.com",
  "signIn.passwordLabel": "كلمة المرور",
  "signIn.forgotLink": "هل نسيت كلمة المرور؟",
  "signIn.passwordPlaceholder": "أدخل كلمة المرور",
  "signIn.showPassword": "إظهار كلمة المرور",
  "signIn.hidePassword": "إخفاء كلمة المرور",
  "signIn.signingIn": "جارٍ تسجيل الدخول...",
  "signIn.submit": "تسجيل الدخول",
  "signIn.footerPrompt": "ليس لديك حساب؟",
  "signIn.footerLink": "إنشاء حساب",

  // Sign up
  "signUp.backA11y": "العودة إلى تسجيل الدخول",
  "signUp.title": "إنشاء حساب",
  "signUp.description": "التسجيل كموظف في إدارة التنظيف",
  "signUp.nameLabel": "الاسم",
  "signUp.namePlaceholder": "جين دو",
  "signUp.emailLabel": "البريد الإلكتروني",
  "signUp.emailPlaceholder": "you@example.com",
  "signUp.passwordLabel": "كلمة المرور",
  "signUp.passwordPlaceholder": "أنشئ كلمة مرور",
  "signUp.showPassword": "إظهار كلمة المرور",
  "signUp.hidePassword": "إخفاء كلمة المرور",
  "signUp.check.length": "8+ أحرف",
  "signUp.check.upper": "حرف كبير",
  "signUp.check.lower": "حرف صغير",
  "signUp.check.number": "رقم",
  "signUp.creating": "جارٍ إنشاء الحساب...",
  "signUp.submit": "إنشاء حساب",
  "signUp.footerPrompt": "لديك حساب بالفعل؟",
  "signUp.footerLink": "تسجيل الدخول",

  // Forgot password
  "forgot.backA11y": "العودة إلى تسجيل الدخول",
  "forgot.title": "نسيت كلمة المرور",
  "forgot.description":
    "أدخل عنوان بريدك الإلكتروني وسنرسل إليك تعليمات إعادة تعيين كلمة المرور.",
  "forgot.emailLabel": "البريد الإلكتروني",
  "forgot.emailPlaceholder": "you@example.com",
  "forgot.sending": "جارٍ إرسال التعليمات...",
  "forgot.submit": "إرسال تعليمات إعادة التعيين",
  "forgot.footerPrompt": "تتذكر كلمة المرور؟",
  "forgot.sentTitle": "تحقق من بريدك الإلكتروني",
  "forgot.fallbackSuccess":
    "إذا كان هناك حساب مرتبط بهذا البريد الإلكتروني، فقد تم إرسال تعليمات إعادة تعيين كلمة المرور.",
  "forgot.resentNotice":
    "تم طلب تعليمات إعادة تعيين كلمة المرور مرة أخرى.",
  "forgot.helper":
    "لا ترى الرسالة؟ تحقق من مجلد البريد العشوائي، أو اطلب رابطًا آخر بعد انتهاء المؤقت.",
  "forgot.backToSignIn": "العودة إلى تسجيل الدخول",
  "forgot.resending": "جارٍ إعادة الإرسال...",
  "forgot.resendIn": "إعادة الإرسال خلال {seconds} ث",
  "forgot.resend": "إعادة إرسال التعليمات",
  "forgot.useDifferentEmail": "استخدام بريد إلكتروني مختلف",

  // Tabs
  "tabs.rooms": "الغرف",
  "tabs.scan": "المسح",
  "tabs.history": "السجل",
  "tabs.profile": "الحساب",
  "tabs.roomsA11y": "علامة تبويب الغرف",
  "tabs.scanA11y": "علامة تبويب المسح",
  "tabs.historyA11y": "علامة تبويب السجل",
  "tabs.historyPendingA11y":
    "علامة تبويب السجل، {count} بانتظار المزامنة",
  "tabs.profileA11y": "علامة تبويب الحساب",

  // Rooms library / statuses / frequencies
  "frequency.daily": "يوميًا",
  "frequency.weekdays": "الاثنين–الجمعة",
  "frequency.weekends": "عطلة نهاية الأسبوع",
  "frequency.weekly": "أسبوعيًا",
  "frequency.biweekly": "كل أسبوعين",
  "frequency.monthly": "شهريًا",
  "status.due": "مستحقة",
  "status.completed": "مكتملة",
  "status.overdue": "متأخرة",
  "status.not_due": "غير مستحقة",
  "rooms.noTimeWindow": "لا توجد فترة زمنية",

  // Rooms screen
  "rooms.title": "الغرف",
  "rooms.subtitle.default": "الغرف المخصصة للتنظيف",
  "rooms.subtitle.count.zero": "لا توجد غرف",
  "rooms.subtitle.count.one": "غرفة واحدة",
  "rooms.subtitle.count.two": "غرفتان",
  "rooms.subtitle.count.few": "{count} غرف",
  "rooms.subtitle.count.many": "{count} غرفة",
  "rooms.subtitle.count.other": "{count} غرفة",
  "rooms.subtitle.overdue": "{count} متأخرة",
  "rooms.subtitle.due": "{count} مستحقة",
  "rooms.subtitle.allDone": "كلها مكتملة اليوم",
  "rooms.loadingA11y": "جارٍ تحميل الغرف المخصصة",
  "rooms.retryA11y": "إعادة محاولة تحميل الغرف",
  "rooms.errorTitle": "تعذر تحميل الغرف",
  "rooms.tryAgain": "حاول مرة أخرى",
  "rooms.noResultsTitle": "لا توجد غرف مطابقة",
  "rooms.noResultsDesc":
    "جرّب تعديل البحث أو علامة الحالة أو عامل تصفية الطابق لرؤية المزيد من الغرف المخصصة.",
  "rooms.clearFilters": "مسح عوامل التصفية",
  "rooms.noRoomsTitle": "لم يتم تعيين غرف",
  "rooms.noRoomsDesc":
    "ستظهر هنا الغرف المخصصة لجدول التنظيف الخاص بك. اسحب للأسفل في أي وقت للتحقق من التحديثات.",
  "rooms.scanRoomQr": "مسح رمز QR للغرفة",

  // Rooms filter bar
  "roomsFilter.searchPlaceholder":
    "ابحث عن غرف أو طوابق أو أوقات...",
  "roomsFilter.searchA11y": "البحث في الغرف المخصصة",
  "roomsFilter.clearSearchA11y": "مسح البحث",
  "roomsFilter.tab.all": "الكل",
  "roomsFilter.tab.due": "مستحقة",
  "roomsFilter.tab.completed": "منجزة",
  "roomsFilter.tab.overdue": "متأخرة",
  "roomsFilter.tab.not_due": "غير مستحقة",
  "roomsFilter.statusA11y": "غرف {label}، {count}",
  "roomsFilter.allFloors": "جميع الطوابق",
  "roomsFilter.byFloor": "تصفية حسب {floor}",

  // Room card
  "roomCard.a11y": "{name}، {floor}، {timeWindow}، الحالة {status}",
  "roomCard.assigned": "مخصصة",
  "roomCard.windowsToday.one": " · نافذة واحدة اليوم",
  "roomCard.windowsToday.two": " · نافذتان اليوم",
  "roomCard.windowsToday.few": " · {count} نوافذ اليوم",
  "roomCard.windowsToday.many": " · {count} نافذة اليوم",
  "roomCard.windowsToday.other": " · {count} نافذة اليوم",
  "roomCard.scanQrA11y": "مسح رمز QR لـ {name}",
  "roomCard.scanQr": "مسح QR",
  "roomCard.completedToday": "اكتملت اليوم",
  "roomCard.offToday": "لا تنظيف اليوم",

  // Pending sync banner
  "syncBanner.issue.one": "مشكلة مزامنة واحدة",
  "syncBanner.issue.two": "مشكلتا مزامنة",
  "syncBanner.issue.few": "{count} مشكلات مزامنة",
  "syncBanner.issue.many": "{count} مشكلة مزامنة",
  "syncBanner.issue.other": "{count} مشكلة مزامنة",
  "syncBanner.pending.one": "مسح واحد بانتظار المزامنة",
  "syncBanner.pending.two": "مسحان بانتظار المزامنة",
  "syncBanner.pending.few": "{count} مسحات بانتظار المزامنة",
  "syncBanner.pending.many": "{count} مسحًا بانتظار المزامنة",
  "syncBanner.pending.other": "{count} مسح بانتظار المزامنة",
  "syncBanner.descSyncing":
    "جارٍ رفع عمليات المسح المصطفّة بأمان (تُمنع التكرارات باستخدام معرّف المسح).",
  "syncBanner.descFailed":
    "راجع عمليات المسح الفاشلة في السجل لإعادة المحاولة أو الإزالة.",
  "syncBanner.descOnline":
    "ستتم مزامنة عمليات المسح غير المتصلة المصطفّة تلقائيًا — اضغط على مزامنة الآن لإعادة المحاولة فورًا.",
  "syncBanner.descOffline":
    "لا يوجد اتصال بالشبكة — تم حفظها محليًا وستتم مزامنتها تلقائيًا عند عودة الاتصال.",
  "syncBanner.syncNowA11y": "مزامنة عمليات المسح المصطفّة الآن",
  "syncBanner.syncNow": "مزامنة",

  // Scan screen
  "scan.title": "المسح",
  "scan.subtitle.scanner": "امسح رمز QR للغرفة عند الدخول",
  "scan.subtitle.review": "قائمة تحقق وصورة اختياريتان",
  "scan.subtitle.queued": "مصطفّة دون اتصال · بانتظار المزامنة",
  "scan.subtitle.confirmed": "تم تأكيد التنظيف",
  "scan.subtitle.synced": "تمت المزامنة تلقائيًا",

  // QR camera scanner
  "scanner.invalidQr":
    "رمز QR هذا ليس رمز غرفة صالحًا. وجّه الكاميرا إلى رمز QR عند مدخل الغرفة.",
  "scanner.checkingPermission": "جارٍ التحقق من إذن الكاميرا…",
  "scanner.permissionTitle": "مطلوب إذن الكاميرا",
  "scanner.permissionDesc":
    "يجب التحقق من كل عملية تنظيف للغرفة عبر مسح رمز QR عند الدخول. التحديد اليدوي معطّل.",
  "scanner.allowCameraA11y": "السماح بالوصول إلى الكاميرا",
  "scanner.openSettingsA11y": "فتح إعدادات الجهاز",
  "scanner.allowCamera": "السماح بالوصول إلى الكاميرا",
  "scanner.openSettings": "فتح الإعدادات",
  "scanner.mountErrorFallback":
    "تعذر بدء معاينة الكاميرا على هذا الجهاز.",
  "scanner.cameraUnavailable": "الكاميرا غير متاحة",
  "scanner.retryCamera": "إعادة محاولة الكاميرا",
  "scanner.policyPill": "دخول QR مطلوب · لا تحديد يدوي",
  "scanner.torchOffA11y": "إطفاء المصباح",
  "scanner.torchOnA11y": "تشغيل المصباح",
  "scanner.viewfinderHint": "ضع رمز QR للغرفة داخل الإطار",
  "scanner.scanAgain": "مسح مرة أخرى",
  "scanner.infoBar":
    "امسح رمز QR للغرفة عند الدخول. بعد ذلك يمكنك إضافة قائمة تحقق وصورة إثبات اختياريتين قبل التأكيد.",

  // Scan checklist review
  "review.photoTooLarge":
    "الصورة تتجاوز الحد الأقصى 5 ميغابايت. حاول التقاط صورة جديدة.",
  "review.photoFormat":
    "تنسيق الصورة غير مدعوم. يرجى استخدام JPEG أو PNG أو WebP.",
  "review.cameraPermTitle": "مطلوب إذن الكاميرا",
  "review.cameraPermMsg":
    "اسمح بالوصول إلى الكاميرا لالتقاط صورة إثبات التنظيف.",
  "review.libraryPermTitle": "مطلوب إذن مكتبة الصور",
  "review.libraryPermMsg":
    "اسمح بالوصول إلى مكتبة الصور لاختيار صورة الإثبات.",
  "review.roomScanned": "تم مسح رمز QR للغرفة",
  "review.entryMeta": "الدخول {time} · {token}",
  "review.rescanA11y": "إعادة مسح رمز QR",
  "review.rescan": "إعادة المسح",
  "review.errorTitle": "تعذر تسجيل التنظيف",
  "review.checklistTitle": "قائمة تحقق التنظيف",
  "review.checklistSelected.one": "تم تحديد {count} من {total}",
  "review.checklistSelected.two": "تم تحديد {count} من {total}",
  "review.checklistSelected.few": "تم تحديد {count} من {total}",
  "review.checklistSelected.many": "تم تحديد {count} من {total}",
  "review.checklistSelected.other": "تم تحديد {count} من {total}",
  "review.checklistOptionalHint": "اختياري · اضغط على المهام المكتملة",
  "review.notesLabel": "ملاحظات (اختياري)",
  "review.notesPlaceholder": "أضف أي ملاحظات صيانة أو تنظيف…",
  "review.proofPhoto": "صورة الإثبات",
  "review.proofPhotoDesc":
    "أرفق صورة للغرفة بعد التنظيف (الحد الأقصى 5 ميغابايت)",
  "review.photoPreviewA11y": "معاينة صورة الإثبات المحددة",
  "review.retake": "إعادة الالتقاط",
  "review.remove": "إزالة",
  "review.takePhotoA11y": "التقاط صورة الإثبات بالكاميرا",
  "review.takePhoto": "التقاط صورة",
  "review.choosePhotoA11y": "اختيار صورة الإثبات من المكتبة",
  "review.choosePhoto": "اختيار صورة",
  "review.confirmA11y": "تأكيد التنظيف",
  "review.submittingPhoto": "جارٍ الإرسال ورفع الصورة…",
  "review.recording": "جارٍ تسجيل التنظيف…",
  "review.confirm": "تأكيد التنظيف",
  "review.cancelRescan": "إلغاء ومسح غرفة مختلفة",

  // Checklist items
  "checklist.surfaces_sanitized.label": "مسح الأسطح وتعقيمها",
  "checklist.surfaces_sanitized.description":
    "المكاتب والعدادات والمقابض ونقاط اللمس المتكرر",
  "checklist.floor_cleaned.label": "كنس الأرضية ومسحها",
  "checklist.floor_cleaned.description":
    "شُفطت أو كُنس أو مُسحت بالماء الخالي من الأوساخ",
  "checklist.trash_emptied.label": "تفريغ سلال المهملات",
  "checklist.trash_emptied.description":
    "إزالة النفايات ووضع أكياس جديدة",
  "checklist.restroom_restocked.label": "إعادة تعبئة المستلزمات ودورات المياه",
  "checklist.restroom_restocked.description":
    "إعادة تعبئة الصابون والمناشف الورقية والمستلزمات الأساسية",
  "checklist.glass_mirrors_cleaned.label": "تنظيف الزجاج والمرايا",
  "checklist.glass_mirrors_cleaned.description":
    "مرايا وواجهات وزجاج مدخل خالية من الآثار",

  // Scan confirmation view
  "confirm.duplicateTitle": "تم تسجيل التنظيف مسبقًا",
  "confirm.title": "تم تأكيد التنظيف",
  "confirm.subtitle":
    "تم التحقق من دخول QR وتسجيله في سجل التدقيق الخاص بك.",
  "confirm.photoUploadFailed": "لم يتم رفع صورة الإثبات",
  "confirm.photoUploadFailedDesc":
    "تم تسجيل التنظيف بالفعل. {error}",
  "confirm.uploadingPhoto": "جارٍ رفع الصورة…",
  "confirm.retryPhotoUpload": "إعادة محاولة رفع الصورة",
  "confirm.verificationSummary": "ملخص التحقق",
  "confirm.entryScanned": "الدخول الممسوح",
  "confirm.recorded": "وقت التسجيل",
  "confirm.scanId": "معرّف المسح",
  "confirm.proofPhoto": "صورة الإثبات",
  "confirm.attached": "مرفقة",
  "confirm.uploadPending": "الرفع معلّق",
  "confirm.none": "لا يوجد",
  "confirm.photoA11y": "صورة إثبات التنظيف المرفوعة",
  "confirm.checklist": "قائمة التحقق ({count})",
  "confirm.scanNextA11y": "مسح الغرفة التالية",
  "confirm.scanNext": "مسح الغرفة التالية",
  "confirm.backToRoomsA11y": "العودة إلى الغرف المخصصة",
  "confirm.backToRooms": "العودة إلى الغرف",

  // Scan queued view
  "queued.synced": "تمت المزامنة",
  "queued.pendingSync": "بانتظار المزامنة",
  "queued.titleSynced": "تمت مزامنة المسح تلقائيًا",
  "queued.titlePhotoQueued": "صورة الإثبات مصطفّة دون اتصال",
  "queued.titleLocal": "تم حفظ المسح محليًا",
  "queued.subtitleSynced":
    "تمت استعادة الاتصال — تمت مزامنة المسح المصطفّ بأمان دون تكرار.",
  "queued.subtitlePhoto":
    "تم تسجيل تنظيف الغرفة. صورة الإثبات محفوظة محليًا وستُرفع تلقائيًا عند عودة الاتصال.",
  "queued.subtitleLocal":
    "لا يوجد اتصال بالشبكة حاليًا. معرّف المسح والطابع الزمني محفوظان محليًا وستتم مزامنتهما تلقائيًا بأمان عند عودة الاتصال — دون تكرار عمليات التنظيف.",
  "queued.detailsTitle": "تفاصيل المسح المصطفّ",
  "queued.syncStatus": "حالة المزامنة",
  "queued.pendingSyncLower": "بانتظار المزامنة",
  "queued.entryScanned": "الدخول الممسوح",
  "queued.clientScanId": "معرّف مسح العميل",
  "queued.qrToken": "رمز QR",
  "queued.proofPhoto": "صورة الإثبات",
  "queued.savedLocallyPending": "محفوظة محليًا (معلّقة)",
  "queued.none": "لا يوجد",
  "queued.photoA11y": "صورة إثبات التنظيف المصطفّة",
  "queued.checklist": "قائمة التحقق ({count})",
  "queued.scanNextA11y": "مسح الغرفة التالية",
  "queued.scanNext": "مسح الغرفة التالية",
  "queued.retrySyncA11y": "إعادة محاولة مزامنة المسحات المصطفّة الآن",
  "queued.retrySync": "إعادة المزامنة",
  "queued.viewSyncedHistoryA11y": "عرض المسح المتزامن في السجل",
  "queued.viewPendingHistoryA11y": "عرض المسحات المعلّقة في السجل",
  "queued.viewHistory": "عرض السجل",
  "queued.viewQueue": "عرض القائمة",

  // History screen
  "history.title": "السجل",
  "history.subtitle.completed": "عمليات التنظيف المكتملة",
  "history.subtitle.pendingSuffix": " · {count} بانتظار المزامنة",
  "history.subtitle.pending.one": "مسح واحد بانتظار المزامنة",
  "history.subtitle.pending.two": "مسحان بانتظار المزامنة",
  "history.subtitle.pending.few": "{count} مسحات بانتظار المزامنة",
  "history.subtitle.pending.many": "{count} مسحًا بانتظار المزامنة",
  "history.subtitle.pending.other": "{count} مسح بانتظار المزامنة",
  "history.subtitle.noneMatching": "لا توجد مسحات مطابقة",
  "history.subtitle.matching.one": "مسح واحد مطابق",
  "history.subtitle.matching.two": "مسحان مطابقان",
  "history.subtitle.matching.few": "{count} مسحات مطابقة",
  "history.subtitle.matching.many": "{count} مسحًا مطابقًا",
  "history.subtitle.matching.other": "{count} مسح مطابق",
  "history.subtitle.completedCount.one": "مسح واحد مكتمل",
  "history.subtitle.completedCount.two": "مسحان مكتملان",
  "history.subtitle.completedCount.few": "{count} مسحات مكتملة",
  "history.subtitle.completedCount.many": "{count} مسحًا مكتملًا",
  "history.subtitle.completedCount.other": "{count} مسح مكتمل",
  "history.loadingA11y": "جارٍ تحميل سجل المسح",
  "history.discardTitle": "إزالة المسح الفاشل؟",
  "history.discardMessage":
    "تعذر على الخادم قبول هذا المسح وسيتم إزالته من القائمة المحلية.",
  "history.offlineQueue": "قائمة الانتظار دون اتصال",
  "history.pendingCount.one": "مسح معلّق واحد",
  "history.pendingCount.two": "مسحان معلّقان",
  "history.pendingCount.few": "{count} مسحات معلّقة",
  "history.pendingCount.many": "{count} مسحًا معلّقًا",
  "history.pendingCount.other": "{count} مسح معلّق",
  "history.syncAllA11y": "مزامنة جميع المسحات المصطفّة الآن",
  "history.syncAll": "مزامنة الكل",
  "history.syncedHistory": "السجل المتزامن",
  "history.loadingMore": "جارٍ تحميل المزيد من المسحات…",
  "history.retryLoadMoreA11y": "إعادة محاولة تحميل المزيد من المسحات",
  "history.loadMoreA11y": "تحميل المزيد من سجل المسح",
  "history.loadMore": "تحميل المزيد",
  "history.retryLoadingA11y": "إعادة محاولة تحميل سجل المسح",

  // History filter bar
  "historyFilter.allTime": "كل الأوقات",
  "historyFilter.today": "اليوم",
  "historyFilter.last7": "آخر 7 أيام",
  "historyFilter.last30": "آخر 30 يومًا",
  "historyFilter.allScans": "كل المسحات",
  "historyFilter.withPhoto": "مع صورة",
  "historyFilter.noPhoto": "بدون صورة",
  "historyFilter.byDateA11y": "تصفية حسب {label}",
  "historyFilter.photoA11y": "تصفية: {label}",

  // History empty state
  "historyEmpty.errorTitle": "تعذر تحميل السجل",
  "historyEmpty.tryAgain": "حاول مرة أخرى",
  "historyEmpty.noResultsTitle": "لا توجد مسحات مطابقة",
  "historyEmpty.noResultsDesc":
    "لا توجد سجلات مسح تطابق النطاق الزمني أو عامل تصفية الصور المحدد.",
  "historyEmpty.clearFilters": "مسح عوامل التصفية",
  "historyEmpty.noScansTitle": "لا يوجد سجل مسح بعد",
  "historyEmpty.noScansDesc":
    "ستظهر هنا عمليات تنظيف الغرف المكتملة وسجلات مسح QR التي تم التحقق منها.",
  "historyEmpty.scanQr": "مسح رمز QR للغرفة",
  "historyEmpty.refresh": "تحديث",

  // History scan card
  "card.taskChecked.one": "تم تحديد مهمة واحدة",
  "card.taskChecked.two": "تم تحديد مهمتان",
  "card.taskChecked.few": "تم تحديد {count} مهام",
  "card.taskChecked.many": "تم تحديد {count} مهمة",
  "card.taskChecked.other": "تم تحديد {count} مهمة",
  "card.notesAdded": "تمت إضافة ملاحظات",
  "card.qrVerified": "تم التحقق من QR",
  "card.a11y": "{room}، {floor}، تم المسح {relativeDay} في {time}",
  "card.verified": "موثّق",
  "card.previewPhotoA11y": "معاينة صورة الإثبات لـ {room}",
  "card.thumbA11y": "صورة مصغرة لإثبات {room}",
  "card.photo": "صورة",
  "card.scanned": "وقت المسح",
  "card.synced": "وقت المزامنة",
  "card.proofPhoto": "صورة الإثبات",
  "card.attached": "مرفقة",
  "card.none": "لا يوجد",
  "card.scanId": "معرّف المسح",
  "card.checklist": "قائمة التحقق ({count})",
  "card.notes": "ملاحظات",

  // Photo preview modal
  "photoPreview.closeA11y": "إغلاق معاينة صورة الإثبات",
  "photoPreview.photoA11y": "صورة الإثبات لـ {room}",
  "photoPreview.cleaningPhotoA11y": "صورة إثبات التنظيف",
  "photoPreview.unable": "تعذر تحميل الصورة",
  "photoPreview.unableDesc":
    "اسحب لتحديث السجل للحصول على رابط صورة جديد.",

  // Pending scan card
  "pendingScan.syncFailed": "فشلت المزامنة",
  "pendingScan.pendingSync": "بانتظار المزامنة",
  "pendingScan.queuedQr": "رمز QR مصطفّ ({token})",
  "pendingScan.photoPendingUpload": "الصورة بانتظار الرفع",
  "pendingScan.roomResolvesOnSync": "تُحدد الغرفة عند المزامنة",
  "pendingScan.a11y":
    "{title}، {status}، تم المسح {relativeDay} في {time}",
  "pendingScan.photoPreviewA11y": "معاينة صورة الإثبات المصطفّة",
  "pendingScan.id": "المعرّف {id}…",
  "pendingScan.photoQueued": "صورة مصطفّة",
  "pendingScan.retryA11y": "إعادة محاولة مزامنة هذا المسح",
  "pendingScan.retry": "إعادة المحاولة",
  "pendingScan.removeA11y": "إزالة المسح الفاشل من القائمة",
  "pendingScan.remove": "إزالة",
  "pendingScan.scanned": "وقت المسح",
  "pendingScan.clientScanId": "معرّف مسح العميل",
  "pendingScan.qrToken": "رمز QR",
  "pendingScan.checklist": "قائمة التحقق ({count})",

  // Profile
  "profile.title": "الحساب",
  "profile.subtitle": "حساب الموظف",
  "profile.signedInAs": "مسجّل الدخول باسم",
  "profile.staffMember": "موظف",
  "profile.staff": "موظف",
  "profile.signOut": "تسجيل الخروج",

  // Dates
  "date.today": "اليوم",
  "date.yesterday": "أمس",

  // API & auth errors
  "api.timeout":
    "انتهت مهلة الطلب. تحقق من اتصالك وحاول مرة أخرى.",
  "api.unreachable":
    "تعذر الوصول إلى الخادم. تحقق من اتصالك وحاول مرة أخرى.",
  "api.requestFailed": "فشل الطلب ({status})",
  "api.unknown": "خطأ غير معروف",
  "auth.staffOnly":
    "تم رفض الوصول. يمكن لحسابات الموظفين فقط تسجيل الدخول إلى هذا التطبيق.",
} as const;

export const ar: Record<TranslationKey, string> & Record<string, string> =
  arMessages;
