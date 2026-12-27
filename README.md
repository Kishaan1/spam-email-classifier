<div align="center">

<!-- Self-Hosted Animated Hero Banner -->
<img src="./spam-email-classifier/assets/hero-banner.svg" width="100%" alt="SENTINEL AI Hero Banner" />

<br /><br />

<!-- Unclipped Dynamic Typing SVG -->
<a href="https://github.com/Kishaan1/spam-email-classifier">
  <img src="https://readme-typing-svg.demolab.com?font=Plus+Jakarta+Sans&weight=600&size=20&duration=3200&pause=1000&color=FF5A2C&center=true&vCenter=true&repeat=true&width=900&height=45&lines=Offline+TF-IDF+%2B+Multinomial+Naive+Bayes+Classification;Bulk+CSV+Batch+Scanning+with+Live+Progress+%26+Exports;Optional+AI+Security+Explanations+(Gemini%2C+OpenAI%2C+Claude%2C+Groq)" alt="SENTINEL AI Key Value Propositions" />
</a>

<!-- Shields.io Badges -->
<p align="center">
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/FLASK-WEB_FRAMEWORK-000000?style=for-the-badge&logo=flask&logoColor=white" alt="Flask" />
  <img src="https://img.shields.io/badge/SCIKIT--LEARN-ML_PIPELINE-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white" alt="scikit-learn" />
  <img src="https://img.shields.io/badge/PANDAS-DATA_PROCESSING-150458?style=for-the-badge&logo=pandas&logoColor=white" alt="Pandas" />
  <br />
  <img src="https://img.shields.io/badge/NumPy-Arrays-013243?style=for-the-badge&logo=numpy&logoColor=white" alt="NumPy" />
  <img src="https://img.shields.io/badge/Chart.js-Analytics-FF6384?style=for-the-badge&logo=chartdotjs&logoColor=white" alt="Chart.js" />
  <img src="https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge" alt="MIT License" />
</p>

<!-- Quick Navigation Bar -->
<p align="center">
  <a href="#visual-demo"><strong>Visual Demo</strong></a> &nbsp;·&nbsp;
  <a href="#key-features"><strong>Key Features</strong></a> &nbsp;·&nbsp;
  <a href="#architecture"><strong>Architecture</strong></a> &nbsp;·&nbsp;
  <a href="#quick-start"><strong>Quick Start</strong></a>
</p>

</div>

---

## Visual Demo

<div align="center">
  <img src="./spam-email-classifier/assets/presentation-demo.gif" alt="SENTINEL AI 8-Slide Presentation Walkthrough" width="90%" />
  <br />
  <sub><em>Auto-advancing 8-slide walkthrough of SENTINEL AI: Problem Statement, Dual ML/AI Architecture, Real-Time &amp; Bulk CSV Scanning, and Measured Evaluation Metrics.</em></sub>
</div>

### 📸 Application Screenshots

<table width="100%">
  <tr>
    <td width="50%" align="center">
      <img src="./spam-email-classifier/assets/screenshot-1.png" alt="SENTINEL AI Landing Page" width="100%" />
      <br />
      <strong>Landing Page</strong><br />
      <sub>RedSun-inspired hero with layered product preview &amp; quick CTAs</sub>
    </td>
    <td width="50%" align="center">
      <img src="./spam-email-classifier/assets/screenshot-2.png" alt="Security Overview Dashboard" width="100%" />
      <br />
      <strong>Security Overview Dashboard</strong><br />
      <sub>Real-time KPIs, classification analytics, mode status &amp; activity</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./spam-email-classifier/assets/screenshot-3.png" alt="3-Step Email Threat Scanner" width="100%" />
      <br />
      <strong>3-Step Email Threat Scanner</strong><br />
      <sub>Live TF-IDF + MultinomialNB verdict, confidence &amp; signal words</sub>
    </td>
    <td width="50%" align="center">
      <img src="./spam-email-classifier/assets/screenshot-4.png" alt="Model Intelligence Dashboard" width="100%" />
      <br />
      <strong>Model Intelligence Dashboard</strong><br />
      <sub>Held-out test Accuracy, Precision, Recall, F1 &amp; Confusion Matrix</sub>
    </td>
  </tr>
</table>

---

## Key Features

