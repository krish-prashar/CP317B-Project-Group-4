// Multi-language support: English, French, Chinese (Simplified).
// English is the default, and any key missing in FR/ZH falls back to English.
import { createContext, createElement, useContext, useMemo, useState } from "react";

export const LANGS = [
  { code: "en", label: "English",  locale: "en-CA" },
  { code: "fr", label: "Français", locale: "fr-CA" },
  { code: "zh", label: "中文",      locale: "zh-CN" },
];
const LANG_KEY = "ht_lang";

/* ------------------------------------------------------------------ */
/*  Dictionaries                                                       */
/* ------------------------------------------------------------------ */
const en = {
  "app.name": "Health Monitoring System",
  "app.language": "Language",

  // Navigation + header
  "nav.summary": "Daily Summary",
  "nav.add": "Add Measurement",
  "nav.sync": "Sync device",
  "nav.history": "History",
  "nav.trends": "Trends",
  "app.welcome": "Welcome, {name}",
  "app.signOut": "Sign out",
  "notice.expired": "Your session expired. Sign in again.",
  "notice.idle": "You were signed out after 15 minutes of inactivity.",

  // Common
  "common.loading": "Loading…",
  "common.metric": "Metric",
  "common.value": "Value",
  "common.unit": "Unit",
  "common.dateTime": "Date and time",
  "common.flag": "Flag",
  "common.filterByMetric": "Filter by metric",
  "common.allMetrics": "All metrics",

  // Sign in
  "signin.title": "Sign in",
  "signin.subtitle": "Track your weight, BMI, body fat, heart rate and more in one place.",
  "signin.tabSignIn": "Sign in",
  "signin.tabRegister": "Create account",
  "signin.email": "Email",
  "signin.emailOrUsername": "Email or username",
  "signin.emailPlaceholder": "e.g. john.smith@gmail.com",
  "signin.emailOrUsernamePlaceholder": "Your email or username",
  "signin.username": "Username",
  "signin.usernamePlaceholder": "e.g. john.smith",
  "signin.usernameHint": "3–32 characters: letters, numbers, dots, dashes or underscores. You can sign in with it later.",
  "signin.password": "Password",
  "signin.passwordHint": "Min 8 chars, at least 1 letter & 1 number",
  "signin.confirmPassword": "Confirm Password",
  "signin.errIdentifier": "Enter your email or username.",
  "signin.errEmail": "Enter a valid email address.",
  "signin.errUsername": "Choose a username of 3–32 letters, numbers, dots, dashes or underscores (no spaces or @).",
  "signin.errPassword": "Password needs at least 8 characters, with a letter and a number.",
  "signin.errMismatch": "The two passwords do not match.",
  "signin.signInInstead": "{message}. Sign in instead.",

  // Daily summary
  "summary.title": "Daily Summary",
  "summary.noReadings": "No readings yet.",
  "summary.addFirst": "Add your first measurement",
  "summary.selectMetric": "Select at least one metric above to see its latest reading.",
  "summary.noMetricReadings": "No readings for this metric yet.",
  "summary.export": "Export as Image",
  "summary.exporting": "Exporting…",
  "summary.exportAria": "Export the daily summary as a PNG image",
  "summary.exported": "Summary image downloaded.",
  "summary.exportFailed": "Could not export the summary: {error}",

  // Add measurement
  "add.title": "Add Measurement",
  "add.notSaved": "Measurement not saved.",
  "add.confirm": "Please confirm.",
  "add.confirmNote": "If the value is correct it will be saved and flagged for review.",
  "add.saveAndFlag": "Save and flag",
  "add.editValue": "Edit value",
  "add.normalRange": "Normal range: {lo}–{hi} {unit}",
  "add.save": "Save Measurement",
  "add.errValue": "Enter a value.",
  "add.errPositive": "Value must be a number greater than 0.",
  "add.errUnit": "Choose a unit.",
  "add.errDate": "Choose a date and time.",
  "add.errFuture": "Date and time cannot be in the future.",
  "add.saved": "Measurement saved.",
  "add.savedFlagged": "Measurement saved and flagged for review.",

  // Validation (lib/validation.js) + backend flag reasons
  "valid.impossible": "{name} of {value} {unit} is not possible (accepted: {lo}–{hi} {unit}). Check for a typo.",
  "valid.outside": "{name} of {value} {unit} is outside the normal range ({lo}–{hi} {unit}).",
  "flag.below": "Below normal range ({range})",
  "flag.above": "Above normal range ({range})",

  // Device sync
  "sync.title": "Sync your devices",
  "sync.intro": "Pull the latest readings from your smart scale, blood-pressure cuff and watch (weight, BMI, body fat, blood pressure, heart rate, SpO₂, breathing rate and temperature).",
  "sync.button": "Sync with Smart Scale/Watch",
  "sync.syncing": "Syncing…",
  "sync.demoIntro": "Demo data: load 12 months of daily weight, BMI and body-fat readings, plus the last {days} days of blood pressure and watch readings, so Historical Trends has charts to show. Load it once per account, or the days will be duplicated.",
  "sync.loadHistory": "Load 12 months of sample history",
  "sync.loadingBatch": "Loading… (batch {i} of {n})",
  "sync.historyLoaded": "Sample history loaded",
  "sync.synced": "Synced {readings}",
  "sync.loaded": "Loaded {readings}",
  "sync.fromDevices": "from your devices.",
  "sync.ofHistory": "of sample history.",
  "sync.partial": "before the error below; the rest were not saved.",
  "sync.flagged": "⚠ {n} outside the normal range (flagged).",
  "sync.viewDashboard": "View dashboard",
  "sync.viewTrends": "View trends",

  // History
  "history.title": "History",
  "history.filterAria": "Filter the history by metric",
  "history.flaggedOnly": "Show flagged readings only",
  "history.noMetricReadings": "No {metric} readings yet.",
  "history.noReadings": "No measurements yet.",
  "history.addOne": "Add one",
  "history.orSync": "or sync a device.",
  "history.count_one": "{n} reading.",
  "history.count_other": "{n} readings.",
  "history.countMetric_one": "{n} {metric} reading.",
  "history.countMetric_other": "{n} {metric} readings.",
  "history.flagged_one": "{n} is outside the normal range.",
  "history.flagged_other": "{n} are outside the normal range.",
  "history.noFlagged": "No flagged readings.",

  // Trends
  "trends.title": "Historical Trends",
  "trends.dateRange": "Date range",
  "trends.last7": "Last 7 days",
  "trends.last30": "Last 30 days",
  "trends.last90": "Last 90 days",
  "trends.last365": "Last 12 months",
  "trends.custom": "Custom…",
  "trends.from": "From",
  "trends.to": "To",
  "trends.errBothDates": "Choose both a start and an end date.",
  "trends.errOrder": "The start date must be on or before the end date.",
  "trends.noReadings": "No {name} readings between {start} and {end}.",
  "trends.hidden_one": "{n} reading recorded in another unit is not shown. Change the unit to see it.",
  "trends.hidden_other": "{n} readings recorded in another unit are not shown. Change the unit to see them.",
  "trends.chartAria": "{name} in {unit}, {readings} from {start} to {end}",
  "trends.statReadings": "Readings",
  "trends.statLatest": "Latest",
  "trends.statMin": "Min",
  "trends.statMax": "Max",
  "trends.statAverage": "Average",
  "trends.statFlagged": "Flagged",
  // CHART-1: chart by metric and date range
  "trends.intro": "Choose one or more metrics and a date range. Metrics measured in the same unit share a chart.",
  "trends.metrics": "Metrics to chart",
  "trends.pickMetric": "Choose at least one metric to generate a chart.",
  "trends.unitFor": "{name} unit",
  "trends.truncated": "Only the most recent {n} readings are shown. Choose a shorter date range to see all of them.",
  "chart.normalRange": "Normal range {lo}–{hi} {unit}",
  "chart.date": "Date",
  "chart.legendFlagged": "Flagged reading",
  "chart.legendNormal": "Normal range",

  // Plurals used inside other sentences
  "unit.reading_one": "{n} reading",
  "unit.reading_other": "{n} readings",

  // Metric names
  // Insights (GET /insights)
  "insight.title": "Insights",
  "insight.disclaimer": "General information, not medical advice. Talk to a doctor about any health concerns.",
  "insight.severity.good": "Good",
  "insight.severity.info": "Info",
  "insight.severity.caution": "Caution",
  "insight.severity.doctor": "See a doctor",
  "insight.type.weight_trend": "Weight trend",
  "insight.type.bmi": "BMI",
  "insight.type.resting_hr": "Resting heart rate",
  "insight.type.blood_pressure": "Blood pressure",
  "insight.type.consistency": "Reminder",
  "insight.type.need_data": "Getting started",
  "insight.weight.down": "Your weight is down {change} kg over the last {days} days (about {per_week} kg per week), now averaging {avg} kg.",
  "insight.weight.up": "Your weight is up {change} kg over the last {days} days (about {per_week} kg per week), now averaging {avg} kg. If that isn't your goal, small changes to portions and daily activity can help.",
  "insight.weight.stable": "Your weight has been steady at about {avg} kg over the last {days} days.",
  "insight.bmi.under": "Your BMI is {bmi}, below the healthy range (18.5–24.9). Consider talking to a doctor or dietitian about healthy ways to gain weight.",
  "insight.bmi.healthy": "Your BMI is {bmi}, within the healthy range (18.5–24.9). Keep it up!",
  "insight.bmi.over": "Your BMI is {bmi}, above the healthy range (18.5–24.9). Regular activity and balanced meals can bring it down gradually.",
  "insight.bmi.obese": "Your BMI is {bmi}, in the obesity range (30 or more). A doctor can help you make a safe plan.",
  "insight.hr.down": "Your resting heart rate dropped from {before} to {now} bpm this week, often a sign of improving fitness.",
  "insight.hr.up": "Your resting heart rate rose from {before} to {now} bpm this week. Stress, poor sleep, caffeine or illness can cause this, so keep an eye on it.",
  "insight.hr.stable": "Your resting heart rate is steady at about {now} bpm (previously {before} bpm).",
  "insight.hr.current": "Your resting heart rate is about {now} bpm this week. Keep measuring to see how it changes.",
  "insight.hr.high": "Your resting heart rate averaged {now} bpm this week, above 100 bpm. Please talk to a doctor.",
  "insight.bp.normal": "Your blood pressure averaged {sys}/{dia} mmHg this week, in the normal range.",
  "insight.bp.elevated": "Your blood pressure averaged {sys}/{dia} mmHg this week, in the elevated range. Less salt, regular activity and limiting alcohol can help. Recheck in a week.",
  "insight.bp.stage1": "Your blood pressure averaged {sys}/{dia} mmHg this week, in the high (stage 1) range. Lifestyle changes help; consider discussing it with a doctor.",
  "insight.bp.stage2": "Your blood pressure averaged {sys}/{dia} mmHg this week, in the high (stage 2) range. Please talk to a doctor.",
  "insight.bp.crisis": "Your latest blood pressure was {sys}/{dia} mmHg, which is dangerously high. Rest for a few minutes and measure again; if it stays this high, get medical help right away.",
  "insight.consistency.gap": "You haven't added any readings for {days} days. Measuring at the same time each day gives the most accurate trends.",
  "insight.needData": "Add a few more readings, or sync a device, to see personalised insights.",

  "nav.profile": "Profile",
  "profile.title": "Your profile",
  "profile.intro": "Add your height, age and sex to get personalised advice: your BMI, a healthy weight range for your height, daily calorie needs and body-fat ranges for your age.",
  "profile.height": "Height",
  "profile.heightUnit": "Height unit",
  "profile.heightCm": "Height in centimetres",
  "profile.heightCmPlaceholder": "e.g. 175",
  "profile.feet": "Feet",
  "profile.inches": "Inches",
  "profile.age": "Age",
  "profile.agePlaceholder": "e.g. 35",
  "profile.sex": "Sex",
  "profile.sexHint": "Used for calorie and body-fat calculations, which differ for men and women.",
  "profile.female": "Female",
  "profile.male": "Male",
  "profile.privacy": "Only used to personalise your insights. You can leave any field empty.",
  "profile.save": "Save profile",
  "profile.saved": "Profile saved.",
  "profile.errHeight": "Height must be between 50 and 250 cm.",
  "profile.errAge": "Age must be a whole number between 2 and 120.",
  "profile.setUp": "Set up your profile",
  "insight.type.healthy_weight": "Healthy weight",
  "insight.type.calories": "Daily calories",
  "insight.type.body_fat": "Body fat",
  "insight.type.profile": "Personalise your advice",
  "insight.bmi.child": "Your BMI is {bmi}. For people under 18, BMI is judged with growth charts for age and sex, so ask a doctor what's healthy for you.",
  "insight.healthyWeight.range": "For your height ({height} cm), a healthy weight is {lo}–{hi} kg.",
  "insight.healthyWeight.within": "For your height ({height} cm), a healthy weight is {lo}–{hi} kg. At {weight} kg, you're within that range.",
  "insight.healthyWeight.above": "For your height ({height} cm), a healthy weight is {lo}–{hi} kg. At {weight} kg, you're {diff} kg above it. Losing even 5% of your weight can improve your health.",
  "insight.healthyWeight.below": "For your height ({height} cm), a healthy weight is {lo}–{hi} kg. At {weight} kg, you're {diff} kg below it. Consider talking to a doctor or dietitian.",
  "insight.calories.maintain": "Your body uses about {bmr} kcal a day at rest. To keep your weight steady, aim for about {low} kcal a day if you exercise little, or up to {high} kcal if you exercise 3–5 days a week.",
  "insight.calories.lose": "Your body uses about {bmr} kcal a day at rest, and about {low}–{high} kcal a day with daily activity. To lose about 0.5 kg a week, eat about 500 kcal a day less than that, but it's best not to go below about {bmr} kcal without medical advice.",
  "insight.calories.gain": "Your body uses about {bmr} kcal a day at rest, and about {low}–{high} kcal a day with daily activity. To gain weight gradually, add about 300–500 kcal a day to that.",
  "insight.bodyFat.low": "Your body fat is {bf}%, below the healthy range for your age and sex ({lo}–{hi}%). Very low body fat can affect your health; consider talking to a doctor.",
  "insight.bodyFat.healthy": "Your body fat is {bf}%, within the healthy range for your age and sex ({lo}–{hi}%).",
  "insight.bodyFat.high": "Your body fat is {bf}%, above the healthy range for your age and sex ({lo}–{hi}%). Strength training and regular activity can help.",
  "insight.bodyFat.veryHigh": "Your body fat is {bf}%, well above the healthy range for your age and sex ({lo}–{hi}%). A doctor can help you make a plan.",
  "insight.profile.missing": "Add your height, age and sex in Profile to get advice tailored to you.",

  "metric.blood_pressure": "Blood pressure",
  "bp.systolic": "Systolic",
  "bp.diastolic": "Diastolic",
  "bp.flagPart": "{part}: {reason}",
  "add.errBp": "Enter both blood pressure numbers (systolic and diastolic).",
  "add.normalRangeBp": "Normal range: systolic {slo}–{shi}, diastolic {dlo}–{dhi} {unit}",
  "device.title": "Connected device accounts",
  "device.noneConfigured": "No device brands are set up on the server yet. Add a brand's client ID and secret to the backend settings.",
  "device.intro.withings": "Connect your Withings account to import readings from your Withings scale, blood pressure monitor or watch.",
  "device.intro.polar": "Connect your Polar Flow account to import weight, resting heart rate, daily heart rate and SpO₂ tests from your Polar watch.",
  "device.intro.google": "Connect your Google account to import weight, body fat, resting heart rate, SpO₂ and temperature from your Fitbit or Pixel Watch.",
  "device.connected": "Connected",
  "device.notConnected": "Not connected",
  "device.notConfigured": "{brand} isn't set up on the server right now, so it can't sync. Your imported readings are kept.",
  "device.connect": "Connect {brand}",
  "device.connectDemo": "Try with a demo account",
  "device.connectedSince": "Connected {date}",
  "device.lastSync": "last synced {date}",
  "device.neverSynced": "not synced yet",
  "device.syncNow": "Sync now",
  "device.disconnect": "Disconnect",
  "device.confirmDisconnect": "Click again to disconnect",
  "device.justConnected": "{brand} is connected. Importing your readings…",
  "device.denied": "{brand} wasn't connected because access was declined.",
  "device.error": "Something went wrong while connecting to {brand}. Please try again.",
  "device.imported": "Imported {readings} from {brand}.",
  "device.skipped": "{n} were already saved.",
  "metric.weight": "Weight",
  "metric.bmi": "BMI",
  "metric.body_fat": "Body fat",
  "metric.heart_rate": "Heart rate",
  "metric.blood_pressure_systolic": "Systolic BP",
  "metric.blood_pressure_diastolic": "Diastolic BP",
  "metric.temperature": "Temperature",
  "metric.oxygen_saturation": "SpO₂",
  "metric.respiratory_rate": "Respiratory rate",

  // API / network errors
  "api.unreachable": "Cannot reach the server. Check that the backend is running at {url}.",
  "api.expired": "Session expired",
  "api.generic": "Something went wrong ({status}).",
  // Known messages from the backend (translated in FR/ZH; shown as-is in English)
  "server.invalidToken": "Invalid or expired token",
  "server.emailTaken": "Email is already registered",
  "server.usernameTaken": "Username is already taken",
  "server.badLogin": "Incorrect email / username or password",
  "server.startBeforeEnd": "Start date must be before end date",
  "server.couldNotSave": "Could not save readings",
  "server.usernameFormat": "Username must be 3-32 letters, digits, dots, dashes or underscores",
  "server.passwordRule": "Password must contain at least one letter and one number",
  "server.futureTimestamp": "Timestamp cannot be in the future",
  "server.noneSaved": "No readings were saved.",
  "server.reading": "Reading {i}:",
  "server.badUnit": "'{unit}' is not a valid unit for {name}. Use: {allowed}.",
};

