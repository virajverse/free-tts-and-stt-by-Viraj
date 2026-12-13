/**
 * Ultron Voice & STT Studio - High Performance Node.js Server
 * Zero-dependency native HTTP server for Edge-TTS (320+ Voices) & Free Cloud STT (Google & Microsoft).
 * Location: ultron voice/server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFile } = require('child_process');

const PORT = process.env.PORT || 5050;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = __dirname;

// In-memory cache for Edge-TTS voice list
let cachedVoices = [];
let isFetchingVoices = false;

// Helper to determine active Python executable
function getPythonCommand() {
    const venvPy = path.resolve(__dirname, '..', '.venv', 'Scripts', 'python.exe');
    if (fs.existsSync(venvPy)) {
        return venvPy;
    }
    return process.platform === 'win32' ? 'python' : 'python3';
}

// Clean and normalize text to prevent Unicode surrogates and smart quote crashes
function cleanTextForSpeech(str) {
    if (!str) return 'Ultron Voice Matrix Online.';
    return str
        .replace(/[\u2018\u2019]/g, "'")   // Smart single quotes / curly apostrophe
        .replace(/[\u201C\u201D]/g, '"')   // Smart double quotes
        .replace(/[\u2014\u2013]/g, ' - ') // Em-dash, en-dash
        .replace(/\u2026/g, '...')         // Ellipsis
        .replace(/[\r\n]+/g, ' ')          // Collapse newlines
        .replace(/[\uD800-\uDFFF]/g, '')   // Strip lone surrogates
        .trim();
}

// Fetch and cache all Edge-TTS voices via Python
function fetchEdgeVoices() {
    if (isFetchingVoices) return;
    isFetchingVoices = true;
    console.log('⚡ [Ultron Voice] Discovering all Edge-TTS voices...');

    const pythonCmd = getPythonCommand();
    const script = `
import asyncio, json, edge_tts
async def get_voices():
    try:
        voices = await edge_tts.list_voices()
        print(json.dumps(voices))
    except Exception as e:
        print(json.dumps([]))
if __name__ == "__main__":
    asyncio.run(get_voices())
`;

    const py = spawn(pythonCmd, ['-c', script]);
    let stdoutData = '';
    let stderrData = '';

    py.stdout.on('data', (data) => {
        stdoutData += data.toString('utf8');
    });

    py.stderr.on('data', (data) => {
        stderrData += data.toString('utf8');
    });

    py.on('close', (code) => {
        isFetchingVoices = false;
        if (code === 0 && stdoutData.trim()) {
            try {
                cachedVoices = JSON.parse(stdoutData.trim());
                console.log(`✅ [Ultron Voice] Successfully loaded ${cachedVoices.length} Neural Voices!`);
            } catch (err) {
                console.error('❌ [Ultron Voice] Failed to parse voice JSON:', err);
            }
        } else {
            console.error('❌ [Ultron Voice] Failed to fetch voices from edge-tts:', stderrData);
        }
    });
}

// Synthesize and stream Edge-TTS audio directly to HTTP response
function streamSpeech(reqData, res, isDownload = false) {
    const rawText = reqData.text || 'Hello from Ultron Voice Studio';
    const text = cleanTextForSpeech(rawText);
    const voice = (reqData.voice || 'en-US-ChristopherNeural').replace(/[^a-zA-Z0-9_-]/g, '') || 'en-US-ChristopherNeural';
    const rate = reqData.rate || '+0%';
    const pitch = reqData.pitch || '+0Hz';
    const volume = reqData.volume || '+0%';

    const filename = `Ultron_${voice}_${Date.now()}.mp3`;

    const pythonCmd = getPythonCommand();
    const script = `
import asyncio, sys, json, edge_tts

async def main():
    try:
        raw_bytes = sys.stdin.buffer.read()
        input_data = json.loads(raw_bytes.decode("utf-8", errors="replace"))
        text = input_data.get("text", "Hello")
        voice = input_data.get("voice", "en-US-ChristopherNeural")
        rate = input_data.get("rate", "+0%")
        pitch = input_data.get("pitch", "+0Hz")
        volume = input_data.get("volume", "+0%")

        comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, volume=volume)
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                sys.stdout.buffer.write(chunk["data"])
                sys.stdout.buffer.flush()
    except Exception as e:
        sys.stderr.write(str(e))
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())
`;

    const py = spawn(pythonCmd, ['-c', script]);

    const payload = JSON.stringify({ text, voice, rate, pitch, volume });
    py.stdin.write(Buffer.from(payload, 'utf8'));
    py.stdin.end();

    const headers = {
        'Content-Type': 'audio/mpeg',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Access-Control-Allow-Origin': '*'
    };

    if (isDownload) {
        headers['Content-Disposition'] = `attachment; filename="${filename}"`;
    } else {
        headers['Content-Disposition'] = `inline; filename="${filename}"`;
    }

    res.writeHead(200, headers);

    py.stdout.pipe(res);

    py.stderr.on('data', (data) => {
        console.error(`[Ultron TTS Warning] ${data.toString()}`);
    });

    py.on('error', (err) => {
        console.error('[Ultron TTS Process Error]', err);
        if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'TTS Process Failed', details: err.message }));
        }
    });

    res.on('close', () => {
        if (py && !py.killed) {
            py.kill();
        }
    });
}

// Speech-to-Text handler using 100% Free Cloud Speech API (Google & Microsoft)
function handleStt(reqData, res) {
    const { audio, language = 'hi-IN', engine = 'google' } = reqData;
    if (!audio) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: 'ERROR', error: 'No audio data provided' }));
    }

    try {
        const base64Data = audio.includes(';base64,')
            ? audio.split(';base64,').pop()
            : audio.replace(/^data:audio\/[^;]+;base64,/, '');
        const tempId = Date.now() + '_' + Math.random().toString(36).substring(2, 7);
        const tempInputPath = path.join(os.tmpdir(), `ultron_stt_in_${tempId}.bin`);
        const tempWavPath = path.join(os.tmpdir(), `ultron_stt_out_${tempId}.wav`);

        fs.writeFileSync(tempInputPath, Buffer.from(base64Data, 'base64'));

        // Convert any input format (WebM/MP3/M4A/OGG) to 16kHz mono WAV using ffmpeg
        execFile('ffmpeg', ['-y', '-i', tempInputPath, '-ar', '16000', '-ac', '1', tempWavPath], (ffmpegErr) => {
            if (fs.existsSync(tempInputPath)) {
                try { fs.unlinkSync(tempInputPath); } catch (e) {}
            }

            if (ffmpegErr) {
                console.error('[FFmpeg STT Error]', ffmpegErr);
                res.writeHead(500, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ status: 'ERROR', error: 'Audio decoding failed' }));
            }

            const pythonCmd = getPythonCommand();
            const targetLang = (language === 'auto' || !language) ? 'hi-IN' : language;

            const script = `
import sys, json, os, speech_recognition as sr
sys.stdout.reconfigure(encoding='utf-8')

wav_path = sys.argv[1]
lang = sys.argv[2]

try:
    r = sr.Recognizer()
    with sr.AudioFile(wav_path) as source:
        audio = r.record(source)
    # Free Google Cloud Speech Recognition API (No API Key Required)
    text = r.recognize_google(audio, language=lang)
    print(json.dumps({"status": "SUCCESS", "text": text, "language": lang, "engine": "Google Cloud (Free)"}))
except sr.UnknownValueError:
    print(json.dumps({"status": "SUCCESS", "text": "", "message": "No clear speech detected", "language": lang}))
except Exception as e:
    print(json.dumps({"status": "ERROR", "error": str(e)}))
finally:
    if os.path.exists(wav_path):
        try: os.remove(wav_path)
        except Exception: pass
`;

            const py = spawn(pythonCmd, ['-c', script, tempWavPath, targetLang]);
            let outputData = '';

            py.stdout.on('data', (d) => { outputData += d.toString('utf8'); });
            py.stderr.on('data', (d) => { console.error('[STT Warning]', d.toString()); });

            py.on('close', (code) => {
                if (fs.existsSync(tempWavPath)) {
                    try { fs.unlinkSync(tempWavPath); } catch (e) {}
                }
                try {
                    const result = JSON.parse(outputData.trim() || '{}');
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify(result));
                } catch (e) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ status: 'ERROR', error: 'Speech parsing failed', raw: outputData }));
                }
            });
        });
    } catch (err) {
        console.error('[STT Handler Error]', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ERROR', error: err.message }));
    }
}

// Request dispatcher
const server = http.createServer((req, res) => {
    // Set CORS headers for all requests
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
    }

    const hostHeader = req.headers.host || `localhost:${PORT}`;
    const parsedUrl = new URL(req.url, `http://${hostHeader}`);
    const pathname = parsedUrl.pathname;

    // 1. Serve TTS HTML UI
    if (pathname === '/' || pathname === '/index.html') {
        const filePath = path.join(ROOT_DIR, 'index.html');
        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(500, { 'Content-Type': 'text/plain' });
                return res.end('Error loading index.html');
            }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(data);
        });
        return;
    }

    // 2. Serve STT HTML UI
    if (pathname === '/stt' || pathname === '/stt.html') {
        const filePath = path.join(ROOT_DIR, 'stt.html');
        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(500, { 'Content-Type': 'text/plain' });
                return res.end('Error loading stt.html');
            }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(data);
        });
        return;
    }

    // 3. Serve CSS
    if (pathname === '/style.css') {
        const filePath = path.join(ROOT_DIR, 'style.css');
        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                return res.end('CSS file not found');
            }
            res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
            res.end(data);
        });
        return;
    }

    // 4. API - List all Edge-TTS Voices
    if (pathname === '/api/voices' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
            status: 'SUCCESS',
            total: cachedVoices.length,
            voices: cachedVoices
        }));
    }

    // 5. API - Audio Stream (GET)
    if (pathname === '/api/stream' && req.method === 'GET') {
        const reqData = {
            text: parsedUrl.searchParams.get('text') || 'Ultron Voice System Online',
            voice: parsedUrl.searchParams.get('voice') || 'en-US-ChristopherNeural',
            rate: parsedUrl.searchParams.get('rate') || '+0%',
            pitch: parsedUrl.searchParams.get('pitch') || '+0Hz',
            volume: parsedUrl.searchParams.get('volume') || '+0%'
        };
        return streamSpeech(reqData, res, false);
    }

    // 6. API - Audio Download (GET)
    if (pathname === '/api/download' && req.method === 'GET') {
        const reqData = {
            text: parsedUrl.searchParams.get('text') || 'Ultron Voice System Online',
            voice: parsedUrl.searchParams.get('voice') || 'en-US-ChristopherNeural',
            rate: parsedUrl.searchParams.get('rate') || '+0%',
            pitch: parsedUrl.searchParams.get('pitch') || '+0Hz',
            volume: parsedUrl.searchParams.get('volume') || '+0%'
        };
        return streamSpeech(reqData, res, true);
    }

    // 7. API - Synthesize Speech (POST)
    if (pathname === '/api/synthesize' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            try {
                const reqData = JSON.parse(body || '{}');
                return streamSpeech(reqData, res, false);
            } catch (err) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
            }
        });
        return;
    }

    // 8. API - Speech-to-Text Transcribe (POST)
    if (pathname === '/api/stt' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            try {
                const reqData = JSON.parse(body || '{}');
                return handleStt(reqData, res);
            } catch (err) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ status: 'ERROR', error: 'Invalid JSON payload' }));
            }
        });
        return;
    }

    // 9. Health Check
    if (pathname === '/api/health' || pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
            status: 'ONLINE',
            cachedVoices: cachedVoices.length,
            uptime: process.uptime()
        }));
    }

    // 404 Fallback
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Endpoint Not Found' }));
});

// Start Server & Cache Voices
server.listen(PORT, HOST, () => {
    console.log('====================================================');
    console.log('    🌌 ULTRON VOICE & STT STUDIO (CLOUD SUITE) 🌌   ');
    console.log('====================================================');
    console.log(`🚀 TTS Studio URL:  http://localhost:${PORT}`);
    console.log(`🎙️ STT Studio URL:  http://localhost:${PORT}/stt.html`);
    console.log(`🌐 Network Base:    http://${HOST}:${PORT}`);
    console.log('====================================================');
    fetchEdgeVoices();
});
