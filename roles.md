# Agent Ollie — Roles & System Context

## 🤖 Apa itu Agent Ollie?

Agent Ollie adalah **personal computer agent** yang berjalan di background pada PC lokal. Agent ini menerima perintah melalui **WhatsApp** (via Baileys) dan menggunakan **LM Studio** (local LLM) sebagai otak untuk memahami perintah, kemudian mengeksekusi aksi di komputer.

---

## 🏗️ Arsitektur Sistem

```
WhatsApp (User)
    │
    ▼
┌──────────────┐
│   Baileys     │  ← WhatsApp Web API (headless)
│  (Receiver)   │
└──────┬───────┘
       │ incoming message
       ▼
┌──────────────┐
│  Express API  │  ← Port custom (4700)
│  (Orchestrator)│
└──────┬───────┘
       │ prompt + context
       ▼
┌──────────────┐
│  LM Studio    │  ← http://127.0.0.1:1234
│  (AI Brain)   │
└──────┬───────┘
       │ parsed intent + actions
       ▼
┌──────────────┐
│  PC Executor  │  ← child_process, fs, os modules
│  (Hands)      │
└──────────────┘
```

---

## 🎭 Roles

### 1. **Baileys — The Ears (Telinga)**
- Mendengarkan pesan masuk dari WhatsApp
- Memfilter pesan hanya dari nomor owner yang di-whitelist
- Meneruskan pesan teks ke Orchestrator
- Mengirim balasan hasil eksekusi kembali ke WhatsApp

### 2. **Express API — The Orchestrator (Otak Kecil)**
- Menerima pesan dari Baileys
- Memformat prompt dengan system context + user message
- Mengirim request ke LM Studio API
- Menerima response dari LM Studio
- Meneruskan intent/action ke PC Executor
- Menyediakan health check & status endpoint
- Port: `4700` (custom, tidak mengganggu development port lain)

### 3. **LM Studio — The Brain (Otak Besar)**
- Local LLM yang berjalan di `http://127.0.0.1:1234`
- Menerima prompt dan mengembalikan structured response
- Memahami intent pengguna (buka app, cek file, jalankan perintah, dll)
- API Endpoints yang digunakan:
  - `GET  /api/v1/models` — List available models
  - `POST /api/v1/chat` — Chat completion
  - `POST /api/v1/models/load` — Load a model
  - `POST /api/v1/models/download` — Download a model
  - `GET  /api/v1/models/download/status/:job_id` — Check download status

### 4. **PC Executor — The Hands (Tangan)**
- Mengeksekusi aksi di komputer berdasarkan parsed intent dari AI
- Kemampuan:
  - Membuka aplikasi
  - Menjalankan terminal command
  - Membaca/menulis file
  - Mengecek system info (CPU, RAM, disk, dll)
  - Screenshot desktop
  - Membuka URL di browser
- Semua aksi dibatasi oleh **whitelist** untuk keamanan

---

## 🔒 Security Rules

1. **Owner Only** — Hanya nomor WhatsApp owner yang boleh mengirim perintah
2. **Command Whitelist** — Tidak semua perintah diizinkan, ada daftar command yang diperbolehkan
3. **No Destructive Default** — Perintah berbahaya (format, delete system files) di-block secara default
4. **Local Only** — Semua komunikasi berjalan di localhost, tidak ada expose ke internet
5. **Rate Limiting** — Mencegah spam command

---

## ⚙️ Tech Stack

| Component       | Technology                    |
|-----------------|-------------------------------|
| Runtime         | Node.js (ES Module / CommonJS)|
| Framework       | Express.js                    |
| WhatsApp Client | @whiskeysockets/baileys       |
| AI Engine       | LM Studio (local API)         |
| PC Control      | child_process, fs, os         |
| Process Manager | PM2 / Windows Task Scheduler  |
| Port            | 4700                          |

---

## 🔄 Auto-Start Configuration

Agent Ollie harus otomatis menyala ketika PC di-restart. Opsi:
- **PM2** — `pm2 start src/index.js --name agent-ollie && pm2 save && pm2 startup`
- **Windows Task Scheduler** — Task yang menjalankan `npm start` saat login
- **Windows Service** — Via `node-windows` package

---

## 📁 Project Structure

```
agent-ollie/
├── src/
│   ├── index.js                 # Entry point - Express server bootstrap
│   ├── config/
│   │   ├── app.js               # App configuration (port, env)
│   │   ├── whitelist.js          # Allowed phone numbers & commands
│   │   └── lmstudio.js          # LM Studio API config
│   ├── services/
│   │   ├── whatsapp.service.js   # Baileys connection & message handler
│   │   ├── lmstudio.service.js   # LM Studio API client
│   │   └── executor.service.js   # PC command executor
│   ├── routes/
│   │   ├── index.js              # Route aggregator
│   │   ├── health.routes.js      # Health check endpoints
│   │   └── agent.routes.js       # Agent control endpoints
│   ├── controllers/
│   │   ├── health.controller.js  # Health & status logic
│   │   └── agent.controller.js   # Agent action logic
│   ├── middlewares/
│   │   ├── auth.middleware.js     # Owner verification
│   │   ├── rateLimit.middleware.js# Rate limiting
│   │   └── logger.middleware.js   # Request logging
│   ├── utils/
│   │   ├── logger.js             # Winston/custom logger
│   │   ├── prompt.js             # Prompt builder for LM Studio
│   │   └── helpers.js            # General helper functions
│   └── prompts/
│       └── system.prompt.js      # System prompt template for AI
├── logs/                         # Log files directory
├── auth/                         # Baileys auth state (auto-generated)
├── .env                          # Environment variables
├── .env.example                  # Environment template
├── .gitignore                    # Git ignore rules
├── roles.md                      # This file - project roles & context
├── phases.md                     # Implementation phases
├── package.json                  # Dependencies & scripts
└── README.md                     # Project documentation
```
