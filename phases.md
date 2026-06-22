# Agent Ollie — Implementation Phases

> ⚠️ **UNTUK DEVELOPER**: Eksekusi setiap phase secara berurutan. Jangan loncat phase.
> Setiap phase harus di-test sebelum lanjut ke phase berikutnya.

---

## Phase 1: Foundation & Server Setup
**Goal**: Express server berjalan di port 4700 dengan basic health check.

### Tasks:
- [x] Install dependencies: `express`, `dotenv`, `cors`, `morgan`
- [x] Install dev dependencies: `nodemon`
- [x] Buat file `.env` dan `.env.example`
- [x] Buat file `.gitignore`
- [x] Buat `src/config/app.js` — load environment variables
- [x] Buat `src/utils/logger.js` — simple logger (console + file)
- [x] Buat `src/middlewares/logger.middleware.js` — request logging
- [x] Buat `src/routes/health.routes.js` — GET `/health` endpoint
- [x] Buat `src/controllers/health.controller.js` — return server status, uptime, memory
- [x] Buat `src/routes/index.js` — route aggregator
- [x] Buat `src/index.js` — Express bootstrap, mount routes, start server
- [x] Buat `README.md` — basic project documentation

### Acceptance Criteria:
- `npm run dev` → server running di port 4700
- `GET http://localhost:4700/health` → returns JSON `{ status: "ok", uptime: ..., memory: ... }`
- Logs muncul di console dan file `logs/app.log`

### Dependencies yang diinstall:
```bash
npm install express dotenv cors morgan
npm install -D nodemon
```

---

## Phase 2: LM Studio Integration
**Goal**: Bisa berkomunikasi dengan LM Studio local API.

### Tasks:
- [x] Buat `src/config/lmstudio.js` — LM Studio API base URL, default model
- [x] Buat `src/services/lmstudio.service.js`:
  - `listModels()` — GET `/api/v1/models`
  - `chat(messages)` — POST `/v1/chat/completions` (OpenAI-compatible)
  - `loadModel(modelId)` — POST `/api/v1/models/load`
  - `downloadModel(modelId)` — POST `/api/v1/models/download`
  - `getDownloadStatus(jobId)` — GET `/api/v1/models/download/status/:job_id`
- [x] Buat `src/prompts/system.prompt.js` — system prompt template yang mendefinisikan persona Agent Ollie
- [x] Buat `src/utils/prompt.js` — prompt builder (format messages untuk chat API)
- [x] Buat `src/routes/agent.routes.js`:
  - `GET /agent/models` — list models
  - `POST /agent/chat` — manual chat test endpoint
  - `POST /agent/models/load` — load model
- [x] Buat `src/controllers/agent.controller.js` — handle agent routes

### Acceptance Criteria:
- `GET http://localhost:4700/agent/models` → returns list models dari LM Studio
- `POST http://localhost:4700/agent/chat` dengan body `{ "message": "Halo" }` → returns AI response
- Error handling jika LM Studio tidak aktif → proper error message

### Catatan:
- Gunakan native `fetch` (Node 18+) atau install `axios` jika prefer
- Pastikan LM Studio berjalan sebelum test

---

## Phase 3: PC Executor (The Hands)
**Goal**: Agent bisa menjalankan aksi di komputer secara aman.

### Tasks:
- [x] Buat `src/config/whitelist.js`:
  - Daftar command yang diizinkan (buka app, system info, screenshot, dll)
  - Daftar path yang diizinkan untuk file operations
  - Daftar aplikasi yang bisa dibuka
- [x] Buat `src/services/executor.service.js`:
  - `runCommand(cmd)` — jalankan terminal command (dengan whitelist check)
  - `openApp(appName)` — buka aplikasi
  - `getSystemInfo()` — return CPU, RAM, disk usage
  - `readFile(path)` — baca file (dengan path whitelist)
  - `writeFile(path, content)` — tulis file (dengan path whitelist)
  - `openUrl(url)` — buka URL di browser default
  - `takeScreenshot()` — screenshot desktop (menggunakan package screenshot-desktop)
  - `listDirectory(path)` — list isi folder
- [x] Buat `src/middlewares/auth.middleware.js` — verify request source
- [x] Tambah routes di `agent.routes.js`:
  - `POST /agent/execute` — manual execute test endpoint
  - `GET /agent/system-info` — get system info

