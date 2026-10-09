# WhatsApp Voice Note Reminder Bot

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=flat&logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-3-003B57?style=flat&logo=sqlite&logoColor=white)
![OpenAI Whisper](https://img.shields.io/badge/OpenAI-Whisper_API-412991?style=flat&logo=openai&logoColor=white)
![GPT-4o-mini](https://img.shields.io/badge/OpenAI-GPT--4o--mini-10A37F?style=flat&logo=openai&logoColor=white)
![WhatsApp](https://img.shields.io/badge/WhatsApp-web.js-25D366?style=flat&logo=whatsapp&logoColor=white)
![Gunadarma University](https://img.shields.io/badge/Research-Universitas_Gunadarma-blue?style=flat)

Automated task extraction and reminder scheduling bot based on WhatsApp voice notes. Developed as the primary research artifact for a Scientific Paper (Penulisan Ilmiah) in Informatics at Gunadarma University.

Read the complete academic paper summary: [`SCIENTIFIC_PAPER.md`](SCIENTIFIC_PAPER.md).

## Architecture

```text
+-------------------------------------------------------------+
| User (WhatsApp Client)                                      |
|   - Sends Voice Note (.ogg) or Text Command                 |
+------------------------------|------------------------------+
                               |
                               v
+-------------------------------------------------------------+
| WhatsApp Bot Engine (Node.js & whatsapp-web.js)             |
|                                                             |
|   1. Audio Pipeline     : FFmpeg (OGG to 16 kHz Mono WAV)   |
|   2. Speech-to-Text     : OpenAI Whisper API (whisper-1)    |
|   3. NLU Extraction     : GPT-4o-mini (structured JSON)     |
|   4. User Verification  : Interactive WhatsApp Poll         |
|   5. Scheduling         : node-schedule (tiered alerts)     |
|   6. Local Persistence  : SQLite via better-sqlite3         |
+-------------------------------------------------------------+
```

## Research Evaluation & Benchmarks

Tested on a dataset of 198 Indonesian voice notes across 25 student participants:

| Metric | Result | Description |
| --- | --- | --- |
| Average WER | 5.04% | Word Error Rate on Indonesian speech |
| Zero-Error Transcriptions | 81.8% | 162 out of 198 voice notes had 0% WER |
| Average F1-Score | 40.07% | Task title, date, and deadline extraction |
| Average End-to-End Latency | 3.89 s | From voice note receipt to poll confirmation |
| System Usability Scale (SUS) | 75.2 / 100 | Grade B (Above Average) across 15 evaluators |

## Quick Start

### Prerequisites
- Node.js 18+ and npm
- FFmpeg installed in system PATH
- Chrome / Chromium (required by Puppeteer / whatsapp-web.js)
- OpenAI API Key

### Installation

```bash
git clone git@github.com:azrahudaya/penulisanilmiah.git
cd penulisanilmiah
npm install
cp .env.example .env
```

Configure `.env`:

```env
OPENAI_API_KEY=your_api_key_here
TIMEZONE=Asia/Jakarta
ADMIN_PHONE=628xxxxxxxxxx
DASHBOARD_PASSWORD=your_secure_password
ADMIN_SESSION_SECRET=your_random_32_character_secret_string
```

Run tests and start the bot:

```bash
npm test
npm start
```

Scan the WhatsApp QR code displayed in the terminal to connect.

To launch the separate local admin dashboard:

```bash
npm run admin
```

The web dashboard runs at `http://127.0.0.1:3000`.

## Bot Commands

```text
help                     # Show command reference
list                     # Display active reminders
done <id>                # Mark a reminder as completed
delete <id>              # Remove a reminder
reschedule <id> <date>   # Change reminder deadline (YYYY-MM-DD HH:mm)
profile                  # View current user profile
editdata                 # Update profile information
deletedata confirm       # Erase user data and consent record
```

## Repository Structure

```text
penulisanilmiah/
├── admin/               # Web dashboard (Express, authentication, metrics)
├── deploy/              # Deployment references (Nginx, PM2)
├── docs/                # Project data handling and privacy boundaries
├── src/                 # Bot source code (audio, nlp, scheduler, db, poll)
├── test/                # Unit and regression test suites
├── SCIENTIFIC_PAPER.md  # Complete academic paper synthesis
└── README.md            # Project documentation
```

## Academic Reference

- **Author:** Azra Hudaya (NPM: 50423244)
- **Institution:** Informatics, Faculty of Industrial Technology, Gunadarma University
- **Advisor:** Dr. Ari Rosemalatriasari, ST., MMSI.
- **Defense Date:** August 24, 2026

## License

This software is released under the academic terms specified in [`LICENSE.md`](LICENSE.md).
