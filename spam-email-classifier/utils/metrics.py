"""
utils/metrics.py
----------------
Evaluation metric helpers for the Spam Email Classifier.
Computes accuracy, precision, recall, F1-score, confusion matrix,
and extracts the most informative spam/ham words from Multinomial Naive Bayes.
"""

from typing import Any, Dict, List, Tuple
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)


def compute_classification_metrics(y_true: Any, y_pred: Any) -> Dict[str, Any]:
    """
    Compute standard binary classification metrics with 'spam' as the positive class.
    """
    accuracy = float(accuracy_score(y_true, y_pred))
    precision = float(precision_score(y_true, y_pred, pos_label="spam", zero_division=0))
    recall = float(recall_score(y_true, y_pred, pos_label="spam", zero_division=0))
    f1 = float(f1_score(y_true, y_pred, pos_label="spam", zero_division=0))
    cm = confusion_matrix(y_true, y_pred, labels=["ham", "spam"]).tolist()

    return {
        "accuracy": accuracy,
        "precision": precision,
        "recall": recall,
        "f1_score": f1,
        "confusion_matrix": cm,
        "labels": ["ham", "spam"],
    }


def get_top_informative_words(
    model: Any,
    vectorizer: Any,
    top_n: int = 12,
) -> Tuple[List[Tuple[str, float]], List[Tuple[str, float]]]:
    """
    Extract the most informative words for 'spam' and 'ham' using the
    log-probability ratio from the trained Multinomial Naive Bayes model.

    Returns:
        (top_spam_words, top_ham_words) where each item is (word, score).
    """
    feature_names = vectorizer.get_feature_names_out()
    classes = list(model.classes_)

    if "spam" not in classes or "ham" not in classes:
        return [], []

    spam_idx = classes.index("spam")
    ham_idx = classes.index("ham")

    # Log-odds difference: higher positive value -> stronger spam indicator
    log_odds = model.feature_log_prob_[spam_idx] - model.feature_log_prob_[ham_idx]

    top_spam_indices = np.argsort(log_odds)[-top_n:][::-1]
    top_ham_indices = np.argsort(log_odds)[:top_n]

    top_spam_words = [
        (str(feature_names[i]), float(log_odds[i])) for i in top_spam_indices
    ]
    top_ham_words = [
        (str(feature_names[i]), float(abs(log_odds[i]))) for i in top_ham_indices
    ]

    return top_spam_words, top_ham_words


def explain_email_tokens(
    cleaned_text: str,
    model: Any,
    vectorizer: Any,
    top_n: int = 8,
) -> Tuple[List[Tuple[str, float]], List[Tuple[str, float]]]:
    """
    Identify which tokens present in a specific email pushed the Naive Bayes
    prediction toward 'spam' vs 'ham'.
    """
    if not cleaned_text:
        return [], []

    classes = list(model.classes_)
    if "spam" not in classes or "ham" not in classes:
        return [], []

    spam_idx = classes.index("spam")
    ham_idx = classes.index("ham")
    log_odds = model.feature_log_prob_[spam_idx] - model.feature_log_prob_[ham_idx]

    vec = vectorizer.transform([cleaned_text])
    nonzero_indices = vec.nonzero()[1]
    feature_names = vectorizer.get_feature_names_out()

    spam_signals = []
    ham_signals = []
    for idx in nonzero_indices:
        score = float(log_odds[idx])
        term = str(feature_names[idx])
        if score > 0.15:
            spam_signals.append((term, score))
        elif score < -0.15:
            ham_signals.append((term, abs(score)))

    spam_signals.sort(key=lambda x: x[1], reverse=True)
    ham_signals.sort(key=lambda x: x[1], reverse=True)
    return spam_signals[:top_n], ham_signals[:top_n]

