"""End-to-end check against a RUNNING stack (API + worker + Postgres + Redis + storage).
    python -m scripts.smoke_test --base http://localhost:8000 [--image my_screenshot.png]
Without --image it makes a tiny PNG that only the offline fake AI (AI_PROVIDER=fake) can 'read'.
"""
import argparse
import io
import json
import sys
import time
import uuid

import httpx

TEXT = ("Cutting cloud costs: we reduced our AWS bill by 38% in one quarter. Rightsize idle instances, buy reserved capacity "
        "for steady workloads and set budgets with alerts on every cloud account.")


def make_png() -> bytes:
    from PIL import Image
    from PIL.PngImagePlugin import PngInfo
    info = PngInfo()
    info.add_text("note", f"ARCHIVORA_TEXT:{TEXT}:END")
    buf = io.BytesIO()
    Image.new("RGB", (160, 160), (20, 90, 160)).save(buf, "PNG", pnginfo=info)
    return buf.getvalue()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8000")
    ap.add_argument("--image")
    ap.add_argument("--query", default="ways to cut cloud costs")
    a = ap.parse_args()
    api = a.base.rstrip("/") + "/api/v1"
    data = open(a.image, "rb").read() if a.image else make_png()
    name = a.image.split("/")[-1] if a.image else "smoke.png"
    mime = "image/jpeg" if name.lower().endswith((".jpg", ".jpeg")) else "image/png"
    with httpx.Client(timeout=60) as c:
        email = f"smoke-{uuid.uuid4().hex[:8]}@example.com"
        tok = c.post(f"{api}/auth/register", json={"email": email, "password": "Smoke-test-pass-1"}).json()
        H = {"Authorization": f"Bearer {tok['access_token']}"}
        r = c.post(f"{api}/ingestions/screenshots", headers=H, files={"file": (name, data, mime)})
        r.raise_for_status()
        job = r.json()
        print("submitted:", job["job_id"])
        t = c.post(f"{api}/jobs/{job['job_id']}/events-ticket", headers=H).json()
        t0 = time.time()
        with c.stream("GET", f"{api.replace('/api/v1', '')}{t['stream_url']}", params={"ticket": t["ticket"]}) as s:
            event = None
            for line in s.iter_lines():
                if line.startswith("event:"):
                    event = line[6:].strip()
                elif line.startswith("data:"):
                    d = json.loads(line[5:])
                    if event == "progress":
                        print(f"  [{time.time() - t0:5.1f}s] {d['progress']:3d}%  {d['stage']:9s} {d['status']:10s} {d['message']}")
                    else:
                        print("  final:", d)
        content = c.get(f"{api}/content/{job['content_id']}", headers=H).json()
        print("status:", content["status"], "| domain:", content["domain"] and content["domain"]["name"], "| topic:", content["topic"] and content["topic"]["name"])
        print("summary:", content["analysis"] and content["analysis"]["summary"])
        hits = c.get(f"{api}/search", params={"q": a.query}, headers=H).json()
        print(f"search '{a.query}':", [(h["content"]["title"], h["matched_by"]) for h in hits["items"]])
        link = c.get(f"{api}/files/{content['screenshot_file_id']}/link", headers=H).json()
        print("signed url fetch:", httpx.get(link["url"]).status_code)
        ok = content["status"] in ("completed", "review_required") and hits["total"] >= 1
        print("SMOKE TEST", "PASSED" if ok else "FAILED")
        return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