const fr = {
  "app.name": "Système de suivi de santé",
  "app.language": "Langue",

  "nav.summary": "Résumé du jour",
  "nav.add": "Ajouter une mesure",
  "nav.sync": "Synchroniser",
  "nav.history": "Historique",
  "nav.trends": "Tendances",
  "app.welcome": "Bienvenue, {name}",
  "app.signOut": "Se déconnecter",
  "notice.expired": "Votre session a expiré. Reconnectez-vous.",
  "notice.idle": "Vous avez été déconnecté après 15 minutes d'inactivité.",

  "common.loading": "Chargement…",
  "common.metric": "Mesure",
  "common.value": "Valeur",
  "common.unit": "Unité",
  "common.dateTime": "Date et heure",
  "common.flag": "Alerte",
  "common.filterByMetric": "Filtrer par mesure",
  "common.allMetrics": "Toutes les mesures",

  "signin.title": "Connexion",
  "signin.subtitle": "Suivez votre poids, votre IMC, votre masse grasse, votre fréquence cardiaque et plus encore, au même endroit.",
  "signin.tabSignIn": "Se connecter",
  "signin.tabRegister": "Créer un compte",
  "signin.email": "Courriel",
  "signin.emailOrUsername": "Courriel ou nom d'utilisateur",
  "signin.emailPlaceholder": "ex. jean.tremblay@gmail.com",
  "signin.emailOrUsernamePlaceholder": "Votre courriel ou nom d'utilisateur",
  "signin.username": "Nom d'utilisateur",
  "signin.usernamePlaceholder": "ex. jean.tremblay",
  "signin.usernameHint": "3 à 32 caractères : lettres, chiffres, points, tirets ou traits de soulignement. Vous pourrez l'utiliser pour vous connecter.",
  "signin.password": "Mot de passe",
  "signin.passwordHint": "8 caractères min., au moins 1 lettre et 1 chiffre",
  "signin.confirmPassword": "Confirmer le mot de passe",
  "signin.errIdentifier": "Entrez votre courriel ou votre nom d'utilisateur.",
  "signin.errEmail": "Entrez une adresse courriel valide.",
  "signin.errUsername": "Choisissez un nom d'utilisateur de 3 à 32 lettres, chiffres, points, tirets ou traits de soulignement (sans espace ni @).",
  "signin.errPassword": "Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.",
  "signin.errMismatch": "Les deux mots de passe ne correspondent pas.",
  "signin.signInInstead": "{message}. Connectez-vous plutôt.",

  "summary.title": "Résumé du jour",
  "summary.noReadings": "Aucune mesure pour l'instant.",
  "summary.addFirst": "Ajouter votre première mesure",
  "summary.selectMetric": "Sélectionnez au moins une mesure ci-dessus pour voir sa dernière valeur.",
  "summary.noMetricReadings": "Aucune valeur pour cette mesure.",
  "summary.export": "Exporter en image",
  "summary.exporting": "Exportation…",
  "summary.exportAria": "Exporter le résumé du jour en image PNG",
  "summary.exported": "Image du résumé téléchargée.",
  "summary.exportFailed": "Impossible d'exporter le résumé : {error}",

  "add.title": "Ajouter une mesure",
  "add.notSaved": "Mesure non enregistrée.",
  "add.confirm": "Veuillez confirmer.",
  "add.confirmNote": "Si la valeur est correcte, elle sera enregistrée et signalée pour vérification.",
  "add.saveAndFlag": "Enregistrer et signaler",
  "add.editValue": "Modifier la valeur",
  "add.normalRange": "Plage normale : {lo}–{hi} {unit}",
  "add.save": "Enregistrer la mesure",
  "add.errValue": "Entrez une valeur.",
  "add.errPositive": "La valeur doit être un nombre supérieur à 0.",
  "add.errUnit": "Choisissez une unité.",
  "add.errDate": "Choisissez une date et une heure.",
  "add.errFuture": "La date et l'heure ne peuvent pas être dans le futur.",
  "add.saved": "Mesure enregistrée.",
  "add.savedFlagged": "Mesure enregistrée et signalée pour vérification.",

  "valid.impossible": "{name} : la valeur {value} {unit} est impossible (accepté : {lo}–{hi} {unit}). Vérifiez s'il y a une faute de frappe.",
  "valid.outside": "{name} : la valeur {value} {unit} est hors de la plage normale ({lo}–{hi} {unit}).",
  "flag.below": "Sous la plage normale ({range})",
  "flag.above": "Au-dessus de la plage normale ({range})",

  "sync.title": "Synchroniser vos appareils",
  "sync.intro": "Récupérez les dernières mesures de votre balance connectée, de votre tensiomètre et de votre montre (poids, IMC, masse grasse, tension artérielle, fréquence cardiaque, SpO₂, fréquence respiratoire et température).",
  "sync.button": "Synchroniser la balance/montre",
  "sync.syncing": "Synchronisation…",
  "sync.demoIntro": "Données de démonstration : chargez 12 mois de poids, d'IMC et de masse grasse quotidiens, ainsi que les {days} derniers jours de tension artérielle et de données de la montre, pour que les Tendances aient des graphiques à afficher. Chargez-les une seule fois par compte, sinon les jours seront en double.",
  "sync.loadHistory": "Charger 12 mois d'historique de démonstration",
  "sync.loadingBatch": "Chargement… (lot {i} sur {n})",
  "sync.historyLoaded": "Historique de démonstration chargé",
  "sync.synced": "{readings} synchronisées",
  "sync.loaded": "{readings} chargées",
  "sync.fromDevices": "depuis vos appareils.",
  "sync.ofHistory": "d'historique de démonstration.",
  "sync.partial": "avant l'erreur ci-dessous ; les autres n'ont pas été enregistrées.",
  "sync.flagged": "⚠ {n} hors de la plage normale (signalées).",
  "sync.viewDashboard": "Voir le tableau de bord",
  "sync.viewTrends": "Voir les tendances",

  "history.title": "Historique",
  "history.filterAria": "Filtrer l'historique par mesure",
  "history.flaggedOnly": "Afficher uniquement les mesures signalées",
  "history.noMetricReadings": "Aucune mesure de {metric} pour l'instant.",
  "history.noReadings": "Aucune mesure pour l'instant.",
  "history.addOne": "Ajoutez-en une",
  "history.orSync": "ou synchronisez un appareil.",
  "history.count_one": "{n} mesure.",
  "history.count_other": "{n} mesures.",
  "history.countMetric_one": "{n} mesure de {metric}.",
  "history.countMetric_other": "{n} mesures de {metric}.",
  "history.flagged_one": "{n} est hors de la plage normale.",
  "history.flagged_other": "{n} sont hors de la plage normale.",
  "history.noFlagged": "Aucune mesure signalée.",

  "trends.title": "Tendances historiques",
  "trends.dateRange": "Période",
  "trends.last7": "7 derniers jours",
  "trends.last30": "30 derniers jours",
  "trends.last90": "90 derniers jours",
  "trends.last365": "12 derniers mois",
  "trends.custom": "Personnalisée…",
  "trends.from": "Du",
  "trends.to": "Au",
  "trends.errBothDates": "Choisissez une date de début et une date de fin.",
  "trends.errOrder": "La date de début doit être antérieure ou égale à la date de fin.",
  "trends.noReadings": "Aucune mesure de {name} entre le {start} et le {end}.",
  "trends.hidden_one": "{n} mesure enregistrée dans une autre unité n'est pas affichée. Changez d'unité pour la voir.",
  "trends.hidden_other": "{n} mesures enregistrées dans une autre unité ne sont pas affichées. Changez d'unité pour les voir.",
  "trends.chartAria": "{name} en {unit}, {readings} du {start} au {end}",
  "trends.statReadings": "Mesures",
  "trends.statLatest": "Dernière",
  "trends.statMin": "Min",
  "trends.statMax": "Max",
  "trends.statAverage": "Moyenne",
  "trends.statFlagged": "Signalées",
  "trends.intro": "Choisissez une ou plusieurs mesures et une période. Les mesures exprimées dans la même unité partagent un graphique.",
  "trends.metrics": "Mesures à afficher",
  "trends.pickMetric": "Choisissez au moins une mesure pour générer un graphique.",
  "trends.unitFor": "Unité : {name}",
  "trends.truncated": "Seules les {n} mesures les plus récentes sont affichées. Choisissez une période plus courte pour toutes les voir.",
  "chart.normalRange": "Plage normale {lo}–{hi} {unit}",
  "chart.date": "Date",
  "chart.legendFlagged": "Mesure signalée",
  "chart.legendNormal": "Plage normale",

  "unit.reading_one": "{n} mesure",
  "unit.reading_other": "{n} mesures",

  "insight.title": "Analyses",
  "insight.disclaimer": "Information générale, pas un avis médical. Parlez à un médecin de toute préoccupation de santé.",
  "insight.severity.good": "Bien",
  "insight.severity.info": "Info",
  "insight.severity.caution": "Attention",
  "insight.severity.doctor": "Consultez un médecin",
  "insight.type.weight_trend": "Tendance du poids",
  "insight.type.bmi": "IMC",
  "insight.type.resting_hr": "Fréquence cardiaque au repos",
  "insight.type.blood_pressure": "Tension artérielle",
  "insight.type.consistency": "Rappel",
  "insight.type.need_data": "Pour commencer",
  "insight.weight.down": "Votre poids a baissé de {change} kg au cours des {days} derniers jours (environ {per_week} kg par semaine) ; moyenne actuelle : {avg} kg.",
  "insight.weight.up": "Votre poids a augmenté de {change} kg au cours des {days} derniers jours (environ {per_week} kg par semaine) ; moyenne actuelle : {avg} kg. Si ce n'est pas votre objectif, de petits changements de portions et d'activité quotidienne peuvent aider.",
  "insight.weight.stable": "Votre poids est stable, autour de {avg} kg, depuis {days} jours.",
  "insight.bmi.under": "Votre IMC est de {bmi}, sous la plage santé (18,5–24,9). Parlez-en à un médecin ou à un diététiste pour prendre du poids sainement.",
  "insight.bmi.healthy": "Votre IMC est de {bmi}, dans la plage santé (18,5–24,9). Continuez ainsi !",
  "insight.bmi.over": "Votre IMC est de {bmi}, au-dessus de la plage santé (18,5–24,9). Une activité régulière et des repas équilibrés peuvent le faire baisser progressivement.",
  "insight.bmi.obese": "Votre IMC est de {bmi}, dans la zone d'obésité (30 ou plus). Un médecin peut vous aider à établir un plan sûr.",
  "insight.hr.down": "Votre fréquence cardiaque au repos est passée de {before} à {now} bpm cette semaine, souvent signe d'une meilleure forme physique.",
  "insight.hr.up": "Votre fréquence cardiaque au repos est passée de {before} à {now} bpm cette semaine. Le stress, le manque de sommeil, la caféine ou une maladie peuvent en être la cause ; surveillez-la.",
  "insight.hr.stable": "Votre fréquence cardiaque au repos est stable, autour de {now} bpm (auparavant {before} bpm).",
  "insight.hr.current": "Votre fréquence cardiaque au repos est d'environ {now} bpm cette semaine. Continuez à mesurer pour suivre son évolution.",
  "insight.hr.high": "Votre fréquence cardiaque au repos a été en moyenne de {now} bpm cette semaine, au-dessus de 100 bpm. Veuillez consulter un médecin.",
  "insight.bp.normal": "Votre tension artérielle moyenne cette semaine est de {sys}/{dia} mmHg, dans la plage normale.",
  "insight.bp.elevated": "Votre tension artérielle moyenne cette semaine est de {sys}/{dia} mmHg, dans la zone élevée. Moins de sel, une activité régulière et moins d'alcool peuvent aider. Revérifiez dans une semaine.",
  "insight.bp.stage1": "Votre tension artérielle moyenne cette semaine est de {sys}/{dia} mmHg, dans la zone d'hypertension (stade 1). Un mode de vie sain aide ; pensez à en parler à un médecin.",
  "insight.bp.stage2": "Votre tension artérielle moyenne cette semaine est de {sys}/{dia} mmHg, dans la zone d'hypertension (stade 2). Veuillez consulter un médecin.",
  "insight.bp.crisis": "Votre dernière tension était de {sys}/{dia} mmHg, ce qui est dangereusement élevé. Reposez-vous quelques minutes et mesurez à nouveau ; si elle reste aussi élevée, obtenez de l'aide médicale immédiatement.",
  "insight.consistency.gap": "Vous n'avez ajouté aucune mesure depuis {days} jours. Mesurer à la même heure chaque jour donne les tendances les plus précises.",
  "insight.needData": "Ajoutez quelques mesures de plus, ou synchronisez un appareil, pour voir des analyses personnalisées.",

  "nav.profile": "Profil",
  "profile.title": "Votre profil",
  "profile.intro": "Ajoutez votre taille, votre âge et votre sexe pour des conseils personnalisés : votre IMC, un poids santé pour votre taille, vos besoins caloriques quotidiens et les plages de masse grasse pour votre âge.",
  "profile.height": "Taille",
  "profile.heightUnit": "Unité de taille",
  "profile.heightCm": "Taille en centimètres",
  "profile.heightCmPlaceholder": "ex. 175",
  "profile.feet": "Pieds",
  "profile.inches": "Pouces",
  "profile.age": "Âge",
  "profile.agePlaceholder": "ex. 35",
  "profile.sex": "Sexe",
  "profile.sexHint": "Sert aux calculs des calories et de la masse grasse, qui diffèrent entre hommes et femmes.",
  "profile.female": "Femme",
  "profile.male": "Homme",
  "profile.privacy": "Utilisé uniquement pour personnaliser vos analyses. Vous pouvez laisser n'importe quel champ vide.",
  "profile.save": "Enregistrer le profil",
  "profile.saved": "Profil enregistré.",
  "profile.errHeight": "La taille doit être comprise entre 50 et 250 cm.",
  "profile.errAge": "L'âge doit être un nombre entier entre 2 et 120.",
  "profile.setUp": "Configurer votre profil",
  "insight.type.healthy_weight": "Poids santé",
  "insight.type.calories": "Calories quotidiennes",
  "insight.type.body_fat": "Masse grasse",
  "insight.type.profile": "Personnalisez vos conseils",
  "insight.bmi.child": "Votre IMC est de {bmi}. Avant 18 ans, l'IMC s'évalue avec des courbes de croissance selon l'âge et le sexe ; demandez à un médecin ce qui est sain pour vous.",
  "insight.healthyWeight.range": "Pour votre taille ({height} cm), un poids santé se situe entre {lo} et {hi} kg.",
  "insight.healthyWeight.within": "Pour votre taille ({height} cm), un poids santé se situe entre {lo} et {hi} kg. À {weight} kg, vous êtes dans cette plage.",
  "insight.healthyWeight.above": "Pour votre taille ({height} cm), un poids santé se situe entre {lo} et {hi} kg. À {weight} kg, vous êtes {diff} kg au-dessus. Perdre même 5 % de votre poids peut améliorer votre santé.",
  "insight.healthyWeight.below": "Pour votre taille ({height} cm), un poids santé se situe entre {lo} et {hi} kg. À {weight} kg, vous êtes {diff} kg en dessous. Pensez à consulter un médecin ou un diététiste.",
  "insight.calories.maintain": "Votre corps utilise environ {bmr} kcal par jour au repos. Pour garder un poids stable, visez environ {low} kcal par jour si vous faites peu d'exercice, ou jusqu'à {high} kcal si vous faites de l'exercice 3 à 5 jours par semaine.",
  "insight.calories.lose": "Votre corps utilise environ {bmr} kcal par jour au repos, et environ {low} à {high} kcal par jour avec l'activité quotidienne. Pour perdre environ 0,5 kg par semaine, mangez environ 500 kcal de moins par jour, mais mieux vaut ne pas descendre sous {bmr} kcal environ sans avis médical.",
  "insight.calories.gain": "Votre corps utilise environ {bmr} kcal par jour au repos, et environ {low} à {high} kcal par jour avec l'activité quotidienne. Pour prendre du poids progressivement, ajoutez environ 300 à 500 kcal par jour.",
  "insight.bodyFat.low": "Votre masse grasse est de {bf} %, sous la plage santé pour votre âge et votre sexe ({lo}–{hi} %). Une masse grasse très basse peut nuire à la santé ; pensez à consulter un médecin.",
  "insight.bodyFat.healthy": "Votre masse grasse est de {bf} %, dans la plage santé pour votre âge et votre sexe ({lo}–{hi} %).",
  "insight.bodyFat.high": "Votre masse grasse est de {bf} %, au-dessus de la plage santé pour votre âge et votre sexe ({lo}–{hi} %). La musculation et une activité régulière peuvent aider.",
  "insight.bodyFat.veryHigh": "Votre masse grasse est de {bf} %, bien au-dessus de la plage santé pour votre âge et votre sexe ({lo}–{hi} %). Un médecin peut vous aider à établir un plan.",
  "insight.profile.missing": "Ajoutez votre taille, votre âge et votre sexe dans Profil pour obtenir des conseils adaptés à vous.",

  "metric.blood_pressure": "Tension artérielle",
  "bp.systolic": "Systolique",
  "bp.diastolic": "Diastolique",
  "bp.flagPart": "{part} : {reason}",
  "add.errBp": "Entrez les deux valeurs de tension (systolique et diastolique).",
  "add.normalRangeBp": "Plage normale : systolique {slo}–{shi}, diastolique {dlo}–{dhi} {unit}",
  "device.title": "Comptes d'appareils connectés",
  "device.noneConfigured": "Aucune marque d'appareil n'est encore configurée sur le serveur. Ajoutez l'identifiant client et le secret d'une marque aux paramètres du serveur.",
  "device.intro.withings": "Connectez votre compte Withings pour importer les mesures de votre balance, tensiomètre ou montre Withings.",
  "device.intro.polar": "Connectez votre compte Polar Flow pour importer le poids, la fréquence cardiaque au repos, la fréquence cardiaque quotidienne et les tests de SpO₂ de votre montre Polar.",
  "device.intro.google": "Connectez votre compte Google pour importer le poids, la masse grasse, la fréquence cardiaque au repos, la SpO₂ et la température de votre Fitbit ou Pixel Watch.",
  "device.connected": "Connecté",
  "device.notConnected": "Non connecté",
  "device.notConfigured": "{brand} n'est pas configuré sur le serveur pour le moment, la synchronisation est donc impossible. Vos mesures importées sont conservées.",
  "device.connect": "Connecter {brand}",
  "device.connectDemo": "Essayer avec un compte de démonstration",
  "device.connectedSince": "Connecté le {date}",
  "device.lastSync": "dernière synchronisation le {date}",
  "device.neverSynced": "pas encore synchronisé",
  "device.syncNow": "Synchroniser",
  "device.disconnect": "Déconnecter",
  "device.confirmDisconnect": "Cliquez à nouveau pour déconnecter",
  "device.justConnected": "{brand} est connecté. Importation de vos mesures…",
  "device.denied": "{brand} n'a pas été connecté, car l'accès a été refusé.",
  "device.error": "Un problème est survenu lors de la connexion à {brand}. Veuillez réessayer.",
  "device.imported": "{readings} importées depuis {brand}.",
  "device.skipped": "{n} étaient déjà enregistrées.",
  "metric.weight": "Poids",
  "metric.bmi": "IMC",
  "metric.body_fat": "Masse grasse",
  "metric.heart_rate": "Fréquence cardiaque",
  "metric.blood_pressure_systolic": "Tension systolique",
  "metric.blood_pressure_diastolic": "Tension diastolique",
  "metric.temperature": "Température",
  "metric.oxygen_saturation": "SpO₂",
  "metric.respiratory_rate": "Fréquence respiratoire",

  "api.unreachable": "Impossible de joindre le serveur. Vérifiez que le serveur fonctionne à l'adresse {url}.",
  "api.expired": "Session expirée",
  "api.generic": "Une erreur s'est produite ({status}).",
  "server.invalidToken": "Jeton invalide ou expiré",
  "server.emailTaken": "Ce courriel est déjà enregistré",
  "server.usernameTaken": "Ce nom d'utilisateur est déjà pris",
  "server.badLogin": "Courriel / nom d'utilisateur ou mot de passe incorrect",
  "server.startBeforeEnd": "La date de début doit précéder la date de fin",
  "server.couldNotSave": "Impossible d'enregistrer les mesures",
  "server.usernameFormat": "Le nom d'utilisateur doit contenir 3 à 32 lettres, chiffres, points, tirets ou traits de soulignement",
  "server.passwordRule": "Le mot de passe doit contenir au moins une lettre et un chiffre",
  "server.futureTimestamp": "La date ne peut pas être dans le futur",
  "server.noneSaved": "Aucune mesure n'a été enregistrée.",
  "server.reading": "Mesure {i} :",
  "server.badUnit": "« {unit} » n'est pas une unité valide pour {name}. Utilisez : {allowed}.",
};

