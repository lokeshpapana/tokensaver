# TokenSaver — Text and Code to PNG

![Version](https://img.shields.io/badge/version-2.1.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Deploy](https://img.shields.io/badge/deploy-Render%20%7C%20Vercel-purple)

**An interactive demo that renders text and code as PNG pages for use with vision-capable language models.**

Token estimates are heuristic comparisons, not provider billing quotes. Actual image-token usage varies by model and provider. Avoid entering secrets or sensitive text in the demo.

---

## 🚀 Live Demo

| Service | URL | Status |
|---------|-----|--------|
| **Frontend (Vercel)** | [tokensaver.vercel.app](https://tokensaver.vercel.app) | [![Vercel](https://vercelbadge.vercel.app/api/lokeshpapana/tokensaver)](https://vercel.com/lokeshpapana/tokensaver) |
| **Backend (Render)** | [tokensaver.onrender.com](https://tokensaver.onrender.com) | [![Render](https://img.shields.io/render/deployed/lokeshpapana/tokensaver)](https://dashboard.render.com/web/srv-tokensaver) |
| **API Docs** | [tokensaver.onrender.com/docs](https://tokensaver.onrender.com/docs) | 📖 |

Check that these hosted links are currently available before sharing them; local checks do not verify external deployments.

---

## ✨ Demo Features

| Feature | Description |
|---------|-------------|
| **Instant sample** | Run a built-in example without preparing input |
| **Text and code input** | Paste content or load supported plain-text files |
| **Image preview** | Inspect the actual generated PNG page(s) in the browser |
| **PNG and ZIP downloads** | Save the first page or download every generated page |
| **Approximate token comparison** | Compare text and image estimates; model billing may differ |
| **Responsive interface** | Try the demo on desktop or mobile |

---

## 📦 Quick Deploy (Free Tier)

### 1. Optional Firebase Backend Setup

The public browser demo does not require Firebase client credentials or sign-in. Configure Firebase only if you intend to enable the backend's authenticated features.

1. Create project at [Firebase Console](https://console.firebase.google.com)
2. Enable **Authentication** → Email/Password, Google, Anonymous
3. Enable **Firestore Database** → Start in test mode
4. Get config: Project Settings → General → Web app

### 2. Backend → Render
```bash
# Render.com → New Web Service → Connect this repo
# Root Directory: backend/
# Build: cd frontend && npm install && npm run build && cd ../backend && pip install -r requirements.txt
# Start: cd backend && gunicorn app:app --workers 4 --bind 0.0.0.0:$PORT
```
**Environment Variables:**
| Key | Value |
|-----|-------|
| `FIREBASE_DEV_MODE` | `false` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | (paste full service account JSON) |

Use the Render Blueprint settings in `render.yaml`: the service root is `backend/`, so the build command is `pip install -r requirements.txt` and the start command is `gunicorn app:app --workers 4 --worker-class uvicorn.workers.UvicornWorker --bind 0.0.0.0:$PORT`.

### 3. Frontend → Vercel
```bash
# Vercel.com → New Project → Import this repo
# Root Directory: frontend/
```
**Environment Variables:**
| Key | Value |
|-----|-------|
| `PUBLIC_API_BASE` | `https://your-backend.onrender.com/api` |

The browser demo sends anonymous API requests and does not require Firebase client credentials or sign-in.

---

## 🏃 Run the Demo Locally

```powershell
# Terminal 1: backend
Set-Location backend
$env:FIREBASE_DEV_MODE = "true"
python -m uvicorn app:app --reload --port 8000

# Terminal 2: frontend
Set-Location frontend
Copy-Item .env.example .env
npm ci
npm run dev
```

For deployment later, see [`DEPLOY.md`](DEPLOY.md); deployment is not needed to try the local demo.

---

## 📊 Rate Limits (per hour)

| Tier | Requests | File Size | Text Chars | Batch Files |
|------|----------|-----------|------------|-------------|
| Anonymous | 20 | 5MB | 1M | 5 |
| Free | 100 | 10MB | 50M | 20 |
| Pro | 500 | 50MB | 200M | 50 |

---

## 🧪 Backend Tests

```bash
cd backend
python -m pip install -r requirements-dev.txt
python -m pytest
```

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | Astro, TypeScript, JSZip |
| **Backend** | FastAPI, Python 3.11 |
| **Optional backend services** | Firebase Admin SDK, Firestore |
| **Deploy** | Render (API), Vercel (Static) |
| **Renderer** | PIL/Pillow, optimized PNG |

---

## 📄 License

MIT License - feel free to use, modify, and distribute.

---

## ⭐ Star History

If you find the demo useful, give it a star!

[![Star History Chart](https://api.star-history.com/svg?repos=lokeshpapana/tokensaver&type=Date)](https://star-history.com/#lokeshpapana/tokensaver&Date)