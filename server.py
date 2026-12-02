# ==============================================================================
# MEDASSIST — BACKEND APPLICATION SERVER
# Designed and Implemented by: Antigravity (Advanced AI Coding Assistant)
# Description: Python FastAPI and SQLite backend with multi-user partitioning,
#              secure password hashing, database-backed sessions, and static web serving.
# ==============================================================================

import os
import json
import sqlite3
import hashlib
import uuid
from fastapi import FastAPI, HTTPException, Cookie, Response, Depends
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from typing import List, Optional

DB_FILE = "medassist.db"

# Password hashing helpers
def hash_password(password: str, salt: str = None) -> tuple[str, str]:
    if not salt:
        salt = uuid.uuid4().hex
    # Secure salted hashing using SHA-256
    pwd_hash = hashlib.sha256((password + salt).encode('utf-8')).hexdigest()
    return pwd_hash, salt

# Initialize SQLite Database with Multi-User Schema
def init_db():
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    
    # Users table
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            email TEXT PRIMARY KEY,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            name TEXT NOT NULL,
            age INTEGER,
            phone TEXT
        )
    ''')
    
    # Sessions table (Database-backed session storage to persist restarts/reloads)
    c.execute('''
        CREATE TABLE IF NOT EXISTS sessions (
            session_id TEXT PRIMARY KEY,
            user_email TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Medications table
    c.execute('''
        CREATE TABLE IF NOT EXISTS medications (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            dosage TEXT NOT NULL,
            form TEXT,
            frequency INTEGER,
            times TEXT, -- JSON string list of HH:MM
            start TEXT,
            end TEXT,
            food TEXT,
            color TEXT,
            notes TEXT,
            supply INTEGER,
            refill INTEGER,
            active INTEGER DEFAULT 1,
            user_email TEXT
        )
    ''')
    
    # History table
    c.execute('''
        CREATE TABLE IF NOT EXISTS history (
            id REAL PRIMARY KEY,
            medId INTEGER,
            medName TEXT,
            dosage TEXT,
            time TEXT,
            date TEXT,
            status TEXT,
            loggedAt TEXT,
            color TEXT,
            user_email TEXT
        )
    ''')
    
    # Caregivers table
    c.execute('''
        CREATE TABLE IF NOT EXISTS caregivers (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            relation TEXT,
            email TEXT,
            phone TEXT,
            notify INTEGER DEFAULT 1,
            user_email TEXT
        )
    ''')
    
    # Settings table
    c.execute('''
        CREATE TABLE IF NOT EXISTS settings (
            user_email TEXT PRIMARY KEY,
            name TEXT,
            age INTEGER,
            email TEXT,
            phone TEXT,
            pushNotif INTEGER DEFAULT 1,
            emailAlerts INTEGER DEFAULT 0,
            missedAlerts INTEGER DEFAULT 1,
            refillReminders INTEGER DEFAULT 1,
            darkMode INTEGER DEFAULT 0,
            fontSize TEXT DEFAULT 'normal'
        )
    ''')
    
    conn.commit()
    
    # Database migration: check and add user_email columns to existing tables if missing
    tables_to_migrate = ["medications", "history", "caregivers"]
    for table in tables_to_migrate:
        try:
            c.execute(f"ALTER TABLE {table} ADD COLUMN user_email TEXT")
            conn.commit()
        except sqlite3.OperationalError:
            # Column already exists, ignore
            pass
            
    # For settings, if the column user_email doesn't exist, drop the old settings table and recreate it
    try:
        c.execute("SELECT user_email FROM settings LIMIT 1")
    except sqlite3.OperationalError:
        c.execute("DROP TABLE IF EXISTS settings")
        c.execute('''
            CREATE TABLE settings (
                user_email TEXT PRIMARY KEY,
                name TEXT,
                age INTEGER,
                email TEXT,
                phone TEXT,
                pushNotif INTEGER DEFAULT 1,
                emailAlerts INTEGER DEFAULT 0,
                missedAlerts INTEGER DEFAULT 1,
                refillReminders INTEGER DEFAULT 1,
                darkMode INTEGER DEFAULT 0,
                fontSize TEXT DEFAULT 'normal'
            )
        ''')
    conn.close()
    
    # Pre-register default and requested accounts dynamically
    try:
        tce_email = "tce@gmail.com"
        tce_pass = "tceit"
        conn_init = sqlite3.connect(DB_FILE)
        c_init = conn_init.cursor()
        c_init.execute("SELECT email FROM users WHERE email = ?", (tce_email,))
        if not c_init.fetchone():
            pwd_hash, salt = hash_password(tce_pass)
            c_init.execute('''
                INSERT INTO users (email, password_hash, salt, name, age, phone)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (tce_email, pwd_hash, salt, "TCE User", 25, "+91 98765 43210"))
            conn_init.commit()
            conn_init.close()
            seed_user_data(tce_email, "TCE User", 25, "+91 98765 43210")
        else:
            conn_init.close()
    except Exception as e:
        print("Init user error:", e)


# Seed default data specifically for a user email
def seed_user_data(email: str, name: str, age: int, phone: str):
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()
    
    # Check if this user already has medications
    c.execute("SELECT COUNT(*) FROM medications WHERE user_email = ?", (email,))
    if c.fetchone()[0] == 0:
        default_meds = [
            (None, 'Metformin', '500mg', 'Tablet', 2, json.dumps(['08:00','20:00']), '2026-06-01', '2026-12-31', 'with', '#5B7898', 'Take with meals to reduce stomach upset', 45, 7, 1, email),
            (None, 'Amlodipine', '5mg', 'Tablet', 1, json.dumps(['09:00']), '2026-06-01', '2026-12-31', 'after', '#588157', 'Blood pressure medication', 20, 7, 1, email),
            (None, 'Vitamin D3', '1000IU', 'Capsule', 1, json.dumps(['07:00']), '2026-06-01', '', 'with', '#D0A96B', 'Take with breakfast', 60, 10, 1, email),
            (None, 'Omeprazole', '20mg', 'Capsule', 1, json.dumps(['07:30']), '2026-06-01', '2026-09-30', 'before', '#6D5B80', 'Take 30 mins before breakfast', 8, 7, 1, email)
        ]
        c.executemany("INSERT INTO medications (id, name, dosage, form, frequency, times, start, end, food, color, notes, supply, refill, active, user_email) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", default_meds)
        
    # Check caregivers
    c.execute("SELECT COUNT(*) FROM caregivers WHERE user_email = ?", (email,))
    if c.fetchone()[0] == 0:
        default_cgs = [
            (None, 'Priya Doe', 'Spouse', 'priya@email.com', '+91 98765 11111', 1, email),
            (None, 'Dr. Rajesh Kumar', 'Doctor', 'dr.rajesh@hospital.com', '+91 98765 22222', 0, email)
        ]
        c.executemany("INSERT INTO caregivers (id, name, relation, email, phone, notify, user_email) VALUES (?,?,?,?,?,?,?)", default_cgs)
        
    # Check settings
    c.execute("SELECT COUNT(*) FROM settings WHERE user_email = ?", (email,))
    if c.fetchone()[0] == 0:
        c.execute('''
            INSERT INTO settings (user_email, name, age, email, phone, pushNotif, emailAlerts, missedAlerts, refillReminders, darkMode, fontSize)
            VALUES (?, ?, ?, ?, ?, 1, 0, 1, 1, 0, 'normal')
        ''', (email, name, age, email, phone))
        
    conn.commit()
    conn.close()

init_db()

app = FastAPI(title="MedAssist Backend API")

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Pydantic Schemas for Auth
class UserRegisterSchema(BaseModel):
    email: EmailStr
    password: str
    name: str
    age: int
    phone: str

class UserLoginSchema(BaseModel):
    email: EmailStr
    password: str

# Pydantic Schemas for Core App Data
class MedicationSchema(BaseModel):
    id: int
    name: str
    dosage: str
    form: Optional[str] = "Tablet"
    frequency: Optional[int] = 1
    times: List[str]
    start: str
    end: Optional[str] = ""
    food: Optional[str] = "no"
    color: Optional[str] = "#2C5E43"
    notes: Optional[str] = ""
    supply: Optional[int] = 30
    refill: Optional[int] = 7
    active: Optional[bool] = True

class HistorySchema(BaseModel):
    id: float
    medId: int
    medName: str
    dosage: str
    time: str
    date: str
    status: str
    loggedAt: str
    color: str

class CaregiverSchema(BaseModel):
    id: int
    name: str
    relation: Optional[str] = ""
    email: Optional[str] = ""
    phone: Optional[str] = ""
    notify: Optional[bool] = True

class SettingsSchema(BaseModel):
    name: Optional[str] = ""
    age: Optional[int] = 45
    email: Optional[str] = ""
    phone: Optional[str] = ""
    pushNotif: Optional[bool] = True
    emailAlerts: Optional[bool] = False
    missedAlerts: Optional[bool] = True
    refillReminders: Optional[bool] = True
    darkMode: Optional[bool] = False
    fontSize: Optional[str] = "normal"

# DB Helpers
def get_db_connection():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

# Authentication Dependency using DB Session Lookups
def get_current_user(session_id: Optional[str] = Cookie(None)):
    if not session_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
        
    conn = get_db_connection()
    c = conn.cursor()
    c.execute("SELECT user_email FROM sessions WHERE session_id = ?", (session_id,))
    row = c.fetchone()
    conn.close()
    
    if not row:
        raise HTTPException(status_code=401, detail="Unauthorized")
    return row["user_email"]

# ================= AUTHENTICATION ENDPOINTS =================

@app.post("/api/auth/register")
def register_user(user: UserRegisterSchema, response: Response):
    conn = get_db_connection()
    c = conn.cursor()
    
    # Check if user already exists
    c.execute("SELECT email FROM users WHERE email = ?", (user.email,))
    if c.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="Email is already registered.")
        
    # Hash password
    pwd_hash, salt = hash_password(user.password)
    
    try:
        # Create user
        c.execute('''
            INSERT INTO users (email, password_hash, salt, name, age, phone)
            VALUES (?, ?, ?, ?, ?, ?)
        ''', (user.email, pwd_hash, salt, user.name, user.age, user.phone))
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")
        
    # Create session inside database
    session_id = uuid.uuid4().hex
    try:
        c.execute("INSERT INTO sessions (session_id, user_email) VALUES (?, ?)", (session_id, user.email))
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=f"Session creation error: {str(e)}")
        
    conn.close()
    
    # Seed default data for new user
    seed_user_data(user.email, user.name, user.age, user.phone)
    
    # Set response cookie
    response.set_cookie(key="session_id", value=session_id, httponly=True, max_age=86400 * 30, path="/")
    return {"status": "success", "message": "User registered successfully"}

@app.post("/api/auth/login")
def login_user(user: UserLoginSchema, response: Response):
    conn = get_db_connection()
    c = conn.cursor()
    
    # Get user
    c.execute("SELECT password_hash, salt FROM users WHERE email = ?", (user.email,))
    row = c.fetchone()
    
    if not row:
        conn.close()
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
        
    stored_hash = row["password_hash"]
    salt = row["salt"]
    
    # Verify password
    input_hash, _ = hash_password(user.password, salt)
    if input_hash != stored_hash:
        conn.close()
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
        
    # Create session inside database
    session_id = uuid.uuid4().hex
    try:
        c.execute("INSERT INTO sessions (session_id, user_email) VALUES (?, ?)", (session_id, user.email))
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=f"Session creation error: {str(e)}")
        
    conn.close()
    
    # Set response cookie
    response.set_cookie(key="session_id", value=session_id, httponly=True, max_age=86400 * 30, path="/")
    return {"status": "success", "message": "Login successful"}

@app.post("/api/auth/guest")
def guest_login(response: Response):
    guest_email = "guest@medassist.local"
    conn = get_db_connection()
    c = conn.cursor()
    c.execute("SELECT email FROM users WHERE email = ?", (guest_email,))
    if not c.fetchone():
        pwd_hash, salt = hash_password("guest_auto_pass")
        c.execute('''
            INSERT INTO users (email, password_hash, salt, name, age, phone)
            VALUES (?, ?, ?, ?, ?, ?)
        ''', (guest_email, pwd_hash, salt, "Guest User", 30, "+91 98765 00000"))
        conn.commit()
        seed_user_data(guest_email, "Guest User", 30, "+91 98765 00000")
        
    session_id = uuid.uuid4().hex
    c.execute("INSERT INTO sessions (session_id, user_email) VALUES (?, ?)", (session_id, guest_email))
    conn.commit()
    conn.close()
    
    response.set_cookie(key="session_id", value=session_id, httponly=True, max_age=86400 * 30, path="/")
    return {"status": "success", "message": "Guest login successful"}

@app.post("/api/auth/logout")
def logout_user(response: Response, session_id: Optional[str] = Cookie(None)):
    if session_id:
        conn = get_db_connection()
        c = conn.cursor()
        c.execute("DELETE FROM sessions WHERE session_id = ?", (session_id,))
        conn.commit()
        conn.close()
    # Explicitly clear cookie by setting max_age=0 and empty value
    response.set_cookie(key="session_id", value="", httponly=True, max_age=0, path="/")
    return {"status": "success", "message": "Logged out successfully"}

@app.get("/api/auth/status")
def get_auth_status(user_email: str = Depends(get_current_user)):
    conn = get_db_connection()
    c = conn.cursor()
    c.execute("SELECT email, name, age, phone FROM users WHERE email = ?", (user_email,))
    row = c.fetchone()
    conn.close()
    if row:
        return {
            "email": row["email"],
            "name": row["name"],
            "age": row["age"],
            "phone": row["phone"]
        }
    raise HTTPException(status_code=404, detail="User not found")

# ================= CORE DATA ENDPOINTS =================

@app.get("/api/all-data")
def get_all_data(user_email: str = Depends(get_current_user)):
    conn = get_db_connection()
    c = conn.cursor()
    
    # Fetch medications
    c.execute("SELECT * FROM medications WHERE user_email = ?", (user_email,))
    meds_rows = c.fetchall()
    meds = []
    for r in meds_rows:
        meds.append({
            "id": r["id"],
            "name": r["name"],
            "dosage": r["dosage"],
            "form": r["form"],
            "frequency": r["frequency"],
            "times": json.loads(r["times"]) if r["times"] else [],
            "start": r["start"],
            "end": r["end"],
            "food": r["food"],
            "color": r["color"],
            "notes": r["notes"],
            "supply": r["supply"],
            "refill": r["refill"],
            "active": bool(r["active"])
        })
        
    # Fetch history
    c.execute("SELECT * FROM history WHERE user_email = ?", (user_email,))
    hist_rows = c.fetchall()
    history = []
    for r in hist_rows:
        history.append({
            "id": r["id"],
            "medId": r["medId"],
            "medName": r["medName"],
            "dosage": r["dosage"],
            "time": r["time"],
            "date": r["date"],
            "status": r["status"],
            "loggedAt": r["loggedAt"],
            "color": r["color"]
        })
        
    # Fetch caregivers
    c.execute("SELECT * FROM caregivers WHERE user_email = ?", (user_email,))
    cg_rows = c.fetchall()
    caregivers = []
    for r in cg_rows:
        caregivers.append({
            "id": r["id"],
            "name": r["name"],
            "relation": r["relation"],
            "email": r["email"],
            "phone": r["phone"],
            "notify": bool(r["notify"])
        })
        
    # Fetch settings
    c.execute("SELECT * FROM settings WHERE user_email = ?", (user_email,))
    s_row = c.fetchone()
    settings = {}
    if s_row:
        settings = {
            "name": s_row["name"],
            "age": s_row["age"],
            "email": s_row["email"],
            "phone": s_row["phone"],
            "pushNotif": bool(s_row["pushNotif"]),
            "emailAlerts": bool(s_row["emailAlerts"]),
            "missedAlerts": bool(s_row["missedAlerts"]),
            "refillReminders": bool(s_row["refillReminders"]),
            "darkMode": bool(s_row["darkMode"]),
            "fontSize": s_row["fontSize"]
        }
    
    conn.close()
    return {
        "medications": meds,
        "history": history,
        "caregivers": caregivers,
        "settings": settings
    }

@app.post("/api/medications/sync")
def sync_medications(meds: List[MedicationSchema], user_email: str = Depends(get_current_user)):
    conn = get_db_connection()
    c = conn.cursor()
    try:
        c.execute("DELETE FROM medications WHERE user_email = ?", (user_email,))
        for med in meds:
            c.execute('''
                INSERT INTO medications (id, name, dosage, form, frequency, times, start, end, food, color, notes, supply, refill, active, user_email)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (
                med.id, med.name, med.dosage, med.form, med.frequency,
                json.dumps(med.times), med.start, med.end, med.food,
                med.color, med.notes, med.supply, med.refill, int(med.active),
                user_email
            ))
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=str(e))
    conn.close()
    return {"status": "success", "message": "Medications synced"}

