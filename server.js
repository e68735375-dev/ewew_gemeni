// Single-file server: serves UI and proxies requests to Gemini.
// Usage:
//   npm install express cors node-fetch
//   set GOOGLE_API_KEY=your_key
//   node server.js

const express = require('express');
const cors = require('cors');

// fetch: use built-in (Node 18+) or dynamically import node-fetch.
const fetch =
  global.fetch ||
  ((...args) => import('node-fetch').then(({ default: f }) => f(...args)));

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GOOGLE_API_KEY || '';
const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const API_VERSION = process.env.GEMINI_API_VERSION || 'v1';
const MODEL_OPTIONS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-lite-001',
];

if (!API_KEY) {
  console.warn('GOOGLE_API_KEY is not set. Set env var before running.');
}

const modelOptionsHtml = MODEL_OPTIONS.map(
  (m) => `<option value="${m}" ${m === DEFAULT_MODEL ? 'selected' : ''}>${m}</option>`
).join('\n');

const HTML = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Чат с Gemini</title>
  <style>
    :root {
      --bg: #111;
      --panel: #1b1b1b;
      --stroke: #2a2a2a;
      --text: #f6f7fb;
      --muted: #a1a1aa;
      --accent: #e5e7eb;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: var(--bg);
      color: var(--text);
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      display: grid;
      grid-template-columns: 260px 1fr;
      grid-template-rows: 1fr;
    }
    aside {
      background: #0e0e0e;
      border-right: 1px solid var(--stroke);
      padding: 16px 12px;
      display: grid;
      gap: 14px;
      align-content: start;
    }
    .brand { font-weight: 700; color: var(--text); margin-bottom: 8px; }
    .chat-list { display: grid; gap: 6px; }
    .chat-item {
      padding: 10px 12px;
      border-radius: 10px;
      background: #161616;
      border: 1px solid var(--stroke);
      color: var(--text);
      font-size: 14px;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .chat-item:hover { background: #1f1f1f; }
    .chat-item.active { background: #222; border-color: #333; }
    .chat-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .chat-count { color: var(--muted); font-size: 12px; }
    .new-chat {
      padding: 10px 12px;
      border-radius: 10px;
      background: #222;
      color: var(--text);
      border: 1px dashed var(--stroke);
      cursor: pointer;
      text-align: center;
      transition: background 0.15s ease;
    }
    .new-chat:hover { background: #262626; }
    main {
      display: grid;
      grid-template-rows: auto 1fr auto;
      min-height: 100vh;
    }
    header {
      padding: 14px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: linear-gradient(180deg, rgba(255,255,255,0.03), rgba(0,0,0,0));
      color: var(--muted);
      font-size: 14px;
    }
    header .title { color: var(--text); font-weight: 700; }
    .content {
      display: grid;
      place-items: center;
      padding: 24px 16px 120px;
    }
    .hero {
      display: grid;
      gap: 16px;
      justify-items: center;
      width: min(900px, 100%);
    }
    h1 {
      margin: 32px 0 4px;
      font-size: clamp(26px, 4vw, 34px);
      font-weight: 700;
      text-align: center;
    }
    .log {
      width: min(900px, 100%);
      display: grid;
      gap: 12px;
      margin-top: 18px;
    }
    .bubble {
      padding: 12px 14px;
      border-radius: 12px;
      background: #161616;
      border: 1px solid var(--stroke);
      color: var(--text);
      line-height: 1.5;
    }
    .bubble.bot { background: #1c1c1c; }
    .status {
      font-size: 13px;
      color: var(--muted);
      text-align: center;
      min-height: 18px;
    }
    .composer {
      position: sticky;
      bottom: 0;
      width: 100%;
      background: linear-gradient(180deg, rgba(17,17,17,0), #0f0f0f 40%);
      padding: 16px;
      display: grid;
      place-items: center;
    }
    .input-bar {
      width: min(900px, 100%);
      background: #1f1f1f;
      border: 1px solid var(--stroke);
      border-radius: 999px;
      display: flex;
      align-items: center;
      padding: 10px 14px;
      gap: 12px;
      box-shadow: 0 10px 26px rgba(0,0,0,0.38);
    }
    .icon {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      color: var(--muted);
      background: #242424;
      border: 1px solid var(--stroke);
      font-weight: 700;
    }
    select, input {
      background: transparent;
      border: none;
      outline: none;
      color: var(--text);
      font-family: inherit;
      font-size: 15px;
    }
    select {
      padding: 6px 8px;
      border-radius: 10px;
      background: #242424;
      border: 1px solid var(--stroke);
      color: var(--muted);
    }
    input {
      flex: 1;
      padding: 8px 10px;
    }
    button {
      border: none;
      outline: none;
      background: #303030;
      color: var(--accent);
      font-weight: 800;
      border-radius: 50%;
      width: 40px;
      height: 40px;
      cursor: pointer;
      transition: transform 0.1s ease, opacity 0.2s ease;
      display: grid;
      place-items: center;
      border: 1px solid var(--stroke);
    }
    button:active { transform: translateY(1px) scale(0.98); }
    button:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
    footer {
      padding: 12px 18px;
      text-align: center;
      color: var(--muted);
      font-size: 12px;
      border-top: 1px solid var(--stroke);
      background: #0f0f0f;
      grid-column: 1 / -1;
    }
  </style>
</head>
<body>
  <aside>
    <div class="brand">Chat Gemini</div>
    <div id="new-chat" class="new-chat">+ Новый чат</div>
    <div id="chat-list" class="chat-list"></div>
  </aside>
  <main>
    <header>
      <div class="title">Chat Gemini</div>
      <div>Модель по умолчанию: ${DEFAULT_MODEL}</div>
    </header>
    <div class="content">
    <div class="hero">
      <h1>Чем я могу помочь?</h1>
      <div id="status" class="status">Готово к отправке</div>
      <div id="log" class="log" aria-live="polite"></div>
    </div>
  </div>
    <div class="composer">
      <div class="input-bar">
        <div class="icon">+</div>
        <select id="model" aria-label="Модель">
          ${modelOptionsHtml}
        </select>
        <input id="message" placeholder="Спросите что-нибудь..." aria-label="Сообщение">
        <button id="send" type="button">⏎</button>
      </div>
    </div>
  </main>
  <footer>Gemini через ваш бэкенд · /api/chat · ключ хранится на сервере</footer>

  <script>
    const ENDPOINT = '/api/chat';
    const input = document.getElementById('message');
    const modelSelect = document.getElementById('model');
    const sendBtn = document.getElementById('send');
    const statusEl = document.getElementById('status');
    const logEl = document.getElementById('log');
    const chatListEl = document.getElementById('chat-list');
    const newChatBtn = document.getElementById('new-chat');

    let chats = [];
    let activeChatId = null;

    const createChat = (title = 'Новый чат') => {
      const id = Date.now().toString();
      const chat = { id, title, messages: [] };
      chats.unshift(chat);
      activeChatId = id;
      renderChatList();
      renderMessages();
    };

    const renderChatList = () => {
      chatListEl.innerHTML = '';
      chats.forEach((chat) => {
        const item = document.createElement('div');
        item.className = 'chat-item' + (chat.id === activeChatId ? ' active' : '');
        const titleEl = document.createElement('div');
        titleEl.className = 'chat-title';
        titleEl.textContent = chat.title;
        const countEl = document.createElement('div');
        countEl.className = 'chat-count';
        countEl.textContent = chat.messages.length;
        item.appendChild(titleEl);
        item.appendChild(countEl);
        item.addEventListener('click', () => {
          activeChatId = chat.id;
          renderChatList();
          renderMessages();
        });
        chatListEl.appendChild(item);
      });
    };

    const renderMessages = () => {
      logEl.innerHTML = '';
      const chat = chats.find((c) => c.id === activeChatId);
      if (!chat) return;
      chat.messages.forEach((m) => {
        const bubble = document.createElement('div');
        bubble.className = 'bubble ' + m.role;
        bubble.textContent = m.text;
        logEl.appendChild(bubble);
      });
      logEl.scrollTo({ top: logEl.scrollHeight, behavior: 'smooth' });
    };

    const setStatus = (text, state = '') => {
      statusEl.textContent = text;
      statusEl.dataset.state = state;
    };

    const appendMessage = (who, text) => {
      const chat = chats.find((c) => c.id === activeChatId);
      if (!chat) return;
      chat.messages.push({ role: who === 'user' ? 'user' : 'bot', text });
      renderMessages();
    };

    const sendMessage = async () => {
      const text = (input.value || '').trim();
      if (!text) return;
      appendMessage('user', text);
      input.value = '';
      input.focus();
      sendBtn.disabled = true;
      setStatus('Отправляем на сервер...', 'busy');
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, model: modelSelect.value }),
        });
        if (!res.ok) {
          const msg = await res.text();
          throw new Error(msg || 'Ошибка сети');
        }
        const data = await res.json();
        appendMessage('bot', data.text || 'Нет ответа от модели.');
        setStatus('Готово', 'ok');
      } catch (err) {
        console.error(err);
        appendMessage('bot', 'Не удалось получить ответ: ' + err.message);
        setStatus('Ошибка', 'err');
      } finally {
        sendBtn.disabled = false;
      }
    };

    sendBtn.addEventListener('click', sendMessage);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendMessage();
      }
    });

    newChatBtn.addEventListener('click', () => {
      createChat('Новый чат');
    });

    // init
    createChat('Новый чат');
  </script>
