# AI Pulse

A personal AI news tracker that crawls RSS feeds and scrapes web sources to bring you the latest in AI, cleanly formatted.

## Prerequisites
- Python 3.11+
- Node.js 18+

## Setup Backend
1. `python -m venv venv`
2. `.\venv\Scripts\activate` (or `source venv/bin/activate` on Mac/Linux)
3. `pip install -r backend/requirements.txt`
4. `cd backend`
5. `uvicorn main:app --reload` (Runs on `http://localhost:8000`)

## Setup Frontend
1. `cd frontend`
2. `npm install`
3. `npm run dev` (Runs on `http://localhost:5173`)

## Features
- Automatic crawler running every 4 hours
- Feed page with infinite scrolling
- Source filtering and Unread filtering
- Bookmarking system with immediate optimistic UI updates
