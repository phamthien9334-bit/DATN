import sqlite3
import os
from pydantic import BaseModel
from thefuzz import fuzz

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'qa_cache.db')

def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS qa_cache (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            question TEXT NOT NULL,
            answer TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()

class QAPair(BaseModel):
    question: str
    answer: str

def save_qa(question: str, answer: str):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    # Basic deduplication
    cursor.execute('SELECT id FROM qa_cache WHERE question = ?', (question,))
    if not cursor.fetchone():
        cursor.execute('INSERT INTO qa_cache (question, answer) VALUES (?, ?)', (question, answer))
        conn.commit()
    conn.close()

def search_qa(query: str, threshold: int = 85):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT question, answer FROM qa_cache')
    rows = cursor.fetchall()
    conn.close()

    best_match = None
    highest_score = 0

    for row in rows:
        db_question, db_answer = row
        score = fuzz.ratio(query.lower(), db_question.lower())
        if score > highest_score:
            highest_score = score
            best_match = {"question": db_question, "answer": db_answer, "score": score}

    if highest_score >= threshold:
        return best_match
    return None

init_db()
