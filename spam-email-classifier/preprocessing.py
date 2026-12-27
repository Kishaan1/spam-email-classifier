"""
preprocessing.py
----------------
Text cleaning and preparation utilities for the Spam Email Classifier.
Keeps preprocessing consistent between model training and live predictions.
"""

import re
from typing import Optional


def clean_text(text: Optional[str]) -> str:
    """
    Clean and normalize raw email text for TF-IDF vectorization.

    Steps:
    1. Handle None or non-string inputs safely.
    2. Convert text to lowercase.
    3. Replace URLs with a generic 'url' token so links are still represented.
    4. Replace email addresses with 'emailaddr'.
    5. Remove punctuation and special characters (keep letters, numbers, spaces).
    6. Collapse multiple spaces into a single space.
    """
    if text is None or not isinstance(text, str):
        return ""

    # Convert to lowercase for uniform matching
    text = text.lower().strip()

    # Replace URLs and email addresses with normalized tokens
    text = re.sub(r"https?://\S+|www\.\S+", " url ", text)
    text = re.sub(r"\S+@\S+", " emailaddr ", text)

    # Keep alphanumeric characters and spaces; remove punctuation/symbols
    text = re.sub(r"[^a-z0-9\s]", " ", text)

    # Collapse extra whitespace
    text = re.sub(r"\s+", " ", text).strip()
    return text


def combine_subject_and_body(subject: Optional[str], body: Optional[str]) -> str:
    """
    Combine an optional email subject and body into a single text string.
    """
    subj = (subject or "").strip()
    content = (body or "").strip()

    if subj and content:
        return f"{subj} {content}"
    return subj or content
