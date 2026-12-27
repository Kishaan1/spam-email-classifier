"""
bulk_service.py
---------------
Backend CSV validation, controlled batch processing (Standard ML & AI-Enhanced),
progress tracking, fallback recovery, session history, and report export.
"""

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
import io
import json
import threading
import time
from typing import Any, Dict, List, Optional
import uuid

import pandas as pd

from ai_service import analyze_with_ai, get_public_ai_status
from predict import load_artifacts
from preprocessing import clean_text, combine_subject_and_body
from utils.metrics import explain_email_tokens

MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_ROWS = 2000

_uploads: Dict[str, Dict[str, Any]] = {}
_jobs: Dict[str, Dict[str, Any]] = {}
_job_order: List[str] = []
_lock = threading.Lock()


def inspect_csv_upload(filename: str, raw_bytes: bytes) -> Dict[str, Any]:
    """Validate an uploaded CSV file and return column mapping suggestions & stats."""
    if not filename or not filename.lower().endswith(".csv"):
        raise ValueError("Invalid file format. Please upload a .csv file.")
    if len(raw_bytes) == 0:
        raise ValueError("The uploaded CSV file is empty.")
    if len(raw_bytes) > MAX_FILE_BYTES:
        raise ValueError("File exceeds the 10 MB limit. Please split into smaller batches.")

    df = None
    last_err = None
    for enc in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            df = pd.read_csv(io.BytesIO(raw_bytes), encoding=enc, on_bad_lines="skip")
            break
        except Exception as err:
            last_err = err

    if df is None:
        raise ValueError(f"Could not parse CSV file: {last_err}")
    if df.empty or len(df.columns) == 0:
        raise ValueError("The CSV file contains no rows or columns.")

    if len(df) > MAX_ROWS:
        df = df.iloc[:MAX_ROWS].copy()

    cols = [str(c) for c in df.columns]
    df.columns = cols

    msg_candidates = ["message", "text", "body", "email", "content"]
    subj_candidates = ["subject", "title", "header"]
    id_candidates = ["email_id", "id", "msg_id", "record_id"]

    msg_col = next((c for c in cols if c.strip().lower() in msg_candidates), cols[0])
    subj_col = next((c for c in cols if c.strip().lower() in subj_candidates), None)
    id_col = next((c for c in cols if c.strip().lower() in id_candidates), None)

    empty_count = int((df[msg_col].fillna("").astype(str).str.strip() == "").sum())
    # Count duplicate messages
    dup_count = int(df[msg_col].fillna("").astype(str).str.strip().duplicated().sum())

    upload_id = f"UPL-{uuid.uuid4().hex[:8].upper()}"
    _uploads[upload_id] = {
        "filename": filename,
        "df": df,
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }

    preview = df.head(3).fillna("").astype(str).to_dict(orient="records")
    return {
        "upload_id": upload_id,
        "filename": filename,
        "total_rows": int(len(df)),
        "columns": cols,
        "suggested_mapping": {
            "text_column": msg_col,
            "subject_column": subj_col or "",
            "id_column": id_col or "",
        },
        "empty_count": empty_count,
        "duplicates_count": dup_count,
        "preview": preview,
    }


def _risk_level(spam_prob_pct: float) -> str:
    if spam_prob_pct >= 75.0:
        return "High Risk"
    if spam_prob_pct >= 50.0:
        return "Elevated Risk"
    return "Low Risk"


