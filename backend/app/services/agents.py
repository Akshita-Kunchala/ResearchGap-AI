import json
from collections import Counter
import logging
from app.config import settings

log = logging.getLogger("researchgap")

def gemini_failure_reason(exc: Exception) -> str:
    code = getattr(exc, "code", None)
    text = str(exc).lower()
    if code == 429 or "quota" in text or "resource_exhausted" in text: return "Gemini's usage limit was reached"
    if code in (401, 403) or "api key" in text or "permission" in text: return "the Gemini API key was rejected"
    if code == 404 or "not found" in text: return "the Gemini model name was not found"
    if isinstance(exc, ValueError): return "Gemini did not return usable results"
    return f"Gemini returned an error ({type(exc).__name__})"
from app.services.retrieval import retrieve

DISCLAIMER = ("Candidate gaps are inferred from the uploaded corpus, not proof of global novelty. "
              "Check current scholarly databases and obtain human review.")

def evidence_shape(row: dict) -> dict:
    out = {k: row[k] for k in ("chunk_id", "paper_id", "title", "filename", "page_number", "content")}
    # The database returns UUID objects; JSON and Gemini's replies use plain strings.
    out["chunk_id"] = str(out["chunk_id"])
    out["paper_id"] = str(out["paper_id"])
    return out

def local_candidates(topic: str, ev: list[dict]) -> list[dict]:
    if not ev:
        return []
    stop = set("the and for with from that this these those into using based approach method model study paper results".split())
    terms = Counter()
    for e in ev:
        for w in e["content"].lower().split():
            w = "".join(c for c in w if c.isalpha() or c == "-")
            if len(w) > 5 and w not in stop:
                terms[w] += 1
    words = ", ".join(w for w, _ in terms.most_common(5))
    return [
      {"title":"Generalization beyond reported settings",
       "rationale":"Investigate whether reported findings generalize across datasets, settings, or populations. The uploaded passages are starting evidence; they do not prove this limitation is absent from prior work. Frequent corpus terms include: " + (words or "not enough recurring terms") + ".",
       "research_question":f"How robust are methods for {topic} on datasets or conditions not represented in the original experiments?",
       "suggested_method":"Compare at least two baselines on a held-out or out-of-domain dataset; report performance, calibration, and error analysis.",
       "evidence":ev[:3],"verification_status":"human_review_required"},
      {"title":"Reproducibility and evaluation consistency",
       "rationale":"Audit whether the studies use comparable datasets, baselines, metrics, and reproducibility details. This is a proposed audit direction, not a confirmed limitation.",
       "research_question":f"How do evaluation protocol differences affect conclusions in {topic} research?",
       "suggested_method":"Create an evidence table for datasets, baselines, metrics, random seeds, code availability, and ablations; rerun comparable baselines where feasible.",
       "evidence":ev[3:6] or ev[:2],"verification_status":"human_review_required"}
    ]

def gemini_candidates(topic: str, ev: list[dict]) -> list[dict]:
    from google import genai
    cfg = settings()
    client = genai.Client(api_key=cfg.gemini_api_key,http_options={"retry_options": {"attempts": 4}})
    compact = [{**{k:e[k] for k in ("chunk_id","paper_id","title","filename","page_number")},
                "passage":e["content"][:1000]} for e in ev]
    prompt = f'''Use only the evidence below. Do not claim global novelty. Return JSON only:
{{"candidate_gaps":[{{"title":"", "rationale":"", "research_question":"", "suggested_method":"", "evidence_chunk_ids":["existing IDs only"]}}]}}
Give 2-4 testable candidate gaps. If evidence is insufficient, say so. Never invent papers, citations, datasets, or results.
TOPIC: {topic}
EVIDENCE: {json.dumps(compact, ensure_ascii=False)}'''
    response = client.models.generate_content(model=cfg.gemini_model, contents=prompt,
                                      config={"response_mime_type": "application/json"})
    raw = response.text or ""
    a, b = raw.find("{"), raw.rfind("}")
    if a < 0 or b <= a:
        raise ValueError("No JSON object returned")
    parsed = json.loads(raw[a:b+1])
    by_id = {e["chunk_id"]:e for e in ev}
    out = []
    for g in parsed.get("candidate_gaps", [])[:4]:
        linked = [by_id[x] for x in g.get("evidence_chunk_ids", []) if x in by_id]
        if linked:
            out.append({"title":str(g.get("title","Candidate gap"))[:240],
              "rationale":str(g.get("rationale",""))[:2000],
              "research_question":str(g.get("research_question",""))[:1000],
              "suggested_method":str(g.get("suggested_method",""))[:1500],
              "evidence":linked,"verification_status":"human_review_required"})
    return out

def run_workflow(topic: str, top_k: int, year_from: int, year_to: int, owner_id: str | None = None, mode: str | None = None) -> dict:
    # Agent 1: retrieval. Agent 2: synthesis. Agent 3: citation-ID verifier.
    ev = [evidence_shape(r) for r in retrieve(topic, top_k, year_from, year_to, owner_id)]
    cfg = settings()
    provider = "local-evidence-only"
    gaps = local_candidates(topic, ev)
    limitations = [
      "The uploaded corpus may not represent all papers from 2025–2026.",
      "Unknown publication years are included until metadata editing is implemented.",
      "Citation IDs are checked, but semantic support still requires human review.",
      "Global novelty is not established by this workflow."
    ]
    use_gemini = (mode == "gemini") if mode else (cfg.llm_provider.lower() == "gemini")
    if use_gemini and cfg.gemini_api_key and ev:
        try:
            result = gemini_candidates(topic, ev)
            if not result:
                raise ValueError("No candidate with valid evidence")
            gaps = result
            provider = "gemini + local retrieval"
        except Exception as exc:
            log.exception("Gemini synthesis failed: %s", exc)
            limitations.append(f"Gemini could not be used ({gemini_failure_reason(exc)}); the local analysis is shown instead.")
    allowed = {e["chunk_id"] for e in ev}
    for g in gaps:
        g["evidence"] = [e for e in g["evidence"] if e["chunk_id"] in allowed]
        g["verification_status"] = "citations_exist_human_review_required"
    return {"topic":topic,"year_from":year_from,"year_to":year_to,"provider":provider,
            "limitations":limitations,"candidate_gaps":[g for g in gaps if g["evidence"]],
            "retrieved_evidence":ev,"disclaimer":DISCLAIMER}
