"""
Background task: embed all articles that have embedding_computed=False.
"""
from sqlalchemy.orm import Session
from ..models import Article
from ..embeddings import get_model, get_collection

async def embed_unprocessed_articles(db: Session):
    unembedded = db.query(Article).filter(Article.embedding_computed == False).all()
    if not unembedded:
        return

    model = get_model()
    texts = [f"{a.title}. {a.summary or ''}"[:2000] for a in unembedded]

    embeddings = model.encode(texts, normalize_embeddings=True, batch_size=32, show_progress_bar=False)

    collection = get_collection()
    for article, embedding in zip(unembedded, embeddings):
        collection.upsert(
            ids=[str(article.id)],
            embeddings=[embedding.tolist()],
            metadatas=[{"title": article.title, "source_name": article.source_name, "url": article.url}]
        )
        article.embedding_computed = True

    db.commit()
    print(f"[Embeddings] Computed {len(unembedded)} new article embeddings")
