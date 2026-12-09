'use strict';
/* Yaqeen app logic: screens, pulse detection, records, map and zones.
   Inside the Android app the signal comes from window.YaqeenNative (AudioEngine.kt).
   In a normal browser the signal is simulated so the screens can be previewed. */
(function () {
const $ = id => document.getElementById(id);
const N = window.YaqeenNative || null;
const SIM = !N;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------------- storage ---------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const DEF = { dur: 60, lang: 'en', detDb: 8, susRate: 5, hp: 150, lp: 4000, bgSec: 5, maxBg: -30, r1: 100, r2: 500, recipient: '', sat: true };
const S = Object.assign({}, DEF, LS.get('yq.settings', {}));
let R = LS.get('yq.records', []);
const saveS = () => LS.set('yq.settings', S);
const saveR = () => LS.set('yq.records', R);

/* ---------------- text ---------------- */
const T = {
en: {
  tagline: 'Listen inside a palm for weevil activity', palmId: 'Palm ID', palmHelp: 'Next free number. Tap to change.', howLong: 'How long to listen',
  start: 'Start', historyMap: 'History and map', s30: '30 s', s60: '1 min', s120: '2 min',
  sensorUsb: 'Sensor connected', sensorNone: 'No USB sensor found', sensorNoneSub: 'Plug in the UCA202 with a USB-C adapter. Without it the phone microphone is used, for testing only.',
  sensorSim: 'Preview mode', sensorSimSub: 'Opened outside the phone app, so the signal is simulated.',
  step1: 'STEP 1 OF 2', checkTitle: 'Check the sensor', checkIntro: 'Push the probe into the trunk, then follow the two checks.',
  simNote: 'Preview mode: this signal is simulated, not from a sensor.', tryAgain: 'Try again',
  noiseTitle: 'Stay still for {n} seconds', noiseListening: 'Listening to the background…', noiseOk: 'Background is quiet enough',
  noiseBad: 'Too noisy here. Move away from engines, wind or people, then try again.', micPerm: 'Allow the microphone so Yaqeen can read the sensor, then try again.',
  micFail: 'Could not open the sensor input. Reconnect the adapter and try again.',
  tapTitle: 'Tap the probe 3 times', tapWait: 'Starts after the background check', tapNow: 'Tap the probe firmly now', tapCount: '{n} of 3 taps heard',
  tapOk: '3 of 3 taps heard. Sensor is working.', tapBad: 'No taps heard. Check the cable and that the probe is in the trunk.',
  startMeasuring: 'Start measuring', cancel: 'Cancel',
  step2: 'STEP 2 OF 2 · LISTENING', leftOf: 'left of {d}', liveSignal: 'Live signal', detLevel: 'Detection level', dotHelp: 'Each gold dot is a pulse that crossed the line.',
  pulses: 'Pulses', perMin: 'Per minute', keepStill: 'Keep the probe still and stay quiet', stop: 'Stop',
  susT: 'Suspected RPW activity', susP: 'Further inspection recommended', clearT: 'No RPW-like activity detected', clearP: 'during the measurement',
  clearNote: 'This does not confirm the palm is free of infestation. Check again if you see signs on the trunk.',
  invT: 'Measurement not valid', invClip: 'The signal was too strong (clipping). Check the probe and the gain jumper, then measure again.', invShort: 'The measurement was too short. Listen for at least 10 seconds.',
  reT: 'Measure this palm again', reP: 'No activity last time, but a palm nearby was found suspected after that',
  listened: 'Listened', details: 'Details', measureAgain: 'Measure again', saveReport: 'Save and report', saveNext: 'Save and next palm', discard: 'Discard',
  sendNote: 'Shares the palm ID and location with {who}', authority: 'the treating authority',
  locSaved: 'Location saved', locNone: 'No location. Allow location to put this palm on the map.', locWait: 'Getting location…',
  tNoise: 'Background noise', tThr: 'Detection level', tBand: 'Filter band', tRate: 'Sample rate', tSrc: 'Input', tClip: 'Clipping', tProc: 'Phone audio processing',
  measured: 'Palms', suspected: 'Suspected', recheck: 'Re-check', zoneArea: 'Zone area', ha: 'ha',
  all: 'All', fSus: 'Suspected', fRe: 'Re-check', fClear: 'No activity', fInv: 'Not valid',
  stSus: 'Suspected', stRe: 'Re-check', stClear: 'No activity', stInv: 'Not valid',
  report: 'Report zones', reportN: '{n} zones', noZones: 'No suspected palms yet', emptyH: 'No measurements yet',
  emptyP: 'Measure a palm, or load the Al-Qatif demo data to see the map and zones.', loadDemo: 'Load demo data', demo: 'demo', nMeas: '{n} measurements',
  offline: 'Satellite imagery needs internet. Palms and zones still work.', zone: 'Zone {n}', inZone: 'Inside zone {n}', after: 'checked after the nearby detection',
  reported: 'Reported', notReported: 'Not reported yet', nav: 'Directions in Google Maps', shareRes: 'Share result', del: 'Delete this measurement', close: 'Close',
  copy: 'Copy', copied: 'Copied.', shareRep: 'Share report', repH: 'Zone report', delQ: 'Delete this measurement? This cannot be undone.', yesDel: 'Delete', no: 'Cancel',
  setTitle: 'Settings', gMeas: 'MEASUREMENT', defDur: 'Default listening time', detDb: 'Detection level', detDbSub: 'dB above the background',
  susRate: 'Suspected at pulses per minute', susRateSub: 'at or above this value', hp: 'Filter low cut', lp: 'Filter high cut', hz: 'Hz',
  bgSec: 'Background check', bgSecSub: 'seconds', maxBg: 'Highest allowed background', maxBgSub: 'dBFS; louder fails the check',
  gSensor: 'SENSOR DETAILS', input: 'Input', procOff: 'Off · raw signal', procSub: 'Noise suppression, auto gain and echo cancellation are turned off', lastNoise: 'Last background noise', sr: 'Sample rate',
  gZones: 'INSPECTION ZONES', r1: 'Inspection zone radius', r2: 'Watch zone radius', m: 'm',
  zoneSrc: 'Defaults follow the UK red palm weevil contingency plan (infested zone at least 100 m, buffer zone at least 500 m). The treating authority sets the final values.',
  gReport: 'REPORTING', recipient: 'Report recipient', recipientPh: 'e.g. MEWA office',
  gLang: 'LANGUAGE · اللغة', gData: 'DATA', demoLoad: 'Load Al-Qatif demo data', demoRemove: 'Remove demo data', delAll: 'Delete all measurements',
  delAllQ: 'Delete all {n} measurements? This cannot be undone.', gAbout: 'ABOUT', about: 'Yaqeen prototype · EE311, KFUPM. Proof of concept, not a certified inspection tool.', version: 'Version',
  rTitle: 'Yaqeen · red palm weevil screening report (proof of concept)', rOne: 'Yaqeen · screening result (proof of concept)', rGen: 'Generated', rRad: 'Inspection zone radius {a} m · watch zone radius {b} m',
  rSus: 'Suspected', rRe: 'Re-check', rNone: 'none', rPalm: 'Palm', rTime: 'Time', rLoc: 'Location', rRes: 'Result', rMap: 'Map', rPulses: 'Pulses',
  rFoot: 'Screening result from a contact vibration sensor, not a confirmed diagnosis. Palms in a zone that were never measured should also be inspected.'
},
ar: {
  tagline: 'استمع إلى داخل النخلة لرصد نشاط السوسة', palmId: 'رقم النخلة', palmHelp: 'الرقم التالي المتاح. اضغط للتعديل.', howLong: 'مدة الاستماع',
  start: 'ابدأ', historyMap: 'السجل والخريطة', s30: '30 ث', s60: 'دقيقة', s120: 'دقيقتان',
  sensorUsb: 'الحساس متصل', sensorNone: 'لم يُعثر على حساس USB', sensorNoneSub: 'وصّل UCA202 بمحوّل USB-C. بدونه يُستخدم ميكروفون الجوال للتجربة فقط.',
  sensorSim: 'وضع المعاينة', sensorSimSub: 'فُتح خارج تطبيق الجوال، لذلك الإشارة محاكاة.',
  step1: 'الخطوة 1 من 2', checkTitle: 'افحص الحساس', checkIntro: 'أدخل المجس في الجذع، ثم اتبع الفحصين.',
  simNote: 'وضع المعاينة: هذه الإشارة محاكاة وليست من حساس.', tryAgain: 'حاول مجددًا',
  noiseTitle: 'ابقَ ثابتًا لمدة {n} ثوانٍ', noiseListening: 'جارٍ الاستماع إلى الخلفية…', noiseOk: 'الخلفية هادئة بما يكفي',
  noiseBad: 'المكان مزعج. ابتعد عن المحركات والرياح والأشخاص ثم حاول مجددًا.', micPerm: 'اسمح باستخدام الميكروفون ليقرأ يقين الحساس، ثم حاول مجددًا.',
  micFail: 'تعذّر فتح مدخل الحساس. أعد توصيل المحوّل ثم حاول مجددًا.',
  tapTitle: 'انقر على المجس 3 مرات', tapWait: 'يبدأ بعد فحص الخلفية', tapNow: 'انقر على المجس بقوة الآن', tapCount: 'سُمعت {n} من 3 نقرات',
  tapOk: 'سُمعت 3 من 3 نقرات. الحساس يعمل.', tapBad: 'لم تُسمع نقرات. افحص السلك وتأكد أن المجس داخل الجذع.',
  startMeasuring: 'ابدأ القياس', cancel: 'إلغاء',
  step2: 'الخطوة 2 من 2 · الاستماع', leftOf: 'متبقٍ من {d}', liveSignal: 'الإشارة المباشرة', detLevel: 'مستوى الرصد', dotHelp: 'كل نقطة ذهبية نبضة تجاوزت الخط.',
  pulses: 'النبضات', perMin: 'في الدقيقة', keepStill: 'ثبّت المجس والتزم الهدوء', stop: 'إيقاف',
  susT: 'اشتباه بنشاط سوسة النخيل الحمراء', susP: 'يُوصى بفحص إضافي', clearT: 'لم يُرصد نشاط مشابه لنشاط السوسة', clearP: 'خلال القياس',
  clearNote: 'هذا لا يؤكد خلو النخلة من الإصابة. أعد الفحص إذا ظهرت علامات على الجذع.',
  invT: 'القياس غير صالح', invClip: 'الإشارة قوية جدًا (تشبّع). افحص المجس وجامبر الكسب ثم أعد القياس.', invShort: 'القياس قصير جدًا. استمع 10 ثوانٍ على الأقل.',
  reT: 'أعد قياس هذه النخلة', reP: 'لم يُرصد نشاط سابقًا، لكن نخلة قريبة صُنّفت مشتبهًا بها بعد ذلك',
  listened: 'مدة الاستماع', details: 'التفاصيل', measureAgain: 'أعد القياس', saveReport: 'حفظ وإبلاغ', saveNext: 'حفظ والنخلة التالية', discard: 'تجاهل',
  sendNote: 'يشارك رقم النخلة وموقعها مع {who}', authority: 'الجهة المعالِجة',
  locSaved: 'تم حفظ الموقع', locNone: 'لا يوجد موقع. اسمح بالموقع لإظهار النخلة على الخريطة.', locWait: 'جارٍ تحديد الموقع…',
  tNoise: 'ضوضاء الخلفية', tThr: 'مستوى الرصد', tBand: 'نطاق المرشح', tRate: 'معدل العينات', tSrc: 'المدخل', tClip: 'التشبّع', tProc: 'معالجة صوت الجوال',
  measured: 'النخيل', suspected: 'اشتباه', recheck: 'إعادة فحص', zoneArea: 'مساحة المناطق', ha: 'هكتار',
  all: 'الكل', fSus: 'اشتباه', fRe: 'إعادة فحص', fClear: 'لا نشاط', fInv: 'غير صالح',
  stSus: 'اشتباه', stRe: 'إعادة فحص', stClear: 'لا نشاط', stInv: 'غير صالح',
  report: 'إبلاغ عن المناطق', reportN: '{n} مناطق', noZones: 'لا توجد نخيل مشتبه بها بعد', emptyH: 'لا توجد قياسات بعد',
  emptyP: 'قِس نخلة، أو حمّل بيانات القطيف التجريبية لرؤية الخريطة والمناطق.', loadDemo: 'تحميل بيانات تجريبية', demo: 'تجريبي', nMeas: '{n} قياسات',
  offline: 'صور القمر الصناعي تحتاج إلى إنترنت. النخيل والمناطق تعمل بدونه.', zone: 'المنطقة {n}', inZone: 'داخل المنطقة {n}', after: 'فُحصت بعد رصد الاشتباه القريب',
  reported: 'تم الإبلاغ', notReported: 'لم يُبلَّغ بعد', nav: 'الاتجاهات في خرائط Google', shareRes: 'مشاركة النتيجة', del: 'حذف هذا القياس', close: 'إغلاق',
  copy: 'نسخ', copied: 'تم النسخ.', shareRep: 'مشاركة التقرير', repH: 'تقرير المناطق', delQ: 'حذف هذا القياس؟ لا يمكن التراجع.', yesDel: 'حذف', no: 'إلغاء',
  setTitle: 'الإعدادات', gMeas: 'القياس', defDur: 'مدة الاستماع الافتراضية', detDb: 'مستوى الرصد', detDbSub: 'ديسيبل فوق الخلفية',
  susRate: 'اشتباه عند نبضات في الدقيقة', susRateSub: 'تساوي هذه القيمة أو أكثر', hp: 'حد القطع المنخفض', lp: 'حد القطع المرتفع', hz: 'هرتز',
  bgSec: 'فحص الخلفية', bgSecSub: 'ثوانٍ', maxBg: 'أعلى خلفية مسموحة', maxBgSub: 'dBFS؛ الأعلى يُفشل الفحص',
  gSensor: 'تفاصيل الحساس', input: 'المدخل', procOff: 'متوقفة · إشارة خام', procSub: 'كبح الضوضاء والكسب التلقائي وإلغاء الصدى متوقفة', lastNoise: 'آخر ضوضاء خلفية', sr: 'معدل العينات',
  gZones: 'مناطق الفحص', r1: 'نصف قطر منطقة الفحص', r2: 'نصف قطر منطقة المراقبة', m: 'م',
  zoneSrc: 'القيم الافتراضية من خطة الطوارئ البريطانية لسوسة النخيل الحمراء (منطقة مصابة لا تقل عن 100 م، ومنطقة عازلة لا تقل عن 500 م). الجهة المعالِجة تحدد القيم النهائية.',
  gReport: 'الإبلاغ', recipient: 'جهة الإبلاغ', recipientPh: 'مثال: مكتب الوزارة',
  gLang: 'اللغة · LANGUAGE', gData: 'البيانات', demoLoad: 'تحميل بيانات القطيف التجريبية', demoRemove: 'إزالة البيانات التجريبية', delAll: 'حذف كل القياسات',
  delAllQ: 'حذف كل القياسات ({n})؟ لا يمكن التراجع.', gAbout: 'حول التطبيق', about: 'نموذج يقين الأولي · EE311، جامعة الملك فهد للبترول والمعادن. إثبات مفهوم، وليس أداة فحص معتمدة.', version: 'الإصدار',
  rTitle: 'يقين · تقرير فحص سوسة النخيل الحمراء (إثبات مفهوم)', rOne: 'يقين · نتيجة فحص (إثبات مفهوم)', rGen: 'تاريخ الإنشاء', rRad: 'نصف قطر منطقة الفحص {a} م · نصف قطر منطقة المراقبة {b} م',
  rSus: 'اشتباه', rRe: 'إعادة فحص', rNone: 'لا يوجد', rPalm: 'النخلة', rTime: 'الوقت', rLoc: 'الموقع', rRes: 'النتيجة', rMap: 'الخريطة', rPulses: 'النبضات',
  rFoot: 'نتيجة فحص أولي من حساس اهتزاز تلامسي، وليست تشخيصًا مؤكدًا. ينبغي أيضًا فحص النخيل داخل المنطقة التي لم تُقَس.'
}};
const t = (k, v = {}) => String(T[S.lang][k] ?? T.en[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
const fmtT = ms => new Intl.DateTimeFormat(S.lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const durLabel = s => s === 30 ? t('s30') : s === 60 ? t('s60') : s === 120 ? t('s120') : mmss(s);
const dB = v => v > 0 ? (20 * Math.log10(v)).toFixed(1) : '–';
const vib = ms => { try { N && N.vibrate(ms); } catch (e) {} };

function applyI18n() {
  const h = document.documentElement; h.lang = S.lang; h.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
}

/* ---------------- navigation ---------------- */
let screen = 'ready';
function go(name) {
  screen = name;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + name));
  $('bBack').hidden = name === 'ready';
  $('bSettings').hidden = name !== 'ready';
  $('topPid').textContent = ['check', 'measure', 'result'].includes(name) ? cur.palm : '';
  try { N && N.keepScreenOn(name === 'check' || name === 'measure'); } catch (e) {}
  window.scrollTo(0, 0);
  if (name === 'ready') renderReady();
  if (name === 'history') renderHistory();
  if (name === 'settings') renderSettings();
}
window.YQ = {
  back() {
    const d = $('dlg'); if (d.open) { d.close(); return true; }
    if (screen === 'ready') return false;
    if (screen === 'check' || screen === 'measure') { abortSession(); }
    go('ready'); return true;
  },
  onNative(m) { onNative(m); },
  map() { return map; }
};
$('bBack').onclick = () => YQ.back();
$('bSettings').onclick = () => go('settings');
$('bHistory').onclick = () => go('history');

/* ---------------- sensor / engine ---------------- */
let dev = { usb: false, usbName: '', unprocessed: false, sampleRate: 48000, source: '' };
let pendingStart = null, simTimer = null;
function readInfo() { if (N) { try { dev = Object.assign(dev, JSON.parse(N.info())); } catch (e) {} } }
function engineStart(cb) {
  if (SIM) { simStart(); cb(true); return; }
  try { N.setBand(+S.hp, +S.lp); } catch (e) {}
  let r = {};
  try { r = JSON.parse(N.start()); } catch (e) { r = { ok: false, reason: 'start' }; }
  if (r.ok) { dev = Object.assign(dev, r); cb(true); return; }
  if (r.reason === 'permission') { pendingStart = cb; return; }
  cb(false, r.reason);
}
function engineStop() { if (SIM) simStop(); else { try { N.stop(); } catch (e) {} } }
function onNative(m) {
  if (!m || !m.t) return;
  if (m.t === 'audio') { frames(m.f, m.clip || 0); if (m.dev) dev.routed = m.dev; }
  else if (m.t === 'devices') { dev = Object.assign(dev, m); if (screen === 'ready') renderSensor(); }
  else if (m.t === 'perm') { const cb = pendingStart; pendingStart = null; if (cb) { if (m.mic) engineStart(cb); else cb(false, 'permission'); } }
  else if (m.t === 'error') { if (P && (P.mode === 'noise' || P.mode === 'taps')) failCheck('micFail'); }
}

/* simulated signal for browser preview: background noise, taps in the tap check, pulses while measuring */
let simActive = false, simN = 0, simNextPulse = 0;
function gauss() { return Math.sqrt(-2 * Math.log(Math.random() + 1e-12)) * Math.cos(2 * Math.PI * Math.random()); }
function simStart() {
  simStop(); simN = 0; simActive = Math.random() < 0.5; simNextPulse = 300;
  simTimer = setInterval(() => {
    const f = []; let clip = 0;
    for (let i = 0; i < 5; i++, simN++) {
      const rms = 0.0035 * (1 + 0.15 * gauss());
      let pk = rms * (2.6 + 0.5 * Math.abs(gauss()));
      if (P && P.mode === 'taps' && simN % 110 === 60) { pk = 0.85; clip += 3; }
      if (P && P.mode === 'measure' && simN >= simNextPulse) {
        pk = 0.03 + 0.04 * Math.random();
        simNextPulse = simN + (simActive ? 250 + Math.random() * 500 : 2500 + Math.random() * 4000);
      }
      f.push([-pk * (0.75 + 0.25 * Math.random()), pk, Math.max(rms, pk / 3)]);
    }
    frames(f, clip);
  }, 50);
}
function simStop() { if (simTimer) clearInterval(simTimer); simTimer = null; }

/* ---------------- signal processing ---------------- */
const RING = 600; // 6 s of 10 ms frames
const ringMn = new Float32Array(RING), ringMx = new Float32Array(RING);
let ringN = 0, pulseAt = [];
let P = null;     // current processing session
let floor = { peak: 0.01, rms: 0.003 };
function frames(list, clip) {
  if (!P) return;
  if (P.mode === 'measure') { P.batches++; if (clip > 0) P.clipB++; }
  for (const fr of list) {
    const mn = fr[0], mx = fr[1], rms = fr[2], pk = Math.max(-mn, mx);
    ringMn[ringN % RING] = mn; ringMx[ringN % RING] = mx; ringN++;
    if (!P) return;
    P.n++;
    if (P.mode === 'noise') {
      P.peaks.push(pk); P.rmss.push(rms);
      if (P.n >= P.need) { finishNoise(); return; }
    } else if (P.mode === 'taps') {
      if (pk > P.thr && P.armed && P.n - P.last >= 30) { P.taps++; P.last = P.n; P.armed = false; vib(40); }
      if (pk < P.thr * 0.5) P.armed = true;
      if (P.taps >= 3) { finishTaps(true); return; }
      if (P.n >= 2000) { finishTaps(false); return; }
    } else if (P.mode === 'measure') {
      if (pk > P.thr && P.armed && P.n - P.last >= 4) { P.pulses++; P.last = P.n; P.armed = false; pulseAt.push(ringN - 1); }
      if (pk < P.thr * 0.7) P.armed = true;
      if (P.n >= P.need) { finishMeasure(); return; }
    }
  }
  scheduleUI();
}
let uiQueued = false;
function scheduleUI() { if (!uiQueued) { uiQueued = true; requestAnimationFrame(() => { uiQueued = false; drawUI(); }); } }
function drawUI() {
  if (!P) return;
  if (P.mode === 'noise') $('noiseBar').style.width = Math.min(100, P.n / P.need * 100) + '%';
  if (P.mode === 'taps') renderTaps(P.taps);
  if (P.mode === 'measure') {
    const el = P.n / 100;
    $('tLeft').textContent = mmss(P.need / 100 - el);
    $('tBar').style.width = Math.min(100, P.n / P.need * 100) + '%';
    $('mPulses').textContent = P.pulses;
    $('mRate').textContent = el >= 5 ? Math.round(P.pulses * 60 / el) : '–';
    drawWave();
  }
}
function drawWave() {
  const c = $('cv'), dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  if (!W) return;
  if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const mid = H / 2, thr = P.thr, gain = 0.55 * mid / thr;
  g.strokeStyle = '#ECE7DA'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, mid); g.lineTo(W, mid); g.stroke();
  const n = Math.min(ringN, RING), start = ringN - n, step = W / RING;
  g.strokeStyle = '#0B6B38'; g.lineWidth = Math.max(1, step); g.beginPath();
  for (let i = 0; i < n; i++) {
    const k = (start + i) % RING, x = (RING - n + i) * step;
    const y1 = Math.max(2, mid - ringMx[k] * gain), y2 = Math.min(H - 2, mid - ringMn[k] * gain);
    g.moveTo(x, y1); g.lineTo(x, Math.max(y2, y1 + 1));
  }
  g.stroke();
  g.setLineDash([6, 5]); g.strokeStyle = '#B54208'; g.lineWidth = 2;
  for (const y of [mid - thr * gain, mid + thr * gain]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.setLineDash([]); g.fillStyle = '#8A6A2C';
  pulseAt = pulseAt.filter(a => a >= ringN - RING);
  for (const a of pulseAt) { const x = (RING - (ringN - a)) * step; g.beginPath(); g.arc(x, 9, 5, 0, 7); g.fill(); }
}

/* ---------------- ready screen ---------------- */
const cur = { palm: '' };
function nextPalm() {
  let mx = 0; for (const r of R) { const v = parseInt(String(r.palm).replace(/\D/g, ''), 10); if (v > mx) mx = v; }
  return 'P-' + String(mx + 1).padStart(4, '0');
}
let durSel = +S.dur || 60;
function renderReady() {
  if (!$('palm').value || $('palm').dataset.auto === '1') { $('palm').value = nextPalm(); $('palm').dataset.auto = '1'; }
  $('durSeg').innerHTML = [30, 60, 120].map(s => `<button type="button" data-d="${s}" aria-pressed="${durSel === s}">${esc(durLabel(s))}</button>`).join('');
  renderSensor();
}
function renderSensor() {
  readInfo();
  const row = $('sensorRow');
  let a, b = '';
  if (SIM) { a = t('sensorSim'); b = t('sensorSimSub'); row.classList.add('warn'); }
  else if (dev.usb) { a = t('sensorUsb'); b = dev.usbName || 'USB audio'; row.classList.remove('warn'); }
  else { a = t('sensorNone'); b = t('sensorNoneSub'); row.classList.add('warn'); }
  $('sensorTxt').innerHTML = esc(a) + (b ? `<small>${esc(b)}</small>` : '');
}
$('palm').addEventListener('input', () => { $('palm').dataset.auto = '0'; });
$('durSeg').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { durSel = +b.dataset.d; renderReady(); } });
$('bStart').onclick = () => {
  cur.palm = ($('palm').value.trim() || nextPalm()).toUpperCase();
  cur.dur = durSel;
  startCheck();
};

/* ---------------- sensor check ---------------- */
function setChk(id, state, msg) {
  const el = $(id); el.classList.toggle('ok', state === 'ok'); el.classList.toggle('bad', state === 'bad');
  const ic = el.querySelector('.ic'); const num = id === 'chkNoise' ? '1' : '2';
  ic.innerHTML = state === 'ok' ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
    : state === 'bad' ? '!' : state === 'busy' ? '<span class="spin"></span>' : num;
  if (msg !== undefined) $(id === 'chkNoise' ? 'noiseMsg' : 'tapMsg').textContent = msg;
}
function renderTaps(n) { document.querySelectorAll('.taps span').forEach((s, i) => s.classList.toggle('on', i < n)); if (P && P.mode === 'taps' && n > 0 && n < 3) $('tapMsg').textContent = t('tapCount', { n }); }
function startCheck() {
  go('check');
  $('simNote1').hidden = !SIM;
  $('noiseTitle').textContent = t('noiseTitle', { n: S.bgSec });
  $('bMeasure').disabled = true; $('noiseRetry').hidden = true; $('tapRetry').hidden = true;
  setChk('chkNoise', 'busy', t('noiseListening')); $('noiseBar').style.width = '0';
  setChk('chkTaps', 'idle', t('tapWait')); renderTaps(0);
  P = null;
  engineStart((ok, reason) => {
    if (!ok) { failCheck(reason === 'permission' ? 'micPerm' : 'micFail'); return; }
    ringN = 0; pulseAt = [];
    P = { mode: 'noise', n: 0, need: Math.max(1, S.bgSec) * 100, peaks: [], rmss: [] };
  });
}
function failCheck(key) {
  P = null; engineStop();
  setChk('chkNoise', 'bad', t(key)); $('noiseRetry').hidden = false;
}
function finishNoise() {
  const pk = P.peaks.slice().sort((a, b) => a - b), rm = P.rmss.slice().sort((a, b) => a - b);
  floor = { peak: Math.max(pk[Math.floor(pk.length * 0.95)] || 0, 1e-5), rms: Math.max(rm[Math.floor(rm.length / 2)] || 0, 1e-6) };
  S.lastNoise = +dB(floor.rms); saveS();
  if (20 * Math.log10(floor.rms) > S.maxBg) {
    P = null; engineStop();
    setChk('chkNoise', 'bad', t('noiseBad')); $('noiseRetry').hidden = false; return;
  }
  setChk('chkNoise', 'ok', t('noiseOk')); $('noiseBar').style.width = '100%';
  P = { mode: 'taps', n: 0, taps: 0, last: -1e9, armed: true, thr: Math.max(floor.peak * 6, 0.02) };
  setChk('chkTaps', 'busy', t('tapNow'));
}
function finishTaps(ok) {
  if (ok) {
    renderTaps(3); setChk('chkTaps', 'ok', t('tapOk')); vib(120);
    P = { mode: 'idle', n: 0 };
    $('bMeasure').disabled = false;
  } else {
    P = { mode: 'idle', n: 0 }; renderTaps(0);
    setChk('chkTaps', 'bad', t('tapBad')); $('tapRetry').hidden = false;
  }
}
$('noiseRetry').onclick = () => startCheck();
$('tapRetry').onclick = () => { $('tapRetry').hidden = true; renderTaps(0); P = { mode: 'taps', n: 0, taps: 0, last: -1e9, armed: true, thr: Math.max(floor.peak * 6, 0.02) }; setChk('chkTaps', 'busy', t('tapNow')); };
$('bCancelCheck').onclick = () => { abortSession(); go('ready'); };
function abortSession() { P = null; engineStop(); }

/* ---------------- measuring ---------------- */
$('bMeasure').onclick = () => {
  go('measure');
  $('simNote2').hidden = !SIM;
  $('tOf').textContent = t('leftOf', { d: durLabel(cur.dur) });
  $('tLeft').textContent = mmss(cur.dur); $('tBar').style.width = '0'; $('mPulses').textContent = '0'; $('mRate').textContent = '–';
  Object.assign(cur, { t: Date.now(), lat: null, lon: null, acc: null, loc: 'wait' });
  ringN = 0; pulseAt = [];
  P = { mode: 'measure', n: 0, need: cur.dur * 100, pulses: 0, armed: true, last: -1e9, thr: floor.peak * Math.pow(10, S.detDb / 20), batches: 0, clipB: 0 };
  requestAnimationFrame(drawWave);
  getLocation();
};
$('bStop').onclick = () => finishMeasure();
function getLocation() {
  if (!navigator.geolocation) { cur.loc = 'none'; return; }
  navigator.geolocation.getCurrentPosition(p => {
    cur.lat = +p.coords.latitude.toFixed(6); cur.lon = +p.coords.longitude.toFixed(6); cur.acc = Math.round(p.coords.accuracy); cur.loc = 'ok';
    if (screen === 'result') renderResultMeta();
  }, () => { cur.loc = 'none'; if (screen === 'result') renderResultMeta(); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
}
function finishMeasure() {
  if (!P || P.mode !== 'measure') return;
  const el = P.n / 100;
  cur.dur = Math.round(el); cur.pulses = P.pulses; cur.rate = el > 0 ? Math.round(P.pulses * 60 / el * 10) / 10 : 0;
  cur.clip = P.batches ? Math.round(P.clipB / P.batches * 100) : 0;
  cur.noiseDb = +dB(floor.rms); cur.thrDb = +dB(P.thr); cur.band = [+S.hp, +S.lp]; cur.sr = dev.sampleRate || 48000;
  cur.src = SIM ? 'simulated' : (dev.source || '') + (dev.routed ? ' · ' + dev.routed : '');
  cur.result = el < 10 ? 'invalid' : cur.clip > 25 ? 'invalid' : cur.rate >= S.susRate ? 'sus' : 'clear';
  cur.why = el < 10 ? 'short' : cur.clip > 25 ? 'clip' : '';
  P = null; engineStop();
  vib(200);
  go('result'); renderResult();
}

/* ---------------- result ---------------- */
const ICON = {
  sus: '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4.5M12 17.2v.3"/></svg>',
  clear: '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.3"/></svg>',
  invalid: '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 8l8 8M16 8l-8 8"/></svg>',
  re: '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/></svg>'
};
function heroHTML(k, why) {
  const h = k === 'sus' ? [t('susT'), t('susP')] : k === 'clear' ? [t('clearT'), t('clearP')] : k === 're' ? [t('reT'), t('reP')] : [t('invT'), t(why === 'clip' ? 'invClip' : 'invShort')];
  return `${ICON[k]}<h1>${esc(h[0])}</h1><p>${esc(h[1])}</p>`;
}
function trioHTML(r) {
  return `<div><span>${esc(t('pulses'))}</span><b>${r.pulses}</b></div><div><span>${esc(t('perMin'))}</span><b>${Math.round(r.rate)}</b></div><div><span>${esc(t('listened'))}</span><b class="num">${mmss(r.dur)}</b></div>`;
}
function renderResult() {
  const k = cur.result;
  $('resCard').className = 'res ' + k; $('resCard').innerHTML = heroHTML(k, cur.why);
  $('resNote').hidden = k !== 'clear'; $('resNote').textContent = t('clearNote');
  $('resTrio').innerHTML = trioHTML(cur);
  renderResultMeta();
  $('resTech').innerHTML = [[t('tNoise'), cur.noiseDb + ' dBFS'], [t('tThr'), cur.thrDb + ' dBFS (+' + S.detDb + ' dB)'], [t('tBand'), cur.band[0] + '–' + cur.band[1] + ' Hz'], [t('tRate'), cur.sr + ' Hz'], [t('tSrc'), cur.src], [t('tProc'), SIM ? '–' : t('procOff')], [t('tClip'), cur.clip + '%']]
    .map(([a, b]) => `<dt>${esc(a)}</dt><dd class="ltr">${esc(b)}</dd>`).join('');
  const main = $('bResMain'), note = $('resSendNote');
  note.hidden = k !== 'sus'; note.textContent = t('sendNote', { who: S.recipient || t('authority') });
  main.textContent = k === 'sus' ? t('saveReport') : k === 'clear' ? t('saveNext') : t('measureAgain');
  $('bResAgain').textContent = k === 'invalid' ? t('discard') : t('measureAgain');
}
function renderResultMeta() {
  const loc = cur.loc === 'ok' ? t('locSaved') + ` · ±${cur.acc} m` : cur.loc === 'wait' ? t('locWait') : t('locNone');
  $('resMeta').innerHTML = `<div><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56605A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg><span><b class="num">${esc(cur.palm)}</b> · ${esc(loc)}</span></div>
  <div><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#56605A" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>${esc(fmtT(cur.t))}</span></div>`;
}
function saveCur(reported) {
  const rec = { id: 'm' + cur.t, palm: cur.palm, t: cur.t, dur: cur.dur, pulses: cur.pulses, rate: cur.rate, result: cur.result, lat: cur.lat, lon: cur.lon, acc: cur.acc,
    reported: !!reported, noiseDb: cur.noiseDb, thrDb: cur.thrDb, band: cur.band, sr: cur.sr, src: cur.src, clip: cur.clip };
  R.push(rec); saveR(); return rec;
}
$('bResMain').onclick = () => {
  if (cur.result === 'sus') { const rec = saveCur(true); share(oneReport(rec), t('rOne')); go('history'); setTimeout(() => focusPalm(rec.palm), 400); }
  else if (cur.result === 'clear') { saveCur(false); $('palm').dataset.auto = '1'; go('ready'); }
  else startCheck();
};
$('bResAgain').onclick = () => { if (cur.result === 'invalid') go('ready'); else startCheck(); };

/* ---------------- reports ---------------- */
const gmaps = (lat, lon) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
function oneReport(r) {
  const L = [t('rOne'), `${t('rPalm')}: ${r.palm}`, `${t('rTime')}: ${fmtT(r.t)}`,
    `${t('rRes')}: ${r.result === 'sus' ? t('susT') + ' – ' + t('susP') : r.result === 'clear' ? t('clearT') + ' ' + t('clearP') : t('invT')}`,
    `${t('rPulses')}: ${r.pulses} (${Math.round(r.rate)}/min, ${mmss(r.dur)})`];
  if (r.lat != null) { L.push(`${t('rLoc')}: ${r.lat}, ${r.lon}`); L.push(`${t('rMap')}: ${gmaps(r.lat, r.lon)}`); }
  L.push('', t('rFoot')); return L.join('\n');
}
function share(text, subject) {
  if (N) { try { N.share(text, subject); return; } catch (e) {} }
  if (navigator.share) { navigator.share({ title: subject, text }).catch(() => showText(subject, text)); return; }
  showText(subject, text);
}
function showText(title, text) {
  openDlg(`<h2 style="margin:0;font-size:20px">${esc(title)}</h2><pre id="dlgPre">${esc(text)}</pre><p class="help" id="dlgMsg"></p>
  <div class="dacts"><button class="primary" type="button" id="dCopy">${esc(t('copy'))}</button><button class="link grey" type="button" id="dClose">${esc(t('close'))}</button></div>`);
  $('dCopy').onclick = async () => { try { await navigator.clipboard.writeText(text); $('dlgMsg').textContent = t('copied'); } catch (e) { const r = document.createRange(); r.selectNodeContents($('dlgPre')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } };
  $('dClose').onclick = () => $('dlg').close();
}
function openDlg(html) { $('dlgBody').innerHTML = html; const d = $('dlg'); if (!d.open) d.showModal(); }

/* ---------------- palms, statuses and zones ---------------- */
let zones = [], palms = [];
function computePalms() {
  const latest = new Map(), count = new Map();
  for (const r of R) { count.set(r.palm, (count.get(r.palm) || 0) + 1); const p = latest.get(r.palm); if (!p || r.t > p.t) latest.set(r.palm, r); }
  palms = [...latest.values()].map(r => ({ palm: r.palm, rec: r, n: count.get(r.palm), st: r.result, zone: null, after: false, hasLoc: r.lat != null }));
  const sus = palms.filter(p => p.st === 'sus' && p.hasLoc);
  zones = [];
  let insp = null, watch = null;
  if (sus.length && window.turf) {
    const pts = sus.map(p => turf.point([p.rec.lon, p.rec.lat]));
    const unite = a => a.length > 1 ? turf.union(turf.featureCollection(a)) : a[0];
    insp = unite(pts.map(p => turf.buffer(p, S.r1, { units: 'meters', steps: 64 })));
    watch = unite(pts.map(p => turf.buffer(p, S.r2, { units: 'meters', steps: 64 })));
    zones = turf.flatten(insp).features.map(f => ({ f, area: turf.area(f) / 1e4, bbox: turf.bbox(f), sus: [], re: [] }));
    zones.sort((a, b) => b.bbox[3] - a.bbox[3]);
    zones.forEach((z, i) => { z.n = i + 1; });
    for (const p of palms) {
      if (!p.hasLoc) continue;
      const z = zones.find(z => turf.booleanPointInPolygon([p.rec.lon, p.rec.lat], z.f));
      p.zone = z ? z.n : null;
      if (p.st === 'clear') {
        const near = sus.filter(s => turf.distance([p.rec.lon, p.rec.lat], [s.rec.lon, s.rec.lat], { units: 'meters' }) <= S.r1);
        if (near.some(s => s.rec.t > p.rec.t)) p.st = 're'; else if (near.length) p.after = true;
      }
      if (z && p.st === 'sus') z.sus.push(p.palm);
      if (z && p.st === 're') z.re.push(p.palm);
    }
  }
  let ring = null;
  if (watch && insp) { try { ring = turf.difference(turf.featureCollection([watch, insp])); } catch (e) { ring = watch; } }
  return ring;
}

/* ---------------- history screen + map ---------------- */
let filt = 'all';
const ST = { sus: 'stSus', re: 'stRe', clear: 'stClear', invalid: 'stInv' };
function renderHistory() {
  const ring = computePalms();
  const nS = palms.filter(p => p.st === 'sus').length, nR = palms.filter(p => p.st === 're').length, area = zones.reduce((a, z) => a + z.area, 0);
  $('hsum').innerHTML = [[t('measured'), palms.length, ''], [t('suspected'), nS, 'color:var(--sus)'], [t('recheck'), nR, 'color:var(--reInk)'], [t('zoneArea'), area.toFixed(1), '', t('ha')]]
    .map(([k, v, c, u]) => `<div><span>${esc(k)}</span><b style="${c}">${esc(v)}</b>${u ? `<small> ${esc(u)}</small>` : ''}</div>`).join('');
  const counts = { all: palms.length, sus: nS, re: nR, clear: palms.filter(p => p.st === 'clear').length, invalid: palms.filter(p => p.st === 'invalid').length };
  $('chips').innerHTML = [['all', 'all'], ['sus', 'fSus'], ['re', 'fRe'], ['clear', 'fClear'], ['invalid', 'fInv']].filter(([k]) => k !== 'invalid' || counts.invalid)
    .map(([k, l]) => `<button class="chip" type="button" data-f="${k}" aria-pressed="${filt === k}">${k !== 'all' ? `<span class="dot ${k}"></span>` : ''}${esc(t(l))} <span style="opacity:.65">${counts[k]}</span></button>`).join('');
  const order = { sus: 0, re: 1, clear: 2, invalid: 3 };
  const rows = palms.filter(p => filt === 'all' || p.st === filt).sort((a, b) => order[a.st] - order[b.st] || b.rec.t - a.rec.t);
  $('hlist').innerHTML = palms.length ? (rows.length ? rows.map(p => `<li><button class="row" type="button" data-p="${esc(p.palm)}"><span class="dot ${p.st}"></span><span><span class="id num">${esc(p.palm)}</span>${p.rec.demo ? ` <small style="color:var(--muted)">· ${esc(t('demo'))}</small>` : ''}<br><span class="wh">${esc(fmtT(p.rec.t))}${p.n > 1 ? ' · ' + esc(t('nMeas', { n: p.n })) : ''}</span></span><span class="st ${p.st}">${esc(t(ST[p.st]))}${p.st === 'sus' ? `<small>${esc(t(p.rec.reported ? 'reported' : 'notReported'))}</small>` : p.zone ? `<small>${esc(t('zone', { n: p.zone }))}</small>` : ''}</span></button></li>`).join('') : '<li class="empty">–</li>')
    : `<li class="empty"><b style="color:var(--ink);font-size:18px">${esc(t('emptyH'))}</b><span>${esc(t('emptyP'))}</span><button class="sbtn" type="button" id="bDemo">${esc(t('loadDemo'))}</button></li>`;
  const bd = $('bDemo'); if (bd) bd.onclick = () => { loadDemo(); renderHistory(); fitAll(); };
  $('legend').innerHTML = `<span><i class="dot sus"></i>${nS}</span><span><i class="dot re"></i>${nR}</span><span><i class="dot clear"></i>${counts.clear}</span>`;
  $('bReport').innerHTML = zones.length ? `${esc(t('report'))} <small>${esc(t('reportN', { n: zones.length }))}</small>` : esc(t('noZones'));
  $('bReport').disabled = !zones.length;
  mapUpdate(ring);
}
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { filt = b.dataset.f; renderHistory(); } });
$('hlist').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) focusPalm(b.dataset.p); });
$('bReport').onclick = () => { if (!zones.length) return; for (const z of zones) for (const id of z.sus) { const p = palms.find(x => x.palm === id); if (p) p.rec.reported = true; } saveR(); share(zoneReport(), t('repH')); renderHistory(); };
function zoneReport() {
  const L = [t('rTitle'), `${t('rGen')}: ${fmtT(Date.now())}`, t('rRad', { a: S.r1, b: S.r2 }), ''];
  for (const z of zones) {
    L.push(`${t('zone', { n: z.n })} · ${z.area.toFixed(2)} ${t('ha')}`);
    L.push(`  ${t('rSus')}: ` + z.sus.map(id => { const r = palms.find(p => p.palm === id).rec; return `${id} (${r.lat}, ${r.lon}) ${fmtT(r.t)} ${gmaps(r.lat, r.lon)}`; }).join('; '));
    L.push(`  ${t('rRe')}: ` + (z.re.length ? z.re.join(', ') : t('rNone'))); L.push('');
  }
  L.push(t('rFoot')); return L.join('\n');
}

