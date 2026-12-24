"""
test_backend.py
Automated End-to-End Tests for Python OpenCV Braille Backend + FastAPI Endpoints
"""

import base64
import os
import sys
import unittest

import cv2
import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import app, run_full_pipeline
from braille_tables import encode_bharati_to_braille, encode_english_to_braille


def render_test_png(masks, invert=False, gradient=False, angle_deg=0.0) -> bytes:
    dot_pitch = 22
    dot_radius = 6
    cell_pitch = int(round(dot_pitch * 2.4))
    margin = 64
    w = max(360, margin * 2 + len(masks) * cell_pitch + dot_pitch)
    h = max(200, margin * 2 + dot_pitch * 3)

    bg = 38 if invert else 238
    img = np.full((h, w, 3), bg, dtype=np.uint8)
    if gradient:
        xs = np.linspace(-22, 22, w, dtype=np.float32)
        ys = np.linspace(-12, 12, h, dtype=np.float32)[:, None]
        grad = (xs + ys)[..., None]
        img = np.clip(img.astype(np.float32) + grad, 15, 250).astype(np.uint8)

    fg = (232, 232, 232) if invert else (24, 26, 32)
    for c_idx, mask in enumerate(masks):
        if (mask & 0x3F) == 0:
            continue
        cell_x = margin + c_idx * cell_pitch
        for d in range(1, 7):
            if mask & (1 << (d - 1)):
                col = 0 if d <= 3 else 1
                row = (d - 1) % 3
                cx = cell_x + col * dot_pitch
                cy = margin + 10 + row * dot_pitch
                cv2.circle(img, (cx, cy), dot_radius, fg, -1, lineType=cv2.LINE_AA)

    if angle_deg != 0.0:
        mat = cv2.getRotationMatrix2D((w / 2.0, h / 2.0), angle_deg, 1.0)
        img = cv2.warpAffine(img, mat, (w, h), borderValue=(bg, bg, bg))

    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


class TestBraillePythonBackend(unittest.TestCase):
    def test_english_and_translation(self):
        png = render_test_png(encode_english_to_braille("Good morning"), gradient=True)
        res = run_full_pipeline(png, target_language="hindi")
        self.assertTrue(res["success"])
        self.assertEqual(res["verification"]["detectedLanguage"], "english")
        self.assertEqual(res["verification"]["decodedSourceText"], "Good morning")
        self.assertEqual(res["translation"]["translatedText"], "शुभ प्रभात")

    def test_hindi_bharati(self):
        png = render_test_png(encode_bharati_to_braille("नमस्ते भारत"), gradient=True)
        res = run_full_pipeline(png, target_language="english")
        self.assertTrue(res["success"])
        self.assertEqual(res["verification"]["detectedLanguage"], "hindi")
        self.assertEqual(res["verification"]["decodedSourceText"], "नमस्ते भारत")
        self.assertEqual(res["translation"]["translatedText"], "hello india")

    def test_marathi_bharati_with_lla(self):
        png = render_test_png(encode_bharati_to_braille("शुभ सकाळ"))
        res = run_full_pipeline(png, target_language="english")
        self.assertTrue(res["success"])
        self.assertEqual(res["verification"]["detectedLanguage"], "marathi")
        self.assertEqual(res["verification"]["decodedSourceText"], "शुभ सकाळ")
        self.assertEqual(res["translation"]["translatedText"], "good morning")

    def test_tilted_and_inverted(self):
        png = render_test_png(encode_english_to_braille("Emergency exit"), invert=True, gradient=True, angle_deg=5.0)
        res = run_full_pipeline(png, target_language="marathi")
        self.assertTrue(res["success"])
        self.assertEqual(res["verification"]["decodedSourceText"], "Emergency exit")
        self.assertEqual(res["translation"]["translatedText"], "आपत्कालीन मार्ग")

    def test_raised_embossed_document(self):
        raised_path = "/working_dir/c_cfd9a69d1822ca64/artifacts/file_generation/ttl=63d/output/raised_braille_document.png"
        if os.path.exists(raised_path):
            with open(raised_path, "rb") as f:
                res = run_full_pipeline(f.read(), target_language="hindi")
            self.assertTrue(res["success"])
            self.assertEqual(res["grid"]["nonSpaceCellCount"], 40)
            self.assertEqual(res["verification"]["decodedSourceText"], "Good morning Take after meal Emergency exit")

    def test_fastapi_endpoints(self):
        client = TestClient(app)
        h = client.get("/health")
        self.assertEqual(h.status_code, 200)
        self.assertEqual(h.json()["engine"], "python-opencv")

        png = render_test_png(encode_bharati_to_braille("पीने का पानी"))
        b64 = base64.b64encode(png).decode("ascii")
        resp = client.post("/scan-base64", json={"imageBase64": b64, "targetLanguage": "english"})
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body["success"])
        self.assertEqual(body["verification"]["decodedSourceText"], "पीने का पानी")
        self.assertEqual(body["translation"]["translatedText"], "drinking water")


if __name__ == "__main__":
    unittest.main(verbosity=2)