def _classify_single_row_ml(
    row_idx: int,
    email_id: str,
    subject: str,
    body: str,
    model: Any,
    vectorizer: Any,
) -> Dict[str, Any]:
    """Run local TF-IDF + MultinomialNB classification on one row."""
    if not body or not body.strip():
        cleaned = ""
    else:
        combined = combine_subject_and_body(subject, body)
        cleaned = clean_text(combined)

    if not cleaned:
        return {
            "row": row_idx + 1,
            "email_id": email_id,
            "subject": subject or "(No Subject)",
            "message": body,
            "prediction": "Skipped",
            "label": "skipped",
            "confidence": 0.0,
            "spam_probability": 0.0,
            "ham_probability": 0.0,
            "risk_level": "N/A",
            "status": "Empty / Invalid",
            "ml_signals": [],
            "ai_status": "skipped",
            "ai_analysis": None,
            "ai_error": None,
        }

    features = vectorizer.transform([cleaned])
    pred = str(model.predict(features)[0])
    probs = model.predict_proba(features)[0]
    classes = list(model.classes_)
    spam_prob = float(probs[classes.index("spam")]) * 100.0 if "spam" in classes else 0.0
    ham_prob = float(probs[classes.index("ham")]) * 100.0 if "ham" in classes else 0.0
    conf = max(spam_prob, ham_prob)
    spam_tokens, ham_tokens = explain_email_tokens(cleaned, model, vectorizer, top_n=5)

    return {
        "row": row_idx + 1,
        "email_id": email_id,
        "subject": subject or "(No Subject)",
        "message": body,
        "prediction": "Spam" if pred == "spam" else "Not Spam",
        "label": pred,
        "confidence": round(conf, 1),
        "spam_probability": round(spam_prob, 1),
        "ham_probability": round(ham_prob, 1),
        "risk_level": _risk_level(spam_prob),
        "status": "Completed",
        "ml_signals": [t for t, _ in (spam_tokens if pred == "spam" else ham_tokens)],
        "ai_status": "pending",
        "ai_analysis": None,
        "ai_error": None,
    }


def start_bulk_job(
    upload_id: str,
    mode: str = "standard",
    text_column: Optional[str] = None,
    subject_column: Optional[str] = None,
    id_column: Optional[str] = None,
) -> Dict[str, Any]:
    """Create and launch a background bulk analysis job."""
    if upload_id not in _uploads:
        raise ValueError("Uploaded file session expired or not found. Please re-upload the CSV.")

    upload = _uploads[upload_id]
    df: pd.DataFrame = upload["df"]
    cols = list(df.columns)
    if not text_column or text_column not in cols:
        raise ValueError("Please select a valid email message column.")

    mode = "ai" if mode == "ai" else "standard"
    model, vectorizer = load_artifacts()

    job_id = f"BLK-{uuid.uuid4().hex[:6].upper()}"
    total = int(len(df))

    records: List[Dict[str, Any]] = []
    for idx, row in df.iterrows():
        raw_body = "" if pd.isna(row[text_column]) else str(row[text_column])
        raw_subj = ""
        if subject_column and subject_column in cols and not pd.isna(row[subject_column]):
            raw_subj = str(row[subject_column])
        raw_id = f"EML-{idx + 1:04d}"
        if id_column and id_column in cols and not pd.isna(row[id_column]) and str(row[id_column]).strip():
            raw_id = str(row[id_column]).strip()

        rec = _classify_single_row_ml(idx, raw_id, raw_subj, raw_body, model, vectorizer)
        if mode == "standard" and rec["ai_status"] == "pending":
            rec["ai_status"] = "not_requested"
        records.append(rec)

    job = {
        "job_id": job_id,
        "filename": upload["filename"],
        "mode": mode,
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "total": total,
        "processed": total if mode == "standard" else 0,
        "failed": sum(1 for r in records if r["label"] == "skipped"),
        "current_item": "" if mode == "standard" else "Starting AI batch...",
        "status": "completed" if mode == "standard" else "running",
        "ai_unavailable_reason": None,
        "results": records,
    }

    with _lock:
        _jobs[job_id] = job
        _job_order.insert(0, job_id)

    if mode == "ai":
        ai_status = get_public_ai_status()
        if not ai_status["configured"]:
            with _lock:
                job["status"] = "partial_fallback"
                job["ai_unavailable_reason"] = "No AI API key is configured. Completed local ML predictions; you can continue or configure a key."
                for r in job["results"]:
                    if r["ai_status"] == "pending":
                        r["ai_status"] = "unavailable"
                        r["ai_error"] = "No API key configured."
                job["processed"] = total
            return get_job_snapshot(job_id)

        t = threading.Thread(target=_run_ai_batch_worker, args=(job_id,), daemon=True)
        t.start()

    return get_job_snapshot(job_id)


