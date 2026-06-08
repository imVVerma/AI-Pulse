"""
Embedding service for AI Pulse.
Uses sentence-transformers (local, no API key needed).
Model: all-MiniLM-L6-v2 (fast, good quality, 384 dimensions)
Stores embeddings in ChromaDB collection: "articles"
"""

from sentence_transformers import SentenceTransformer
import chromadb
import numpy as np

_model = None
_chroma_client = None
_collection = None

def get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        _model = SentenceTransformer("all-MiniLM-L6-v2")
    return _model

def get_collection():
    global _chroma_client, _collection
    if _chroma_client is None:
        _chroma_client = chromadb.PersistentClient(path="./chroma_db")
        _collection = _chroma_client.get_or_create_collection(
            name="articles",
            metadata={"hnsw:space": "cosine"}
        )
    return _collection

def embed_text(text: str) -> list[float]:
    model = get_model()
    return model.encode(text, normalize_embeddings=True).tolist()

def embed_article(article) -> list[float]:
    text = f"{article.title}. {article.summary or ''}"[:2000]
    return embed_text(text)

def upsert_article_embedding(article, embedding: list[float]):
    collection = get_collection()
    collection.upsert(
        ids=[str(article.id)],
        embeddings=[embedding],
        metadatas=[{
            "title": article.title,
            "source_name": article.source_name,
            "url": article.url,
        }]
    )

def compute_centroid(embeddings: list[list[float]]) -> list[float]:
    arr = np.array(embeddings)
    centroid = arr.mean(axis=0)
    norm = np.linalg.norm(centroid)
    if norm > 0:
        centroid = centroid / norm
    return centroid.tolist()

def cosine_similarity(a: list[float], b: list[float]) -> float:
    return float(np.dot(np.array(a), np.array(b)))
