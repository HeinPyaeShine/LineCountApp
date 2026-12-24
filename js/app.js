import {
  buildDuplicateKey,
  calculateInclusiveLines,
  formatRecordLine,
  parseBatchInput,
  parseSrtContent,
  parseSrtFile,
  readSrtText,
  validateRecordFields
} from './parser.js';

const $ = (id) => document.getElementById(id);
const STORAGE_PREFIX = 'slc_board_';
const RECENT_KEY = 'slc_recent_boards';
const LAST_USER_KEY = 'slc_last_board';
const THEME_KEY = 'slc_theme';
const LANG_KEY = 'slc_lang';

const I18N = {
  en: {
    subtitle: 'Client-side SRT range tracker & splitter',
    offlineStatus: 'Local • No VPN',
    boardLabel: 'Board',
    switchUser: 'Switch User',
    shareLink: 'Share Link',
    totalLinesLabel: 'Total Subtitle Lines',
    savedRecordsLabel: 'Saved Records',
    addTitle: 'Import Subtitles',
    storageHint: 'Saved locally in this browser',
    uploadFolder: 'Upload Folder',
    uploadSrt: 'Upload .SRT',
    dropNote: 'Reads any .srt filename — falls back to full-file cue numbers when no line range is in the name.',
    manualLabel: 'Manual Entry (comma or newline separated)',
    manualPlaceholder: 'e.g. Tank Chair Ep7 1-52, train 20-85',
    addBtn: 'Add',
    recordsTitle: 'Records',
    searchPlaceholder: 'Filter series...',
    copyList: 'Copy List',
    exportTxt: 'Export TXT',
    removeAll: 'Remove All',
    emptyTitle: 'No subtitle records yet',
    emptyDesc: 'Upload a folder of .srt files, pick individual files, or add a line range above.',
    thSeries: 'Series',
    thEpisode: 'Ep',
    thStart: 'Start',
    thEnd: 'End',
    thLines: 'Lines',
    thActions: 'Actions',
    editBtn: 'Edit',
    deleteBtn: 'Delete',
    userModalTitle: 'Switch Board',
    userModalDesc: 'Each name opens an isolated local workspace in this browser so records never mix.',
    userNameLabel: 'Board Name',
    userNamePlaceholder: 'e.g. HPS, Astral, Ryker',
    recentBoards: 'Recent Boards',
    clearBtn: 'Clear',
    cancelBtn: 'Cancel',
    openBoardBtn: 'Open Board',
    editModalTitle: 'Edit Record',
    calcTotalLabel: 'Calculated lines',
    saveBtn: 'Save Changes',
    confirmTitle: 'Remove All Records?',
    confirmBody: 'This deletes all saved entries on this board',
    confirmBtn: 'Remove All',
    settingsTitle: 'Settings',
    settingsDesc: 'Appearance, language, tools & guide',
    appearanceLabel: 'Appearance',
    darkTitle: 'Dark',
    darkSub: 'Low-glare surface',
    lightTitle: 'Light',
    lightSub: 'Clean daylight view',
    languageLabel: 'Language / ဘာသာစကား',
    splitterTitle: 'SRT File Line Splitter',
    splitterDesc: 'Divide total lines equally across 1–20 translators',
    openToolBtn: 'Open',
    splitTotalLabel: 'Total Lines',
    fromSrtBtn: 'From .SRT',
    splitCountLabel: 'Translators (1–20)',
    calcBtn: 'Calculate',
    clearListBtn: 'Clear List',
    copyBtn: 'Copy',
    guideTitle: 'User Guide',
    guideDesc: 'Upload rules, parsing logic & contact',
    viewBtn: 'View',
    clearRecentDesc: 'Remove saved quick-switch board chips',
    doneBtn: 'Done',
    readingFiles: 'Reading files...',
    noSrtInFolder: 'No .srt files found in that folder.',
    addedRecords: (n) => (n === 1 ? '1 record added' : `${n} records added`),
    addedSrt: (n, dup) => {
      const base = n === 1 ? '1 SRT file added' : `${n} SRT files added`;
      return dup > 0 ? `${base} (${dup} skipped)` : base;
    },
    updated: 'Record updated',
    deleted: 'Record deleted',
    clearedAll: 'All records removed',
    copiedList: 'Copied list to clipboard',
    copiedLink: (name) => `Copied board link for ${name}`,
    exportedTxt: 'TXT exported',
    openedBoard: (name) => `Switched to ${name}`,
    recentCleared: 'Recent boards cleared',
    enterBoardErr: 'Enter a board name.',
    splitInvalidTotal: 'Enter a valid total line count (1 or more).',
    splitInvalidCount: 'Enter between 1 and 20 translators.',
    splitTooMany: 'Translators cannot exceed total lines.',
    splitSummary: (total, count, avg) => `${total.toLocaleString()} lines ÷ ${count} (${avg}/each)`,
    splitLoaded: (n) => `Loaded ${n.toLocaleString()} lines from file`,
    splitCopied: 'Split list copied',
    splitCleared: 'Splitter cleared',
    srcFileTip: 'Range counted from inside the .srt file',
    srcNameTip: 'Range parsed from filename'
  },
  my: {
    subtitle: 'အော့ဖ်လိုင်း စာတန်းထိုး လိုင်းတွက်နှင့် ခွဲဝေစနစ်',
    offlineStatus: 'VPN မလိုအပ်ပါ',
    boardLabel: 'ဘုတ်',
    switchUser: 'အသုံးပြုသူပြောင်းရန်',
    shareLink: 'လင့်ခ်ကူးယူရန်',
    totalLinesLabel: 'စုစုပေါင်း စာတန်းလိုင်း',
    savedRecordsLabel: 'သိမ်းဆည်းထားသော မှတ်တမ်း',
    addTitle: 'စာတန်းထိုးဖိုင် ထည့်သွင်းရန်',
    storageHint: 'ဤ Browser ထဲတွင် သိမ်းဆည်းထားသည်',
    uploadFolder: 'ဖိုင်တွဲ (Folder) တင်မည်',
    uploadSrt: '.SRT ဖိုင်တင်မည်',
    dropNote: 'မည်သည့် .srt ဖိုင်အမည်ကိုမဆို လက်ခံသည်။ နာမည်တွင် လိုင်းနံပါတ်မပါပါက ဖိုင်တစ်ခုလုံးကို ဖတ်၍ တွက်ပေးပါမည်။',
    manualLabel: 'ကိုယ်တိုင် ရိုက်ထည့်ရန် (ကော်မာ သို့မဟုတ် လိုင်းခွဲ၍)',
    manualPlaceholder: 'ဥပမာ - Tank Chair Ep7 1-52, train 20-85',
    addBtn: 'ထည့်မည်',
    recordsTitle: 'မှတ်တမ်းများ',
    searchPlaceholder: 'ဇာတ်လမ်းရှာရန်...',
    copyList: 'စာရင်းကူးယူမည်',
    exportTxt: 'TXT ထုတ်မည်',
    removeAll: 'အားလုံးဖျက်မည်',
    emptyTitle: 'မှတ်တမ်း မရှိသေးပါ',
    emptyDesc: '.srt ဖိုင်တွဲတင်ရန်၊ ဖိုင်တစ်ခုချင်းရွေးရန် သို့မဟုတ် အပေါ်တွင် ရိုက်ထည့်ပါ။',
    thSeries: 'ဇာတ်လမ်းအမည်',
    thEpisode: 'အပိုင်း',
    thStart: 'အစ',
    thEnd: 'အဆုံး',
    thLines: 'လိုင်း',
    thActions: 'လုပ်ဆောင်ချက်',
    editBtn: 'ပြင်မည်',
    deleteBtn: 'ဖျက်မည်',
    userModalTitle: 'အသုံးပြုသူ ဘုတ်ပြောင်းရန်',
    userModalDesc: 'အမည်တစ်ခုချင်းစီအတွက် သီးခြားနေရာဖြင့် သိမ်းဆည်းပေးသောကြောင့် မှတ်တမ်းများ မရောနှောပါ။',
    userNameLabel: 'ဘုတ် အမည်',
    userNamePlaceholder: 'ဥပမာ - HPS, Astral, Ryker',
    recentBoards: 'မကြာသေးမီက ဘုတ်များ',
    clearBtn: 'ရှင်းမည်',
    cancelBtn: 'မလုပ်တော့ပါ',
    openBoardBtn: 'ဘုတ်ဖွင့်မည်',
    editModalTitle: 'မှတ်တမ်း ပြင်ဆင်ရန်',
    calcTotalLabel: 'တွက်ချက်လိုင်း',
    saveBtn: 'သိမ်းမည်',
    confirmTitle: 'မှတ်တမ်းအားလုံး ဖျက်မည်လား?',
    confirmBody: 'ဤဘုတ်ပေါ်ရှိ မှတ်တမ်းအားလုံး ပျက်သွားပါမည်',
    confirmBtn: 'အားလုံးဖျက်မည်',
    settingsTitle: 'ဆက်တင်များ',
    settingsDesc: 'အရောင်ပုံစံ၊ ဘာသာစကား၊ SRT ခွဲစနစ်နှင့် လမ်းညွှန်',
    appearanceLabel: 'အရောင်ပုံစံ (Appearance)',
    darkTitle: 'Dark',
    darkSub: 'ညဘက် မျက်စိသက်သာစေရန်',
    lightTitle: 'Light',
    lightSub: 'နေ့ဘက် အသုံးပြုရန်',
    languageLabel: 'Language / ဘာသာစကား',
    splitterTitle: 'SRT ဖိုင် လိုင်းခွဲဝေရန်',
    splitterDesc: 'စုစုပေါင်းလိုင်းကို ဘာသာပြန်သူ ၁–၂၀ ဦး အညီအမျှခွဲရန်',
    openToolBtn: 'ဖွင့်မည်',
    splitTotalLabel: 'စုစုပေါင်း လိုင်း',
    fromSrtBtn: '.SRT မှယူမည်',
    splitCountLabel: 'ဘာသာပြန်သူ (၁–၂၀)',
    calcBtn: 'တွက်ချက်မည်',
    clearListBtn: 'စာရင်းရှင်းမည်',
    copyBtn: 'ကူးယူမည်',
    guideTitle: 'အသုံးပြုနည်း လမ်းညွှန်',
    guideDesc: 'ဖိုင်တင်နည်း၊ လိုင်းဖတ်နည်းနှင့် ဆက်သွယ်ရန်',
    viewBtn: 'ကြည့်မည်',
    clearRecentDesc: 'အမြန်ပြောင်းရန် သိမ်းထားသော အမည်များကို ဖျက်မည်',
    doneBtn: 'ပြီးပါပြီ',
    readingFiles: 'ဖိုင်များ ဖတ်နေသည်...',
    noSrtInFolder: 'ရွေးထားသော ဖိုင်တွဲထဲတွင် .srt ဖိုင် မတွေ့ပါ။',
    addedRecords: (n) => (n === 1 ? 'မှတ်တမ်း ၁ ခု ထည့်ပြီးပါပြီ' : `မှတ်တမ်း ${n} ခု ထည့်ပြီးပါပြီ`),
    addedSrt: (n, dup) => {
      const base = n === 1 ? 'SRT ၁ ဖိုင် ထည့်ပြီးပါပြီ' : `SRT ${n} ဖိုင် ထည့်ပြီးပါပြီ`;
      return dup > 0 ? `${base} (${dup} ဖိုင်ကျော်ခဲ့သည်)` : base;
    },
    updated: 'မှတ်တမ်း ပြင်ဆင်ပြီးပါပြီ',
    deleted: 'မှတ်တမ်း ဖျက်ပြီးပါပြီ',
    clearedAll: 'မှတ်တမ်းအားလုံး ဖျက်ပြီးပါပြီ',
    copiedList: 'စာရင်းကို ကူးယူပြီးပါပြီ',
    copiedLink: (name) => `${name} အတွက် လင့်ခ် ကူးယူပြီးပါပြီ`,
    exportedTxt: 'TXT ဖိုင် ထုတ်ပြီးပါပြီ',
    openedBoard: (name) => `${name} ဘုတ်ကို ဖွင့်လိုက်ပါပြီ`,
    recentCleared: 'မကြာသေးမီက ဘုတ်စာရင်း ရှင်းပြီးပါပြီ',
    enterBoardErr: 'ဘုတ်အမည် ထည့်သွင်းပါ။',
    splitInvalidTotal: 'စုစုပေါင်းလိုင်း ၁ နှင့်အထက် ထည့်ပါ။',
    splitInvalidCount: 'ဘာသာပြန်သူ ၁ မှ ၂၀ အတွင်း ထည့်ပါ။',
    splitTooMany: 'ဘာသာပြန်သူ အရေအတွက်သည် စုစုပေါင်းလိုင်းထက် မများရပါ။',
    splitSummary: (total, count, avg) => `${total.toLocaleString()} လိုင်း ÷ ${count} ဦး (~${avg})`,
    splitLoaded: (n) => `ဖိုင်မှ လိုင်းပေါင်း ${n.toLocaleString()} ရယူပြီးပါပြီ`,
    splitCopied: 'လိုင်းခွဲစာရင်း ကူးယူပြီးပါပြီ',
    splitCleared: 'ရှင်းလင်းပြီးပါပြီ',
    srcFileTip: '.srt ဖိုင်အတွင်းမှ တိုက်ရိုက်ရေတွက်ထားသည်',
    srcNameTip: 'ဖိုင်အမည်မှ လိုင်းနံပါတ် ရယူထားသည်'
  }
};

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function boardStorageKey(name) {
  return `${STORAGE_PREFIX}${name.trim().toLowerCase()}`;
}