</body>
</html>`;

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/models', (_req, res) => res.json({ models: MODEL_OPTIONS }));
app.get('/', (_req, res) => {
  res.type('html').send(HTML);
});

app.post('/api/chat', async (req, res) => {
  try {
    const userText = (req.body.text || '').toString().trim();
    if (!userText) return res.status(400).json({ text: 'Пустой запрос' });
    if (!API_KEY) return res.status(500).json({ text: 'GOOGLE_API_KEY не задан' });

    const requestedModel = (req.body.model || '').toString().trim();
    const modelToUse = requestedModel || DEFAULT_MODEL;
    const url =
      `https://generativelanguage.googleapis.com/${API_VERSION}/models/${modelToUse}:generateContent?key=` +
      API_KEY;
    const body = {
      contents: [{ role: 'user', parts: [{ text: userText }] }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 512,
      },
    };

    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!upstream.ok) {
      const text = await upstream.text();
      console.error('Upstream error', upstream.status, text);
      return res.status(502).json({ text: 'Ошибка Gemini: ' + text });
    }

    const data = await upstream.json();
    let answer = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!answer) {
      const raw = JSON.stringify(data);
      console.error('Empty text in response. Payload:', raw);
      answer = `Модель ${modelToUse} не прислала текст. Полный ответ: ${raw}`;
    }
    return res.json({ text: answer });
  } catch (err) {
    console.error('Server error:', err);
    return res.status(500).json({ text: 'Сбой на сервере: ' + (err?.message || err) });
  }
});

app.listen(PORT, () => console.log('Server listening on http://localhost:' + PORT));