let map = null, mapBuilt = false, zMarkers = [], pendingRing = null, offShown = false, selPalm = null, fitKey = '';
const esri = p => `https://server.arcgisonline.com/ArcGIS/rest/services/${p}/MapServer/tile/{z}/{y}/{x}`;
const EMPTY = { type: 'FeatureCollection', features: [] };
const isSus = ['==', ['get', 'st'], 'sus'];
function mapInit() {
  if (map || !window.maplibregl) return;
  map = new maplibregl.Map({ container: 'map', center: [49.9765, 26.5698], zoom: 14, maxZoom: 20.5, attributionControl: false,
    style: { version: 8, sources: {
      sat: { type: 'raster', tiles: [esri('World_Imagery')], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
      street: { type: 'raster', tiles: [esri('World_Street_Map')], tileSize: 256, maxzoom: 19, attribution: 'Map © Esri' } },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#D9D3C2' } },
        { id: 'sat', type: 'raster', source: 'sat', layout: { visibility: S.sat ? 'visible' : 'none' } },
        { id: 'street', type: 'raster', source: 'street', layout: { visibility: S.sat ? 'none' : 'visible' } }] } });
  map.addControl(new maplibregl.AttributionControl({ compact: true }));
  map.addControl(new maplibregl.NavigationControl({ showZoom: false, visualizePitch: false }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 90 }), 'bottom-left');
  map.on('error', e => { if (!offShown && e.sourceId && (e.sourceId === 'sat' || e.sourceId === 'street')) { offShown = true; $('offl').hidden = false; setTimeout(() => { $('offl').hidden = true; }, 8000); } });
  const build = () => {
    if (mapBuilt || !map.style || !map.style._loaded) return; mapBuilt = true;
    map.addSource('palms', { type: 'geojson', data: EMPTY }); map.addSource('zones', { type: 'geojson', data: EMPTY }); map.addSource('watch', { type: 'geojson', data: EMPTY });
    map.addLayer({ id: 'w-fill', type: 'fill', source: 'watch', paint: { 'fill-color': '#F2C14E', 'fill-opacity': 0.1 } });
    map.addLayer({ id: 'w-case', type: 'line', source: 'watch', paint: { 'line-color': '#15201A', 'line-width': 4, 'line-opacity': 0.35 } });
    map.addLayer({ id: 'w-line', type: 'line', source: 'watch', paint: { 'line-color': '#F2C14E', 'line-width': 2.2, 'line-dasharray': [2, 1.6] } });
    map.addLayer({ id: 'z-fill', type: 'fill', source: 'zones', paint: { 'fill-color': '#E8590C', 'fill-opacity': 0.2 } });
    map.addLayer({ id: 'z-case', type: 'line', source: 'zones', paint: { 'line-color': '#FFFFFF', 'line-width': 5, 'line-opacity': 0.9 } });
    map.addLayer({ id: 'z-line', type: 'line', source: 'zones', paint: { 'line-color': '#D9480F', 'line-width': 2.6 } });
    map.addLayer({ id: 'pulse', type: 'circle', source: 'palms', filter: isSus, paint: { 'circle-color': '#FF6B1A', 'circle-radius': 10, 'circle-opacity': 0 } });
    map.addLayer({ id: 'sel', type: 'circle', source: 'palms', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 9, 17, 15, 20, 22], 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3.5 } });
    map.addLayer({ id: 'palms', type: 'circle', source: 'palms', paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, ['case', isSus, 4.5, 2.8], 17, ['case', isSus, 8.5, 5.5], 20, ['case', isSus, 14, 10]],
      'circle-color': ['match', ['get', 'st'], 'sus', '#B54208', 're', '#F2C14E', 'invalid', '#ECEDEA', '#E6EDF4'],
      'circle-stroke-color': ['match', ['get', 'st'], 'sus', '#FFFFFF', 're', '#5C4310', 'invalid', '#5E6660', '#23405E'],
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13, 1.2, 17, 2.2, 20, 3] } });
    map.on('click', 'palms', e => { const f = e.features && e.features[0]; if (f) openPalm(f.properties.id); });
    map.on('mouseenter', 'palms', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'palms', () => { map.getCanvas().style.cursor = ''; });
    if (!reduced) requestAnimationFrame(pulseAnim);
    mapUpdate(pendingRing);
  };
  map.on('style.load', build); map.on('styledata', build);
}
let t0 = performance.now(), fr = 0;
function pulseAnim(now) {
  if (screen === 'history' && !document.hidden && (fr++ & 1) === 0 && map && map.getLayer('pulse')) {
    const p = ((now - t0) % 1800) / 1800, z = map.getZoom(), base = z < 15 ? 6 : z < 18 ? 10 : 16;
    map.setPaintProperty('pulse', 'circle-radius', base + p * base * 2.2); map.setPaintProperty('pulse', 'circle-opacity', 0.6 * (1 - p));
  }
  requestAnimationFrame(pulseAnim);
}
function mapUpdate(ring) {
  mapInit(); pendingRing = ring;
  if (!map) return;
  setTimeout(() => map.resize(), 0);
  if (!mapBuilt) return;
  map.getSource('palms').setData({ type: 'FeatureCollection', features: palms.filter(p => p.hasLoc).map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.rec.lon, p.rec.lat] }, properties: { id: p.palm, st: p.st } })) });
  map.getSource('zones').setData({ type: 'FeatureCollection', features: zones.map(z => z.f) });
  map.getSource('watch').setData(ring ? { type: 'FeatureCollection', features: [ring] } : EMPTY);
  zMarkers.forEach(m => m.remove());
  zMarkers = zones.map(z => { const el = document.createElement('button'); el.type = 'button'; el.className = 'zl'; el.textContent = t('zone', { n: z.n }) + ' · ' + z.area.toFixed(1) + ' ' + t('ha');
    el.onclick = () => map.fitBounds([[z.bbox[0], z.bbox[1]], [z.bbox[2], z.bbox[3]]], { padding: 40, duration: reduced ? 0 : 800, maxZoom: 19 });
    return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -4] }).setLngLat([(z.bbox[0] + z.bbox[2]) / 2, z.bbox[3]]).addTo(map); });
  map.setFilter('sel', ['==', ['get', 'id'], selPalm || '']);
  const key = palms.filter(p => p.hasLoc).map(p => p.palm).join(',');
  if (key !== fitKey) { fitKey = key; fitAll(fitKey ? undefined : 0); }
}
function fitAll(duration) {
  if (!map || !window.turf) return;
  const pts = palms.filter(p => p.hasLoc).map(p => turf.point([p.rec.lon, p.rec.lat]));
  if (!pts.length) return;
  const b = turf.bbox(turf.featureCollection(pts));
  map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: 60, bottom: 40, left: 40, right: 70 }, duration: duration ?? (reduced ? 0 : 900), maxZoom: 18 });
}
$('bFit').onclick = () => fitAll();
$('bLayer').onclick = () => { S.sat = !S.sat; saveS(); if (map && mapBuilt) { map.setLayoutProperty('sat', 'visibility', S.sat ? 'visible' : 'none'); map.setLayoutProperty('street', 'visibility', S.sat ? 'none' : 'visible'); } $('bLayer').setAttribute('aria-pressed', !S.sat); };
function focusPalm(id) {
  const p = palms.find(x => x.palm === id) || (computePalms(), palms.find(x => x.palm === id));
  if (p && p.hasLoc && map) { selPalm = id; if (mapBuilt) map.setFilter('sel', ['==', ['get', 'id'], id]); map.easeTo({ center: [p.rec.lon, p.rec.lat], zoom: Math.max(map.getZoom(), 18), duration: reduced ? 0 : 800 }); }
  openPalm(id);
}
function openPalm(id) {
  const p = palms.find(x => x.palm === id); if (!p) return;
  const r = p.rec, k = p.st;
  const hist = R.filter(x => x.palm === id).sort((a, b) => b.t - a.t);
  const extra = p.zone ? t('inZone', { n: p.zone }) + (p.after ? ' · ' + t('after') : '') : '';
  openDlg(`<div class="res ${k}">${heroHTML(k, r.clip > 25 ? 'clip' : 'short')}</div>
  <div class="card trio">${trioHTML(r)}</div>
  <div class="meta"><div><b class="num">${esc(r.palm)}</b>&nbsp;· ${esc(fmtT(r.t))}${r.demo ? ' · ' + esc(t('demo')) : ''}</div>
  ${r.lat != null ? `<div class="num">${r.lat.toFixed(5)}, ${r.lon.toFixed(5)}</div>` : `<div>${esc(t('locNone'))}</div>`}
  ${extra ? `<div>${esc(extra)}</div>` : ''}${k === 'sus' ? `<div>${esc(t(r.reported ? 'reported' : 'notReported'))}</div>` : ''}
  ${hist.length > 1 ? `<div style="flex-direction:column;align-items:flex-start;gap:2px">${hist.map(h => `<span><span class="dot ${h.result}"></span> ${esc(fmtT(h.t))} · ${esc(t(ST[h.result]))} · ${h.pulses}</span>`).join('')}</div>` : ''}</div>
  <div class="dacts">
    ${r.lat != null ? `<button class="primary" type="button" id="dNav">${esc(t('nav'))}</button>` : ''}
    <button class="sbtn" type="button" id="dShare">${esc(t('shareRes'))}</button>
    <button class="sbtn danger" type="button" id="dDel">${esc(t('del'))}</button>
    <button class="link grey" type="button" id="dClose">${esc(t('close'))}</button>
  </div>`);
  if ($('dNav')) $('dNav').onclick = () => { const u = `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}`; if (N) N.openUrl(u); else window.open(u, '_blank'); };
  $('dShare').onclick = () => share(oneReport(r), t('rOne'));
  $('dClose').onclick = () => $('dlg').close();
  $('dDel').onclick = () => confirmDlg(t('delQ'), () => { R = R.filter(x => x.id !== r.id); saveR(); $('dlg').close(); renderHistory(); });
}
function confirmDlg(q, yes) {
  openDlg(`<p style="margin:4px 0 0;font-size:18px;font-weight:600">${esc(q)}</p><div class="dacts"><button class="primary" style="background:var(--sus)" type="button" id="cYes">${esc(t('yesDel'))}</button><button class="link grey" type="button" id="cNo">${esc(t('no'))}</button></div>`);
  $('cYes').onclick = yes; $('cNo').onclick = () => $('dlg').close();
}

