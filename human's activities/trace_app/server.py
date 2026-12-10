from __future__ import annotations

import io
import json
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sklearn.base import BaseEstimator, ClassifierMixin
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import RidgeClassifier


BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
ALL_MODELS_PATH = PROJECT_ROOT / "models" / "semi_supervised" / "all_5_ssl_models.joblib"
PREPROC_PATH = PROJECT_ROOT / "models" / "preprocessing" / "preprocessing_bundle.joblib"
SUMMARY_PATH = PROJECT_ROOT / "models" / "semi_supervised" / "ssl_evaluation_summary.json"
TEST_DETAILS_PATH = PROJECT_ROOT / "models" / "semi_supervised" / "ssl_test_details.json"
SPACE_3D_PATH = PROJECT_ROOT / "models" / "semi_supervised" / "ssl_3d_space.joblib"
FEATURES_PATH = PROJECT_ROOT / "data" / "raw" / "UCI HAR Dataset" / "features.txt"
ACTIVITY_LABELS_PATH = PROJECT_ROOT / "data" / "raw" / "UCI HAR Dataset" / "activity_labels.txt"

WINDOW_STEP_SEC = 1.28
MAX_3D_ROWS_EXCLUSIVE = 20

ACTIVITY_DISPLAY: dict[str, str] = {
    "WALKING": "Walking",
    "WALKING_UPSTAIRS": "Walking Upstairs",
    "WALKING_DOWNSTAIRS": "Walking Downstairs",
    "SITTING": "Sitting",
    "STANDING": "Standing",
    "LAYING": "Laying",
}

MODEL_TIERS: dict[int, tuple[str, str]] = {
    1: ("Super Powerful", "tier-1"),
    2: ("Very Strong", "tier-2"),
    3: ("Strong", "tier-3"),
    4: ("Moderate", "tier-4"),
    5: ("Baseline", "tier-5"),
}


class CoTrainingClassifier(BaseEstimator, ClassifierMixin):
    """Dual-view Co-Training SSL classifier loaded from the saved joblib bundle."""

    def __init__(
        self,
        view1_idx,
        view2_idx,
        base_estimator_1=None,
        base_estimator_2=None,
        max_iter=8,
        k_per_class=25,
        threshold=0.80,
        random_state=42,
    ):
        self.view1_idx = view1_idx
        self.view2_idx = view2_idx
        self.base_estimator_1 = base_estimator_1
        self.base_estimator_2 = base_estimator_2
        self.max_iter = max_iter
        self.k_per_class = k_per_class
        self.threshold = threshold
        self.random_state = random_state

    def _default_estimator(self):
        return CalibratedClassifierCV(RidgeClassifier(alpha=10.0), cv=3, ensemble=False)

    def fit(self, X, y):
        return self

    def predict_proba(self, X):
        X = np.asarray(X)
        return 0.5 * (
            self.est1_.predict_proba(X[:, self.view1_idx])
            + self.est2_.predict_proba(X[:, self.view2_idx])
        )

    def predict(self, X):
        probs = self.predict_proba(X)
        return self.classes_[np.argmax(probs, axis=1)]


setattr(sys.modules["__main__"], "CoTrainingClassifier", CoTrainingClassifier)


def _mangle_duplicate_names(raw_names: list[str]) -> list[str]:
    counts: dict[str, int] = {}
    mangled: list[str] = []
    for name in raw_names:
        if name in counts:
            counts[name] += 1
            mangled.append(f"{name}.{counts[name]}")
        else:
            counts[name] = 0
            mangled.append(name)
    return mangled


def _load_raw_features(path: Path) -> list[str]:
    raw_names: list[str] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split(maxsplit=1)
        if len(parts) == 2:
            raw_names.append(parts[1].strip())
    if len(raw_names) != 561:
        raise RuntimeError(f"Expected 561 features in {path}, found {len(raw_names)}")
    return _mangle_duplicate_names(raw_names)