@app.post("/api/history/sync")
def sync_history(history: List[HistorySchema], user_email: str = Depends(get_current_user)):
    conn = get_db_connection()
    c = conn.cursor()
    try:
        c.execute("DELETE FROM history WHERE user_email = ?", (user_email,))
        for entry in history:
            c.execute('''
                INSERT INTO history (id, medId, medName, dosage, time, date, status, loggedAt, color, user_email)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (
                entry.id, entry.medId, entry.medName, entry.dosage, entry.time,
                entry.date, entry.status, entry.loggedAt, entry.color, user_email
            ))
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=str(e))
    conn.close()
    return {"status": "success", "message": "History synced"}

@app.post("/api/caregivers/sync")
def sync_caregivers(caregivers: List[CaregiverSchema], user_email: str = Depends(get_current_user)):
    conn = get_db_connection()
    c = conn.cursor()
    try:
        c.execute("DELETE FROM caregivers WHERE user_email = ?", (user_email,))
        for cg in caregivers:
            c.execute('''
                INSERT INTO caregivers (id, name, relation, email, phone, notify, user_email)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ''', (
                cg.id, cg.name, cg.relation, cg.email, cg.phone, int(cg.notify), user_email
            ))
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=str(e))
    conn.close()
    return {"status": "success", "message": "Caregivers synced"}

@app.post("/api/settings")
def save_settings(settings: SettingsSchema, user_email: str = Depends(get_current_user)):
    conn = get_db_connection()
    c = conn.cursor()
    try:
        c.execute('''
            INSERT OR REPLACE INTO settings (user_email, name, age, email, phone, pushNotif, emailAlerts, missedAlerts, refillReminders, darkMode, fontSize)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            user_email, settings.name, settings.age, settings.email, settings.phone,
            int(settings.pushNotif), int(settings.emailAlerts), int(settings.missedAlerts),
            int(settings.refillReminders), int(settings.darkMode), settings.fontSize
        ))
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=str(e))
    conn.close()
    return {"status": "success", "message": "Settings saved successfully"}