const zh = {
  "app.name": "健康监测系统",
  "app.language": "语言",

  "nav.summary": "每日概览",
  "nav.add": "添加测量",
  "nav.sync": "同步设备",
  "nav.history": "历史记录",
  "nav.trends": "趋势",
  "app.welcome": "欢迎，{name}",
  "app.signOut": "退出登录",
  "notice.expired": "您的会话已过期，请重新登录。",
  "notice.idle": "您已因 15 分钟无操作而自动退出登录。",

  "common.loading": "加载中…",
  "common.metric": "指标",
  "common.value": "数值",
  "common.unit": "单位",
  "common.dateTime": "日期和时间",
  "common.flag": "提醒",
  "common.filterByMetric": "按指标筛选",
  "common.allMetrics": "全部指标",

  "signin.title": "登录",
  "signin.subtitle": "在一个地方记录您的体重、BMI、体脂率、心率等健康数据。",
  "signin.tabSignIn": "登录",
  "signin.tabRegister": "创建账户",
  "signin.email": "邮箱",
  "signin.emailOrUsername": "邮箱或用户名",
  "signin.emailPlaceholder": "例如 zhang.wei@gmail.com",
  "signin.emailOrUsernamePlaceholder": "您的邮箱或用户名",
  "signin.username": "用户名",
  "signin.usernamePlaceholder": "例如 zhangwei",
  "signin.usernameHint": "3–32 个字符：字母、数字、点、短横线或下划线。之后可以用它登录。",
  "signin.password": "密码",
  "signin.passwordHint": "至少 8 个字符，含至少 1 个字母和 1 个数字",
  "signin.confirmPassword": "确认密码",
  "signin.errIdentifier": "请输入邮箱或用户名。",
  "signin.errEmail": "请输入有效的邮箱地址。",
  "signin.errUsername": "用户名需为 3–32 个字母、数字、点、短横线或下划线（不能有空格或 @）。",
  "signin.errPassword": "密码至少需要 8 个字符，并包含字母和数字。",
  "signin.errMismatch": "两次输入的密码不一致。",
  "signin.signInInstead": "{message}。请直接登录。",

  "summary.title": "每日概览",
  "summary.noReadings": "暂无测量数据。",
  "summary.addFirst": "添加第一条测量",
  "summary.selectMetric": "请在上方至少选择一个指标以查看其最新数值。",
  "summary.noMetricReadings": "该指标暂无数据。",
  "summary.export": "导出为图片",
  "summary.exporting": "正在导出…",
  "summary.exportAria": "将每日概览导出为 PNG 图片",
  "summary.exported": "概览图片已下载。",
  "summary.exportFailed": "无法导出概览：{error}",

  "add.title": "添加测量",
  "add.notSaved": "测量未保存。",
  "add.confirm": "请确认。",
  "add.confirmNote": "如果数值正确，将会保存并标记以供复查。",
  "add.saveAndFlag": "保存并标记",
  "add.editValue": "修改数值",
  "add.normalRange": "正常范围：{lo}–{hi} {unit}",
  "add.save": "保存测量",
  "add.errValue": "请输入数值。",
  "add.errPositive": "数值必须是大于 0 的数字。",
  "add.errUnit": "请选择单位。",
  "add.errDate": "请选择日期和时间。",
  "add.errFuture": "日期和时间不能晚于现在。",
  "add.saved": "测量已保存。",
  "add.savedFlagged": "测量已保存，并已标记以供复查。",

  "valid.impossible": "{name} {value} {unit} 不可能出现（允许范围：{lo}–{hi} {unit}）。请检查是否输入有误。",
  "valid.outside": "{name} {value} {unit} 超出正常范围（{lo}–{hi} {unit}）。",
  "flag.below": "低于正常范围（{range}）",
  "flag.above": "高于正常范围（{range}）",

  "sync.title": "同步您的设备",
  "sync.intro": "从智能体重秤、血压计和手表获取最新数据（体重、BMI、体脂率、血压、心率、血氧、呼吸频率和体温）。",
  "sync.button": "同步智能秤/手表",
  "sync.syncing": "正在同步…",
  "sync.demoIntro": "演示数据：载入 12 个月的每日体重、BMI 和体脂率数据，以及最近 {days} 天的血压和手表数据，让历史趋势有图表可看。每个账户只需载入一次，否则会出现重复的日期。",
  "sync.loadHistory": "载入 12 个月的示例历史数据",
  "sync.loadingBatch": "正在载入…（第 {i}/{n} 批）",
  "sync.historyLoaded": "示例历史数据已载入",
  "sync.synced": "已从您的设备同步 {readings}。",
  "sync.loaded": "已载入 {readings}。",
  "sync.fromDevices": "",
  "sync.ofHistory": "（示例历史数据）",
  "sync.partial": "以上数据在下方错误发生前已保存，其余数据未保存。",
  "sync.flagged": "⚠ {n} 条超出正常范围（已标记）。",
  "sync.viewDashboard": "查看概览",
  "sync.viewTrends": "查看趋势",

  "history.title": "历史记录",
  "history.filterAria": "按指标筛选历史记录",
  "history.flaggedOnly": "仅显示已标记的记录",
  "history.noMetricReadings": "暂无{metric}记录。",
  "history.noReadings": "暂无测量数据。",
  "history.addOne": "添加一条",
  "history.orSync": "或同步设备。",
  "history.count_other": "共 {n} 条记录。",
  "history.countMetric_other": "共 {n} 条{metric}记录。",
  "history.flagged_other": "其中 {n} 条超出正常范围。",
  "history.noFlagged": "没有已标记的记录。",

  "trends.title": "历史趋势",
  "trends.dateRange": "时间范围",
  "trends.last7": "最近 7 天",
  "trends.last30": "最近 30 天",
  "trends.last90": "最近 90 天",
  "trends.last365": "最近 12 个月",
  "trends.custom": "自定义…",
  "trends.from": "开始日期",
  "trends.to": "结束日期",
  "trends.errBothDates": "请选择开始日期和结束日期。",
  "trends.errOrder": "开始日期不能晚于结束日期。",
  "trends.noReadings": "{start} 至 {end} 之间没有{name}记录。",
  "trends.hidden_other": "有 {n} 条以其他单位记录的数据未显示。切换单位即可查看。",
  "trends.chartAria": "{name}（{unit}），{start} 至 {end} 共 {readings}",
  "trends.statReadings": "记录数",
  "trends.statLatest": "最新",
  "trends.statMin": "最低",
  "trends.statMax": "最高",
  "trends.statAverage": "平均",
  "trends.statFlagged": "已标记",
  "trends.intro": "选择一个或多个指标以及时间范围。单位相同的指标显示在同一图表中。",
  "trends.metrics": "要显示的指标",
  "trends.pickMetric": "请至少选择一个指标以生成图表。",
  "trends.unitFor": "{name}单位",
  "trends.truncated": "仅显示最近的 {n} 条记录。请缩短时间范围以查看全部数据。",
  "chart.normalRange": "正常范围 {lo}–{hi} {unit}",
  "chart.date": "日期",
  "chart.legendFlagged": "已标记的记录",
  "chart.legendNormal": "正常范围",

  "unit.reading_other": "{n} 条记录",

  "insight.title": "健康洞察",
  "insight.disclaimer": "仅供一般参考，不构成医疗建议。如有任何健康问题，请咨询医生。",
  "insight.severity.good": "良好",
  "insight.severity.info": "提示",
  "insight.severity.caution": "注意",
  "insight.severity.doctor": "请咨询医生",
  "insight.type.weight_trend": "体重趋势",
  "insight.type.bmi": "BMI",
  "insight.type.resting_hr": "静息心率",
  "insight.type.blood_pressure": "血压",
  "insight.type.consistency": "提醒",
  "insight.type.need_data": "开始使用",
  "insight.weight.down": "过去 {days} 天您的体重下降了 {change} 公斤（约每周 {per_week} 公斤），目前平均 {avg} 公斤。",
  "insight.weight.up": "过去 {days} 天您的体重增加了 {change} 公斤（约每周 {per_week} 公斤），目前平均 {avg} 公斤。如果这不是您的目标，适当调整饭量并增加日常活动会有帮助。",
  "insight.weight.stable": "过去 {days} 天您的体重保持稳定，约 {avg} 公斤。",
  "insight.bmi.under": "您的 BMI 为 {bmi}，低于健康范围（18.5–24.9）。建议咨询医生或营养师，以健康的方式增重。",
  "insight.bmi.healthy": "您的 BMI 为 {bmi}，处于健康范围（18.5–24.9）。请继续保持！",
  "insight.bmi.over": "您的 BMI 为 {bmi}，高于健康范围（18.5–24.9）。规律运动和均衡饮食可以帮助逐步降低。",
  "insight.bmi.obese": "您的 BMI 为 {bmi}，处于肥胖范围（30 及以上）。医生可以帮助您制定安全的计划。",
  "insight.hr.down": "本周您的静息心率从 {before} 降至 {now} 次/分，这通常说明体能在提升。",
  "insight.hr.up": "本周您的静息心率从 {before} 升至 {now} 次/分。压力、睡眠不足、咖啡因或生病都可能导致这种情况，请留意。",
  "insight.hr.stable": "您的静息心率保持稳定，约 {now} 次/分（之前为 {before} 次/分）。",
  "insight.hr.current": "本周您的静息心率约为 {now} 次/分。继续测量即可看到变化趋势。",
  "insight.hr.high": "本周您的静息心率平均为 {now} 次/分，高于 100 次/分。请咨询医生。",
  "insight.bp.normal": "本周您的平均血压为 {sys}/{dia} mmHg，处于正常范围。",
  "insight.bp.elevated": "本周您的平均血压为 {sys}/{dia} mmHg，处于偏高范围。减少盐分、规律运动和限制饮酒会有帮助。一周后请再次测量。",
  "insight.bp.stage1": "本周您的平均血压为 {sys}/{dia} mmHg，处于高血压（1 级）范围。改善生活方式有帮助，建议与医生讨论。",
  "insight.bp.stage2": "本周您的平均血压为 {sys}/{dia} mmHg，处于高血压（2 级）范围。请咨询医生。",
  "insight.bp.crisis": "您最近一次血压为 {sys}/{dia} mmHg，已达到危险水平。请休息几分钟后再测一次；如果仍然这么高，请立即就医。",
  "insight.consistency.gap": "您已经 {days} 天没有添加任何数据了。每天在同一时间测量，趋势最准确。",
  "insight.needData": "再添加几条数据或同步设备，即可查看个性化的健康洞察。",

  "nav.profile": "个人资料",
  "profile.title": "您的个人资料",
  "profile.intro": "填写身高、年龄和性别，即可获得个性化建议：您的 BMI、适合您身高的健康体重范围、每日热量需求，以及您这个年龄段的体脂率范围。",
  "profile.height": "身高",
  "profile.heightUnit": "身高单位",
  "profile.heightCm": "身高（厘米）",
  "profile.heightCmPlaceholder": "例如 175",
  "profile.feet": "英尺",
  "profile.inches": "英寸",
  "profile.age": "年龄",
  "profile.agePlaceholder": "例如 35",
  "profile.sex": "性别",
  "profile.sexHint": "用于计算热量和体脂率，男女的标准不同。",
  "profile.female": "女",
  "profile.male": "男",
  "profile.privacy": "仅用于生成您的个性化建议。任何一项都可以不填。",
  "profile.save": "保存资料",
  "profile.saved": "资料已保存。",
  "profile.errHeight": "身高必须在 50 到 250 厘米之间。",
  "profile.errAge": "年龄必须是 2 到 120 之间的整数。",
  "profile.setUp": "填写个人资料",
  "insight.type.healthy_weight": "健康体重",
  "insight.type.calories": "每日热量",
  "insight.type.body_fat": "体脂率",
  "insight.type.profile": "获取个性化建议",
  "insight.bmi.child": "您的 BMI 为 {bmi}。18 岁以下人群的 BMI 需要按年龄和性别的生长曲线来判断，请咨询医生什么范围适合您。",
  "insight.healthyWeight.range": "按您的身高（{height} 厘米），健康体重为 {lo}–{hi} 公斤。",
  "insight.healthyWeight.within": "按您的身高（{height} 厘米），健康体重为 {lo}–{hi} 公斤。您目前 {weight} 公斤，在这个范围内。",
  "insight.healthyWeight.above": "按您的身高（{height} 厘米），健康体重为 {lo}–{hi} 公斤。您目前 {weight} 公斤，高出 {diff} 公斤。即使只减掉 5% 的体重，也能改善健康。",
  "insight.healthyWeight.below": "按您的身高（{height} 厘米），健康体重为 {lo}–{hi} 公斤。您目前 {weight} 公斤，低了 {diff} 公斤。建议咨询医生或营养师。",
  "insight.calories.maintain": "您的身体静息时每天约消耗 {bmr} 千卡。要保持体重，运动较少时每天约摄入 {low} 千卡；每周运动 3–5 天时最多约 {high} 千卡。",
  "insight.calories.lose": "您的身体静息时每天约消耗 {bmr} 千卡，加上日常活动约为每天 {low}–{high} 千卡。要每周减重约 0.5 公斤，每天少吃约 500 千卡即可，但没有医生建议时最好不要低于约 {bmr} 千卡。",
  "insight.calories.gain": "您的身体静息时每天约消耗 {bmr} 千卡，加上日常活动约为每天 {low}–{high} 千卡。要逐步增重，每天在此基础上多摄入约 300–500 千卡。",
  "insight.bodyFat.low": "您的体脂率为 {bf}%，低于您这个年龄和性别的健康范围（{lo}–{hi}%）。体脂过低可能影响健康，建议咨询医生。",
  "insight.bodyFat.healthy": "您的体脂率为 {bf}%，处于您这个年龄和性别的健康范围（{lo}–{hi}%）。",
  "insight.bodyFat.high": "您的体脂率为 {bf}%，高于您这个年龄和性别的健康范围（{lo}–{hi}%）。力量训练和规律运动会有帮助。",
  "insight.bodyFat.veryHigh": "您的体脂率为 {bf}%，远高于您这个年龄和性别的健康范围（{lo}–{hi}%）。医生可以帮助您制定计划。",
  "insight.profile.missing": "在“个人资料”中填写身高、年龄和性别，即可获得为您量身定制的建议。",

  "metric.blood_pressure": "血压",
  "bp.systolic": "收缩压",
  "bp.diastolic": "舒张压",
  "bp.flagPart": "{part}：{reason}",
  "add.errBp": "请输入两个血压数值（收缩压和舒张压）。",
  "add.normalRangeBp": "正常范围：收缩压 {slo}–{shi}，舒张压 {dlo}–{dhi} {unit}",
  "device.title": "已连接的设备账户",
  "device.noneConfigured": "服务器尚未设置任何设备品牌。请在后端设置中添加品牌的客户端 ID 和密钥。",
  "device.intro.withings": "连接您的 Withings 账户，即可导入 Withings 体重秤、血压计或手表的数据。",
  "device.intro.polar": "连接您的 Polar Flow 账户，即可导入 Polar 手表的体重、静息心率、每日心率和血氧检测数据。",
  "device.intro.google": "连接您的 Google 账户，即可导入 Fitbit 或 Pixel Watch 的体重、体脂、静息心率、血氧和体温数据。",
  "device.connected": "已连接",
  "device.notConnected": "未连接",
  "device.notConfigured": "服务器目前未设置 {brand}，因此无法同步。已导入的数据会保留。",
  "device.connect": "连接 {brand}",
  "device.connectDemo": "用演示账户试用",
  "device.connectedSince": "{date} 连接",
  "device.lastSync": "上次同步：{date}",
  "device.neverSynced": "尚未同步",
  "device.syncNow": "立即同步",
  "device.disconnect": "断开连接",
  "device.confirmDisconnect": "再次点击以断开连接",
  "device.justConnected": "{brand} 已连接，正在导入您的数据…",
  "device.denied": "由于访问被拒绝，{brand} 未能连接。",
  "device.error": "连接 {brand} 时出错，请重试。",
  "device.imported": "已从 {brand} 导入 {readings}。",
  "device.skipped": "其中 {n} 条之前已保存。",
  "metric.weight": "体重",
  "metric.bmi": "BMI",
  "metric.body_fat": "体脂率",
  "metric.heart_rate": "心率",
  "metric.blood_pressure_systolic": "收缩压",
  "metric.blood_pressure_diastolic": "舒张压",
  "metric.temperature": "体温",
  "metric.oxygen_saturation": "血氧饱和度",
  "metric.respiratory_rate": "呼吸频率",

  "api.unreachable": "无法连接服务器。请确认后端正在 {url} 运行。",
  "api.expired": "会话已过期",
  "api.generic": "出现错误（{status}）。",
  "server.invalidToken": "登录凭证无效或已过期",
  "server.emailTaken": "该邮箱已注册",
  "server.usernameTaken": "该用户名已被使用",
  "server.badLogin": "邮箱/用户名或密码错误",
  "server.startBeforeEnd": "开始日期必须早于结束日期",
  "server.couldNotSave": "无法保存数据",
  "server.usernameFormat": "用户名必须为 3–32 个字母、数字、点、短横线或下划线",
  "server.passwordRule": "密码必须至少包含一个字母和一个数字",
  "server.futureTimestamp": "时间不能晚于现在",
  "server.noneSaved": "未保存任何数据。",
  "server.reading": "第 {i} 条：",
  "server.badUnit": "“{unit}”不是{name}的有效单位。请使用：{allowed}。",
};

