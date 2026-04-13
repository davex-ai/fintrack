from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from flask_cors import CORS
import sqlite3, hashlib, os
from datetime import datetime

app = Flask(__name__)
app.secret_key = os.urandom(24)
CORS(app)
DB_PATH = "fintrack.db"

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL, password TEXT NOT NULL, created TEXT DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
            name TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('income','expense')), color TEXT DEFAULT '#6366f1');
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, category_id INTEGER,
            title TEXT NOT NULL, amount REAL NOT NULL, type TEXT NOT NULL CHECK(type IN ('income','expense')),
            date TEXT NOT NULL, notes TEXT DEFAULT '', created TEXT DEFAULT (datetime('now')));
        CREATE TABLE IF NOT EXISTS budgets (
            id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
            category_id INTEGER NOT NULL, amount REAL NOT NULL, month TEXT NOT NULL,
            UNIQUE(user_id, category_id, month));
    """)
    conn.commit(); conn.close()

def hash_pw(pw): return hashlib.sha256(pw.encode()).hexdigest()
def logged_in(): return "user_id" in session
def uid(): return session.get("user_id")

DEFAULTS = [
    ("Salary","income","#22c55e"),("Freelance","income","#10b981"),("Investments","income","#06b6d4"),("Other Income","income","#84cc16"),
    ("Food & Dining","expense","#f59e0b"),("Housing","expense","#ef4444"),("Transport","expense","#8b5cf6"),
    ("Entertainment","expense","#ec4899"),("Healthcare","expense","#14b8a6"),("Shopping","expense","#f97316"),
    ("Utilities","expense","#6366f1"),("Education","expense","#a855f7"),
]

@app.route("/")
def index(): return redirect(url_for("dashboard") if logged_in() else url_for("login_page"))
@app.route("/login")
def login_page(): return redirect(url_for("dashboard")) if logged_in() else render_template("login.html")
@app.route("/register")
def register_page(): return redirect(url_for("dashboard")) if logged_in() else render_template("register.html")
@app.route("/dashboard")
def dashboard(): return render_template("dashboard.html") if logged_in() else redirect(url_for("login_page"))

@app.route("/api/register", methods=["POST"])
def register():
    d = request.json
    u,e,p = d.get("username","").strip(), d.get("email","").strip(), d.get("password","")
    if not all([u,e,p]): return jsonify({"error":"All fields required"}),400
    conn = get_db()
    try:
        conn.execute("INSERT INTO users (username,email,password) VALUES (?,?,?)",(u,e,hash_pw(p))); conn.commit()
        nid = conn.execute("SELECT id FROM users WHERE email=?",(e,)).fetchone()["id"]
        conn.executemany("INSERT INTO categories (user_id,name,type,color) VALUES (?,?,?,?)",[(nid,n,t,c) for n,t,c in DEFAULTS]); conn.commit()
        return jsonify({"ok":True})
    except sqlite3.IntegrityError: return jsonify({"error":"Username or email already exists"}),409
    finally: conn.close()

@app.route("/api/login", methods=["POST"])
def login():
    d = request.json; conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE email=? AND password=?",(d.get("email","").strip(),hash_pw(d.get("password","")))).fetchone()
    conn.close()
    if row:
        session["user_id"]=row["id"]; session["username"]=row["username"]
        return jsonify({"ok":True,"username":row["username"]})
    return jsonify({"error":"Invalid email or password"}),401

@app.route("/api/logout", methods=["POST"])
def logout(): session.clear(); return jsonify({"ok":True})

@app.route("/api/me")
def me():
    if not logged_in(): return jsonify({"error":"Unauthenticated"}),401
    return jsonify({"username":session["username"],"user_id":uid()})

@app.route("/api/transactions", methods=["GET"])
def get_transactions():
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    q,tf,mo,cf = request.args.get("q",""),request.args.get("type",""),request.args.get("month",""),request.args.get("category","")
    lim,off = int(request.args.get("limit",100)),int(request.args.get("offset",0))
    sql="SELECT t.*,c.name AS category_name,c.color AS category_color FROM transactions t LEFT JOIN categories c ON t.category_id=c.id WHERE t.user_id=?"
    p=[uid()]
    if q: sql+=" AND (t.title LIKE ? OR t.notes LIKE ?)"; p+=[f"%{q}%",f"%{q}%"]
    if tf: sql+=" AND t.type=?"; p.append(tf)
    if mo: sql+=" AND strftime('%Y-%m',t.date)=?"; p.append(mo)
    if cf: sql+=" AND t.category_id=?"; p.append(cf)
    sql+=" ORDER BY t.date DESC,t.id DESC LIMIT ? OFFSET ?"; p+=[lim,off]
    conn=get_db(); rows=conn.execute(sql,p).fetchall(); conn.close()
    return jsonify([dict(r) for r in rows])

@app.route("/api/transactions", methods=["POST"])
def add_transaction():
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    d=request.json; conn=get_db()
    cur=conn.execute("INSERT INTO transactions (user_id,category_id,title,amount,type,date,notes) VALUES (?,?,?,?,?,?,?)",
        (uid(),d.get("category_id"),d["title"],float(d["amount"]),d["type"],d["date"],d.get("notes",""))); conn.commit()
    row=conn.execute("SELECT t.*,c.name AS category_name,c.color AS category_color FROM transactions t LEFT JOIN categories c ON t.category_id=c.id WHERE t.id=?",(cur.lastrowid,)).fetchone()
    conn.close(); return jsonify(dict(row)),201

@app.route("/api/transactions/<int:tid>", methods=["PUT"])
def update_transaction(tid):
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    d=request.json; conn=get_db()
    conn.execute("UPDATE transactions SET category_id=?,title=?,amount=?,type=?,date=?,notes=? WHERE id=? AND user_id=?",
        (d.get("category_id"),d["title"],float(d["amount"]),d["type"],d["date"],d.get("notes",""),tid,uid())); conn.commit()
    row=conn.execute("SELECT t.*,c.name AS category_name,c.color AS category_color FROM transactions t LEFT JOIN categories c ON t.category_id=c.id WHERE t.id=?",(tid,)).fetchone()
    conn.close(); return jsonify(dict(row))

@app.route("/api/transactions/<int:tid>", methods=["DELETE"])
def delete_transaction(tid):
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    conn=get_db(); conn.execute("DELETE FROM transactions WHERE id=? AND user_id=?",(tid,uid())); conn.commit(); conn.close()
    return jsonify({"ok":True})

@app.route("/api/categories", methods=["GET"])
def get_categories():
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    conn=get_db(); rows=conn.execute("SELECT * FROM categories WHERE user_id=? ORDER BY type,name",(uid(),)).fetchall(); conn.close()
    return jsonify([dict(r) for r in rows])

@app.route("/api/categories", methods=["POST"])
def add_category():
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    d=request.json; conn=get_db()
    cur=conn.execute("INSERT INTO categories (user_id,name,type,color) VALUES (?,?,?,?)",(uid(),d["name"],d["type"],d.get("color","#6366f1"))); conn.commit()
    row=conn.execute("SELECT * FROM categories WHERE id=?",(cur.lastrowid,)).fetchone(); conn.close()
    return jsonify(dict(row)),201

@app.route("/api/summary")
def summary():
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    month=request.args.get("month",datetime.now().strftime("%Y-%m")); conn=get_db()
    totals=conn.execute("SELECT type,SUM(amount) AS total FROM transactions WHERE user_id=? AND strftime('%Y-%m',date)=? GROUP BY type",(uid(),month)).fetchall()
    by_cat=conn.execute("SELECT c.name,c.color,t.type,SUM(t.amount) AS total FROM transactions t LEFT JOIN categories c ON t.category_id=c.id WHERE t.user_id=? AND strftime('%Y-%m',t.date)=? GROUP BY t.category_id ORDER BY total DESC",(uid(),month)).fetchall()
    trend=conn.execute("SELECT strftime('%Y-%m',date) AS month,type,SUM(amount) AS total FROM transactions WHERE user_id=? GROUP BY month,type ORDER BY month DESC LIMIT 24",(uid(),)).fetchall()
    conn.close()
    inc=next((r["total"] for r in totals if r["type"]=="income"),0) or 0
    exp=next((r["total"] for r in totals if r["type"]=="expense"),0) or 0
    return jsonify({"income":round(inc,2),"expenses":round(exp,2),"net":round(inc-exp,2),"by_category":[dict(r) for r in by_cat],"monthly_trend":[dict(r) for r in trend]})

@app.route("/api/budgets", methods=["GET"])
def get_budgets():
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    month=request.args.get("month",datetime.now().strftime("%Y-%m")); conn=get_db()
    rows=conn.execute("SELECT b.*,c.name AS category_name,c.color,IFNULL((SELECT SUM(t.amount) FROM transactions t WHERE t.category_id=b.category_id AND t.user_id=b.user_id AND strftime('%Y-%m',t.date)=b.month),0) AS spent FROM budgets b LEFT JOIN categories c ON b.category_id=c.id WHERE b.user_id=? AND b.month=?",(uid(),month)).fetchall()
    conn.close(); return jsonify([dict(r) for r in rows])

@app.route("/api/budgets", methods=["POST"])
def set_budget():
    if not logged_in(): return jsonify({"error":"Unauthorized"}),401
    d=request.json; conn=get_db()
    ex=conn.execute("SELECT id FROM budgets WHERE user_id=? AND category_id=? AND month=?",(uid(),d["category_id"],d["month"])).fetchone()
    if ex: conn.execute("UPDATE budgets SET amount=? WHERE id=?",(d["amount"],ex["id"]))
    else: conn.execute("INSERT INTO budgets (user_id,category_id,amount,month) VALUES (?,?,?,?)",(uid(),d["category_id"],d["amount"],d["month"]))
    conn.commit(); conn.close(); return jsonify({"ok":True})

if __name__=="__main__":
    init_db()
    app.run(debug=True,port=5000)
