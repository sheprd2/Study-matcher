from flask import Flask, render_template, request, session, redirect, url_for
from flask_socketio import SocketIO, emit, join_room
from werkzeug.security import generate_password_hash, check_password_hash
import sqlite3

app = Flask(__name__)
app.secret_key = 'studymatcher123'
socketio = SocketIO(app)

def init_db():
    conn = sqlite3.connect('database.db')
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            need_help TEXT,
            can_help TEXT
        )
    ''')
    conn.commit()
    conn.close()

def get_db():
    conn = sqlite3.connect('database.db')
    conn.row_factory = sqlite3.Row
    return conn

@app.route('/')
def home():
    if 'name' in session:
        return redirect(url_for('dashboard'))
    return render_template('index.html')

@app.route('/signup', methods=['POST'])
def signup():
    name = request.form['name']
    password = request.form['password']
    hashed = generate_password_hash(password)

    conn = get_db()
    c = conn.cursor()
    try:
        c.execute('INSERT INTO users (name, password) VALUES (?, ?)', (name, hashed))
        conn.commit()
        session['name'] = name
        return redirect(url_for('dashboard'))
    except sqlite3.IntegrityError:
        return render_template('index.html', error='Username already taken!')
    finally:
        conn.close()

@app.route('/login', methods=['POST'])
def login():
    name = request.form['name']
    password = request.form['password']

    conn = get_db()
    c = conn.cursor()
    user = c.execute('SELECT * FROM users WHERE name = ?', (name,)).fetchone()
    conn.close()

    if user and check_password_hash(user['password'], password):
        session['name'] = name
        return redirect(url_for('dashboard'))
    return render_template('index.html', error='Invalid name or password!')

@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('home'))

@app.route('/dashboard', methods=['GET', 'POST'])
def dashboard():
    if 'name' not in session:
        return redirect(url_for('home'))

    name = session['name']
    conn = get_db()
    c = conn.cursor()
    match = None
    room = None

    if request.method == 'POST':
        need_help = request.form['need_help'].lower()
        can_help = request.form['can_help'].lower()
        c.execute('UPDATE users SET need_help=?, can_help=? WHERE name=?',
                  (need_help, can_help, name))
        conn.commit()

        match = c.execute('''
            SELECT * FROM users
            WHERE name != ?
            AND can_help = ?
        ''', (name, need_help)).fetchone()

        if not match:
            match = c.execute('''
                SELECT * FROM users
                WHERE name != ?
                AND need_help = ?
            ''', (name, can_help)).fetchone()

        if match:
            names = sorted([name, match['name']])
            room = f"{names[0]}-{names[1]}"

    user = c.execute('SELECT * FROM users WHERE name = ?', (name,)).fetchone()
    conn.close()
    return render_template('dashboard.html', user=user, match=match, room=room)

@socketio.on('join')
def on_join(data):
    join_room(data['room'])
    emit('message', {
        'user': 'System',
        'text': f"{data['name']} joined the room!"
    }, to=data['room'])

@socketio.on('send_message')
def handle_message(data):
    emit('message', {
        'user': data['name'],
        'text': data['text']
    }, to=data['room'])

if __name__ == '__main__':
    init_db()
    socketio.run(app, debug=True)