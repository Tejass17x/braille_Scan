"""
app.py
Local Offline FastAPI + OpenCV Server for Braille Lipi Scanner
Runs on your laptop/PC over local Wi-Fi (100% offline, zero internet required).

Endpoints:
  GET  /health     -> Server status check
  POST /scan       -> Accepts multipart image file (or base64 JSON), runs OpenCV dot scan,
                      verifies Braille language (English/Hindi/Marathi), and translates offline.
  POST /reprocess  -> Re-verifies/translates already-decoded masks when switching target language.
"""

import base64
import time
from typing import List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn

from braille_tables import MASK_SPACE, mask_to_unicode
from braille_vision import detect_braille_dots_cv, reconstruct_braille_grid
from language_verifier import verify_and_detect_language
from offline_translator import SPEECH_LOCALES, translate_offline

app = FastAPI(title="Braille Lipi Scanner Local OpenCV API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class Base64ScanRequest(BaseModel):
    imageBase64: str
    targetLanguage: str = "english"
    sourceLanguageHint: str = "auto"


class ReprocessRequest(BaseModel):
    masks: List[int]
    targetLanguage: str = "english"
    sourceLanguageHint: str = "auto"


def run_full_pipeline(
    image_bytes: bytes, target_language: str = "english", source_hint: str = "auto"
) -> dict:
    t0 = time.time()
    vision = detect_braille_dots_cv(image_bytes)
    grid = reconstruct_braille_grid(vision["dots"])
    verification = verify_and_detect_language(
        grid["masks"], grid["gridQuality"], source_hint
    )

    if not verification["isValidBraille"]:
        return {
            "success": False,
            "engine": "python-opencv",
            "elapsedMs": round((time.time() - t0) * 1000),
            "vision": vision,
            "grid": grid,
            "verification": verification,
            "translation": None,
            "targetLanguage": target_language,
        }

    translation = translate_offline(
        verification["decodedSourceText"],
        verification["detectedLanguage"],
        target_language,
    )

    return {
        "success": True,
        "engine": "python-opencv",
        "elapsedMs": round((time.time() - t0) * 1000),
        "vision": vision,
        "grid": grid,
        "verification": verification,
        "translation": translation,
        "targetLanguage": target_language,
        "speechLocale": SPEECH_LOCALES.get(target_language, "en-IN"),
    }


@app.get("/health")
def health():
    return {"status": "ok", "engine": "python-opencv", "offline": True}


@app.post("/scan")
async def scan_upload(
    file: Optional[UploadFile] = File(None),
    targetLanguage: str = Form("english"),
    sourceLanguageHint: str = Form("auto"),
):
    if file is None:
        raise HTTPException(status_code=400, detail="Missing image file.")
    image_bytes = await file.read()
    try:
        return run_full_pipeline(image_bytes, targetLanguage, sourceLanguageHint)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/scan-base64")
def scan_base64(req: Base64ScanRequest):
    try:
        raw = req.imageBase64.split(",")[-1]
        image_bytes = base64.b64decode(raw)
        return run_full_pipeline(image_bytes, req.targetLanguage, req.sourceLanguageHint)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/reprocess")
def reprocess_masks(req: ReprocessRequest):
    braille_unicode = "".join(
        " " if (m & 0x3F) == MASK_SPACE else mask_to_unicode(m) for m in req.masks
    )
    verification = verify_and_detect_language(req.masks, 1.0, req.sourceLanguageHint)
    if not verification["isValidBraille"]:
        return {
            "success": False,
            "engine": "python-opencv",
            "brailleUnicode": braille_unicode,
            "verification": verification,
            "translation": None,
            "targetLanguage": req.targetLanguage,
        }
    translation = translate_offline(
        verification["decodedSourceText"],
        verification["detectedLanguage"],
        req.targetLanguage,
    )
    return {
        "success": True,
        "engine": "python-opencv",
        "brailleUnicode": braille_unicode,
        "verification": verification,
        "translation": translation,
        "targetLanguage": req.targetLanguage,
        "speechLocale": SPEECH_LOCALES.get(req.targetLanguage, "en-IN"),
    }


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