### Acceptance Criteria:
- `GET http://localhost:4700/agent/system-info` → returns system info JSON
- `POST /agent/execute` dengan `{ "action": "open_url", "params": { "url": "https://google.com" } }` → buka browser
- Command yang tidak di-whitelist → rejected dengan error message
- File access di luar allowed path → rejected

### Dependencies tambahan:
```bash
npm install screenshot-desktop
```

---

## Phase 4: WhatsApp Integration (Baileys)
**Goal**: Agent terhubung ke WhatsApp dan bisa menerima/mengirim pesan.

### Tasks:
- [x] Install Baileys: `npm install @whiskeysockets/baileys`
- [x] Install pendukung: `npm install qrcode-terminal pino`
- [x] Buat `src/services/whatsapp.service.js`:
  - `initWhatsApp()` — inisialisasi koneksi Baileys
  - QR code display di terminal untuk pairing
  - Auto-reconnect pada disconnect
  - Auth state persistence di folder `auth/`
  - Message listener — hanya proses dari nomor owner
  - `sendMessage(jid, text)` — kirim pesan
- [x] Update `src/config/whitelist.js` — tambah `OWNER_PHONE` number
- [x] Update `.env` — tambah `OWNER_PHONE=628xxxxxxxxxx`
- [x] Buat message flow:
  1. Pesan masuk dari owner → extract text
  2. Kirim ke LM Studio service (chat)
  3. Parse AI response → determine action
  4. Jika ada action → execute via executor.service
  5. Kirim hasil kembali ke WhatsApp
- [x] Tambah WhatsApp status di health endpoint

### Acceptance Criteria:
- Server start → QR code muncul di terminal
- Scan QR → connected, pesan "Agent Ollie online 🤖" dikirim ke owner
- Owner kirim pesan → AI response dikirim balik
- Owner kirim "info sistem" → Agent reply dengan system info
- Non-owner kirim pesan → ignored (tidak diproses)
- Reconnect otomatis jika koneksi putus

### Dependencies tambahan:
```bash
npm install @whiskeysockets/baileys qrcode-terminal pino
```

---

## Phase 5: AI Intent Parsing & Action Pipeline
**Goal**: AI bisa memahami perintah natural language dan map ke aksi PC.

### Tasks:
- [x] Update `src/prompts/system.prompt.js`:
  - Definisikan format response JSON yang structured
  - List semua available actions dengan parameter
  - Contoh mapping: "buka chrome" → `{ action: "open_app", params: { app: "chrome" } }`
- [x] Buat intent parser (integrated in `whatsapp.service.js` → `processAiResponse()`):
  - Parse AI response → extract action object
  - Validate action against whitelist
  - Handle multi-step actions
- [x] Update `src/services/whatsapp.service.js`:
  - Integrate intent parser ke message flow
  - Format execution result untuk reply
  - Handle error gracefully dengan pesan user-friendly
- [x] Buat action mapping yang comprehensive:
  - `open_app` — Buka aplikasi (Chrome, VSCode, Explorer, dll)
  - `run_command` — Jalankan command di terminal
  - `system_info` — Info CPU, RAM, disk
  - `screenshot` — Ambil screenshot
  - `open_url` — Buka URL di browser
  - `read_file` — Baca isi file
  - `write_file` — Tulis ke file
  - `list_dir` — List isi folder
  - `search_file` — Cari file
  - `general_chat` — Respon percakapan biasa (tanpa aksi)

### Acceptance Criteria:
- "Buka Chrome" → Chrome terbuka, reply "Chrome sudah dibuka ✅"
- "Berapa RAM yang terpakai?" → reply dengan info RAM
- "Screenshot layarku" → screenshot diambil, reply konfirmasi
- "Halo, apa kabar?" → reply percakapan biasa (tanpa aksi)
- Perintah ambigu → AI minta klarifikasi
- Perintah berbahaya → ditolak dengan penjelasan

---

## Phase 6: Rate Limiting, Logging & Error Handling
**Goal**: Production-ready error handling dan monitoring.

### Tasks:
- [x] Buat `src/middlewares/rateLimit.middleware.js`:
  - Rate limit per nomor WhatsApp (misal: 10 pesan/menit) — built into whatsapp.service.js
  - Rate limit untuk API endpoints — express-rate-limit
