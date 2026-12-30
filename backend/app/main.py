import uuid, json, re
from datetime import datetime
from typing import Annotated
from fastapi import FastAPI, UploadFile, File, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from psycopg.types.json import Jsonb
from pgvector import Vector
from fastapi import Request
from app.config import settings, require_strong_secret
from app.ratelimit import hit, client_ip
from app.db import connect, init_db
from app.schemas import AnalysisRequest
from app.auth import hash_password, verify_password, issue_token, current_user
from app.services.embeddings import embed_texts
from app.services.pdf_ingest import extract_pages, chunks, title_guess
from app.services.agents import run_workflow

cfg = settings()
app = FastAPI(title="ResearchGap AI API", version="0.2.0",
              docs_url="/docs" if cfg.enable_docs else None,
              redoc_url=None,
              openapi_url="/openapi.json" if cfg.enable_docs else None)
app.add_middleware(CORSMiddleware, allow_origins=[x.strip() for x in cfg.cors_origins.split(",") if x.strip()], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

class AuthInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(default="Researcher", min_length=2, max_length=80)
class LoginInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

@app.on_event("startup")
def startup():
    require_strong_secret()
    init_db()

@app.api_route("/health", methods=["GET", "HEAD"])
def health(): return {"status":"ok", "provider":cfg.llm_provider, "embedding_model":cfg.embedding_model, "gemini_available":bool(cfg.gemini_api_key)}

@app.post("/api/auth/register")
def register(body: AuthInput, request: Request):
    hit(f"register:{client_ip(request)}", 5, 3600, "Too many sign-ups from this network. Try again in an hour.")
    email = body.email.lower().strip()
    uid = str(uuid.uuid4())
    try:
        with connect() as conn:
            conn.execute("INSERT INTO users(id,email,display_name,password_hash) VALUES(%s,%s,%s,%s)", (uid,email,body.display_name.strip(),hash_password(body.password)))
    except Exception as exc:
        if "unique" in str(exc).lower(): raise HTTPException(409, "An account with this email already exists.")
        raise HTTPException(500, "Could not create account. Check database configuration.")
    return {"access_token":issue_token(uid,email), "token_type":"bearer", "user":{"id":uid,"email":email,"display_name":body.display_name.strip()}}

@app.post("/api/auth/login")
def login(body: LoginInput, request: Request):
    hit(f"login-ip:{client_ip(request)}", 30, 900, "Too many sign-in attempts. Try again in 15 minutes.")
    hit(f"login-email:{body.email.lower().strip()}", 10, 900, "Too many sign-in attempts. Try again in 15 minutes.")
    with connect() as conn: user = conn.execute("SELECT id,email,display_name,password_hash FROM users WHERE email=%s", (body.email.lower().strip(),)).fetchone()
    if not user or not verify_password(body.password, user["password_hash"]): raise HTTPException(401, "Email or password is incorrect.")
    return {"access_token":issue_token(str(user["id"]),user["email"]), "token_type":"bearer", "user":{"id":str(user["id"]),"email":user["email"],"display_name":user["display_name"]}}

@app.get("/api/auth/me")
def me(user: dict = Depends(current_user)):
    return {"id":str(user["id"]),"email":user["email"],"display_name":user["display_name"]}

@app.get("/api/papers")
def papers(user: dict = Depends(current_user)):
    with connect() as conn:
        rows = conn.execute("""SELECT p.id,p.filename,p.title,p.authors,p.published_year, p.uploaded_at,
            COUNT(c.id)::int AS chunk_count FROM papers p LEFT JOIN chunks c ON c.paper_id=p.id
            WHERE p.owner_id=%s GROUP BY p.id ORDER BY p.uploaded_at DESC""", (user["id"],)).fetchall()
    return [dict(r) for r in rows]

@app.post("/api/papers/upload")
async def upload(files: list[UploadFile] = File(...), user: dict = Depends(current_user)):
    hit(f"upload:{user['id']}", 20, 3600, "Upload limit reached. Try again later.")
    output=[]
    for f in files:
        if not f.filename or not f.filename.lower().endswith(".pdf"): raise HTTPException(400, "Only PDF files are supported.")
        raw=await f.read()
        if len(raw) > cfg.max_upload_mb*1024*1024: raise HTTPException(413, f"{f.filename} exceeds the upload limit.")
        if not raw.startswith(b"%PDF"): raise HTTPException(400, f"{f.filename} is not a valid PDF.")
        try: pages=extract_pages(raw)
        except Exception as exc: raise HTTPException(400, f"PDF extraction failed: {type(exc).__name__}")
        if not pages: raise HTTPException(422, "No selectable text found. OCR for scanned PDFs is not included yet.")
        pid=str(uuid.uuid4()); title=title_guess(f.filename,pages); pieces=[]
        for page_num,text in pages:
            for idx,part in enumerate(chunks(text)): pieces.append((str(uuid.uuid4()),pid,page_num,idx,part))
        vectors=embed_texts([p[4] for p in pieces])
        with connect() as conn:
            conn.execute("INSERT INTO papers(id,filename,title,owner_id) VALUES(%s,%s,%s,%s)",(pid,f.filename,title,user["id"]))
            for piece,vector in zip(pieces,vectors): conn.execute("INSERT INTO chunks(id,paper_id,page_number,chunk_index,content,embedding) VALUES(%s,%s,%s,%s,%s,%s)",(*piece,Vector(vector)))
        output.append({"id":pid,"filename":f.filename,"title":title,"published_year":None,"chunk_count":len(pieces)})
    return {"uploaded":output}

@app.post("/api/analysis/run")
def analyze(req: AnalysisRequest, user: dict = Depends(current_user)):
    hit(f"analysis:{user['id']}", 10, 3600, "Analysis limit reached (10 per hour). Try again later.")
    if req.mode == "gemini" and not cfg.gemini_api_key: raise HTTPException(400,"Gemini is not configured on this server.")
    if req.year_from > req.year_to: raise HTTPException(400,"year_from must be <= year_to")
    with connect() as conn:
        count=conn.execute("SELECT COUNT(*) AS n FROM papers WHERE owner_id=%s",(user["id"],)).fetchone()["n"]
    if not count: raise HTTPException(400,"Upload and index at least one paper before running analysis.")
    try: result=run_workflow(req.topic,req.top_k,req.year_from,req.year_to,str(user["id"]),req.mode)
    except Exception as exc: raise HTTPException(500,f"Analysis failed: {type(exc).__name__}: {str(exc)[:200]}")
    result["id"]=str(uuid.uuid4())
    with connect() as conn:
        conn.execute(
    "INSERT INTO analyses(id,owner_id,topic,result) VALUES(%s,%s,%s,%s)",
    (result["id"], user["id"], req.topic, Jsonb(json.loads(json.dumps(result, default=str))))
    )
    return result

@app.get("/api/analysis/history")
def history(user: dict = Depends(current_user)):
    with connect() as conn:
        rows=conn.execute("SELECT id,topic,result,created_at FROM analyses WHERE owner_id=%s ORDER BY created_at DESC LIMIT 100",(user["id"],)).fetchall()
    return [{"id":str(r["id"]),"topic":r["topic"],"created_at":r["created_at"].isoformat(),"result":r["result"]} for r in rows]

@app.get("/api/analysis/history/{analysis_id}")
def history_item(analysis_id: str, user: dict = Depends(current_user)):
    with connect() as conn: row=conn.execute("SELECT id,topic,result,created_at FROM analyses WHERE id=%s AND owner_id=%s",(analysis_id,user["id"])).fetchone()
    if not row: raise HTTPException(404,"Analysis not found.")
    return {"id":str(row["id"]),"topic":row["topic"],"created_at":row["created_at"].isoformat(),"result":row["result"]}
