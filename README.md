# 🌌 FREE TTS & STT STUDIO

> **100% Free Cloud-Powered Speech Suite (Zero API Keys & Zero GPU/RAM Load)**  
> High-Definition Neural Text-to-Speech (322+ Edge-TTS Voices) & Instant Speech-to-Text (Google & Microsoft Cloud) with zero setup friction.

---

## 🌟 Key Highlights

- ⚡ **Neural TTS Studio (`index.html`):**
  - **322+ Free Neural Voices** in 80+ languages/locales (Hindi, English, Hinglish, Japanese, Spanish, German, French, etc.).
  - Real-time **Speed / Rate** (`0.5x` to `2.0x`), **Pitch** (`-50Hz` to `+50Hz`), and **Volume** controls.
  - Direct in-browser streaming player + 1-Click MP3 Download.
  - Search, filter by gender (`♂ Male` / `♀ Female`), and bookmark favorite voices.

- 🎙️ **Cloud STT Studio (`stt.html`):**
  - **100% Free Cloud Speech-to-Text (No API Key Required)** using Google Cloud Free Speech API & Microsoft WebSpeech.
  - **Live Microphone Input:** Glowing mic with real-time waveform equalizer and live speech transcription.
  - **Audio File Drag & Drop:** Transcribe any `.mp3`, `.wav`, `.m4a`, `.webm`, `.ogg`, `.flac` audio.
  - **1-Click Bridge to TTS:** Send transcribed text directly to the TTS generator to speak it in any voice.

- 🚀 **1-Command Setup (`package.json`):**
  - Just run `npm run setup` and all required dependencies are installed automatically!

---

## 💻 Fresh Laptop Setup Guide (Zero to Running in 2 Minutes)

If you are setting this up on a fresh laptop or PC, follow these steps:

### Step 1: Install Basic Runtimes (If Not Already Installed)

1. **Node.js (v18 or newer):**  
   Download from: [https://nodejs.org/](https://nodejs.org/)
2. **Python (v3.10 or newer):**  
   Download from: [https://www.python.org/downloads/](https://www.python.org/downloads/)  
   *(⚠️ Check the box **"Add Python to PATH"** during installation).*
3. **FFmpeg (For STT Audio Format Conversion):**  
   - Windows: `winget install Gyan.FFmpeg`
   - Mac: `brew install ffmpeg`
   - Linux: `sudo apt update && sudo apt install -y ffmpeg`

---

### Step 2: Install Dependencies (Only 1 Command!)

Open your terminal in this folder and run:

```bash
npm run setup
```

*(This automatically installs `edge-tts` and `SpeechRecognition` via `requirements.txt`).*

---

### Step 3: Start the Server

```bash
npm start
```
*(Or `node server.js`)*

---

### Step 4: Open in Your Browser

- ⚡ **Free TTS Studio (Text-to-Speech):**  
  👉 **[http://localhost:5050](http://localhost:5050)**

- 🎙️ **Free STT Studio (Speech-to-Text):**  
  👉 **[http://localhost:5050/stt.html](http://localhost:5050/stt.html)**

---

## 🛠️ Complete REST API Reference

The server exposes clean REST endpoints that can be integrated into any application, bot, or frontend:

| Endpoint | Method | Payload / Query | Description |
| :--- | :--- | :--- | :--- |
| `/api/voices` | `GET` | None | Returns JSON list of all 322+ Neural voices with metadata. |
| `/api/synthesize` | `POST` | `{ "text": "...", "voice": "hi-IN-MadhurNeural", "rate": "+0%", "pitch": "+0Hz" }` | Returns binary MP3 audio stream directly (`audio/mpeg`). |
| `/api/stream` | `GET` | `?text=Hello&voice=en-US-ChristopherNeural` | Direct streaming URL for `<audio src="...">` HTML tags. |
| `/api/download` | `GET` | `?text=Hello&voice=en-US-ChristopherNeural` | Streams MP3 with download attachment header. |
| `/api/stt` | `POST` | `{ "audio": "data:audio/mp3;base64,...", "language": "hi-IN", "engine": "google" }` | Transcribes audio to text via free cloud API. |
| `/api/health` | `GET` | None | Returns server health and loaded voice count. |

---

## 📂 Project Structure

```
ultron voice/
├── package.json       # Automated dependency setup & start scripts
├── requirements.txt   # Python dependencies (edge-tts, SpeechRecognition)
├── server.js          # Native Node.js Server (Edge-TTS streaming + Free Cloud STT API)
├── index.html         # ⚡ Free Neural TTS Studio (322+ Voices & Live Tuning)
├── stt.html           # 🎙️ Free Cloud STT Studio (Live Mic & Audio File Transcriber)
├── style.css          # Premium Dark Glassmorphism Stylesheet & Equalizers
└── README.md          # Setup Guide & Documentation
```

---

## ❓ Troubleshooting & FAQs

1. **"python" or "pip" is not recognized:**
   - Make sure Python is added to your system's PATH.
2. **Microphone permission blocked:**
   - Click "Allow" on the browser microphone popup for `localhost`.
3. **Port 5050 is occupied:**
   - Run on another port: `PORT=8080 npm start`.
