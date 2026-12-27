"""
predict.py
----------
Loads the saved TF-IDF vectorizer and Multinomial Naive Bayes model
to classify single emails or bulk CSV DataFrames.
"""

import json
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import joblib
import pandas as pd

from preprocessing import clean_text, combine_subject_and_body

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
MODEL_PATH = MODELS_DIR / "spam_model.pkl"
VECTORIZER_PATH = MODELS_DIR / "tfidf_vectorizer.pkl"
METRICS_PATH = MODELS_DIR / "model_metrics.json"


class ModelNotFoundError(FileNotFoundError):
    """Raised when the trained model or vectorizer file is missing."""


def load_artifacts() -> Tuple[Any, Any]:
    """
    Load the trained MultinomialNB model and TfidfVectorizer from disk.
    """
    if not MODEL_PATH.exists() or not VECTORIZER_PATH.exists():
        raise ModelNotFoundError(
            "Trained model files not found. Please run 'python train_model.py' first."
        )

    model = joblib.load(MODEL_PATH)
    vectorizer = joblib.load(VECTORIZER_PATH)
    return model, vectorizer


def load_saved_metrics() -> Optional[Dict[str, Any]]:
    """
    Load saved evaluation metrics JSON if available.
    """
    if not METRICS_PATH.exists():
        return None
    with open(METRICS_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def predict_email(
    body: str,
    subject: str = "",
    model: Any = None,
    vectorizer: Any = None,
) -> Dict[str, Any]:
    """
    Classify a single email message using the trained ML model.

    Raises:
        ValueError: If both subject and body are empty or clean to empty text.
        ModelNotFoundError: If model artifacts are missing.
    """
    combined = combine_subject_and_body(subject, body)
    if not combined:
        raise ValueError("Please enter an email subject or message body to analyze.")

    cleaned = clean_text(combined)
    if not cleaned:
        raise ValueError(
            "The entered text contains no analyzable words after preprocessing."
        )

    if model is None or vectorizer is None:
        model, vectorizer = load_artifacts()

    features = vectorizer.transform([cleaned])
    predicted_label = str(model.predict(features)[0])
    probabilities = model.predict_proba(features)[0]

    classes = list(model.classes_)
    spam_prob = float(probabilities[classes.index("spam")]) if "spam" in classes else 0.0
    ham_prob = float(probabilities[classes.index("ham")]) if "ham" in classes else 0.0
    confidence = max(spam_prob, ham_prob)

    return {
        "label": predicted_label,
        "display_label": "SPAM DETECTED" if predicted_label == "spam" else "LEGITIMATE EMAIL",
        "confidence": confidence,
        "spam_probability": spam_prob,
        "ham_probability": ham_prob,
        "cleaned_text": cleaned,
    }


def predict_bulk(
    df: pd.DataFrame,
    text_column: str,
    subject_column: Optional[str] = None,
    model: Any = None,
    vectorizer: Any = None,
) -> pd.DataFrame:
    """
    Classify all rows in a DataFrame and return a new DataFrame with prediction columns.
    """
    if text_column not in df.columns:
        raise ValueError(f"Column '{text_column}' was not found in the uploaded CSV.")

    if model is None or vectorizer is None:
        model, vectorizer = load_artifacts()

    classes = list(model.classes_)
    spam_idx = classes.index("spam") if "spam" in classes else 1

    results = []
    for _, row in df.iterrows():
        raw_body = "" if pd.isna(row[text_column]) else str(row[text_column])
        raw_subject = ""
        if subject_column and subject_column in df.columns and not pd.isna(row[subject_column]):
            raw_subject = str(row[subject_column])

        combined = combine_subject_and_body(raw_subject, raw_body)
        cleaned = clean_text(combined)

        if not cleaned:
            results.append({
                "Prediction": "Invalid / Empty",
                "Confidence (%)": 0.0,
                "Spam Probability (%)": 0.0,
            })
            continue

        features = vectorizer.transform([cleaned])
        pred = str(model.predict(features)[0])
        probs = model.predict_proba(features)[0]
        confidence = float(max(probs)) * 100.0
        spam_prob = float(probs[spam_idx]) * 100.0

        results.append({
            "Prediction": "Spam" if pred == "spam" else "Not Spam",
            "Confidence (%)": round(confidence, 1),
            "Spam Probability (%)": round(spam_prob, 1),
        })

    result_df = df.copy().reset_index(drop=True)
    pred_df = pd.DataFrame(results)
    return pd.concat([result_df, pred_df], axis=1)