/* ---------------- demo data: palms placed in real groves of Al-Qatif oasis ---------------- */
function loadDemo() {
  const plotB = [[49.977698,26.569654],[49.976461,26.570127],[49.976635,26.570166],[49.977245,26.5704],[49.977419,26.569816],[49.976635,26.569504],[49.977201,26.569504],[49.977593,26.571063],[49.977768,26.570751],[49.97779,26.57001],[49.977768,26.569738],[49.97694,26.569192],[49.977245,26.569036],[49.977681,26.570517]];
  const plotA = [[49.975415,26.570283],[49.975676,26.570205],[49.975763,26.57001],[49.975371,26.56966],[49.975066,26.569582],[49.975328,26.569426],[49.975676,26.569543],[49.975023,26.571063],[49.975328,26.571024],[49.975633,26.570868],[49.97511,26.570829],[49.974631,26.56927],[49.974805,26.569114],[49.975676,26.571219],[49.975458,26.570751],[49.974543,26.570634],[49.974848,26.571219],[49.974456,26.569114],[49.97548,26.569648]];
  const day7 = [[49.976068,26.569582],[49.976199,26.569465],[49.975894,26.570829],[49.976809,26.569036],[49.975418,26.569451]];
  R = R.filter(r => !r.demo);
  let n = 105;
  const add = (p, d, i) => { const pul = (i * 7) % 5 === 0 ? 1 : ((i * 3) % 7 === 0 ? 2 : 0); const palm = 'P-0' + (n++);
    R.push({ id: 'demo-' + palm, palm, t: d.getTime(), dur: 60, pulses: pul, rate: pul, result: 'clear', lat: p[1], lon: p[0], acc: 5, reported: false, demo: true, noiseDb: -54, thrDb: -46, band: [150, 4000], sr: 48000, src: 'demo', clip: 0 }); };
  plotB.forEach((p, i) => add(p, new Date(2026, 11, 4, 9, 10 + i * 8), i));
  plotA.forEach((p, i) => add(p, new Date(2026, 11, 6, 14, 34 + i * 7), i + 20));
  day7.forEach((p, i) => add(p, new Date(2026, 11, 7, 9, 56 + i * 7), i + 40));
  for (const [id, pul, rep] of [['P-0105', 11, true], ['P-0137', 14, true], ['P-0142', 14, false]]) { const r = R.find(x => x.palm === id && x.demo); Object.assign(r, { result: 'sus', pulses: pul, rate: pul, reported: rep }); }
  saveR(); $('palm').dataset.auto = '1';
}

