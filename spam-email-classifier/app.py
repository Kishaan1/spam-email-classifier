"""
app.py
------
SENTINEL AI — Flask backend serving the enterprise cybersecurity web UI
and REST APIs powered by the TF-IDF + Multinomial Naive Bayes ML pipeline.
"""

from datetime import datetime
import io
from pathlib import Path
from typing import Any, Dict, List

from flask import Flask, Response, jsonify, request, send_from_directory
import pandas as pd

from ai_service import (
    analyze_with_ai,
    get_public_ai_status,
    remove_ai_key,
    save_ai_config,
    test_ai_connection,
)
from bulk_service import (
    export_job_report,
    fallback_remaining_to_standard,
    get_job_snapshot,
    inspect_csv_upload,
    list_bulk_history,
    start_bulk_job,
)
from predict import (
    ModelNotFoundError,
    load_artifacts,
    load_saved_metrics,
    predict_bulk,
    predict_email,
)
from train_model import train_and_save_model
from utils.metrics import explain_email_tokens, get_top_informative_words

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
ASSETS_DIR = BASE_DIR / "assets"
APP_VERSION = "2.0.0"

app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="/static")

# In-memory session/application state
_model_cache: Dict[str, Any] = {"model": None, "vectorizer": None}
_scan_history: List[Dict[str, Any]] = []
_scan_counter = 100


def _ensure_model():
    """Load and cache the trained model and TF-IDF vectorizer."""
    if _model_cache["model"] is None or _model_cache["vectorizer"] is None:
        model, vectorizer = load_artifacts()
        _model_cache["model"] = model
        _model_cache["vectorizer"] = vectorizer
    return _model_cache["model"], _model_cache["vectorizer"]


@app.route("/")
@app.route("/features")
@app.route("/model-intelligence")
@app.route("/docs")
@app.route("/app")
@app.route("/app/<path:subpath>")
def serve_index(subpath: str = ""):
    return send_from_directory(str(STATIC_DIR), "index.html")


@app.route("/assets/<path:filename>")
def serve_assets(filename: str):
    return send_from_directory(str(ASSETS_DIR), filename)


@app.route("/api/health", methods=["GET"])
def health_check():
    try:
        _ensure_model()
        model_ready = True
    except (ModelNotFoundError, Exception):
        model_ready = False

    return jsonify({
        "status": "ok",
        "model_ready": model_ready,
        "version": APP_VERSION,
        "total_scans": len(_scan_history),
    })