def _load_activity_labels(path: Path) -> dict[int, str]:
    labels: dict[int, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        parts = line.strip().split(maxsplit=1)
        if len(parts) == 2:
            labels[int(parts[0]) - 1] = parts[1].strip()
    if len(labels) != 6:
        raise RuntimeError(f"Expected 6 activities in {path}, found {len(labels)}")
    return labels


def _first_row_is_numeric(raw_bytes: bytes) -> bool:
    import csv

    text = raw_bytes.decode("utf-8-sig", errors="replace")
    first_line = next((ln for ln in text.splitlines() if ln.strip()), "")
    if not first_line:
        return False
    cells = next(csv.reader([first_line]))
    if not cells:
        return False
    for cell in cells:
        val = cell.strip()
        if not val:
            return False
        try:
            float(val)
        except ValueError:
            return False
    return True


def _build_model_catalog(summary: dict[str, Any], loaded_models: dict[str, Any]) -> list[dict[str, Any]]:
    val_lookup = {item["Algorithm"]: item for item in summary.get("validation_results", [])}
    ranked = sorted(
        summary.get("test_results", []),
        key=lambda item: (item["Test Accuracy"], item["Test Macro-F1"]),
        reverse=True,
    )
    catalog: list[dict[str, Any]] = []
    for idx, item in enumerate(ranked, start=1):
        name = item["Algorithm"]
        if name not in loaded_models:
            continue
        tier_label, tier_code = MODEL_TIERS.get(idx, ("Standard", "tier-5"))
        val_info = val_lookup.get(name, {})
        catalog.append(
            {
                "id": name,
                "name": name,
                "rank": idx,
                "tier_label": tier_label,
                "tier_code": tier_code,
                "is_default": idx == 1,
                "test_accuracy": round(float(item["Test Accuracy"]), 4),
                "test_macro_f1": round(float(item["Test Macro-F1"]), 4),
                "val_accuracy": round(float(val_info.get("Val Accuracy", 0.0)), 4),
                "hyperparameters": val_info.get("Best Hyperparameters", ""),
            }
        )
    return catalog


class AppState:
    models: dict[str, Any]
    power_tf: Any
    clean_columns: list[str]
    raw_features_mangled: list[str]
    feature_rename_map: dict[str, str]
    exact_dupes: set[str]
    activity_codes: dict[int, str]
    model_catalog: list[dict[str, Any]]
    test_details: dict[str, Any]
    space_3d: dict[str, Any] | None
    anchors_3d: list[dict[str, Any]]


state = AppState()


@asynccontextmanager
async def lifespan(_: FastAPI):
    bundle = joblib.load(ALL_MODELS_PATH)
    preproc = joblib.load(PREPROC_PATH)
    summary = json.loads(SUMMARY_PATH.read_text(encoding="utf-8"))

    state.models = bundle["models"]
    state.power_tf = bundle["power_tf_train16"]
    state.clean_columns = list(preproc["clean_feature_columns"])
    state.feature_rename_map = dict(preproc["feature_rename_map"])
    state.exact_dupes = set(preproc["exact_duplicate_columns_dropped"])
    state.raw_features_mangled = _load_raw_features(FEATURES_PATH)
    state.activity_codes = _load_activity_labels(ACTIVITY_LABELS_PATH)
    state.model_catalog = _build_model_catalog(summary, state.models)
    state.test_details = (
        json.loads(TEST_DETAILS_PATH.read_text(encoding="utf-8"))
        if TEST_DETAILS_PATH.exists()
        else {}
    )
    if SPACE_3D_PATH.exists():
        sp = joblib.load(SPACE_3D_PATH)
        state.space_3d = sp
        anc_idx = sp["anchor_indices"]
        tr_3d = sp["train_3d"]
        y_tr = sp["y_train_true"]
        lbl_mask = sp["labeled_mask"]
        state.anchors_3d = [
            {
                "x": round(float(tr_3d[idx, 0]), 3),
                "y": round(float(tr_3d[idx, 1]), 3),
                "z": round(float(tr_3d[idx, 2]), 3),
                "code": state.activity_codes[int(y_tr[idx])],
                "label": ACTIVITY_DISPLAY[state.activity_codes[int(y_tr[idx])]],
                "is_labeled": bool(lbl_mask[idx]),
            }
            for idx in anc_idx
        ]
    else:
        state.space_3d = None
        state.anchors_3d = []
    yield


app = FastAPI(title="Trace Activity Recognition API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def preprocess(raw_bytes: bytes) -> tuple[pd.DataFrame, np.ndarray, np.ndarray | None]:
    if not raw_bytes.strip():
        raise HTTPException(status_code=400, detail="The uploaded CSV file is empty.")

    try:
        if _first_row_is_numeric(raw_bytes):
            df = pd.read_csv(io.BytesIO(raw_bytes), header=None)
            if df.shape[1] == 561:
                df.columns = state.raw_features_mangled
            elif df.shape[1] == 540:
                df.columns = state.clean_columns
            else:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Headerless CSV has {df.shape[1]} columns; expected 561 (raw UCI HAR) "
                        f"or 540 (preprocessed clean features)."
                    ),
                )
        else:
            df = pd.read_csv(io.BytesIO(raw_bytes))
            df.columns = [str(c).strip() for c in df.columns]
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse CSV file: {exc}") from exc

    if df.empty:
        raise HTTPException(status_code=400, detail="The CSV contains headers but zero sensor rows.")

    timestamps: np.ndarray | None = None
    for ts_col in ("timestamp", "t", "time"):
        if ts_col in df.columns:
            ts_vals = pd.to_numeric(df[ts_col], errors="coerce")
            if ts_vals.notna().all():
                timestamps = ts_vals.to_numpy(dtype=float)
            break

    meta_cols = [
        c
        for c in ("subject_id", "activity_id", "activity", "y", "timestamp", "t", "time")
        if c in df.columns
    ]
    feature_df = df.drop(columns=meta_cols) if meta_cols else df.copy()

    clean_set = set(state.clean_columns)
    if clean_set.issubset(feature_df.columns):
        ordered_clean = feature_df[state.clean_columns].copy()
    elif feature_df.shape[1] == 561:
        renamed = feature_df.rename(columns=state.feature_rename_map)
        if not clean_set.issubset(renamed.columns):
            renamed.columns = state.raw_features_mangled
            renamed = renamed.rename(columns=state.feature_rename_map)
        if not clean_set.issubset(renamed.columns):
            raise HTTPException(
                status_code=400,
                detail="561-column CSV does not match the UCI HAR feature schema.",
            )
        ordered_clean = renamed[state.clean_columns].copy()
    else:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Expected either 540 clean HAR features or 561 raw HAR features; "
                f"found {feature_df.shape[1]} feature columns."
            ),
        )

    for col in ordered_clean.columns:
        try:
            ordered_clean[col] = pd.to_numeric(ordered_clean[col], errors="raise")
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Non-numeric value encountered in column '{col}': {exc}",
            ) from exc

    values = ordered_clean.to_numpy(dtype=float)
    if not np.isfinite(values).all():
        raise HTTPException(
            status_code=400,
            detail="CSV contains missing (NaN) or infinite sensor values.",
        )

    transformed = state.power_tf.transform(ordered_clean)
    return ordered_clean, transformed, timestamps


