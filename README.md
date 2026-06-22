# 🤖 Agent Ollie

> Personal computer agent — controlled via WhatsApp, powered by local LLM.

## Overview

Agent Ollie adalah personal assistant yang berjalan di background PC. Kamu bisa mengirim perintah melalui WhatsApp, dan Agent Ollie akan mengeksekusi perintah tersebut di komputermu menggunakan AI lokal (LM Studio).

## Tech Stack

| Component       | Technology                    |
|-----------------|-------------------------------|
| Runtime         | Node.js + Express             |
| WhatsApp Client | @whiskeysockets/baileys       |
| AI Engine       | LM Studio (local API)         |
| PC Control      | child_process, fs, os         |
| Process Manager | PM2                           |
| Port            | 4700                          |

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org) v18+
- [LM Studio](https://lmstudio.ai) running at `http://127.0.0.1:1234`
- A loaded LLM model in LM Studio

### Installation

```bash
# Clone or navigate to project directory
cd agent-ollie

# Install dependencies
npm install

# Setup environment
cp .env.example .env
# Edit .env with your configuration:
#   OWNER_PHONE=628xxxxxxxxxx  (your WhatsApp number)
#   LMSTUDIO_DEFAULT_MODEL=your-model-name
```

### Development

```bash
npm run dev
```

Server starts at `http://localhost:4700`. A QR code will appear in the terminal — scan it with WhatsApp to connect.

### Production (PM2)

```bash
# One-click install (Windows)
scripts\install.bat

# Or manually:
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
```

### Auto-Start on Boot

```bash
# Windows (run as Admin)
npm install -g pm2-windows-startup
pm2-startup install
pm2 save
```

## Configuration

Edit `.env` file:

```env
NODE_ENV=production
PORT=4700
LMSTUDIO_BASE_URL=http://127.0.0.1:1234
LMSTUDIO_DEFAULT_MODEL=google/gemma-4-e4b
OWNER_PHONE=628xxxxxxxxxx
LOG_LEVEL=info
```

## API Endpoints

| Method | Endpoint                              | Description                |
|--------|---------------------------------------|----------------------------|
| GET    | `/health`                             | Server health & status     |
| GET    | `/agent/models`                       | List LM Studio models      |
| POST   | `/agent/chat`                         | Send chat message to AI    |
| POST   | `/agent/models/load`                  | Load a model               |
| POST   | `/agent/models/download`              | Download a model           |
| GET    | `/agent/models/download/status/:id`   | Check download progress    |
| GET    | `/agent/system-info`                  | System information         |
| POST   | `/agent/execute`                      | Execute PC action (auth)   |

## WhatsApp Commands (Natural Language)

Just chat naturally with Agent Ollie:

- **"Buka Chrome"** → Opens Google Chrome
- **"Info sistem"** → Shows CPU, RAM, disk info
- **"Screenshot layarku"** → Takes a desktop screenshot
- **"Buka google.com"** → Opens URL in browser
- **"List file di Desktop"** → Lists Desktop files
- **"Halo, apa kabar?"** → General conversation

## PM2 Management

```bash
pm2 status              # Check status
pm2 logs agent-ollie    # View logs
pm2 restart agent-ollie # Restart
pm2 stop agent-ollie    # Stop
pm2 delete agent-ollie  # Remove
```

## Project Structure

```
agent-ollie/
├── src/
│   ├── index.js                  # Entry point
│   ├── config/
│   │   ├── app.js                # App config
│   │   ├── lmstudio.js           # LM Studio config
│   │   └── whitelist.js          # Security whitelist
│   ├── services/
│   │   ├── whatsapp.service.js   # Baileys WhatsApp client
│   │   ├── lmstudio.service.js   # LM Studio API client
│   │   └── executor.service.js   # PC command executor
│   ├── routes/
│   │   ├── index.js              # Route aggregator
│   │   ├── health.routes.js      # Health endpoints
│   │   └── agent.routes.js       # Agent endpoints
│   ├── controllers/
│   │   ├── health.controller.js  # Health logic
│   │   └── agent.controller.js   # Agent logic
│   ├── middlewares/
│   │   ├── auth.middleware.js    # Auth verification
│   │   ├── rateLimit.middleware.js # Rate limiting
│   │   └── logger.middleware.js  # Request logging
│   ├── utils/
│   │   ├── logger.js             # Custom logger
│   │   ├── prompt.js             # Prompt builder
│   │   └── helpers.js            # Helper functions
│   └── prompts/
│       └── system.prompt.js      # AI persona prompt
├── scripts/
│   ├── install.bat               # One-click installer
│   ├── start-agent.bat           # Start script
│   └── status.bat                # Status checker
├── logs/                         # Log files
├── auth/                         # WhatsApp auth state
├── ecosystem.config.js           # PM2 config
├── .env                          # Environment variables
├── roles.md                      # Architecture docs
├── phases.md                     # Implementation tracker
└── package.json                  # Dependencies
```

## Security

- **Owner-only** — Only messages from `OWNER_PHONE` are processed
- **Command whitelist** — Only allowed terminal commands can execute
- **Path restrictions** — File operations limited to Desktop/Documents/Downloads/PROJECT
- **Blocked commands** — Destructive commands (format, del /s, etc.) are always denied
- **Rate limiting** — 10 WhatsApp messages/minute, 100 API requests/15min
- **Local only** — All communication stays on localhost

## Documentation

- [roles.md](./roles.md) — Architecture & component roles
- [phases.md](./phases.md) — Implementation phases & progress

## License

ISC
