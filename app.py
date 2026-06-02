from flask_cors import CORS
from flask import Flask, request, jsonify
from flask_socketio import SocketIO, emit, join_room
from werkzeug.security import generate_password_hash, check_password_hash
import sqlite3

app = Flask(__name__)
CORS(app, origins="*")
app.secret_key = 'huddle123'
socketio = SocketIO(app, cors_allowed_origins="*")

def init_db():
    conn = sqlite3.connect('database.db')
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            status TEXT DEFAULT 'offline'
        )
    ''')
    try:
        c.execute("ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'offline'")
    except:
        pass
    c.execute('''
        CREATE TABLE IF NOT EXISTS pods (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            creator TEXT NOT NULL,
            capacity INTEGER NOT NULL DEFAULT 4
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS pod_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pod_id INTEGER NOT NULL,
            member TEXT NOT NULL,
            UNIQUE(pod_id, member)
        )
    ''')
    conn.commit()
    conn.close()

def get_db():
    conn = sqlite3.connect('database.db')
    conn.row_factory = sqlite3.Row
    return conn

@app.route('/api/signup', methods=['POST'])
def api_signup():
    data = request.get_json()
    name = data.get('name', '').strip()
    password = data.get('password', '').strip()
    if not name or not password:
        return jsonify({'error': 'Name and password required'}), 400
    hashed = generate_password_hash(password)
    conn = get_db()
    c = conn.cursor()
    try:
        c.execute('INSERT INTO users (name, password) VALUES (?, ?)', (name, hashed))
        conn.commit()
        return jsonify({'success': True, 'name': name})
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Username already taken'}), 409
    finally:
        conn.close()

@app.route('/api/login', methods=['POST'])
def api_login():
    data = request.get_json()
    name = data.get('name', '').strip()
    password = data.get('password', '').strip()
    conn = get_db()
    c = conn.cursor()
    user = c.execute('SELECT * FROM users WHERE name = ?', (name,)).fetchone()
    conn.close()
    if user and check_password_hash(user['password'], password):
        return jsonify({'success': True, 'name': name})
    return jsonify({'error': 'Invalid name or password'}), 401

@app.route('/api/join', methods=['POST'])
def api_join():
    data = request.get_json()
    name = data.get('name', '').strip()
    conn = get_db()
    c = conn.cursor()
    c.execute("UPDATE users SET status='active' WHERE name=?", (name,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

@app.route('/api/leave', methods=['POST'])
def api_leave():
    data = request.get_json()
    name = data.get('name', '').strip()
    conn = get_db()
    c = conn.cursor()
    c.execute("UPDATE users SET status='offline' WHERE name=?", (name,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

@app.route('/api/pods', methods=['POST'])
def create_pod():
    data = request.get_json()
    name = data.get('name', '').strip()
    creator = data.get('creator', '').strip()
    capacity = int(data.get('capacity', 4))
    if not name or not creator or capacity < 2:
        return jsonify({'error': 'Invalid data'}), 400
    conn = get_db()
    c = conn.cursor()
    c.execute("INSERT INTO pods (name, creator, capacity) VALUES (?, ?, ?)", (name, creator, capacity))
    pod_id = c.lastrowid
    c.execute("INSERT INTO pod_members (pod_id, member) VALUES (?, ?)", (pod_id, creator))
    conn.commit()
    conn.close()
    return jsonify({'success': True, 'pod_id': pod_id})

@app.route('/api/pods', methods=['GET'])
def list_pods():
    name = request.args.get('name', '').strip()
    conn = get_db()
    c = conn.cursor()
    pods = c.execute("SELECT * FROM pods").fetchall()
    result = []
    for pod in pods:
        members = c.execute(
            "SELECT member FROM pod_members WHERE pod_id=?", (pod['id'],)
        ).fetchall()
        member_names = [m['member'] for m in members]
        count = len(member_names)
        is_member = name in member_names
        is_full = count >= pod['capacity']
        result.append({
            'id': pod['id'],
            'name': pod['name'],
            'capacity': pod['capacity'],
            'count': count,
            'is_member': is_member,
            'is_full': is_full,
            'members': member_names,
        })
    conn.close()
    return jsonify({'pods': result})

@app.route('/api/pods/join', methods=['POST'])
def join_pod():
    data = request.get_json()
    pod_id = data.get('pod_id')
    member = data.get('name', '').strip()
    conn = get_db()
    c = conn.cursor()
    pod = c.execute("SELECT * FROM pods WHERE id=?", (pod_id,)).fetchone()
    if not pod:
        conn.close()
        return jsonify({'error': 'Pod not found'}), 404
    count = c.execute("SELECT COUNT(*) as n FROM pod_members WHERE pod_id=?", (pod_id,)).fetchone()['n']
    if count >= pod['capacity']:
        conn.close()
        return jsonify({'error': 'Pod is full'}), 400
    try:
        c.execute("INSERT INTO pod_members (pod_id, member) VALUES (?, ?)", (pod_id, member))
        conn.commit()
    except sqlite3.IntegrityError:
        pass
    conn.close()
    return jsonify({'success': True})

@app.route('/api/pods/leave', methods=['POST'])
def leave_pod():
    data = request.get_json()
    pod_id = data.get('pod_id')
    member = data.get('name', '').strip()
    conn = get_db()
    c = conn.cursor()
    c.execute("DELETE FROM pod_members WHERE pod_id=? AND member=?", (pod_id, member))
    remaining = c.execute("SELECT COUNT(*) as n FROM pod_members WHERE pod_id=?", (pod_id,)).fetchone()['n']
    if remaining == 0:
        c.execute("DELETE FROM pods WHERE id=?", (pod_id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

room_members = {}

@socketio.on('join')
def on_join(data):
    room = data['room']
    name = data['name']
    join_room(room)
    if room not in room_members:
        room_members[room] = set()
    room_members[room].add(name)
    count = len(room_members[room])
    emit('room_count', {'count': count}, to=room)
    emit('message', {'user': 'System', 'text': f"{name} joined the room!"}, to=room)

@socketio.on('leave_room_event')
def on_leave(data):
    room = data['room']
    name = data['name']
    if room in room_members:
        room_members[room].discard(name)
        count = len(room_members[room])
        emit('room_count', {'count': count}, to=room)
        if count == 0:
            room_members.pop(room, None)

@socketio.on('send_message')
def handle_message(data):
    emit('message', {
        'user': data['name'],
        'text': data['text']
    }, to=data['room'])

if __name__ == '__main__':
    init_db()
    socketio.run(app, host='0.0.0.0', port=5000, debug=True)