export const DICTS = { en, fr, zh };

/* ------------------------------------------------------------------ */
/*  Core functions (usable outside React)                              */
/* ------------------------------------------------------------------ */
let current = "en";

const fill = (text, vars = {}) => {
  // French: "de" + vowel -> "d'" (d'IMC, d'eau), so "de {metric}" reads correctly.
  if (current === "fr") {
    text = text.replace(/\bde \{(\w+)\}/g, (m, k) =>
      vars[k] !== undefined && /^[aeiouyàâéèêëîïôûhAEIOUYÉH]/.test(String(vars[k])) ? `d'{${k}}` : m);
  }
  return text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
};

/** Translate a key, filling {placeholders}. Missing keys fall back to English, then to the key. */
export function t(key, vars) {
  const text = DICTS[current][key] ?? en[key] ?? key;
  return fill(text, vars);
}

/** Plural-aware translation: uses `${key}_one` or `${key}_other`, with {n} filled in. */
export function tn(key, n, vars = {}) {
  // English: 1 is singular. French: 0 and 1 are singular. Chinese: no plural forms.
  const one = current === "fr" ? Math.abs(n) < 2 : current === "en" ? n === 1 : false;
  const k = one && (DICTS[current][`${key}_one`] ?? en[`${key}_one`]) ? `${key}_one` : `${key}_other`;
  return t(k, { ...vars, n: n.toLocaleString(locale()) });
}