function resolveInitialUser() {
  const param = (new URLSearchParams(location.search).get('user') || '').trim();
  if (param) {
    try {
      localStorage.setItem(LAST_USER_KEY, param);
    } catch {}
    return param;
  }
  try {
    return (localStorage.getItem(LAST_USER_KEY) || '').trim() || 'HPS';
  } catch {
    return 'HPS';
  }
}

let lang = (() => {
  try {
    return localStorage.getItem(LANG_KEY) === 'my' ? 'my' : 'en';
  } catch {
    return 'en';
  }
})();
let currentUser = resolveInitialUser();
let records = [];
let toastTimer = null;

const t = (key, ...args) => {
  const val = I18N[lang][key] ?? I18N.en[key];
  return typeof val === 'function' ? val(...args) : val;
};

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = String(value);
  return div.innerHTML.replace(/"/g, '"');
}

function normalizeDisplayEpisode(raw) {
  const clean = String(raw || '').trim();
  return !clean || clean.toUpperCase() === 'E?' ? '?' : clean;
}

function notify(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 2400);
}

function loadBoardRecords() {
  const saved = readStorage(boardStorageKey(currentUser), []);
  records = Array.isArray(saved) ? saved : [];
}

function persistBoardRecords() {
  writeStorage(boardStorageKey(currentUser), records);
}