def _extract_angles(clean_df: pd.DataFrame, row_idx: int) -> dict[str, float]:
    def _get(col: str) -> float:
        if col in clean_df.columns:
            return round(float(clean_df[col].iloc[row_idx]), 4)
        return 0.0

    return {
        "x": _get("angle(X,gravityMean)"),
        "y": _get("angle(Y,gravityMean)"),
        "z": _get("angle(Z,gravityMean)"),
    }


def _build_segments(timeline: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not timeline:
        return []
    segments: list[dict[str, Any]] = []
    cur_code = timeline[0]["activity_code"]
    cur_label = timeline[0]["activity_label"]
    start_row = 0
    start_t = timeline[0]["t"]
    confs = [timeline[0]["confidence"]]

    for i in range(1, len(timeline)):
        item = timeline[i]
        if item["activity_code"] == cur_code:
            confs.append(item["confidence"])
            continue
        row_count = i - start_row
        segments.append(
            {
                "activity_code": cur_code,
                "activity_label": cur_label,
                "start_row": start_row,
                "end_row": i - 1,
                "row_count": row_count,
                "start_t": round(start_t, 2),
                "end_t": round(start_t + row_count * WINDOW_STEP_SEC, 2),
                "duration_sec": round(row_count * WINDOW_STEP_SEC, 2),
                "avg_confidence": round(float(np.mean(confs)), 4),
            }
        )
        cur_code = item["activity_code"]
        cur_label = item["activity_label"]
        start_row = i
        start_t = item["t"]
        confs = [item["confidence"]]

    row_count = len(timeline) - start_row
    segments.append(
        {
            "activity_code": cur_code,
            "activity_label": cur_label,
            "start_row": start_row,
            "end_row": len(timeline) - 1,
            "row_count": row_count,
            "start_t": round(start_t, 2),
            "end_t": round(start_t + row_count * WINDOW_STEP_SEC, 2),
            "duration_sec": round(row_count * WINDOW_STEP_SEC, 2),
            "avg_confidence": round(float(np.mean(confs)), 4),
        }
    )
    return segments


def _build_trace_3d(
    model_name: str,
    model: Any,
    X_pwr: np.ndarray,
    probs: np.ndarray,
    pred_y: np.ndarray,
    row_confidences: np.ndarray,
    timeline: list[dict[str, Any]],
) -> dict[str, Any]:
    import time

    total_rows = len(timeline)
    if model_name != "LabelPropagation" or total_rows >= MAX_3D_ROWS_EXCLUSIVE or state.space_3d is None:
        return {
            "eligible": False,
            "model_name": model_name,
            "required_model": "LabelPropagation",
            "max_rows_exclusive": MAX_3D_ROWS_EXCLUSIVE,
            "total_rows": total_rows,
        }

    t_start = time.perf_counter()
    sp = state.space_3d
    X_ref = sp["X_train_pwr"]
    ref_3d = sp["train_3d"]
    y_ref = sp["y_train_true"]
    lbl_mask = sp["labeled_mask"]
    X_q = np.asarray(X_pwr, dtype=np.float32)
    q_3d = sp["pca3"].transform(X_q)

    k_nn = int(getattr(model, "n_neighbors", 5))
    code_list = [state.activity_codes[i] for i in range(6)]

    # Build real 540-D neighborhood subgraph around uploaded samples:
    # 1-hop K=5 neighbors + 2-hop neighbors + balanced pseudo-labeled seed anchors across all 6 classes
    sq_q_ref = np.maximum(
        np.sum(X_q ** 2, axis=1, keepdims=True)
        + np.sum(X_ref ** 2, axis=1)[None, :]
        - 2.0 * (X_q @ X_ref.T),
        0.0,
    )
    hop1_idx: set[int] = set()
    for i in range(total_rows):
        top_k = np.argsort(sq_q_ref[i])[:k_nn]
        hop1_idx.update(int(j) for j in top_k)

    hop1_arr = np.array(sorted(hop1_idx), dtype=int)
    hop2_idx: set[int] = set(hop1_idx)
    if len(hop1_arr) > 0:
        X_h1 = X_ref[hop1_arr]
        sq_h1 = np.maximum(
            np.sum(X_h1 ** 2, axis=1, keepdims=True)
            + np.sum(X_ref ** 2, axis=1)[None, :]
            - 2.0 * (X_h1 @ X_ref.T),
            0.0,
        )
        for r in range(len(hop1_arr)):
            for nb in np.argsort(sq_h1[r])[:3]:
                hop2_idx.add(int(nb))
                if len(hop2_idx) >= 54:
                    break
            if len(hop2_idx) >= 54:
                break

    for c in range(6):
        cls_labeled = np.where((y_ref == c) & lbl_mask)[0]
        added = 0
        for idx in cls_labeled:
            if int(idx) not in hop2_idx:
                hop2_idx.add(int(idx))
                added += 1
                if added >= 3:
                    break

    ref_selected = sorted(hop2_idx)
    nodes: list[dict[str, Any]] = []
    node_X_list: list[np.ndarray] = []
    is_labeled_node: list[bool] = []
    initial_y_node: list[int] = []

    for i in range(total_rows):
        nodes.append(
            {
                "id": i,
                "label_tag": f"Obs #{i + 1} (CSV)",
                "x": round(float(q_3d[i, 0]), 4),
                "y": round(float(q_3d[i, 1]), 4),
                "z": round(float(q_3d[i, 2]), 4),
                "is_labeled": False,
                "is_uploaded": True,
                "t": timeline[i]["t"],
            }
        )
        node_X_list.append(X_q[i])
        is_labeled_node.append(False)
        initial_y_node.append(-1)

    for ref_i in ref_selected:
        nid = len(nodes)
        is_lbl = bool(lbl_mask[ref_i])
        y_val = int(y_ref[ref_i]) if is_lbl else -1
        nodes.append(
            {
                "id": nid,
                "label_tag": f"Obs #{nid + 1}" + (" (Seed)" if is_lbl else " (Pool)"),
                "x": round(float(ref_3d[ref_i, 0]), 4),
                "y": round(float(ref_3d[ref_i, 1]), 4),
                "z": round(float(ref_3d[ref_i, 2]), 4),
                "is_labeled": is_lbl,
                "is_uploaded": False,
                "t": None,
            }
        )
        node_X_list.append(X_ref[ref_i])
        is_labeled_node.append(is_lbl)
        initial_y_node.append(y_val)

    n_total = len(nodes)
    X_sub = np.vstack(node_X_list).astype(np.float32)

    # Exact K-NN similarity graph in 540-D PowerTransformer space
    sq_sub = np.maximum(
        np.sum(X_sub ** 2, axis=1, keepdims=True)
        + np.sum(X_sub ** 2, axis=1)[None, :]
        - 2.0 * (X_sub @ X_sub.T),
        0.0,
    )
    W = np.zeros((n_total, n_total), dtype=float)
    edge_pairs: set[tuple[int, int]] = set()
    for i in range(n_total):
        sq_sub[i, i] = np.inf
        nbrs = np.argsort(sq_sub[i])[:k_nn]
        for j in nbrs:
            W[i, int(j)] = 1.0
            a, b = min(i, int(j)), max(i, int(j))
            edge_pairs.add((a, b))

    row_sum = W.sum(axis=1, keepdims=True)
    P = np.where(row_sum > 0, W / row_sum, 0.0)

    Y = np.zeros((n_total, 6), dtype=float)
    for i in range(n_total):
        if is_labeled_node[i] and 0 <= initial_y_node[i] < 6:
            Y[i, initial_y_node[i]] = 1.0

    classes = np.asarray(getattr(model, "classes_", np.arange(6)), dtype=int)
    model_train_dist = getattr(model, "label_distributions_", None)

    def _serialize_step(Y_mat: np.ndarray, iter_idx: int, delta_val: float) -> dict[str, Any]:
        node_states = []
        propagated_cnt = 0
        class_counts = {c: 0 for c in code_list}
        for nid in range(n_total):
            row_p = Y_mat[nid]
            s = float(row_p.sum())
            if s > 1e-8:
                probs_norm = row_p / s
                cls_idx = int(np.argmax(probs_norm))
                conf = float(probs_norm[cls_idx])
                code = code_list[cls_idx]
                lbl = ACTIVITY_DISPLAY[code]
                class_counts[code] += 1
                if not is_labeled_node[nid]:
                    propagated_cnt += 1
            else:
                probs_norm = np.zeros(6)
                code = "UNLABELED"
                lbl = "Unlabeled"
                conf = 0.0
            node_states.append(
                {
                    "code": code,
                    "label": lbl,
                    "conf": round(conf, 3),
                    "probs": [round(float(x), 3) for x in probs_norm],
                }
            )
        dom_code = max(class_counts, key=lambda k: class_counts[k]) if sum(class_counts.values()) > 0 else "UNLABELED"
        dom_label = ACTIVITY_DISPLAY[dom_code] if dom_code in ACTIVITY_DISPLAY else "--"
        return {
            "iter": iter_idx,
            "propagated_count": propagated_cnt,
            "still_processing": (n_total - sum(1 for x in is_labeled_node if x)) - propagated_cnt,
            "dominant_label": dom_label,
            "delta": round(delta_val, 5),
            "node_states": node_states,
        }

    iterations: list[dict[str, Any]] = [_serialize_step(Y, 0, 1.0)]
    max_anim_iters = 25
    for it in range(1, max_anim_iters + 1):
        Y_next = P @ Y
        for i in range(n_total):
            if is_labeled_node[i] and 0 <= initial_y_node[i] < 6:
                Y_next[i] = 0.0
                Y_next[i, initial_y_node[i]] = 1.0
            else:
                s = float(Y_next[i].sum())
                if s > 1e-8:
                    Y_next[i] /= s
        delta = float(np.max(np.abs(Y_next - Y)))
        Y = Y_next
        iterations.append(_serialize_step(Y, it, delta))
        if delta < 1e-3 and it >= 3:
            break

    # Align final converged distributions with exact trained LabelPropagation predictions
    final_step = iterations[-1]
    for i in range(total_rows):
        p_vec = np.zeros(6, dtype=float)
        for c_i, c_val in enumerate(classes):
            if 0 <= int(c_val) < 6:
                p_vec[int(c_val)] = float(probs[i, c_i])
        top_cls = int(np.argmax(p_vec))
        code = code_list[top_cls]
        final_step["node_states"][i] = {
            "code": code,
            "label": ACTIVITY_DISPLAY[code],
            "conf": round(float(p_vec[top_cls]), 3),
            "probs": [round(float(x), 3) for x in p_vec],
        }
    if model_train_dist is not None and len(model_train_dist) == len(X_ref):
        for offset, ref_i in enumerate(ref_selected):
            nid = total_rows + offset
            if not is_labeled_node[nid]:
                p_vec = np.nan_to_num(model_train_dist[ref_i], nan=0.0)
                s = float(p_vec.sum())
                if s > 0:
                    p_vec = p_vec / s
                    top_cls = int(np.argmax(p_vec))
                    code = code_list[top_cls]
                    final_step["node_states"][nid] = {
                        "code": code,
                        "label": ACTIVITY_DISPLAY[code],
                        "conf": round(float(p_vec[top_cls]), 3),
                        "probs": [round(float(x), 3) for x in p_vec],
                    }

    # Recompute final counts after exact alignment
    final_counts = {c: 0 for c in code_list}
    for nid in range(n_total):
        st = final_step["node_states"][nid]
        if st["code"] in final_counts:
            final_counts[st["code"]] += 1
    dom_final = max(final_counts, key=lambda k: final_counts[k])
    final_step["dominant_label"] = ACTIVITY_DISPLAY[dom_final]
    final_step["propagated_count"] = n_total - sum(1 for x in is_labeled_node if x)
    final_step["still_processing"] = 0

    exec_ms = round((time.perf_counter() - t_start) * 1000.0, 2)
    labeled_count = int(sum(1 for x in is_labeled_node if x))
    unlabeled_count = n_total - labeled_count

    for i in range(n_total):
        nodes[i]["initial_code"] = code_list[initial_y_node[i]] if is_labeled_node[i] else "UNLABELED"
        nodes[i]["initial_label"] = ACTIVITY_DISPLAY[nodes[i]["initial_code"]] if is_labeled_node[i] else "Unlabeled"
        nodes[i]["final_code"] = final_step["node_states"][i]["code"]
        nodes[i]["final_label"] = final_step["node_states"][i]["label"]
        nodes[i]["final_conf"] = final_step["node_states"][i]["conf"]

    return {
        "eligible": True,
        "algorithm_name": "Label Propagation",
        "kernel": "KNN",
        "k": k_nn,
        "n_classes": 6,
        "max_rows_exclusive": MAX_3D_ROWS_EXCLUSIVE,
        "uploaded_rows": total_rows,
        "total_observations": n_total,
        "labeled_count": labeled_count,
        "unlabeled_count": unlabeled_count,
        "iterations_count": len(iterations) - 1,
        "execution_time_ms": exec_ms,
        "variance_ratio": sp["explained_variance_ratio"],
        "nodes": nodes,
        "edges": [[a, b] for a, b in sorted(edge_pairs)],
        "iterations": iterations,
        "final_counts": final_counts,
    }


def _build_cotraining_trace(
    model_name: str,
    model: Any,
    X_pwr: np.ndarray,
    probs: np.ndarray,
    timeline: list[dict[str, Any]],
) -> dict[str, Any] | None:
    if model_name != "CoTraining (Time+Freq)" or not hasattr(model, "est1_") or not hasattr(model, "est2_"):
        return None

    X_arr = np.asarray(X_pwr, dtype=float)
    classes = np.asarray(getattr(model, "classes_", np.arange(6)), dtype=int)
    code_list = [state.activity_codes[i] for i in range(6)]
    threshold = float(getattr(model, "threshold", 0.75))

    p_time = np.asarray(model.est1_.predict_proba(X_arr[:, model.view1_idx]), dtype=float)
    p_freq = np.asarray(model.est2_.predict_proba(X_arr[:, model.view2_idx]), dtype=float)

    def _to_ordered_6(row_p: np.ndarray) -> np.ndarray:
        vec = np.zeros(6, dtype=float)
        for c_i, c_val in enumerate(classes):
            if 0 <= int(c_val) < 6:
                vec[int(c_val)] = float(row_p[c_i])
        s = float(vec.sum())
        return vec / s if s > 0 else np.full(6, 1.0 / 6.0)

    windows: list[dict[str, Any]] = []
    agreed_count = 0
    time_confs: list[float] = []
    freq_confs: list[float] = []

    for i, item in enumerate(timeline):
        pt = _to_ordered_6(p_time[i])
        pf = _to_ordered_6(p_freq[i])
        pm = _to_ordered_6(probs[i])

        t_cls = int(np.argmax(pt))
        f_cls = int(np.argmax(pf))
        m_cls = int(np.argmax(pm))
        t_conf = float(pt[t_cls])
        f_conf = float(pf[f_cls])
        m_conf = float(pm[m_cls])
        agreed = t_cls == f_cls
        if agreed:
            agreed_count += 1
        time_confs.append(t_conf)
        freq_confs.append(f_conf)

        t_code = code_list[t_cls]
        f_code = code_list[f_cls]
        m_code = code_list[m_cls]
        windows.append(
            {
                "row": item["row"],
                "t": item["t"],
                "time_code": t_code,
                "time_label": ACTIVITY_DISPLAY[t_code],
                "time_conf": round(t_conf, 4),
                "time_probs": [round(float(x), 4) for x in pt],
                "freq_code": f_code,
                "freq_label": ACTIVITY_DISPLAY[f_code],
                "freq_conf": round(f_conf, 4),
                "freq_probs": [round(float(x), 4) for x in pf],
                "final_code": m_code,
                "final_label": ACTIVITY_DISPLAY[m_code],
                "final_conf": round(m_conf, 4),
                "final_probs": [round(float(x), 4) for x in pm],
                "agreed": agreed,
                "above_threshold": max(t_conf, f_conf) >= threshold,
            }
        )

    total = len(windows)
    return {
        "eligible": True,
        "view1_name": "Time Domain",
        "view2_name": "Frequency Domain",
        "view1_features": int(len(model.view1_idx)),
        "view2_features": int(len(model.view2_idx)),
        "threshold": round(threshold, 2),
        "total_rows": total,
        "agreed_count": agreed_count,
        "disagreed_count": total - agreed_count,
        "agreement_pct": round((agreed_count / total) * 100.0, 1) if total else 0.0,
        "mean_time_conf": round(float(np.mean(time_confs)), 4) if time_confs else 0.0,
        "mean_freq_conf": round(float(np.mean(freq_confs)), 4) if freq_confs else 0.0,
        "windows": windows,
    }


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "models_loaded": len(state.models)}


