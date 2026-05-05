"""
漫画 / 动漫 收藏库 - 后端 API
FastAPI + SQLite，支持 CRUD、搜索、标签筛选、封面上传。
"""
import os
import uuid
import shutil
from typing import Optional, List
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, UploadFile, File, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, Column, Integer, String, Text, Float, DateTime, or_, func
from sqlalchemy.orm import sessionmaker, declarative_base, Session
from datetime import datetime

# ---------------- 配置 ----------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "database.db")
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()


# ---------------- 数据模型 ----------------
class Item(Base):
    __tablename__ = "items"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False, index=True)
    type = Column(String(20), nullable=False, default="manga")  # manga | anime
    url = Column(Text, nullable=False)
    cover = Column(Text, default="")           # 封面 URL 或 /uploads/xxx.jpg
    tags = Column(Text, default="")            # 逗号分隔
    note = Column(Text, default="")
    rating = Column(Float, default=0)          # 0-5
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


Base.metadata.create_all(bind=engine)


# ---------------- Schemas ----------------
class ItemBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    type: str = Field("manga", pattern="^(manga|anime)$")
    url: str
    cover: str = ""
    tags: str = ""
    note: str = ""
    rating: float = Field(0, ge=0, le=5)


class ItemCreate(ItemBase):
    pass


class ItemUpdate(ItemBase):
    pass


class ItemOut(ItemBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ---------------- 依赖 ----------------
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ---------------- 应用 ----------------
app = FastAPI(title="Manga & Anime Library", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


# ---------------- 路由 ----------------
@app.get("/api/items", response_model=List[ItemOut])
def list_items(
    q: Optional[str] = None,
    type: Optional[str] = Query(None, pattern="^(manga|anime)$"),
    tag: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Item)
    if q:
        like = f"%{q}%"
        query = query.filter(or_(Item.title.like(like), Item.tags.like(like), Item.note.like(like)))
    if type:
        query = query.filter(Item.type == type)
    if tag:
        query = query.filter(Item.tags.like(f"%{tag}%"))
    return query.order_by(Item.updated_at.desc()).all()


@app.get("/api/items/{item_id}", response_model=ItemOut)
def get_item(item_id: int, db: Session = Depends(get_db)):
    item = db.query(Item).get(item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    return item


@app.post("/api/items", response_model=ItemOut)
def create_item(payload: ItemCreate, db: Session = Depends(get_db)):
    item = Item(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@app.put("/api/items/{item_id}", response_model=ItemOut)
def update_item(item_id: int, payload: ItemUpdate, db: Session = Depends(get_db)):
    item = db.query(Item).get(item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    for k, v in payload.model_dump().items():
        setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return item


@app.delete("/api/items/{item_id}")
def delete_item(item_id: int, db: Session = Depends(get_db)):
    item = db.query(Item).get(item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    # 同时删除本地封面文件
    if item.cover and item.cover.startswith("/uploads/"):
        path = os.path.join(BASE_DIR, item.cover.lstrip("/"))
        if os.path.exists(path):
            try:
                os.remove(path)
            except OSError:
                pass
    db.delete(item)
    db.commit()
    return {"ok": True}


@app.post("/api/upload")
def upload_cover(file: UploadFile = File(...)):
    """上传封面图，返回相对 URL。"""
    ext = os.path.splitext(file.filename or "")[1].lower() or ".jpg"
    if ext not in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"}:
        raise HTTPException(400, "Unsupported image format")
    name = f"{uuid.uuid4().hex}{ext}"
    dest = os.path.join(UPLOAD_DIR, name)
    with open(dest, "wb") as f:
        shutil.copyfileobj(file.file, f)
    return {"url": f"/uploads/{name}"}


@app.get("/api/tags", response_model=List[str])
def list_all_tags(db: Session = Depends(get_db)):
    """聚合所有标签去重返回。"""
    rows = db.query(Item.tags).all()
    tagset = set()
    for (raw,) in rows:
        if not raw:
            continue
        for t in raw.split(","):
            t = t.strip()
            if t:
                tagset.add(t)
    return sorted(tagset)


@app.get("/api/stats")
def stats(db: Session = Depends(get_db)):
    total = db.query(func.count(Item.id)).scalar() or 0
    manga = db.query(func.count(Item.id)).filter(Item.type == "manga").scalar() or 0
    anime = db.query(func.count(Item.id)).filter(Item.type == "anime").scalar() or 0
    return {"total": total, "manga": manga, "anime": anime}


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("BACKEND_PORT", "8000"))
    uvicorn.run("main:app", host="127.0.0.1", port=port, reload=True)