function getRecentBoards() {
  const list = readStorage(RECENT_KEY, []);
  return Array.isArray(list) ? list : [];
}

function saveRecentBoard(name) {
  const next = getRecentBoards().filter((item) => item.toLowerCase() !== name.toLowerCase());
  next.unshift(name);
  writeStorage(RECENT_KEY, next.slice(0, 8));
  updateClearRecentState();
}

function updateClearRecentState() {
  $('settingsClearRecentBtn').disabled = getRecentBoards().length === 0;
}

function showNotice(messages) {
  const box = $('formNotice');
  if (!messages.length) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.innerHTML = messages.map((m) => `<div>${escapeHtml(m)}</div>`).join('');
  box.hidden = false;
}

function renderGuide() {
  const panel = $('guidePanel');
  if (lang === 'my') {
    panel.innerHTML = `
      <div class="guide-card">
        <h4>၁။ လိုင်းအရေအတွက် တွက်နည်း (၃) နည်း</h4>
        <ul>
          <li><strong>ဖိုင်တွဲ (Folder) တင်မည်:</strong> ဘာသာပြန်ပြီးသား <code>.srt</code> ဖိုင်အားလုံးကို ဖိုင်တွဲတစ်ခုတည်းထဲ စုထည့်ပြီး တစ်ချက်တည်း ရွေးချယ်တင်နိုင်ပါသည်။ (Android တွင် ပင်မ Telegram ဖိုင်တွဲ ရွေးမရပါက အတွင်းရှိ Telegram Documents ကို ဝင်ရွေးပါ။)</li>
          <li><strong>.SRT ဖိုင်တင်မည်:</strong> ဖိုင် ၁ ဖိုင်၊ ၂ ဖိုင် သို့မဟုတ် အများအပြားကို စိတ်ကြိုက်ရွေးတင်နိုင်ပါသည်။</li>
          <li><strong>ကိုယ်တိုင် ရိုက်ထည့်မည်:</strong> <code>Tank Chair Ep7 1-52, Ep8 53-104</code> ပုံစံဖြင့် ကော်မာခံ၍ ထည့်နိုင်ပါသည်။</li>
        </ul>
      </div>
      <div class="guide-card">
        <h4>၂။ ဖိုင်အမည်နှင့် ဖိုင်အတွင်းပိုင်း အလိုအလျောက်ဖတ်နည်း</h4>
        <p>မည်သည့် <code>.srt</code> ဖိုင်အမည်ကိုမဆို လက်ခံပါသည်။ နာမည်တွင် <code>46-120</code> သို့မဟုတ် <code>၁၃၁_၁၉၅</code> ကဲ့သို့ လိုင်းနံပါတ်ပါလျှင် နာမည်မှ ရယူပြီး၊ မပါလျှင် (ဥပမာ <code>train.srt</code>) ဖိုင်တစ်ခုလုံးကို ဖတ်၍ <code>train ? (20-85)=66</code> ပုံစံဖြင့် ထုတ်ပေးပါမည်။ အပိုင်းနံပါတ်မပါပါက <code>?</code> ဟု ပြပေးပါမည်။</p>
      </div>
      <div class="guide-card">
        <h4>၃။ VPN မလို၊ ဒေတာ မရောနှောပါ</h4>
        <p>ဒေတာဘေ့စ်နှင့် Vercel မပါဘဲ ဖုန်း/ကွန်ပျူတာ Browser အတွင်းသာ သီးခြား သိမ်းဆည်းထားသောကြောင့် တခြားသူများနှင့် မရောနှောဘဲ အက်ပ်ပိတ်လိုက်လည်း မှတ်တမ်းများ မပျက်ပါ။</p>
      </div>
      <div class="guide-card">
        <h4>၄။ SRT ဖိုင် လိုင်းခွဲဝေရန် & Theme / ဘာသာစကား</h4>
        <p>ဆက်တင်အတွင်းရှိ Line Splitter ဖြင့် ဘာသာပြန်သူ ၁–၂၀ ဦး အညီအမျှ ခွဲဝေနိုင်ပြီး Dark / Light mode နှင့် English / မြန်မာ ဘာသာစကား ပြောင်းလဲနိုင်ပါသည်။</p>
      </div>
      <div class="guide-owner">
        <div>
          <div class="guide-owner-label">Owner</div>
          <div class="guide-owner-name">HeinPyaeShine</div>
        </div>
        <a class="tg-link" href="https://t.me/hein_pyae_shine" target="_blank" rel="noopener noreferrer">@hein_pyae_shine</a>
      </div>
    `;
    return;
  }

  panel.innerHTML = `
    <div class="guide-card">
      <h4>1. Three Ways to Count Lines</h4>
      <ul>
        <li><strong>Upload Folder (Fastest):</strong> Put all translated <code>.srt</code> files in one folder and upload the whole folder in a single tap. Non-<code>.srt</code> files and duplicates are skipped automatically. (Android: if root Telegram folder is blocked, select the subfolder inside it.)</li>
        <li><strong>Upload .SRT:</strong> Pick one or multiple individual <code>.srt</code> files at once.</li>
        <li><strong>Manual Entry:</strong> Type ranges separated by commas or new lines, such as <code>Tank Chair Ep7 1-52, Ep8 53-104</code>.</li>
      </ul>
    </div>
    <div class="guide-card">
      <h4>2. Universal Filenames & Full-File Reading</h4>
      <p>Every <code>.srt</code> filename is accepted, including bare episode numbers (e.g. <code>Dandivine 12(261-325).srt</code>) and Burmese-digit underscore ranges (e.g. <code>၁၃၁_၁၉၅_..._12_480p.srt</code>). If no range is in the name (e.g. <code>train.srt</code>), the full file is scanned and formatted (<code>FILE</code>) as <code>train ? (20-85)=66</code>. Missing episode numbers display as <code>?</code>.</p>
    </div>
    <div class="guide-card">
      <h4>3. Local Multi-User Boards (No VPN, No Database)</h4>
      <p>All records live locally inside each user’s own browser using <code>localStorage</code>. Different users never mix data, and entries stay saved even after closing the app unless deleted manually.</p>
    </div>
    <div class="guide-card">
      <h4>4. Line Splitter, Appearance & Language</h4>
      <p>Use <strong>SRT File Line Splitter</strong> in Settings to divide movie lines equally across 1–20 translators, and switch anytime between Dark/Light themes or English/Burmese.</p>
    </div>
    <div class="guide-owner">
      <div>
        <div class="guide-owner-label">Owner of this App</div>
        <div class="guide-owner-name">HeinPyaeShine</div>
      </div>
      <a class="tg-link" href="https://t.me/hein_pyae_shine" target="_blank" rel="noopener noreferrer">Telegram: @hein_pyae_shine</a>
    </div>
  `;
}

function setTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {}
  $('themeDarkBtn').classList.toggle('selected', next === 'dark');
  $('themeLightBtn').classList.toggle('selected', next === 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = next === 'light' ? '#f4f6f8' : '#0b1120';
}

function setLanguage(nextLang) {
  lang = nextLang === 'my' ? 'my' : 'en';
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {}
  document.documentElement.lang = lang;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });

  $('langEnBtn').classList.toggle('selected', lang === 'en');
  $('langMyBtn').classList.toggle('selected', lang === 'my');

  renderGuide();
  renderRecords();
  if (!$('splitResult').hidden) calculateSplit();
}

function renderRecords() {
  const grandTotal = records.reduce((sum, r) => sum + Number(r.total_lines || 0), 0);
  $('totalLinesValue').textContent = grandTotal.toLocaleString();
  $('recordCountValue').textContent = records.length.toLocaleString();

  const hasRecords = records.length > 0;
  $('copyListBtn').disabled = !hasRecords;
  $('exportTxtBtn').disabled = !hasRecords;
  $('removeAllBtn').disabled = !hasRecords;
  $('searchInput').hidden = records.length < 2;

  if (!hasRecords) {
    $('emptyState').hidden = false;
    $('tableContainer').hidden = true;
    $('recordsBody').innerHTML = '';
    return;
  }

  const query = $('searchInput').value.trim().toLowerCase();
  const visible = query
    ? records.filter((r) => `${r.project_name} ${r.episode} ${r.file_name || ''}`.toLowerCase().includes(query))
    : records;

  $('emptyState').hidden = true;
  $('tableContainer').hidden = false;

  $('recordsBody').innerHTML = visible
    .map((rec) => {
      const epText = normalizeDisplayEpisode(rec.episode);
      const isMissingEp = epText === '?';
      const srcTag =
        rec.source === 'content'
          ? `<span class="src-tag" title="${escapeHtml(t('srcFileTip'))}">FILE</span>`
          : rec.source === 'filename'
            ? `<span class="src-tag" title="${escapeHtml(t('srcNameTip'))}">NAME</span>`
            : '';

      return `
        <tr>
          <td class="series-td" data-label="${escapeHtml(t('thSeries'))}">
            <div class="series-cell">
              <div class="series-name-row">
                <span class="series-name">${escapeHtml(rec.project_name)}</span>
                ${srcTag}
              </div>
            </div>
          </td>
          <td data-label="${escapeHtml(t('thEpisode'))}">
            <span class="ep-tag ${isMissingEp ? 'missing' : ''}">${escapeHtml(epText)}</span>
          </td>
          <td class="num" data-label="${escapeHtml(t('thStart'))}">${Number(rec.start_line).toLocaleString()}</td>
          <td class="num" data-label="${escapeHtml(t('thEnd'))}">${Number(rec.end_line).toLocaleString()}</td>
          <td class="num" data-label="${escapeHtml(t('thLines'))}">
            <span class="lines-badge">${Number(rec.total_lines).toLocaleString()}</span>
          </td>
          <td class="actions-cell" data-label="${escapeHtml(t('thActions'))}">
            <div class="row-actions">
              <button type="button" class="btn btn-secondary btn-sm edit-btn" data-id="${escapeHtml(rec.id)}">${escapeHtml(t('editBtn'))}</button>
              <button type="button" class="btn btn-danger btn-sm delete-btn" data-id="${escapeHtml(rec.id)}">${escapeHtml(t('deleteBtn'))}</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function generateId() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}

function buildReport() {
  const grandTotal = records.reduce((sum, r) => sum + Number(r.total_lines || 0), 0);
  return ['SUBTITLE RECORDS', ...records.map(formatRecordLine), `TOTAL = ${grandTotal}`].join('\n');
}

async function processUploadedFiles(fileList, isFolder) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  showNotice([]);
  const folderBtn = $('uploadFolderBtn');
  const srtBtn = $('uploadSrtBtn');
  const activeSpan = (isFolder ? folderBtn : srtBtn).querySelector('span');
  const origLabel = activeSpan.textContent;

  folderBtn.disabled = true;
  srtBtn.disabled = true;
  activeSpan.textContent = t('readingFiles');

  try {
    const existingKeys = new Set(records.map(buildDuplicateKey));
    const batchKeys = new Set();
    const added = [];
    const notices = [];
    let skippedDupes = 0;

    const srtFiles = files.filter((file) => {
      const path = file.webkitRelativePath || '';
      if (file.name.startsWith('.') || path.includes('__MACOSX')) return false;
      if (!/\.srt$/i.test(file.name)) {
        if (!isFolder) notices.push(`Skipped "${file.name}": only .srt files are accepted.`);
        return false;
      }
      return true;
    });

    if (isFolder && srtFiles.length === 0) {
      notices.push(t('noSrtInFolder'));
    }

    for (const file of srtFiles) {
      const text = await readSrtText(file);
      const result = parseSrtFile(file.name, text);

      if (!result.valid) {
        notices.push(result.error);
        continue;
      }

      const key = buildDuplicateKey(result.record);
      if (existingKeys.has(key) || batchKeys.has(key)) {
        skippedDupes++;
        notices.push(`Duplicate skipped: "${formatRecordLine(result.record)}"`);
        continue;
      }

      batchKeys.add(key);
      added.push({ ...result.record, id: generateId(), created_at: Date.now() });
    }

    if (added.length > 0) {
      records.push(...added);
      persistBoardRecords();
      renderRecords();
      notify(t('addedSrt', added.length, skippedDupes));
    }

    if (notices.length > 0) {
      showNotice(notices);
    }
  } finally {
    folderBtn.disabled = false;
    srtBtn.disabled = false;
    activeSpan.textContent = origLabel;
  }
}

async function readAllDirectoryEntries(reader) {
  const entries = [];
  while (true) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) break;
    entries.push(...batch);
  }
  return entries;
}

async function traverseEntry(entry, bucket) {
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    bucket.push(file);
  } else if (entry.isDirectory) {
    const entries = await readAllDirectoryEntries(entry.createReader());
    for (const child of entries) {
      await traverseEntry(child, bucket);
    }
  }
}

async function handleDrop(event) {
  event.preventDefault();
  $('dropZone').classList.remove('drag-active');

  const items = Array.from(event.dataTransfer?.items || []);
  const entries = items
    .map((item) => item.webkitGetAsEntry?.())
    .filter(Boolean);

  if (entries.length > 0) {
    const files = [];
    const hasDir = entries.some((entry) => entry.isDirectory);
    for (const entry of entries) {
      await traverseEntry(entry, files);
    }
    await processUploadedFiles(files, hasDir);
    return;
  }

  await processUploadedFiles(event.dataTransfer?.files || [], false);
}

function openEditModal(id) {
  const rec = records.find((r) => r.id === id);
  if (!rec) return;

  $('editId').value = rec.id;
  $('editProject').value = rec.project_name;
  $('editEpisode').value = normalizeDisplayEpisode(rec.episode);
  $('editStart').value = rec.start_line;
  $('editEnd').value = rec.end_line;
  $('editFormError').hidden = true;
  updateEditPreview();
  $('editModal').hidden = false;
  $('editProject').focus();
}

function updateEditPreview() {
  const start = Number($('editStart').value);
  const end = Number($('editEnd').value);
  $('editPreviewTotal').textContent =
    Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= 1
      ? calculateInclusiveLines(start, end).toLocaleString()
      : '—';
}

function renderRecentChips() {
  const list = getRecentBoards();
  $('recentSection').hidden = list.length === 0;
  $('recentChips').innerHTML = list
    .map((name) => {
      const isActive = name.toLowerCase() === currentUser.toLowerCase();
      return `<button type="button" class="user-chip ${isActive ? 'active' : ''}" data-user="${escapeHtml(name)}">${escapeHtml(name)}</button>`;
    })
    .join('');
}

function switchBoard(rawName) {
  const clean = rawName.trim();
  if (!clean) {
    $('userFormError').textContent = t('enterBoardErr');
    $('userFormError').hidden = false;
    $('userNameInput').focus();
    return;
  }

  currentUser = clean;
  try {
    localStorage.setItem(LAST_USER_KEY, clean);
  } catch {}
  saveRecentBoard(clean);
  $('activeUserName').textContent = clean;

  const url = new URL(location.href);
  url.searchParams.set('user', clean);
  history.replaceState({}, '', url);

  loadBoardRecords();
  $('searchInput').value = '';
  showNotice([]);
  renderRecords();
  $('userModal').hidden = true;
  notify(t('openedBoard', clean));
}

function syncSplitPresets() {
  const val = $('splitCountInput').value.trim();
  document.querySelectorAll('#splitPresets .pill').forEach((pill) => {
    pill.classList.toggle('active', pill.dataset.count === val);
  });
}

function calculateSplit() {
  const total = Number($('splitTotalInput').value);
  const count = Number($('splitCountInput').value);
  const errEl = $('splitError');
  errEl.hidden = true;

  if (!Number.isInteger(total) || total < 1) {
    errEl.textContent = t('splitInvalidTotal');
    errEl.hidden = false;
    $('splitResult').hidden = true;
    return;
  }
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    errEl.textContent = t('splitInvalidCount');
    errEl.hidden = false;
    $('splitResult').hidden = true;
    return;
  }
  if (count > total) {
    errEl.textContent = t('splitTooMany');
    errEl.hidden = false;
    $('splitResult').hidden = true;
    return;
  }

  const base = Math.floor(total / count);
  const remainder = total % count;
  const colWidth = Math.max(11, `${total}-${total}`.length + 3);
  let cursor = 1;
  const lines = [];

  for (let i = 0; i < count; i++) {
    const share = base + (i < remainder ? 1 : 0);
    const start = cursor;
    const end = cursor + share - 1;
    lines.push(`${`${start}-${end}`.padEnd(colWidth)}@`);
    cursor = end + 1;
  }

  const avg = remainder === 0 ? `${base}` : `${base}–${base + 1}`;
  $('splitSummary').textContent = t('splitSummary', total, count, avg);
  $('splitOutput').textContent = lines.join('\n');
  $('splitResult').hidden = false;
}

function closeModals() {
  ['userModal', 'editModal', 'confirmModal', 'settingsModal'].forEach((id) => {
    $(id).hidden = true;
  });
}

$('uploadFolderBtn').addEventListener('click', () => $('folderInput').click());
$('uploadSrtBtn').addEventListener('click', () => $('srtInput').click());

$('folderInput').addEventListener('change', (e) => {
  const files = e.target.files;
  processUploadedFiles(files, true).finally(() => {
    e.target.value = '';
  });
});

$('srtInput').addEventListener('change', (e) => {
  const files = e.target.files;
  processUploadedFiles(files, false).finally(() => {
    e.target.value = '';
  });
});

const dropZone = $('dropZone');
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-active');
});
dropZone.addEventListener('dragleave', (e) => {
  if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('drag-active');
});
dropZone.addEventListener('drop', handleDrop);

$('batchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  showNotice([]);
  const { validRecords, errors } = parseBatchInput($('batchInput').value, records);

  if (validRecords.length > 0) {
    records.push(...validRecords.map((r) => ({ ...r, id: generateId(), created_at: Date.now() })));
    persistBoardRecords();
    renderRecords();
    $('batchInput').value = '';
    notify(t('addedRecords', validRecords.length));
  }
  if (errors.length > 0) {
    showNotice(errors);
  }
});

$('searchInput').addEventListener('input', renderRecords);

$('recordsBody').addEventListener('click', (e) => {
  const editBtn = e.target.closest('.edit-btn');
  if (editBtn) {
    openEditModal(editBtn.dataset.id);
    return;
  }
  const deleteBtn = e.target.closest('.delete-btn');
  if (deleteBtn) {
    records = records.filter((r) => r.id !== deleteBtn.dataset.id);
    persistBoardRecords();
    renderRecords();
    notify(t('deleted'));
  }
});

$('copyListBtn').addEventListener('click', async () => {
  if (!records.length) return;
  await copyText(buildReport());
  notify(t('copiedList'));
});

$('exportTxtBtn').addEventListener('click', () => {
  if (!records.length) return;
  const blob = new Blob([`${buildReport()}\n`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = currentUser.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'board';
  const link = document.createElement('a');
  link.href = url;
  link.download = `subtitle-records-${slug}-${new Date().toISOString().slice(0, 10)}.txt`;
  link.click();
  URL.revokeObjectURL(url);
  notify(t('exportedTxt'));
});

$('removeAllBtn').addEventListener('click', () => {
  if (!records.length) return;
  $('confirmCountText').textContent = records.length.toLocaleString();
  $('confirmModal').hidden = false;
});

$('confirmDeleteAllBtn').addEventListener('click', () => {
  records = [];
  persistBoardRecords();
  renderRecords();
  $('confirmModal').hidden = true;
  notify(t('clearedAll'));
});

$('switchUserBtn').addEventListener('click', () => {
  $('userFormError').hidden = true;
  $('userNameInput').value = currentUser;
  renderRecentChips();
  $('userModal').hidden = false;
  setTimeout(() => {
    $('userNameInput').focus();
    $('userNameInput').select();
  }, 20);
});

$('userForm').addEventListener('submit', (e) => {
  e.preventDefault();
  switchBoard($('userNameInput').value);
});

$('recentChips').addEventListener('click', (e) => {
  const chip = e.target.closest('.user-chip');
  if (chip) switchBoard(chip.dataset.user);
});

function clearRecent() {
  writeStorage(RECENT_KEY, []);
  renderRecentChips();
  updateClearRecentState();
  notify(t('recentCleared'));
}
$('clearRecentBtn').addEventListener('click', clearRecent);
$('settingsClearRecentBtn').addEventListener('click', clearRecent);

$('shareBoardBtn').addEventListener('click', async () => {
  const url = new URL(location.origin + location.pathname);
  url.searchParams.set('user', currentUser);
  await copyText(url.toString());
  notify(t('copiedLink', currentUser));
});

$('editStart').addEventListener('input', updateEditPreview);
$('editEnd').addEventListener('input', updateEditPreview);
$('editForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const id = $('editId').value;
  const check = validateRecordFields({
    projectName: $('editProject').value,
    episode: $('editEpisode').value,
    startLine: $('editStart').value,
    endLine: $('editEnd').value
  });

  if (!check.valid) {
    $('editFormError').textContent = check.error;
    $('editFormError').hidden = false;
    return;
  }

  const nextKey = buildDuplicateKey(check.record);
  if (records.some((r) => r.id !== id && buildDuplicateKey(r) === nextKey)) {
    $('editFormError').textContent = 'A record with the same series, episode, and range already exists.';
    $('editFormError').hidden = false;
    return;
  }

  records = records.map((r) => (r.id === id ? { ...r, ...check.record } : r));
  persistBoardRecords();
  renderRecords();
  $('editModal').hidden = true;
  notify(t('updated'));
});

$('settingsBtn').addEventListener('click', () => {
  updateClearRecentState();
  $('settingsModal').hidden = false;
});
$('themeDarkBtn').addEventListener('click', () => setTheme('dark'));
$('themeLightBtn').addEventListener('click', () => setTheme('light'));
$('langEnBtn').addEventListener('click', () => setLanguage('en'));
$('langMyBtn').addEventListener('click', () => setLanguage('my'));

$('toggleSplitterBtn').addEventListener('click', () => {
  $('splitterPanel').hidden = !$('splitterPanel').hidden;
});
$('toggleGuideBtn').addEventListener('click', () => {
  $('guidePanel').hidden = !$('guidePanel').hidden;
});

$('splitFromSrtBtn').addEventListener('click', () => $('splitSrtInput').click());
$('splitSrtInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const parsed = parseSrtContent(await readSrtText(file));
  if (!parsed.valid) {
    $('splitError').textContent = parsed.error;
    $('splitError').hidden = false;
    return;
  }
  $('splitError').hidden = true;
  $('splitTotalInput').value = parsed.end;
  notify(t('splitLoaded', parsed.end));
  if ($('splitCountInput').value) calculateSplit();
});

$('splitPresets').addEventListener('click', (e) => {
  const pill = e.target.closest('.pill');
  if (!pill) return;
  $('splitCountInput').value = pill.dataset.count;
  syncSplitPresets();
  if ($('splitTotalInput').value) calculateSplit();
});
$('splitCountInput').addEventListener('input', syncSplitPresets);
$('splitCalcBtn').addEventListener('click', calculateSplit);
$('splitClearBtn').addEventListener('click', () => {
  $('splitTotalInput').value = '';
  $('splitCountInput').value = '';
  $('splitError').hidden = true;
  $('splitResult').hidden = true;
  syncSplitPresets();
  notify(t('splitCleared'));
});
$('splitCopyBtn').addEventListener('click', async () => {
  const text = $('splitOutput').textContent;
  if (!text) return;
  await copyText(text);
  notify(t('splitCopied'));
});

['closeUserModal', 'cancelUserBtn'].forEach((id) =>
  $(id).addEventListener('click', () => ($('userModal').hidden = true))
);
['closeEditModal', 'cancelEditBtn'].forEach((id) =>
  $(id).addEventListener('click', () => ($('editModal').hidden = true))
);
['closeConfirmModal', 'cancelConfirmBtn'].forEach((id) =>
  $(id).addEventListener('click', () => ($('confirmModal').hidden = true))
);
['closeSettingsModal', 'doneSettingsBtn'].forEach((id) =>
  $(id).addEventListener('click', () => ($('settingsModal').hidden = true))
);

document.querySelectorAll('.modal').forEach((modal) => {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.hidden = true;
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModals();
});

$('activeUserName').textContent = currentUser;
saveRecentBoard(currentUser);
loadBoardRecords();
setTheme(document.documentElement.dataset.theme);
setLanguage(lang);