def _run_ai_batch_worker(job_id: str) -> None:
    """Process valid rows through AI-Enhanced Analysis with concurrency limit & retry."""
    job = _jobs[job_id]
    pending_indices = [i for i, r in enumerate(job["results"]) if r["ai_status"] == "pending"]
    skipped_count = sum(1 for r in job["results"] if r["ai_status"] == "skipped")

    with _lock:
        job["processed"] = skipped_count

    def _analyze_one(idx: int) -> Dict[str, Any]:
        rec = job["results"][idx]
        last_err = None
        for attempt in range(2):
            try:
                ai_res = analyze_with_ai(
                    subject=rec["subject"],
                    body=rec["message"],
                    ml_label=rec["label"],
                    ml_confidence_pct=rec["confidence"],
                )
                return {"idx": idx, "ok": True, "ai": ai_res}
            except Exception as err:
                last_err = str(err)
                if "429" in last_err and attempt == 0:
                    time.sleep(1.5)
                    continue
                if "401" in last_err or "403" in last_err or "rejected" in last_err.lower():
                    break
        return {"idx": idx, "ok": False, "error": last_err}

    consecutive_failures = 0
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = {pool.submit(_analyze_one, idx): idx for idx in pending_indices}
        for fut in as_completed(futures):
            res = fut.result()
            idx = res["idx"]
            with _lock:
                rec = job["results"][idx]
                job["current_item"] = rec["subject"]
                if res["ok"]:
                    rec["ai_status"] = "success"
                    rec["ai_analysis"] = res["ai"]
                    consecutive_failures = 0
                else:
                    rec["ai_status"] = "failed"
                    rec["ai_error"] = res["error"]
                    job["failed"] += 1
                    consecutive_failures += 1

                job["processed"] += 1

                # Stop early if key is rejected or 3 consecutive failures occur
                err_txt = (res.get("error") or "").lower()
                if ("rejected" in err_txt or "403" in err_txt or "401" in err_txt or consecutive_failures >= 3):
                    job["ai_unavailable_reason"] = res.get("error") or "AI provider became unavailable."
                    for f in futures:
                        f.cancel()
                    for r in job["results"]:
                        if r["ai_status"] == "pending":
                            r["ai_status"] = "unavailable"
                            r["ai_error"] = job["ai_unavailable_reason"]
                    job["status"] = "partial_fallback"
                    job["processed"] = job["total"]
                    return

    with _lock:
        if job["status"] == "running":
            job["status"] = "completed"
            job["current_item"] = ""


def fallback_remaining_to_standard(job_id: str) -> Dict[str, Any]:
    """Mark any remaining pending/unavailable AI rows as Standard ML completed."""
    if job_id not in _jobs:
        raise ValueError("Bulk job not found.")
    with _lock:
        job = _jobs[job_id]
        for r in job["results"]:
            if r["ai_status"] in ("pending", "unavailable", "failed"):
                r["ai_status"] = "fallback_ml"
        job["status"] = "completed"
        job["ai_unavailable_reason"] = None
        job["processed"] = job["total"]
    return get_job_snapshot(job_id)


def get_job_snapshot(job_id: str) -> Dict[str, Any]:
    """Return full status, analytics summary, and results for a bulk job."""
    if job_id not in _jobs:
        raise ValueError("Bulk job not found.")
    with _lock:
        job = _jobs[job_id]
        results = job["results"]
        spam_count = sum(1 for r in results if r["label"] == "spam")
        ham_count = sum(1 for r in results if r["label"] == "ham")
        failed_count = sum(1 for r in results if r["label"] == "skipped" or r["ai_status"] == "failed")
        processed = job["processed"]
        total = job["total"]
        pct = round((processed / total) * 100.0, 1) if total > 0 else 100.0

        risk_counts = {
            "High Risk": sum(1 for r in results if r["risk_level"] == "High Risk"),
            "Elevated Risk": sum(1 for r in results if r["risk_level"] == "Elevated Risk"),
            "Low Risk": sum(1 for r in results if r["risk_level"] == "Low Risk"),
        }
        conf_buckets = {
            "50-65%": sum(1 for r in results if 50 <= r["confidence"] < 65),
            "65-80%": sum(1 for r in results if 65 <= r["confidence"] < 80),
            "80-95%": sum(1 for r in results if 80 <= r["confidence"] < 95),
            "95-100%": sum(1 for r in results if r["confidence"] >= 95),
        }
        agreement_counts = {
            "Agree": sum(1 for r in results if (r.get("ai_analysis") or {}).get("agreement") == "agree"),
            "Caution": sum(1 for r in results if (r.get("ai_analysis") or {}).get("agreement") == "caution"),
            "Disagree": sum(1 for r in results if (r.get("ai_analysis") or {}).get("agreement") == "disagree"),
        }

        return {
            "job_id": job["job_id"],
            "filename": job["filename"],
            "mode": job["mode"],
            "created_at": job["created_at"],
            "status": job["status"],
            "total": total,
            "processed": processed,
            "remaining": max(total - processed, 0),
            "failed": failed_count,
            "progress_pct": pct,
            "current_item": job["current_item"],
            "ai_unavailable_reason": job["ai_unavailable_reason"],
            "summary": {
                "total": total,
                "spam": spam_count,
                "ham": ham_count,
                "failed": failed_count,
                "risk_counts": risk_counts,
                "conf_buckets": conf_buckets,
                "agreement_counts": agreement_counts,
            },
            "results": results,
        }


