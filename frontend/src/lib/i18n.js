// Multi-language support: English, French, Chinese (Simplified).
//
//   const { t, tn } = useI18n();        // in components (re-renders when the language changes)
//   t("nav.summary")                    // -> "Daily Summary" / "Résumé du jour" / "每日概览"
//   t("history.count", { n: 3 })        // {placeholders} are filled in
//   tn("unit.reading", 3)               // plural-aware: "3 readings" / "3 mesures" / "3 条记录"
//
// Plain functions (validation, date formatting, API errors) import t/tn/locale directly.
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
  "chart.normalRange": "Normal range {lo}–{hi} {unit}",
  "chart.date": "Date",

  // Plurals used inside other sentences
  "unit.reading_one": "{n} reading",
  "unit.reading_other": "{n} readings",

  // Metric names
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
  "chart.normalRange": "Plage normale {lo}–{hi} {unit}",
  "chart.date": "Date",

  "unit.reading_one": "{n} mesure",
  "unit.reading_other": "{n} mesures",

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
  "chart.normalRange": "正常范围 {lo}–{hi} {unit}",
  "chart.date": "日期",

  "unit.reading_other": "{n} 条记录",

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