export const getLang = () => current;
export const locale = () => (LANGS.find(l => l.code === current) || LANGS[0]).locale;

/** Translated metric name, or null if the dictionary has no entry for it. */
export function metricName(key) {
  return DICTS[current][`metric.${key}`] ?? en[`metric.${key}`] ?? null;
}

/** Metric name for use inside a sentence ("weight", not "Weight"). Keeps abbreviations like BMI. */
export function inSentence(name) {
  const firstWord = name.split(" ")[0];
  // Keep abbreviations and mixed-case names as they are (BMI, SpO₂, IMC); Chinese has no case.
  if (current === "zh" || firstWord.length < 2 || /[A-Z0-9]/.test(firstWord.slice(1))) return name;
  return name[0].toLowerCase() + name.slice(1);
}

/** Backend flag reasons look like "Above normal range (40–120 bpm)". */
export function translateFlag(reason) {
  if (!reason) return reason;
  const m = /^(Below|Above) normal range \((.+)\)$/.exec(reason);
  return m ? t(m[1] === "Below" ? "flag.below" : "flag.above", { range: m[2] }) : reason;
}

/** Translate the known English messages the backend sends. Unknown messages are shown as-is. */
const SERVER_EXACT = {
  "Invalid or expired token": "server.invalidToken",
  "Email is already registered": "server.emailTaken",
  "Username is already taken": "server.usernameTaken",
  "Incorrect email / username or password": "server.badLogin",
  "Start date must be before end date": "server.startBeforeEnd",
  "Could not save readings": "server.couldNotSave",
  "Username must be 3-32 letters, digits, dots, dashes or underscores": "server.usernameFormat",
  "Password must contain at least one letter and one number": "server.passwordRule",
  "Timestamp cannot be in the future": "server.futureTimestamp",
};
const metricByEnglishLabel = label => {
  const key = Object.keys(en).find(k => k.startsWith("metric.") && en[k] === label);
  return key ? t(key) : label;
};
function translateOne(msg) {
  const s = msg.trim().replace(/^Value error, /, "");   // Pydantic adds "Value error, "
  if (SERVER_EXACT[s]) return t(SERVER_EXACT[s]);
  let m = /^(.+) of (\S+) (.+?) is not possible \(accepted: (\S+)–(\S+) .+?\)\. Check for a typo\.$/.exec(s);
  if (m) return t("valid.impossible", { name: metricByEnglishLabel(m[1]), value: m[2], unit: m[3], lo: m[4], hi: m[5] });
  m = /^'(.+)' is not a valid unit for (.+)\. Use: (.+)\.$/.exec(s);
  if (m) return t("server.badUnit", { unit: m[1], name: metricByEnglishLabel(m[2]), allowed: m[3] });
  return msg;
}
export function translateServerMessage(msg) {
  if (current === "en" || typeof msg !== "string") return msg;
  // "No readings were saved. Reading 3: <reason> Reading 7: <reason>"
  if (msg.startsWith("No readings were saved.")) {
    const parts = msg.slice("No readings were saved.".length).split(/\s*Reading (\d+): /).slice(1);
    let out = t("server.noneSaved");
    for (let i = 0; i < parts.length; i += 2) out += " " + t("server.reading", { i: parts[i] }) + " " + translateOne(parts[i + 1]);
    return out;
  }
  // Pydantic field errors joined by "; " ("password: Value error, ...")
  return msg.split("; ").map(part => {
    const m = /^([\w.]+): (.+)$/.exec(part);
    return m ? `${m[1]}: ${translateOne(m[2])}` : translateOne(part);
  }).join("; ");
}

/* ------------------------------------------------------------------ */
/*  React provider + hook                                              */
/* ------------------------------------------------------------------ */
function initialLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (DICTS[saved]) return saved;
  } catch { /* storage blocked */ }
  const nav = (typeof navigator !== "undefined" && navigator.language) || "en";
  return nav.startsWith("fr") ? "fr" : nav.startsWith("zh") ? "zh" : "en";
}

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);
  current = lang;   // set before children render, so plain t() calls use the new language

  const value = useMemo(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale();
      document.title = t("app.name");
    }
    const setLang = code => {
      if (!DICTS[code]) return;
      try { localStorage.setItem(LANG_KEY, code); } catch { /* not remembered */ }
      setLangState(code);
    };
    return { lang, setLang, t, tn };
  }, [lang]);

  return createElement(I18nContext.Provider, { value }, children);
}

/** In components: const { t, tn, lang, setLang } = useI18n(); Works without a provider (English). */
export function useI18n() {
  return useContext(I18nContext) || { lang: current, setLang: () => {}, t, tn };
}