def list_bulk_history() -> List[Dict[str, Any]]:
    """Return metadata for all saved bulk analysis sessions."""
    items = []
    with _lock:
        for jid in _job_order:
            job = _jobs[jid]
            results = job["results"]
            items.append({
                "job_id": job["job_id"],
                "filename": job["filename"],
                "mode": job["mode"],
                "created_at": job["created_at"],
                "total": job["total"],
                "spam_count": sum(1 for r in results if r["label"] == "spam"),
                "ham_count": sum(1 for r in results if r["label"] == "ham"),
                "status": job["status"],
            })
    return items


def export_job_report(job_id: str, fmt: str = "csv") -> Dict[str, str]:
    """Generate CSV, JSON, or Summary text report for a bulk job (zero secrets)."""
    snap = get_job_snapshot(job_id)
    results = snap["results"]

    if fmt == "json":
        safe_payload = {k: v for k, v in snap.items()}
        return {
            "content": json.dumps(safe_payload, indent=2),
            "mimetype": "application/json",
            "filename": f"{job_id}_report.json",
        }

    if fmt == "summary":
        s = snap["summary"]
        lines = [
            f"SENTINEL AI — Bulk Email Analysis Summary ({job_id})",
            f"Filename   : {snap['filename']}",
            f"Mode       : {'AI-Enhanced' if snap['mode'] == 'ai' else 'Standard ML'}",
            f"Date       : {snap['created_at']}",
            f"Status     : {snap['status']}",
            "",
            f"Total Emails      : {s['total']}",
            f"Spam Detected     : {s['spam']}",
            f"Legitimate Emails : {s['ham']}",
            f"Failed / Skipped  : {s['failed']}",
            "",
            "Risk Distribution:",
            f"  High Risk     : {s['risk_counts']['High Risk']}",
            f"  Elevated Risk : {s['risk_counts']['Elevated Risk']}",
            f"  Low Risk      : {s['risk_counts']['Low Risk']}",
        ]
        return {
            "content": "\n".join(lines),
            "mimetype": "text/plain",
            "filename": f"{job_id}_summary.txt",
        }

    # CSV export
    flat_rows = []
    for r in results:
        row_obj = {
            "Email_ID": r["email_id"],
            "Subject": r["subject"],
            "Classification": r["prediction"],
            "Confidence_Pct": r["confidence"],
            "Risk_Level": r["risk_level"],
            "ML_Signals": ", ".join(r["ml_signals"]),
            "AI_Status": r["ai_status"],
        }
        if snap["mode"] == "ai":
            ai = r.get("ai_analysis") or {}
            row_obj["AI_Verdict"] = ai.get("ai_verdict", "")
            row_obj["Agreement"] = ai.get("agreement", "")
            row_obj["AI_Summary"] = ai.get("summary", "")
        flat_rows.append(row_obj)

    return {
        "content": pd.DataFrame(flat_rows).to_csv(index=False),
        "mimetype": "text/csv",
        "filename": f"{job_id}_classified.csv",
    }
