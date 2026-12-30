import {
  AggregatedLogEntry,
  AIProviderId,
  AppSettings,
  RuleItem,
  SessionRecord,
  WindowSample,
  WorkSession,
  WorkTaskItem,
} from '../types/lensa';

export const DEFAULT_TARGET = 'Menyelesaikan modul autentikasi Rust & laporan arsitektur Q1';

export const INITIAL_WORK_TASKS: WorkTaskItem[] = [
  {
    id: 'task-1',
    title: 'Implementasi guard validasi token & sesi lokal di auth_guard.rs',
    completed: false,
    isCurrent: true,
  },
  {
    id: 'task-2',
    title: 'Sinkronisasi filter privasi Layer 1 dengan cache SQLite 20 menit',
    completed: false,
    isCurrent: false,
  },
  {
    id: 'task-3',
    title: 'Ringkas diagram alur 3-Layer Funnel untuk laporan arsitektur Q1',
    completed: false,
    isCurrent: false,
  },
  {
    id: 'task-4',
    title: 'Uji proteksi proses sistem Windows pada Auto-Close Tahap 3',
    completed: true,
    isCurrent: false,
  },
];

export const INITIAL_WORK_SESSIONS: WorkSession[] = [
  {
    id: 'ws-rust-auth',
    title: 'Modul Autentikasi Rust & Laporan Arsitektur Q1',
    description:
      'Menyelesaikan validasi token lokal, integrasi cache SQLite Layer 1, dan ringkasan arsitektur kuartal pertama.',
    createdAt: '2026-12-26T08:00:00',
    tasks: INITIAL_WORK_TASKS,
  },
  {
    id: 'ws-funnel-docs',
    title: 'Dokumentasi API 3-Layer Funnel',
    description:
      'Menyusun panduan teknis alur klasifikasi Layer 1–3, batas token AI, dan contoh respons JSON terstruktur.',
    createdAt: '2026-12-26T08:30:00',
    tasks: [
      {
        id: 'task-docs-1',
        title: 'Tulis spesifikasi endpoint evaluasi teks Layer 2 & batas token',
        completed: true,
        isCurrent: false,
      },
      {
        id: 'task-docs-2',
        title: 'Tambahkan contoh payload fallback heuristik lokal saat offline',
        completed: false,
        isCurrent: true,
      },
      {
        id: 'task-docs-3',
        title: 'Lengkapi tabel perbandingan latensi Layer 1, 2, dan 3',
        completed: false,
        isCurrent: false,
      },
    ],
  },
  {
    id: 'ws-react-review',
    title: 'Review PR Dashboard React & Uji Performa',
    description:
      'Memeriksa konsistensi tema Warm Paper / Night Desk, aksesibilitas keyboard, dan latensi pembaruan log.',
    createdAt: '2026-12-26T09:15:00',
    tasks: [
      {
        id: 'task-pr-1',
        title: 'Audit kontras teks dan border pada mode Night Desk',
        completed: true,
        isCurrent: false,
      },
      {
        id: 'task-pr-2',
        title: 'Verifikasi agregasi log jendela agar tidak memicu render berlebih',
        completed: false,
        isCurrent: true,
      },
      {
        id: 'task-pr-3',
        title: 'Uji tata letak responsif pada lebar layar 390px dan 1440px',
        completed: false,
        isCurrent: false,
      },
    ],
  },
  {
    id: 'ws-overlay-wireframe',
    title: 'Rancangan Antarmuka Floating Overlay',
    description:
      'Merapikan transisi kartu pengingat eskalasi Tahap 1 hingga 3 agar tetap tenang dan tidak mengganggu alur kerja.',
    createdAt: '2026-12-26T10:00:00',
    tasks: [
      {
        id: 'task-ov-1',
        title: 'Rancang tata letak ringkas indikator fokus selalu-di-atas',
        completed: true,
        isCurrent: false,
      },
      {
        id: 'task-ov-2',
        title: 'Susun salinan pesan pengingat empatik untuk eskalasi Tahap 1 dan 2',
        completed: true,
        isCurrent: false,
      },
      {
        id: 'task-ov-3',
        title: 'Tambahkan tombol izin cepat 15 menit pada kartu pengingat distraksi',
        completed: false,
        isCurrent: true,
      },
    ],
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  gracePeriodSec: 45,
  autoCloseDelaySec: 300,
  pomodoroFocusMin: 25,
  pomodoroShortBreakMin: 5,
  pomodoroLongBreakMin: 15,
  pomodoroCyclesBeforeLongBreak: 4,
  enableLayer3Visual: true,
  enableStage3Border: true,
  enableStage3AutoClose: true,
  enableSoundNotifications: true,
  enableGazeDetection: false,
  gazeAwayToleranceSec: 15,
  browserCloseMode: 'tab',
  aiProvider: 'gemini',
  aiModel: 'gemini-flash-lite-latest',
  apiKey: '',
  ollamaEndpoint: 'http://localhost:11434',
  useLocalHeuristicFallback: true,
};

export const AI_PROVIDER_MODELS: Record<
  AIProviderId,
  {
    name: string;
    subtitle: string;
    models: Array<{ id: string; label: string; note: string }>;
  }
> = {
  gemini: {
    name: 'Google Gemini',
    subtitle: 'Evaluasi JSON terstruktur & dukungan visual Layer 3 hemat token',
    models: [
      { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite Latest', note: 'Default cepat & hemat token' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', note: 'Cepat & hemat biaya' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', note: 'Penalaran konteks mendalam' },
    ],
  },
  openai: {
    name: 'OpenAI',
    subtitle: 'Klasifikasi konteks jendela melalui Structured Outputs',
    models: [
      { id: 'gpt-4o-mini', label: 'GPT-4o mini', note: 'Hemat token & multimodal' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', note: 'Klasifikasi teks presisi tinggi' },
      { id: 'gpt-4o', label: 'GPT-4o', note: 'Analisis visual kompleks' },
    ],
  },
  ollama: {
    name: 'Ollama Lokal (Offline)',
    subtitle: '100% lokal bebas CORS via tauri-plugin-http tanpa biaya API',
    models: [
      { id: 'llama3.2:3b', label: 'Llama 3.2 3B', note: 'Ringan untuk RAM 8 GB' },
      { id: 'qwen2.5:7b', label: 'Qwen 2.5 7B', note: 'Kuat untuk bahasa Indonesia' },
      { id: 'gemma3:4b', label: 'Gemma 3 4B (Vision)', note: 'Mendukung Layer 3 lokal' },
    ],
  },
};

export const DEFAULT_RULES: RuleItem[] = [
  {
    id: 'wl-1',
    category: 'whitelist',
    pattern: 'Visual Studio Code',
    note: 'Editor kode utama',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'wl-2',
    category: 'whitelist',
    pattern: 'Code.exe',
    note: 'Proses VS Code Windows',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'wl-3',
    category: 'whitelist',
    pattern: 'Windows Terminal',
    note: 'CLI & Cargo build',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'wl-4',
    category: 'whitelist',
    pattern: 'docs.rs',
    note: 'Dokumentasi crate Rust',
    createdAt: '2026-12-25T08:02:00',
  },
  {
    id: 'wl-5',
    category: 'whitelist',
    pattern: 'Tauri v2 Docs',
    note: 'Referensi resmi framework',
    createdAt: '2026-12-25T08:05:00',
  },
  {
    id: 'bl-1',
    category: 'blacklist',
    pattern: 'Steam',
    note: 'Platform gim desktop',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'bl-2',
    category: 'blacklist',
    pattern: 'YouTube Shorts',
    note: 'Video pendek hiburan',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'bl-3',
    category: 'blacklist',
    pattern: 'TikTok',
    note: 'Media sosial video pendek',
    createdAt: '2026-12-25T08:01:00',
  },
  {
    id: 'bl-4',
    category: 'blacklist',
    pattern: 'Netflix',
    note: 'Streaming hiburan',
    createdAt: '2026-12-25T08:03:00',
  },
  {
    id: 'pr-1',
    category: 'privacy',
    pattern: 'Incognito',
    note: 'Sesi penjelajahan privat',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'pr-2',
    category: 'privacy',
    pattern: 'InPrivate',
    note: 'Sesi privat Microsoft Edge',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'pr-3',
    category: 'privacy',
    pattern: 'Bitwarden',
    note: 'Pengelola kata sandi',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'pr-4',
    category: 'privacy',
    pattern: '1Password',
    note: 'Brankas kredensial',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'pr-5',
    category: 'privacy',
    pattern: 'Password',
    note: 'Formulir kredensial sensitif',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'pr-6',
    category: 'privacy',
    pattern: 'OTP',
    note: 'Kode verifikasi dua langkah',
    createdAt: '2026-12-25T08:00:00',
  },
  {
    id: 'pr-7',
    category: 'privacy',
    pattern: 'Bank',
    note: 'Layanan perbankan & finansial',
    createdAt: '2026-12-25T08:00:00',
  },
];

export const SIMULATOR_WINDOWS: WindowSample[] = [
  {
    id: 'sim-vscode',
    label: 'VS Code',
    appName: 'Visual Studio Code',
    processName: 'Code.exe',
    windowTitle: 'auth_guard.rs | lensa-fokus | Visual Studio Code',
    processId: 4100,
    categoryHint: 'work',
  },
  {
    id: 'sim-docs',
    label: 'Dokumentasi',
    appName: 'Microsoft Edge',
    processName: 'msedge.exe',
    windowTitle: 'Tauri v2 Docs: System Tray & Window Events',
    processId: 4210,
    categoryHint: 'work',
  },
  {
    id: 'sim-yt-tutorial',
    label: 'YouTube Tutorial',
    appName: 'Google Chrome',
    processName: 'chrome.exe',
    windowTitle: 'YouTube: Rust Async & SQLite Architecture Tutorial',
    processId: 4320,
    categoryHint: 'ambiguous',
    visualSceneSummary: 'Tampilan editor Rust & diagram arsitektur pada video pembelajaran',
    perceptualHash: 'a4c8f10293e4b211',
  },
  {
    id: 'sim-yt-generic',
    label: 'YouTube (Judul Umum)',
    appName: 'Google Chrome',
    processName: 'chrome.exe',
    windowTitle: 'YouTube',
    processId: 4320,
    categoryHint: 'ambiguous',
    visualSceneSummary: 'Beranda rekomendasi video hiburan & vlog non-kerja',
    perceptualHash: 'ff3190d4c2a188e0',
  },
  {
    id: 'sim-yt-shorts',
    label: 'YouTube Shorts',
    appName: 'Google Chrome',
    processName: 'chrome.exe',
    windowTitle: 'YouTube Shorts: Kompilasi Lucu 2026',
    processId: 4320,
    categoryHint: 'distraction',
  },
  {
    id: 'sim-bitwarden',
    label: 'Bitwarden',
    appName: 'Bitwarden',
    processName: 'Bitwarden.exe',
    windowTitle: 'Bitwarden Vault: Kredensial Produksi',
    processId: 4480,
    categoryHint: 'privacy',
  },
  {
    id: 'sim-steam',
    label: 'Steam',
    appName: 'Steam',
    processName: 'steam.exe',
    windowTitle: 'Steam: Perpustakaan Gim & Penawaran Akhir Tahun',
    processId: 4590,
    categoryHint: 'distraction',
  },
  {
    id: 'sim-explorer',
    label: 'Explorer (Sistem)',
    appName: 'File Explorer',
    processName: 'explorer.exe',
    windowTitle: 'File Explorer: Folder Unduhan',
    processId: 4,
    categoryHint: 'system',
  },
];

export const INITIAL_AGGREGATED_LOGS: AggregatedLogEntry[] = [
  {
    id: 'log-1',
    appName: 'Visual Studio Code',
    processName: 'Code.exe',
    windowTitle: 'auth_guard.rs | lensa-fokus | Visual Studio Code',
    classification: 'focus',
    layerBadge: 'L1',
    layerLabel: 'Layer 1 · Whitelist Kerja',
    reason: 'Cocok dengan pola Whitelist Kerja "Visual Studio Code" (0 ms, tanpa AI).',
    durationSec: 1140,
    switchCount: 5,
    lastSeenAt: '09:42',
  },
  {
    id: 'log-2',
    appName: 'Microsoft Edge',
    processName: 'msedge.exe',
    windowTitle: 'Tauri v2 Docs: System Tray & Window Events',
    classification: 'focus',
    layerBadge: 'L1',
    layerLabel: 'Layer 1 · Whitelist Kerja',
    reason: 'Cocok dengan pola Whitelist Kerja "Tauri v2 Docs" (0 ms, tanpa AI).',
    durationSec: 420,
    switchCount: 3,
    lastSeenAt: '09:35',
  },
  {
    id: 'log-3',
    appName: 'Google Chrome',
    processName: 'chrome.exe',
    windowTitle: 'YouTube: Rust Async & SQLite Architecture Tutorial',
    classification: 'focus',
    layerBadge: 'L2',
    layerLabel: 'Layer 2 · Evaluasi Teks',
    reason: 'Relevan dengan target sesi kerja ("Rust", "arsitektur") berdasarkan analisis judul & riwayat.',
    durationSec: 310,
    switchCount: 2,
    lastSeenAt: '09:28',
  },
  {
    id: 'log-4',
    appName: 'Bitwarden',
    processName: 'Bitwarden.exe',
    windowTitle: 'Bitwarden Vault: Kredensial Produksi',
    classification: 'privacy',
    layerBadge: 'L1',
    layerLabel: 'Layer 1 · Filter Privasi',
    reason: 'Kata sensitif "Bitwarden" terdeteksi. Sensor dijeda otomatis & data tidak dikirim ke AI.',
    durationSec: 95,
    switchCount: 1,
    lastSeenAt: '09:19',
  },
  {
    id: 'log-5',
    appName: 'Google Chrome',
    processName: 'chrome.exe',
    windowTitle: 'YouTube Shorts: Kompilasi Lucu 2026',
    classification: 'distraction',
    layerBadge: 'L1',
    layerLabel: 'Layer 1 · Blacklist Distraksi',
    reason: 'Cocok dengan pola Blacklist Distraksi "YouTube Shorts". Masuk perhitungan distraksi.',
    durationSec: 185,
    switchCount: 2,
    lastSeenAt: '09:14',
  },
];

export const INITIAL_SAVED_SESSIONS: SessionRecord[] = [
  {
    id: 'sess-01',
    target: 'Dokumentasi API 3-Layer Funnel',
    description:
      'Menyusun panduan teknis alur klasifikasi Layer 1–3, batas token AI, dan contoh respons JSON terstruktur.',
    startedAt: '08:05',
    endedAt: '08:55',
    focusSec: 2640,
    distractedSec: 240,
    privacySec: 120,
    completedCycles: 2,
    completedTasks: 2,
    totalTasks: 3,
    topDistractors: [
      { appName: 'YouTube Shorts', durationSec: 150 },
      { appName: 'Steam', durationSec: 90 },
    ],
  },
  {
    id: 'sess-02',
    target: 'Review PR Dashboard React & Uji Performa',
    description:
      'Memeriksa konsistensi tema Warm Paper / Night Desk, aksesibilitas keyboard, dan latensi pembaruan log.',
    startedAt: '09:10',
    endedAt: '10:02',
    focusSec: 2790,
    distractedSec: 180,
    privacySec: 150,
    completedCycles: 2,
    completedTasks: 2,
    totalTasks: 3,
    topDistractors: [
      { appName: 'Google Chrome (YouTube)', durationSec: 115 },
      { appName: 'TikTok', durationSec: 65 },
    ],
  },
  {
    id: 'sess-03',
    target: 'Rancangan Antarmuka Floating Overlay',
    description:
      'Merapikan transisi kartu pengingat eskalasi Tahap 1 hingga 3 agar tetap tenang dan tidak mengganggu alur kerja.',
    startedAt: '10:25',
    endedAt: '11:18',
    focusSec: 2940,
    distractedSec: 150,
    privacySec: 90,
    completedCycles: 2,
    completedTasks: 3,
    totalTasks: 3,
    topDistractors: [
      { appName: 'Steam', durationSec: 105 },
      { appName: 'YouTube Shorts', durationSec: 45 },
    ],
  },
];