/* ---------------- settings ---------------- */
function renderSettings() {
  readInfo();
  const num = (k, min, max, step, unit, sub) => `<div class="sr"><label for="set-${k}">${esc(t(k))}${sub ? `<small>${esc(sub)}</small>` : ''}</label><span style="display:flex;align-items:center;gap:6px"><input type="number" id="set-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}" inputmode="numeric"><small class="help">${esc(unit)}</small></span></div>`;
  const ro = (k, v, sub) => `<div class="sr"><span class="k">${esc(k)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="v ltr">${esc(v)}</span></div>`;
  let ver = ''; try { ver = N ? N.version() : 'web preview'; } catch (e) {}
  const nDemo = R.filter(r => r.demo).length;
  $('settingsBody').innerHTML = `<h1 class="t">${esc(t('setTitle'))}</h1>
  <section class="sgrp"><h2>${esc(t('gMeas'))}</h2><div class="srows">
    <div class="sr"><label for="set-dur">${esc(t('defDur'))}</label><select id="set-dur" data-k="dur">${[30, 60, 120].map(s => `<option value="${s}" ${+S.dur === s ? 'selected' : ''}>${esc(durLabel(s))}</option>`).join('')}</select></div>
    ${num('detDb', 3, 30, 1, 'dB', t('detDbSub'))}${num('susRate', 1, 60, 1, '/min', t('susRateSub'))}${num('hp', 20, 2000, 10, t('hz'))}${num('lp', 500, 20000, 100, t('hz'))}${num('bgSec', 2, 30, 1, t('bgSecSub'))}${num('maxBg', -80, 0, 1, 'dBFS', t('maxBgSub'))}
  </div></section>
  <section class="sgrp"><h2>${esc(t('gSensor'))}</h2><div class="srows">
    ${ro(t('input'), SIM ? t('sensorSim') : dev.usb ? (dev.usbName || 'USB') : t('sensorNone'))}
    ${ro(t('tProc'), SIM ? '–' : t('procOff'), SIM ? '' : (dev.unprocessed ? 'UNPROCESSED · ' : 'VOICE_RECOGNITION · ') + t('procSub'))}
    ${ro(t('lastNoise'), S.lastNoise != null ? S.lastNoise + ' dBFS' : '–')}${ro(t('sr'), (dev.sampleRate || 48000) + ' Hz')}
  </div></section>
  <section class="sgrp"><h2>${esc(t('gZones'))}</h2><div class="srows">${num('r1', 20, 1000, 10, t('m'))}${num('r2', 100, 3000, 50, t('m'))}</div><p class="help" style="margin:2px 4px 0">${esc(t('zoneSrc'))}</p></section>
  <section class="sgrp"><h2>${esc(t('gReport'))}</h2><div class="srows"><div class="sr"><label for="set-recipient">${esc(t('recipient'))}</label><input type="text" id="set-recipient" data-k="recipient" value="${esc(S.recipient)}" placeholder="${esc(t('recipientPh'))}"></div></div></section>
  <section class="sgrp"><h2>${esc(t('gLang'))}</h2><div class="seg2"><button type="button" data-lang="en" aria-pressed="${S.lang === 'en'}" class="en">English</button><button type="button" data-lang="ar" aria-pressed="${S.lang === 'ar'}" class="ar">العربية</button></div></section>
  <section class="sgrp"><h2>${esc(t('gData'))}</h2><div class="srows">
    <div class="sr"><button class="link" style="width:auto;text-align:start" type="button" id="sDemo">${esc(nDemo ? t('demoRemove') : t('demoLoad'))}</button></div>
    <div class="sr"><button class="link danger" style="width:auto;text-align:start" type="button" id="sDelAll" ${R.length ? '' : 'disabled'}>${esc(t('delAll'))}</button></div>
  </div></section>
  <section class="sgrp"><h2>${esc(t('gAbout'))}</h2><p class="help" style="margin:0 4px">${esc(t('about'))}<br>${esc(t('version'))} <span class="ltr">${esc(ver)}</span></p></section>`;
  $('settingsBody').querySelectorAll('[data-k]').forEach(el => el.addEventListener('change', () => {
    const k = el.dataset.k; let v = el.type === 'number' || k === 'dur' ? +el.value : el.value;
    if (el.type === 'number') { const mn = +el.min, mx = +el.max; if (!isFinite(v)) v = DEF[k]; v = Math.min(mx, Math.max(mn, v)); el.value = v; }
    S[k] = v; if (k === 'r2' && S.r2 <= S.r1) { S.r2 = S.r1 + 50; } if (k === 'r1' && S.r2 <= S.r1) { S.r2 = S.r1 + 50; }
    if (k === 'dur') durSel = v;
    saveS(); try { N && N.setBand(+S.hp, +S.lp); } catch (e) {}
  }));
  $('settingsBody').querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { S.lang = b.dataset.lang; saveS(); applyI18n(); renderSettings(); });
  $('sDemo').onclick = () => { if (nDemo) { R = R.filter(r => !r.demo); saveR(); } else loadDemo(); renderSettings(); };
  $('sDelAll').onclick = () => confirmDlg(t('delAllQ', { n: R.length }), () => { R = []; saveR(); $('dlg').close(); renderSettings(); });
}

/* keep the map and the waveform sized after a rotation */
addEventListener('resize', () => { if (map) map.resize(); if (P && P.mode === 'measure') drawWave(); });

/* ---------------- start ---------------- */
applyI18n();
readInfo();
go('ready');
})();
