"""
train_model.py
--------------
Trains the TF-IDF + Multinomial Naive Bayes spam classifier on data/spam_dataset.csv,
evaluates it on a strictly separated test set to prevent data leakage,
and saves the trained model, vectorizer, and evaluation metrics.
"""

import json
from pathlib import Path
from typing import Any, Dict

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB

from preprocessing import clean_text
from utils.metrics import compute_classification_metrics

# Project paths resolved relative to this file so scripts work from any CWD
BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "spam_dataset.csv"
MODELS_DIR = BASE_DIR / "models"
MODEL_PATH = MODELS_DIR / "spam_model.pkl"
VECTORIZER_PATH = MODELS_DIR / "tfidf_vectorizer.pkl"
METRICS_PATH = MODELS_DIR / "model_metrics.json"


def train_and_save_model(
    data_path: Path = DATA_PATH,
    test_size: float = 0.2,
    random_state: int = 42,
) -> Dict[str, Any]:
    """
    Execute the full machine learning training and evaluation pipeline.
    """
    if not data_path.exists():
        raise FileNotFoundError(
            f"Dataset not found at '{data_path}'. Please ensure spam_dataset.csv exists."
        )

    # 1. Load labeled dataset
    df = pd.read_csv(data_path)
    if "message" not in df.columns or "label" not in df.columns:
        raise ValueError("Dataset must contain 'message' and 'label' columns.")

    df = df.dropna(subset=["message", "label"]).copy()
    df["label"] = df["label"].astype(str).str.strip().str.lower()
    df = df[df["label"].isin(["spam", "ham"])]

    if len(df) < 10:
        raise ValueError("Dataset is too small to train and evaluate a classifier.")

    # 2. Clean and preprocess text
    df["cleaned_message"] = df["message"].apply(clean_text)
    df = df[df["cleaned_message"].str.len() > 0]

    # 3. Split into training and testing sets BEFORE fitting TF-IDF (prevents data leakage)
    X_train, X_test, y_train, y_test = train_test_split(
        df["cleaned_message"],
        df["label"],
        test_size=test_size,
        random_state=random_state,
        stratify=df["label"],
    )

    # 4. Fit TF-IDF Vectorizer only on training text
    vectorizer = TfidfVectorizer(
        stop_words="english",
        ngram_range=(1, 2),
        max_features=3000,
    )
    X_train_vec = vectorizer.fit_transform(X_train)
    X_test_vec = vectorizer.transform(X_test)

    # 5. Train Multinomial Naive Bayes classifier
    model = MultinomialNB(alpha=1.0)
    model.fit(X_train_vec, y_train)

    # 6. Evaluate on the held-out test set
    y_pred = model.predict(X_test_vec)
    metrics = compute_classification_metrics(y_test, y_pred)

    # Add dataset summary statistics
    label_counts = df["label"].value_counts().to_dict()
    metrics["dataset_total"] = int(len(df))
    metrics["train_size"] = int(len(X_train))
    metrics["test_size"] = int(len(X_test))
    metrics["spam_count"] = int(label_counts.get("spam", 0))
    metrics["ham_count"] = int(label_counts.get("ham", 0))
    metrics["vocabulary_size"] = int(len(vectorizer.vocabulary_))

    # 7. Save trained model, vectorizer, and metrics
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    joblib.dump(vectorizer, VECTORIZER_PATH)
    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    return metrics


if __name__ == "__main__":
    results = train_and_save_model()
    print("--- Training Complete ---")
    print(f"Dataset Size : {results['dataset_total']} (Train: {results['train_size']}, Test: {results['test_size']})")
    print(f"Accuracy     : {results['accuracy']:.2%}")
    print(f"Precision    : {results['precision']:.2%}")
    print(f"Recall       : {results['recall']:.2%}")
    print(f"F1-Score     : {results['f1_score']:.2%}")
    print(f"Confusion Mx : {results['confusion_matrix']}")
    print(f"Saved model  : {MODEL_PATH}")
    print(f"Saved TF-IDF : {VECTORIZER_PATH}")
