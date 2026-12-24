"""Quick Gemini test. Run from the backend folder:  py check_gemini.py"""
from app.config import settings

cfg = settings()
print("Model:", cfg.gemini_model, "| key set:", bool(cfg.gemini_api_key))
if not cfg.gemini_api_key:
    raise SystemExit("GEMINI_API_KEY is empty. Put it in the .env file in the project root.")
from google import genai
# Keep a reference, otherwise the client can be closed before the request is sent.
client = genai.Client(api_key=cfg.gemini_api_key)
try:
    r = client.models.generate_content(
        model=cfg.gemini_model, contents='Reply with the JSON {"ok": true}',
        config={"response_mime_type": "application/json"})
    print("SUCCESS:", r.text)
except Exception as e:
    print("FAILED:", type(e).__name__, "-", e)
    print("\nModels your key can use:")
    try:
        for m in client.models.list():
            print(" ", m.name)
    except Exception as e2:
        print("  (could not list models:", e2, ")")