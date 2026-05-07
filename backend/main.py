"""
漫画 / 动漫 收藏库 - 后端 API
FastAPI + SQLite，支持 CRUD、搜索、标签筛选、封面上传。
"""
import os
import uuid
import shutil
import json
import csv
import io
from typing import Optional, List
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, UploadFile, File, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, Column, Integer, String, Text, Float, DateTime, or_, func, inspect, text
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
    links_data = Column("links", Text, default="[]")
    cover = Column(Text, default="")           # 封面 URL 或 /uploads/xxx.jpg
    tags = Column(Text, default="")            # 逗号分隔
    note = Column(Text, default="")
    rating = Column(Float, default=0)          # 0-5
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    @property
    def links(self):
        try:
            raw = json.loads(self.links_data or "[]")
        except json.JSONDecodeError:
            raw = []
        links = [
            {
                "url": str(link.get("url", "")).strip(),
                "note": str(link.get("note", "")).strip(),
            }
            for link in raw
            if isinstance(link, dict) and str(link.get("url", "")).strip()
        ]
        if not links and self.url:
            links.append({"url": self.url, "note": ""})
        return links

    @links.setter
    def links(self, value):
        links = [
            {
                "url": str(link.get("url", "")).strip(),
                "note": str(link.get("note", "")).strip(),
            }
            for link in (value or [])
            if isinstance(link, dict) and str(link.get("url", "")).strip()
        ]
        self.links_data = json.dumps(links, ensure_ascii=False)
        if links:
            self.url = links[0]["url"]


Base.metadata.create_all(bind=engine)


def ensure_schema():
    columns = {col["name"] for col in inspect(engine).get_columns("items")}
    with engine.begin() as conn:
        if "links" not in columns:
            conn.execute(text("ALTER TABLE items ADD COLUMN links TEXT DEFAULT '[]'"))
            conn.execute(
                text(
                    "UPDATE items "
                    "SET links = json_array(json_object('url', url, 'note', '')) "
                    "WHERE url IS NOT NULL AND url != ''"
                )
            )


ensure_schema()


# ---------------- Schemas ----------------
class ItemLink(BaseModel):
    url: str
    note: str = ""


class ItemBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    type: str = Field("manga", pattern="^(manga|anime)$")
    url: str = ""
    links: List[ItemLink] = Field(default_factory=list)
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


class ImportResult(BaseModel):
    imported: int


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
        query = query.filter(or_(Item.title.like(like), Item.tags.like(like), Item.note.like(like), Item.links_data.like(like)))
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
    data = payload.model_dump()
    links = normalize_links(data)
    if not links:
        raise HTTPException(400, "At least one link is required")
    item = Item(**{k: v for k, v in data.items() if k != "links"})
    item.links = links
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@app.put("/api/items/{item_id}", response_model=ItemOut)
def update_item(item_id: int, payload: ItemUpdate, db: Session = Depends(get_db)):
    item = db.query(Item).get(item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    data = payload.model_dump()
    links = normalize_links(data)
    if not links:
        raise HTTPException(400, "At least one link is required")
    for k, v in data.items():
        if k != "links":
            setattr(item, k, v)
    item.links = links
    db.commit()
    db.refresh(item)
    return item


def normalize_links(data):
    links = [
        {
            "url": str(link.get("url", "")).strip(),
            "note": str(link.get("note", "")).strip(),
        }
        for link in data.get("links", [])
        if str(link.get("url", "")).strip()
    ]
    legacy_url = str(data.get("url", "")).strip()
    if not links and legacy_url:
        links.append({"url": legacy_url, "note": ""})
    data["url"] = links[0]["url"] if links else legacy_url
    return links


def item_to_backup(item):
    return {
        "id": item.id,
        "title": item.title,
        "type": item.type,
        "url": item.url,
        "links": item.links,
        "cover": item.cover or "",
        "tags": item.tags or "",
        "note": item.note or "",
        "rating": item.rating or 0,
        "created_at": item.created_at.isoformat() if item.created_at else "",
        "updated_at": item.updated_at.isoformat() if item.updated_at else "",
    }


def item_data_from_backup(raw):
    if not isinstance(raw, dict):
        raise ValueError("Backup item must be an object")
    links = raw.get("links")
    if isinstance(links, str):
        try:
            links = json.loads(links)
        except json.JSONDecodeError:
            links = []
    data = {
        "title": str(raw.get("title", "")).strip(),
        "type": raw.get("type") if raw.get("type") in {"manga", "anime"} else "manga",
        "url": str(raw.get("url", "")).strip(),
        "links": links if isinstance(links, list) else [],
        "cover": str(raw.get("cover", "") or ""),
        "tags": str(raw.get("tags", "") or ""),
        "note": str(raw.get("note", "") or ""),
        "rating": float(raw.get("rating") or 0),
    }
    payload = ItemCreate(**data)
    return payload.model_dump()


def create_item_from_data(data, db):
    links = normalize_links(data)
    if not data.get("title") or not links:
        raise ValueError("Item title and at least one link are required")
    item = Item(**{k: v for k, v in data.items() if k != "links"})
    item.links = links
    db.add(item)
    return item


def import_items(rows, db):
    imported = 0
    for raw in rows:
        data = item_data_from_backup(raw)
        create_item_from_data(data, db)
        imported += 1
    db.commit()
    return imported


def parse_backup_json(content):
    try:
        data = json.loads(content.decode("utf-8-sig"))
    except json.JSONDecodeError as exc:
        raise HTTPException(400, f"Invalid JSON backup: {exc}") from exc
    if isinstance(data, dict):
        items = data.get("items")
    else:
        items = data
    if not isinstance(items, list):
        raise HTTPException(400, "Backup JSON must be an item array or an object with an items array")
    return items


def parse_backup_csv(content):
    text_content = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text_content))
    if not reader.fieldnames:
        raise HTTPException(400, "Invalid CSV backup")
    return list(reader)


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


@app.get("/api/backup.json")
def export_json(db: Session = Depends(get_db)):
    items = db.query(Item).order_by(Item.updated_at.desc()).all()
    data = {
        "version": 1,
        "exported_at": datetime.utcnow().isoformat(),
        "items": [item_to_backup(item) for item in items],
    }
    content = json.dumps(data, ensure_ascii=False, indent=2)
    return Response(
        content=content,
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="otaku-shelf-backup.json"'},
    )


@app.get("/api/backup.csv")
def export_csv(db: Session = Depends(get_db)):
    items = db.query(Item).order_by(Item.updated_at.desc()).all()
    fields = ["title", "type", "url", "links", "cover", "tags", "note", "rating", "created_at", "updated_at"]
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for item in items:
        row = item_to_backup(item)
        row["links"] = json.dumps(row["links"], ensure_ascii=False)
        writer.writerow({field: row.get(field, "") for field in fields})
    return Response(
        content=output.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="otaku-shelf-backup.csv"'},
    )


@app.post("/api/backup/import", response_model=ImportResult)
async def import_backup(file: UploadFile = File(...), db: Session = Depends(get_db)):
    content = await file.read()
    filename = (file.filename or "").lower()
    if filename.endswith(".csv"):
        rows = parse_backup_csv(content)
    else:
        rows = parse_backup_json(content)
    try:
        imported = import_items(rows, db)
    except (TypeError, ValueError) as exc:
        db.rollback()
        raise HTTPException(400, str(exc)) from exc
    return {"imported": imported}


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
