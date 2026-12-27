# ShieldMail AI — AI-Powered Spam Email Classifier

## 1. Project Introduction
**ShieldMail AI** is a complete, beginner-friendly machine-learning web application built with **Python**, **Scikit-learn**, and **Streamlit**. It classifies email messages as **SPAM DETECTED** or **LEGITIMATE EMAIL** in real time using Natural Language Processing (NLP) and a trained Multinomial Naive Bayes classifier, wrapped in a modern cybersecurity-themed analytics dashboard.

---

## 2. Problem Statement
Unsolicited spam, phishing links, and fraudulent financial lures clutter inboxes and expose users to security risks. Rule-based keyword filters are brittle and easy to bypass. A statistical NLP classifier learns word and phrase patterns from labeled examples and assigns calibrated probabilities to unseen messages.

---

## 3. Objectives
- Clean and normalize raw email text consistently for training and inference.
- Train a genuine, leakage-free **TF-IDF + Multinomial Naive Bayes** model on labeled spam/ham data.
- Persist the trained model and vectorizer with `joblib` for fast reuse.
- Provide an intuitive, dark-mode SaaS dashboard for single-email analysis, bulk CSV scanning, model performance inspection, and session history tracking.

---

## 4. Technologies Used
- **Python 3.10+** (verified on Python 3.12.3)
- **FastAPI & Uvicorn** — REST API backend and static web server
- **HTML5 / CSS3 / JavaScript (Chart.js & Lucide)** — Enterprise dark-mode SaaS UI
- **Pandas & NumPy** — Data loading, manipulation, and numerical operations
- **Scikit-learn** — `TfidfVectorizer`, `MultinomialNB`, `train_test_split`, and evaluation metrics
- **Joblib** — Model and vectorizer serialization

---

## 5. Machine Learning Methodology
1. **Text Preprocessing (`preprocessing.py`):** Converts text to lowercase, normalizes URLs (`url`) and email addresses (`emailaddr`), removes punctuation/special characters, and collapses extra whitespace.
2. **Stratified Train/Test Split (`train_model.py`):** Splits `data/spam_dataset.csv` (150 labeled messages: 75 spam, 75 ham) into **80% training (120)** and **20% testing (30)** *before* fitting the vectorizer to prevent data leakage.
3. **Feature Extraction:** Fits `TfidfVectorizer(stop_words="english", ngram_range=(1, 2), max_features=3000)` on the training split only.
4. **Classification:** Trains `MultinomialNB(alpha=1.0)` on the TF-IDF vectors.
5. **Evaluation (Held-Out Test Set):**
   - **Accuracy:** `86.67%`
   - **Precision (Spam):** `82.35%`
   - **Recall (Spam):** `93.33%`
   - **F1-Score (Spam):** `87.50%`
   - **Confusion Matrix:** `[[12, 3], [1, 14]]`

---

## 6. System Architecture

```text
spam-email-classifier/
├── app.py                     # Streamlit multi-page cybersecurity UI
├── train_model.py             # End-to-end training & evaluation pipeline
├── predict.py                 # Single-email & bulk CSV inference module
├── preprocessing.py           # Text cleaning & subject/body combination
├── requirements.txt           # Python dependencies
├── README.md                  # Project documentation
├── .streamlit/
│   └── config.toml            # Dark cybersecurity theme configuration
├── data/
│   └── spam_dataset.csv       # Labeled spam/ham training dataset
├── models/
│   ├── spam_model.pkl         # Saved MultinomialNB classifier
│   ├── tfidf_vectorizer.pkl   # Saved TfidfVectorizer
│   └── model_metrics.json     # Held-out test-set evaluation metrics
├── utils/
│   ├── __init__.py
│   ├── metrics.py             # Metric calculation & top informative words
│   └── visualizations.py      # Plotly & Matplotlib dark-mode charts
└── assets/
    └── logo.png               # Custom cybersecurity shield logo
```

---

## 7. Installation Instructions

1. Navigate to the project directory:
   ```bash
   cd "d:\spam email classifier\spam-email-classifier"
   ```
2. Install dependencies:
   ```bash
   python -m pip install -r requirements.txt
   ```

---

## 8. How to Run the Application

1. **Train the model** (generates `models/spam_model.pkl`, `models/tfidf_vectorizer.pkl`, and `models/model_metrics.json`):
   ```bash
   python train_model.py
   ```
2. **Launch the SENTINEL AI web app:**
   ```bash
   python app.py
   ```
3. Open **http://localhost:4000** in your browser.

---

## 9. Screenshots
The application includes six dedicated views accessible from the sidebar:
- **Dashboard:** Session KPI cards, spam/legitimate breakdown donut chart, confidence trend bar chart, and recent scan table.
- **Analyze Email:** Subject & body input, quick sample loaders, red/green prediction banners, and class probability breakdown.
- **Bulk Analysis:** CSV uploader, column mapper, batch prediction table, and downloadable CSV report.
- **Model Performance:** Test-set accuracy/precision/recall/F1, Matplotlib confusion matrix, dataset distribution, and top informative spam/ham words.
- **History:** Session audit log with timestamps and a Clear History button.
- **About Project:** Methodology and architecture reference.

---

## 10. Limitations
- The bundled `data/spam_dataset.csv` contains 150 curated demonstration examples. While it generalizes well to common spam and ham patterns, it is not a replacement for an enterprise-scale corpus (such as the Enron-Spam dataset or the UCI SMS Spam Collection).
- Predictions are based solely on text content (subject + body) and do not inspect email headers, SPF/DKIM/DMARC records, or attachments.

---

## 11. Future Enhancements
- Train on a larger public dataset (e.g., 5,000+ labeled emails) and compare Naive Bayes against Logistic Regression or LinearSVC.
- Add explainability highlighting which specific words in a user's email contributed most to the spam score.
- Persist classification history to a lightweight SQLite database across sessions.