@app.route("/api/analyze", methods=["POST"])
def analyze_email():
    global _scan_counter
    try:
        model, vectorizer = _ensure_model()
    except ModelNotFoundError as err:
        return jsonify({"detail": str(err)}), 503

    payload = request.get_json(silent=True) or {}
    subject = str(payload.get("subject", ""))
    sender = str(payload.get("sender", ""))
    body = str(payload.get("body", ""))
    mode = str(payload.get("mode", "standard")).strip().lower()
    if mode not in ("standard", "ai"):
        mode = "standard"

    try:
        result = predict_email(
            body=body,
            subject=subject,
            model=model,
            vectorizer=vectorizer,
        )
    except ValueError as err:
        return jsonify({"detail": str(err)}), 400
    except Exception as err:
        return jsonify({"detail": f"Prediction error: {err}"}), 500

    spam_tokens, ham_tokens = explain_email_tokens(
        result["cleaned_text"], model, vectorizer, top_n=8
    )

    ai_status = "not_requested"
    ai_analysis = None
    ai_error = None

    if mode == "ai":
        try:
            ai_analysis = analyze_with_ai(
                subject=subject,
                body=body,
                ml_label=result["label"],
                ml_confidence_pct=round(result["confidence"] * 100, 1),
            )
            ai_status = "success"
        except Exception as err:
            ai_status = "unavailable"
            ai_error = str(err)

    _scan_counter += 1
    raw_preview = (body or subject).strip()
    preview = (raw_preview[:120] + "...") if len(raw_preview) > 120 else raw_preview

    record = {
        "id": f"SCN-{_scan_counter:04d}",
        "subject": subject.strip() or "(No Subject)",
        "sender": sender.strip() or "Not specified",
        "preview": preview,
        "mode": mode,
        "label": result["label"],
        "display_label": result["display_label"],
        "confidence": round(result["confidence"] * 100, 1),
        "spam_probability": round(result["spam_probability"] * 100, 1),
        "ham_probability": round(result["ham_probability"] * 100, 1),
        "spam_tokens": [{"term": t, "score": round(s, 2)} for t, s in spam_tokens],
        "ham_tokens": [{"term": t, "score": round(s, 2)} for t, s in ham_tokens],
        "ai_status": ai_status,
        "ai_analysis": ai_analysis,
        "ai_error": ai_error,
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    _scan_history.insert(0, record)
    return jsonify(record)


@app.route("/api/settings/ai", methods=["GET"])
def api_get_ai_settings():
    return jsonify(get_public_ai_status())


@app.route("/api/settings/ai", methods=["POST"])
def api_save_ai_settings():
    payload = request.get_json(silent=True) or {}
    provider = str(payload.get("provider", "auto"))
    model = str(payload.get("model", "auto (best default for key)"))
    api_key = payload.get("api_key")
    base_url = payload.get("base_url")
    try:
        status = save_ai_config(provider=provider, model=model, api_key=api_key, base_url=base_url)
        return jsonify(status)
    except ValueError as err:
        return jsonify({"detail": str(err)}), 400


@app.route("/api/settings/ai", methods=["DELETE"])
def api_delete_ai_key():
    return jsonify(remove_ai_key())


@app.route("/api/settings/ai/test", methods=["POST"])
def api_test_ai_connection():
    return jsonify(test_ai_connection())


@app.route("/api/bulk", methods=["POST"])
def analyze_bulk_csv():
    if "file" not in request.files:
        return jsonify({"detail": "No file uploaded."}), 400

    file = request.files["file"]
    if not file.filename or not file.filename.lower().endswith(".csv"):
        return jsonify({"detail": "Please upload a valid .csv file."}), 400

    try:
        model, vectorizer = _ensure_model()
    except ModelNotFoundError as err:
        return jsonify({"detail": str(err)}), 503

    try:
        df = pd.read_csv(io.BytesIO(file.read()))
    except Exception as err:
        return jsonify({"detail": f"Could not parse CSV: {err}"}), 400

    if df.empty or len(df.columns) == 0:
        return jsonify({"detail": "The uploaded CSV file is empty."}), 400

    cols = list(df.columns)
    text_column = request.form.get("text_column")
    subject_column = request.form.get("subject_column")

    preferred = ["message", "text", "body", "email", "content"]
    chosen_text_col = text_column if text_column in cols else next(
        (c for c in cols if c.strip().lower() in preferred), cols[0]
    )
    chosen_subj_col = subject_column if (subject_column and subject_column in cols) else next(
        (c for c in cols if c.strip().lower() == "subject"), None
    )

    try:
        results_df = predict_bulk(
            df=df,
            text_column=chosen_text_col,
            subject_column=chosen_subj_col,
            model=model,
            vectorizer=vectorizer,
        )
    except Exception as err:
        return jsonify({"detail": f"Bulk classification failed: {err}"}), 500

    rows = []
    for idx, row in results_df.iterrows():
        raw_msg = "" if pd.isna(row[chosen_text_col]) else str(row[chosen_text_col])
        subj_val = ""
        if chosen_subj_col and not pd.isna(row[chosen_subj_col]):
            subj_val = str(row[chosen_subj_col])
        rows.append({
            "row": int(idx) + 1,
            "subject": subj_val or "(No Subject)",
            "preview": (raw_msg[:100] + "...") if len(raw_msg) > 100 else raw_msg,
            "prediction": str(row["Prediction"]),
            "confidence": float(row["Confidence (%)"]),
            "spam_probability": float(row["Spam Probability (%)"]),
        })

    return jsonify({
        "filename": file.filename,
        "columns": cols,
        "text_column": chosen_text_col,
        "subject_column": chosen_subj_col,
        "summary": {
            "total": len(rows),
            "spam": sum(1 for r in rows if r["prediction"] == "Spam"),
            "ham": sum(1 for r in rows if r["prediction"] == "Not Spam"),
            "invalid": sum(1 for r in rows if r["prediction"] == "Invalid / Empty"),
        },
        "rows": rows,
    })


@app.route("/api/bulk/inspect", methods=["POST"])
def api_bulk_inspect():
    if "file" not in request.files:
        return jsonify({"detail": "No file uploaded."}), 400
    f = request.files["file"]
    try:
        info = inspect_csv_upload(f.filename or "", f.read())
        return jsonify(info)
    except ValueError as err:
        return jsonify({"detail": str(err)}), 400
    except Exception as err:
        return jsonify({"detail": f"Failed to inspect CSV: {err}"}), 500


@app.route("/api/bulk/start", methods=["POST"])
def api_bulk_start():
    payload = request.get_json(silent=True) or {}
    try:
        snap = start_bulk_job(
            upload_id=str(payload.get("upload_id", "")),
            mode=str(payload.get("mode", "standard")),
            text_column=payload.get("text_column"),
            subject_column=payload.get("subject_column") or None,
            id_column=payload.get("id_column") or None,
        )
        return jsonify(snap)
    except ValueError as err:
        return jsonify({"detail": str(err)}), 400
    except Exception as err:
        return jsonify({"detail": f"Failed to start bulk analysis: {err}"}), 500


@app.route("/api/bulk/jobs/<job_id>", methods=["GET"])
def api_bulk_job_status(job_id: str):
    try:
        return jsonify(get_job_snapshot(job_id))
    except ValueError as err:
        return jsonify({"detail": str(err)}), 404


@app.route("/api/bulk/jobs/<job_id>/fallback", methods=["POST"])
def api_bulk_job_fallback(job_id: str):
    try:
        return jsonify(fallback_remaining_to_standard(job_id))
    except ValueError as err:
        return jsonify({"detail": str(err)}), 404


@app.route("/api/bulk/jobs/<job_id>/export", methods=["GET"])
def api_bulk_job_export(job_id: str):
    fmt = request.args.get("format", "csv").lower()
    try:
        rep = export_job_report(job_id, fmt=fmt)
        return Response(
            rep["content"],
            mimetype=rep["mimetype"],
            headers={"Content-Disposition": f"attachment; filename={rep['filename']}"},
        )
    except ValueError as err:
        return jsonify({"detail": str(err)}), 404


@app.route("/api/bulk/history", methods=["GET"])
def api_bulk_history():
    return jsonify({"sessions": list_bulk_history()})


@app.route("/api/bulk/export", methods=["POST"])
def export_bulk_csv():
    payload = request.get_json(silent=True) or {}
    rows = payload.get("rows", [])
    csv_text = pd.DataFrame(rows).to_csv(index=False)
    return Response(
        csv_text,
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=sentinel_bulk_report.csv"},
    )


@app.route("/api/history", methods=["GET"])
def get_history():
    return jsonify({"history": _scan_history})


@app.route("/api/history/<scan_id>", methods=["DELETE"])
def delete_history_item(scan_id: str):
    global _scan_history
    before = len(_scan_history)
    _scan_history = [h for h in _scan_history if h["id"] != scan_id]
    if len(_scan_history) == before:
        return jsonify({"detail": "Record not found."}), 404
    return jsonify({"deleted": scan_id, "remaining": len(_scan_history)})


@app.route("/api/history", methods=["DELETE"])
def clear_history():
    _scan_history.clear()
    return jsonify({"cleared": True})


@app.route("/api/model/metrics", methods=["GET"])
def get_model_metrics():
    metrics = load_saved_metrics()
    if metrics is None:
        return jsonify({"detail": "Model metrics not found. Train model first."}), 404

    try:
        model, vectorizer = _ensure_model()
        top_spam, top_ham = get_top_informative_words(model, vectorizer, top_n=10)
    except Exception:
        top_spam, top_ham = [], []

    return jsonify({
        "metrics": metrics,
        "top_spam_words": [{"word": w, "score": round(s, 3)} for w, s in top_spam],
        "top_ham_words": [{"word": w, "score": round(s, 3)} for w, s in top_ham],
    })


@app.route("/api/model/retrain", methods=["POST"])
def retrain_model():
    try:
        metrics = train_and_save_model()
        _model_cache["model"] = None
        _model_cache["vectorizer"] = None
        model, vectorizer = _ensure_model()
        top_spam, top_ham = get_top_informative_words(model, vectorizer, top_n=10)
        return jsonify({
            "status": "retrained",
            "metrics": metrics,
            "top_spam_words": [{"word": w, "score": round(s, 3)} for w, s in top_spam],
            "top_ham_words": [{"word": w, "score": round(s, 3)} for w, s in top_ham],
        })
    except Exception as err:
        return jsonify({"detail": f"Retraining failed: {err}"}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=4000, debug=False, threaded=True)