@app.post("/api/clear-all")
def clear_all_data(user_email: str = Depends(get_current_user)):
    conn = get_db_connection()
    c = conn.cursor()
    c.execute("DELETE FROM medications WHERE user_email = ?", (user_email,))
    c.execute("DELETE FROM history WHERE user_email = ?", (user_email,))
    c.execute("DELETE FROM caregivers WHERE user_email = ?", (user_email,))
    c.execute("DELETE FROM settings WHERE user_email = ?", (user_email,))
    
    c.execute('''
        INSERT INTO settings (user_email, name, age, email, phone, pushNotif, emailAlerts, missedAlerts, refillReminders, darkMode, fontSize)
        VALUES (?, '', 0, ?, '', 1, 0, 1, 1, 0, 'normal')
    ''', (user_email, user_email))
    conn.commit()
    conn.close()
    return {"status": "success", "message": "User data cleared successfully"}

# Serve static frontend files
app.mount("/css", StaticFiles(directory="css"), name="css")
app.mount("/js", StaticFiles(directory="js"), name="js")
app.mount("/pages", StaticFiles(directory="pages"), name="pages")

@app.get("/")
def get_home(response: Response, session_id: Optional[str] = Cookie(None)):
    # Prevent caching of home route so redirects work correctly after logout
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    if session_id:
        conn = get_db_connection()
        c = conn.cursor()
        c.execute("SELECT user_email FROM sessions WHERE session_id = ?", (session_id,))
        row = c.fetchone()
        conn.close()
        if row:
            return FileResponse("index.html")
    return FileResponse("login.html")

if __name__ == "__main__":
    import uvicorn
    import sys
    try:
        # Bind to host port 8001, reload=False to avoid server reloads on db edits
        # Binding to 0.0.0.0 makes the website accessible by everyone on the network
        uvicorn.run("server:app", host="0.0.0.0", port=8001, reload=False)
    except Exception as e:
        # Gracefully handle port-already-in-use error
        if "10048" in str(e) or "address already in use" in str(e).lower() or "socket" in str(e).lower():
            print("\n" + "="*80)
            print("  NOTICE: MedAssist server is already running on port 8001.")
            print("  Please navigate to http://127.0.0.1:8001 in your browser.")
            print("="*80 + "\n")
            sys.exit(0)
        else:
            raise e