| Module | Capabilities | Mode |
| :--- | :--- | :--- |
| **3-Step Email Scanner** | Guided `Input → Analysis → Result` flow returning `SPAM` / `NOT SPAM`, model confidence %, risk level, and log-odds signal words. | Standard &amp; AI |
| **Dual Analysis Engine** | **Standard ML** runs 100% offline with zero API key. **AI-Enhanced** adds external AI security reasoning with automatic fallback on failure. | Hybrid |
| **Bulk CSV Analysis** | Validates `.csv` uploads (max 10 MB / 2,000 rows), maps columns, tracks live batch progress, paginates results, and exports `CSV` / `JSON` / `Summary`. | Standard &amp; AI |
| **Security Overview** | Real-time KPIs, classification trend &amp; risk distribution charts, mode status, model health, and searchable recent activity. | Live Telemetry |
| **Model Intelligence** | Displays held-out test metrics (`86.67%` Accuracy, `82.35%` Precision, `93.33%` Recall, `87.50%` F1-Score), Confusion Matrix, and one-click retraining. | Local ML |
| **Universal API Settings** | Auto-detects **Gemini** (`AIza...` / `AQ....`), **OpenAI** (`sk-...`), **Claude** (`sk-ant-...`), **Groq** (`gsk_...`), **OpenRouter** (`sk-or-...`), or custom endpoints in `.env`. | Optional AI |

---

<a id="architecture"></a>
## System Workflow & Architecture

```mermaid
flowchart LR
    U["👤 Web UI<br/>(Single & Bulk Input)"] --> API["⚙️ Flask API<br/>(app.py & bulk_service.py)"]
    API --> PRE["🧹 Preprocessing<br/>(Clean & Normalize Text)"]
    PRE --> ML["🧠 Local ML<br/>(TF-IDF + MultinomialNB)"]
    ML --> RES["📊 Results & History<br/>(Verdict, Confidence & Export)"]
    API -.->|Optional AI Mode| AI["✨ External AI<br/>(Gemini / OpenAI / Claude)"]
    AI -.->|Fallback on Error| ML
```

---

## Quick Start

```bash
git clone https://github.com/Kishaan1/spam-email-classifier.git
cd spam-email-classifier/spam-email-classifier
python -m pip install -r requirements.txt
python train_model.py
python app.py
```

Open **[http://localhost:4000](http://localhost:4000)** in your browser and click **Get Started** to open the **SENTINEL AI** workspace.

<details>
<summary><strong>🔐 Environment Variables (<code>.env.example</code> — Optional AI Mode)</strong></summary>

Standard ML Analysis requires **no API key**. To enable optional AI-Enhanced Analysis, copy `.env.example` to `.env` or configure it inside **Settings → Store AI API Key**:

```env
SENTINEL_AI_PROVIDER=gemini
SENTINEL_AI_MODEL=gemini-2.0-flash
SENTINEL_AI_KEY=your_api_key_here
```

</details>

<details>
<summary><strong>📡 REST API Endpoints Reference</strong></summary>

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Check server &amp; local ML model status |
| `POST` | `/api/analyze` | Classify a single email (`mode`: `"standard"` or `"ai"`) |
| `POST` | `/api/bulk/inspect` | Validate uploaded CSV and suggest column mapping |
| `POST` | `/api/bulk/start` | Start Standard ML or controlled AI-Enhanced bulk job |
| `GET` | `/api/bulk/jobs/<job_id>` | Poll live batch progress and results |
| `GET` | `/api/bulk/jobs/<job_id>/export` | Download bulk report (`?format=csv\|json\|summary`) |
| `GET` | `/api/model/metrics` | Retrieve held-out test metrics and top log-odds words |
| `GET` / `POST` / `DELETE` | `/api/settings/ai` | Read status, save, or delete backend AI API key |

</details>

<details>
<summary><strong>📁 Project Structure &amp; Measured Evaluation</strong></summary>

- **Dataset:** `data/spam_dataset.csv` (`150` labeled emails: `75` spam, `75` ham; `120` train / `30` test stratified split)
- **Vocabulary:** `1,555` TF-IDF unigram &amp; bigram features (`models/tfidf_vectorizer.pkl`)
- **Confusion Matrix (Test Set):** `TN: 12`, `FP: 3`, `FN: 1`, `TP: 14`

```text
spam-email-classifier/
├── app.py                 # Flask REST API & SPA routes
├── train_model.py         # Leakage-free TF-IDF + MultinomialNB training
├── predict.py             # Single-email & batch prediction module
├── preprocessing.py       # Text cleaning & normalization
├── bulk_service.py        # CSV validation, batch worker & exports
├── ai_service.py          # Optional multi-provider AI client
├── requirements.txt       # Python dependencies
├── .env.example           # Optional AI configuration template
├── data/spam_dataset.csv  # Labeled training dataset
├── models/                # Serialized model, vectorizer & metrics JSON
├── static/                # index.html, styles.css, app.js
└── assets/                # logo.png & hero-banner.svg
```

</details>
