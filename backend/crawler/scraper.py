import httpx
from bs4 import BeautifulSoup
from sqlalchemy.orm import Session
from ..models import CrawlerSource, Article
from datetime import datetime

async def fetch_scraped_source(source: CrawlerSource, db: Session) -> int:
    async with httpx.AsyncClient() as client:
        response = await client.get(source.url, headers={"User-Agent": "Mozilla/5.0"}, follow_redirects=True)
        response.raise_for_status()
        
    soup = BeautifulSoup(response.text, 'html.parser')
    
    new_articles = 0
    link_elements = []
    
    for article in soup.find_all('article'):
        a_tag = article.find('a')
        if a_tag and a_tag.get('href'):
            link_elements.append(a_tag)
            
    if not link_elements:
        for h in soup.find_all(['h2', 'h3']):
            a_tag = h.find('a')
            if a_tag and a_tag.get('href'):
                link_elements.append(a_tag)

    for a in link_elements:
        url = a.get('href')
        if not url.startswith('http'):
            if url.startswith('/'):
                from urllib.parse import urlparse
                parsed = urlparse(source.url)
                base = f"{parsed.scheme}://{parsed.netloc}"
                url = base + url
            else:
                continue
                
        existing = db.query(Article).filter(Article.url == url).first()
        if existing:
            continue
            
        title = a.get_text(strip=True)
        if not title:
            continue
            
        article = Article(
            source_name=source.name,
            source_type=source.source_type,
            title=title,
            url=url,
            fetched_at=datetime.utcnow()
        )
        db.add(article)
        new_articles += 1
        
    db.commit()
    return new_articles