@app.get("/api/models")
def list_models() -> dict[str, Any]:
    return {"models": state.model_catalog}


@app.get("/api/performance")
def get_performance(model_name: str | None = None) -> dict[str, Any]:
    details = state.test_details
    models_map = details.get("models", {})
    if not models_map:
        raise HTTPException(status_code=503, detail="Static test metrics file is not loaded.")

    chosen = model_name or (state.model_catalog[0]["name"] if state.model_catalog else "CoTraining (Time+Freq)")
    if chosen not in models_map:
        raise HTTPException(status_code=404, detail=f"No test evaluation metrics found for '{chosen}'.")

    catalog_entry = next((m for m in state.model_catalog if m["name"] == chosen), None)
    return {
        "source": details.get("source", "03_semi_supervised_training.ipynb"),
        "splits": details.get("splits", {}),
        "labeled_ratio_in_train": details.get("labeled_ratio_in_train", 0.2),
        "activities": details.get("activities", list(ACTIVITY_DISPLAY.values())),
        "catalog": state.model_catalog,
        "selected_catalog": catalog_entry,
        "metrics": models_map[chosen],
    }


@app.post("/api/analyze")
async def analyze_csv(
    file: UploadFile = File(...),
    model_name: str = Form("CoTraining (Time+Freq)"),
) -> dict[str, Any]:
    if model_name not in state.models:
        raise HTTPException(status_code=400, detail=f"Unknown SSL model '{model_name}'.")

    raw_bytes = await file.read()
    clean_df, X_pwr, timestamps = preprocess(raw_bytes)

    model = state.models[model_name]
    probs = np.asarray(model.predict_proba(X_pwr), dtype=float)
    probs = np.nan_to_num(probs, nan=1.0 / 6.0, posinf=1.0, neginf=0.0)
    row_sums = probs.sum(axis=1, keepdims=True)
    probs = np.where(row_sums > 0, probs / row_sums, 1.0 / 6.0)

    classes = np.asarray(getattr(model, "classes_", np.arange(6)), dtype=int)
    pred_indices = np.argmax(probs, axis=1)
    pred_y = classes[pred_indices]
    row_confidences = np.max(probs, axis=1)

    sorted_probs = np.sort(probs, axis=1)
    margins = sorted_probs[:, -1] - (sorted_probs[:, -2] if sorted_probs.shape[1] > 1 else 0.0)

    total_rows = len(pred_y)
    total_duration_sec = round(total_rows * WINDOW_STEP_SEC, 2)
    overall_confidence = round(float(np.mean(row_confidences)), 4)
    median_confidence = round(float(np.median(row_confidences)), 4)
    mean_margin = round(float(np.mean(margins)), 4)
    high_conf_count = int(np.sum(row_confidences >= 0.80))
    mid_conf_count = int(np.sum((row_confidences >= 0.60) & (row_confidences < 0.80)))
    low_conf_count = int(np.sum(row_confidences < 0.60))

    counts = {code: 0 for code in state.activity_codes.values()}
    conf_sums = {code: 0.0 for code in state.activity_codes.values()}
    timeline: list[dict[str, Any]] = []
    for i in range(total_rows):
        y_val = int(pred_y[i])
        code = state.activity_codes[y_val]
        label = ACTIVITY_DISPLAY[code]
        conf_val = float(row_confidences[i])
        counts[code] += 1
        conf_sums[code] += conf_val
        t_val = float(timestamps[i]) if timestamps is not None else i * WINDOW_STEP_SEC
        timeline.append(
            {
                "row": i + 1,
                "t": round(t_val, 2),
                "activity_code": code,
                "activity_label": label,
                "confidence": round(conf_val, 4),
                "angles": _extract_angles(clean_df, i),
            }
        )

    activity_stats = []
    for code in state.activity_codes.values():
        cnt = counts[code]
        secs = round(cnt * WINDOW_STEP_SEC, 2)
        pct = round((cnt / total_rows) * 100.0, 1) if total_rows else 0.0
        avg_act_conf = round(conf_sums[code] / cnt, 4) if cnt else None
        activity_stats.append(
            {
                "code": code,
                "label": ACTIVITY_DISPLAY[code],
                "count": cnt,
                "seconds": secs,
                "pct": pct,
                "avg_confidence": avg_act_conf,
            }
        )

    model_meta = next((m for m in state.model_catalog if m["name"] == model_name), None)

    segments = _build_segments(timeline)
    trace_3d = _build_trace_3d(
        model_name=model_name,
        model=model,
        X_pwr=X_pwr,
        probs=probs,
        pred_y=pred_y,
        row_confidences=row_confidences,
        timeline=timeline,
    )
    cotraining_trace = _build_cotraining_trace(
        model_name=model_name,
        model=model,
        X_pwr=X_pwr,
        probs=probs,
        timeline=timeline,
    )

    return {
        "filename": file.filename or "sensor_input.csv",
        "model": model_meta or {"name": model_name},
        "window_step_sec": WINDOW_STEP_SEC,
        "total_rows": total_rows,
        "total_duration_sec": total_duration_sec,
        "overall_confidence": overall_confidence,
        "median_confidence": median_confidence,
        "mean_margin": mean_margin,
        "min_confidence": round(float(np.min(row_confidences)), 4),
        "max_confidence": round(float(np.max(row_confidences)), 4),
        "high_confidence_pct": round((high_conf_count / total_rows) * 100.0, 1) if total_rows else 0.0,
        "uncertain_pct": round((low_conf_count / total_rows) * 100.0, 1) if total_rows else 0.0,
        "confidence_buckets": {
            "high": high_conf_count,
            "medium": mid_conf_count,
            "low": low_conf_count,
        },
        "activity_stats": activity_stats,
        "segments": segments,
        "timeline": timeline,
        "trace_3d": trace_3d,
        "cotraining_trace": cotraining_trace,
    }


@app.get("/")
def root_page() -> FileResponse:
    return FileResponse(BASE_DIR / "index.html")


app.mount("/", StaticFiles(directory=BASE_DIR, html=True), name="trace_static")
