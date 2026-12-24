"""PaadhamCare wound-analysis service (FastAPI + ONNX Runtime).

POST /analyse   multipart field `image`, header X-API-Key
GET  /health

Stage 1: wound boundary (1 channel, sigmoid)
Stage 2: tissue classes (4 channels, softmax): 0 background, 1 granulation, 2 slough, 3 eschar
Class order and preprocessing MUST be confirmed with scripts/convert_to_onnx.py.
"""
import base64
import hmac
import io
import os
import threading

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from PIL import Image

SIZE = 224
MODEL_DIR = os.environ.get("MODEL_DIR", os.path.join(os.path.dirname(__file__), "models"))
API_KEY = os.environ.get("INFERENCE_API_KEY", "")
PREPROCESS = os.environ.get("PREPROCESS", "unit")  # 'unit' = x/255, 'mnv2' = x/127.5 - 1
MODEL_VERSION = os.environ.get("MODEL_VERSION", "unversioned")
MIN_WOUND_PX = 200
MAX_BYTES = 8 * 1024 * 1024

app = FastAPI(title="PaadhamCare inference")
_s1 = _s2 = None
_lock = threading.Lock()


def _fetch_models():
    """Download stage1/stage2 ONNX from a private Hugging Face repo if not already on disk."""
    repo = os.environ.get("HF_REPO")
    if not repo:
        return
    from huggingface_hub import hf_hub_download
    os.makedirs(MODEL_DIR, exist_ok=True)
    for f in ("stage1.onnx", "stage2.onnx"):
        if not os.path.exists(os.path.join(MODEL_DIR, f)):
            hf_hub_download(repo_id=repo, filename=f, local_dir=MODEL_DIR, token=os.environ.get("HF_TOKEN"))


def _load():
    global _s1, _s2
    with _lock:
        if _s1 is None:
            _fetch_models()
            opts = ort.SessionOptions()
            s1 = ort.InferenceSession(os.path.join(MODEL_DIR, "stage1.onnx"), opts, providers=["CPUExecutionProvider"])
            _s2 = ort.InferenceSession(os.path.join(MODEL_DIR, "stage2.onnx"), opts, providers=["CPUExecutionProvider"])
            _s1 = s1
    return _s1, _s2


def _warm():
    try:
        _load()
    except Exception as e:  # keep serving; /analyse will report the real error
        print("model preload failed:", e, flush=True)


@app.on_event("startup")
def _startup():
    # download and load models in the background so the first photo is not slow
    threading.Thread(target=_warm, daemon=True).start()


def _prep(img: Image.Image) -> np.ndarray:
    a = np.asarray(img.resize((SIZE, SIZE), Image.BILINEAR), dtype=np.float32)
    a = a / 255.0 if PREPROCESS == "unit" else a / 127.5 - 1.0
    return a[None]


def _run(sess, x):
    return sess.run(None, {sess.get_inputs()[0].name: x})[0][0]


@app.get("/health")
def health():
    ok = os.path.exists(os.path.join(MODEL_DIR, "stage1.onnx")) and os.path.exists(os.path.join(MODEL_DIR, "stage2.onnx"))
    return {"ok": ok, "loaded": _s1 is not None and _s2 is not None, "model_version": MODEL_VERSION, "preprocess": PREPROCESS}


def _png_b64(arr_bool: np.ndarray) -> str:
    buf = io.BytesIO()
    Image.fromarray((arr_bool * 255).astype(np.uint8), "L").save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


@app.post("/analyse")
async def analyse(
    image: UploadFile = File(...),
    mask: UploadFile | None = File(default=None),   # optional clinician outline (white = wound)
    x_api_key: str = Header(default=""),
):
    if not API_KEY or not hmac.compare_digest(x_api_key.encode(), API_KEY.encode()):
        raise HTTPException(401, "unauthorised")
    raw = await image.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    try:
        img = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        raise HTTPException(400, "unreadable image")

    try:
        s1, s2 = _load()
    except Exception:
        raise HTTPException(503, "models not available")
    x = _prep(img)

    if mask is not None:
        try:
            m_img = Image.open(io.BytesIO(await mask.read())).convert("L").resize((SIZE, SIZE), Image.NEAREST)
        except Exception:
            raise HTTPException(400, "unreadable mask")
        wound = np.asarray(m_img) > 127
        p1 = None
        source = "clinician_outline"
    else:
        p1 = _run(s1, x)[..., 0]                  # (224,224) probability
        wound = p1 > 0.5
        source = "cnn"
    n = int(wound.sum())
    boundary = _png_b64(wound)
    if n < MIN_WOUND_PX:
        return {"status": "no_wound_detected", "boundary_png_base64": boundary,
                "boundary_source": source, "model_version": MODEL_VERSION}

    p2 = _run(s2, x)                              # (224,224,4)
    cls = p2.argmax(-1)
    wound_cls = cls[wound]
    wound_cls = wound_cls[wound_cls > 0]
    if wound_cls.size == 0:
        return {"status": "no_wound_detected", "boundary_png_base64": boundary,
                "boundary_source": source, "model_version": MODEL_VERSION}
    counts = np.bincount(wound_cls, minlength=4)[1:4].astype(float)
    pct = counts / counts.sum() * 100

    # overlay: green granulation, yellow slough, black eschar, blended
    base = np.asarray(img.resize((SIZE * 3, SIZE * 3)), dtype=np.float32)
    big_mask = np.kron(wound, np.ones((3, 3), bool))
    big_cls = np.kron(cls, np.ones((3, 3), int))
    colours = {1: (40, 200, 90), 2: (240, 210, 40), 3: (20, 20, 20)}
    out = base.copy()
    for c, col in colours.items():
        m = big_mask & (big_cls == c)
        out[m] = 0.45 * base[m] + 0.55 * np.array(col)
    buf = io.BytesIO()
    Image.fromarray(out.astype(np.uint8)).save(buf, "JPEG", quality=85)

    return {
        "status": "ok",
        "boundary_source": source,
        "gi": round(float(pct[0]), 1),
        "slough": round(float(pct[1]), 1),
        "eschar": round(float(pct[2]), 1),
        "boundary_confidence": round(float(p1[wound].mean()), 3) if p1 is not None else None,
        "tissue_confidence": round(float(p2.max(-1)[wound].mean()), 3),
        "wound_area_pct": round(n / (SIZE * SIZE) * 100, 1),
        "boundary_png_base64": boundary,
        "overlay_jpeg_base64": base64.b64encode(buf.getvalue()).decode(),
        "model_version": MODEL_VERSION,
    }