- [x] Enhance `src/utils/logger.js`:
  - Log rotation (jangan sampai log file terlalu besar)
  - Separate log files: `app.log`, `error.log`, `whatsapp.log`
  - Timestamp formatting
- [x] Buat global error handler middleware
- [x] Tambah try-catch di semua async operations
- [x] Buat `src/utils/helpers.js`:
  - Sanitize input
  - Format bytes, uptime, dll
  - Timeout wrapper untuk external calls

### Acceptance Criteria:
- Spam 20 pesan dalam 1 menit → rate limit active, reply "Terlalu banyak pesan, coba lagi nanti"
- LM Studio down → proper error reply ke WhatsApp
- Log files terpisah dan readable
- Tidak ada unhandled promise rejection

### Dependencies tambahan:
```bash
npm install express-rate-limit winston
```

---

## Phase 7: Auto-Start & Deployment
**Goal**: Agent otomatis berjalan saat PC restart.

### Tasks:
- [x] Opsi A — **PM2** (Recommended):
  - Install PM2 global: `npm install -g pm2`
  - Buat `ecosystem.config.js` untuk PM2
  - Setup: `pm2 start ecosystem.config.js`
  - Save: `pm2 save`
  - Auto-start: `pm2-startup` (Windows: gunakan `pm2-windows-startup`)
- [x] Opsi B — **Windows Task Scheduler** (Alternative):
  - Buat `scripts/start-agent.bat` — batch file untuk start
  - Setup Task Scheduler untuk run saat user login
- [x] Buat `scripts/install.bat` — one-click install script
- [x] Buat `scripts/status.bat` — cek status agent
- [x] Update README.md dengan installation & deployment guide

### Acceptance Criteria:
- Restart PC → Agent Ollie otomatis berjalan
- WhatsApp tetap connected setelah restart (auth state preserved)
- `pm2 status` atau status script → menunjukkan agent running
- `pm2 logs agent-ollie` → bisa lihat logs

### Dependencies tambahan:
```bash
npm install -g pm2
npm install pm2-windows-startup -g
```

---

## Phase 8: Polish & Additional Features (Optional)
**Goal**: Quality of life improvements.

### Tasks:
- [ ] Dashboard web sederhana di `/dashboard`:
  - Status WhatsApp connection
  - Last messages log
  - System resource monitor
  - Model info dari LM Studio
- [ ] Conversation memory:
  - Simpan context percakapan recent
  - Kirim sebagai chat history ke LM Studio
- [ ] Scheduled tasks:
  - "Ingatkan aku jam 3 sore" → timer-based reminder via WhatsApp
- [ ] File sharing:
  - Terima file dari WhatsApp → save ke PC
  - Kirim file dari PC → via WhatsApp
- [ ] Multi-model support:
  - Switch model via WhatsApp command
  - "Pakai model yang lebih ringan"

### Acceptance Criteria:
- Dashboard accessible di `http://localhost:4700/dashboard`
- Conversation context maintained across messages
- Scheduled reminders work correctly

---

## 📋 Phase Summary

| Phase | Nama                        | Status  | Dependencies                          |
|-------|-----------------------------|---------|---------------------------------------|
| 1     | Foundation & Server Setup   | ✅ DONE | express, dotenv, cors, morgan         |
| 2     | LM Studio Integration       | ✅ DONE | -                                     |
| 3     | PC Executor (The Hands)     | ✅ DONE | screenshot-desktop                    |
| 4     | WhatsApp Integration        | ✅ DONE | baileys, qrcode-terminal, pino        |
| 5     | AI Intent Parsing           | ✅ DONE | -                                     |
| 6     | Rate Limiting & Logging     | ✅ DONE | express-rate-limit                    |
| 7     | Auto-Start & Deployment     | ✅ DONE | pm2                                   |
| 8     | Polish & Features           | ⬜ TODO | -                                     |

---

> 💡 **Tips untuk Developer:**
> - Selalu test setiap phase sebelum lanjut
> - Pastikan LM Studio berjalan saat test Phase 2+
> - Backup folder `auth/` agar tidak perlu scan QR ulang
> - Gunakan `.env` untuk semua konfigurasi, jangan hardcode
> - Commit setiap selesai 1 phase
