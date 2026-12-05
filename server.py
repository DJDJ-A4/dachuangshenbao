#!/usr/bin/env python3
"""
西安理工大学大创申报交流平台 · 组队功能后端
纯标准库实现：http.server + sqlite3 + hashlib，无第三方依赖。

启动：
    python server.py
默认地址：http://127.0.0.1:8000

环境变量：
    HOST=0.0.0.0   允许局域网访问
    PORT=8000      端口
"""

from __future__ import annotations

import hashlib
import json
import mimetypes
import os
import re
import secrets
import socket
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = Path(os.environ.get("DB_PATH", str(DATA_DIR / "xaut.db"))).resolve()
COOKIE_NAME = "xaut_session"
SESSION_DAYS = 7
PBKDF2_ITERATIONS = 240_000
DEMO_PASSWORD = "xaut2027"
MAX_BODY = 1_000_000
COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "0").lower() in {"1", "true", "yes"}
COOKIE_SECURE_SUFFIX = "; Secure" if COOKIE_SECURE else ""

ROLES = {"技术", "设计", "商业", "科研"}
GRADES = {"大一", "大二", "大三", "大四", "研究生"}
AP_STATUS = {"pending", "accepted", "rejected"}


def utcnow() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def plus_days(days: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).replace(microsecond=0).isoformat()


def hash_password(password: str, salt_hex: str | None = None) -> tuple[str, str]:
    salt_hex = salt_hex or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), PBKDF2_ITERATIONS
    )
    return digest.hex(), salt_hex


def verify_password(password: str, salt_hex: str, expected_hash: str) -> bool:
    digest, _ = hash_password(password, salt_hex)
    return secrets.compare_digest(digest, expected_hash)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def connect_db() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


def init_db() -> None:
    with closing(connect_db()) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                salt TEXT NOT NULL,
                college TEXT NOT NULL,
                grade TEXT NOT NULL,
                contact TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                last_seen TEXT NOT NULL DEFAULT '',
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS team_posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                roles TEXT NOT NULL,
                skills TEXT NOT NULL,
                commitment TEXT NOT NULL,
                campus TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'open',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS applications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_id INTEGER NOT NULL,
                applicant_id INTEGER NOT NULL,
                role TEXT NOT NULL,
                message TEXT NOT NULL,
                contact TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(post_id, applicant_id),
                FOREIGN KEY(post_id) REFERENCES team_posts(id) ON DELETE CASCADE,
                FOREIGN KEY(applicant_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_posts_created ON team_posts(created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
            CREATE INDEX IF NOT EXISTS idx_apps_post ON applications(post_id);
            """
        )
        conn.commit()
        # Lightweight migrations for databases created by older versions.
        session_columns = {row["name"] for row in conn.execute("PRAGMA table_info(sessions)")}
        if "last_seen" not in session_columns:
            conn.execute("ALTER TABLE sessions ADD COLUMN last_seen TEXT NOT NULL DEFAULT ''")
        conn.commit()
        count = conn.execute("SELECT COUNT(*) AS n FROM users").fetchone()["n"]
        if count == 0:
            seed_demo(conn)


def seed_demo(conn: sqlite3.Connection) -> None:
    demo_users = [
        ("林同学", "lin@xaut.edu.cn", "水利水电学院", "大三", "微信：lin_xaut（演示）"),
        ("陈同学", "chen@xaut.edu.cn", "计算机科学与工程学院", "大二", "微信：chen_xaut（演示）"),
        ("许同学", "xu@xaut.edu.cn", "印刷包装与数字媒体学院", "大三", "微信：xu_xaut（演示）"),
        ("赵同学", "zhao@xaut.edu.cn", "经济与管理学院", "大二", "微信：zhao_xaut（演示）"),
        ("孙同学", "sun@xaut.edu.cn", "材料科学与工程学院", "大三", "微信：sun_xaut（演示）"),
        ("周同学", "zhou@xaut.edu.cn", "机械与精密仪器工程学院", "大二", "微信：zhou_xaut（演示）"),
    ]
    user_ids: dict[str, int] = {}
    for name, email, college, grade, contact in demo_users:
        digest, salt = hash_password(DEMO_PASSWORD)
        cursor = conn.execute(
            """INSERT INTO users (name,email,password_hash,salt,college,grade,contact,created_at)
               VALUES (?,?,?,?,?,?,?,?)""",
            (name, email, digest, salt, college, grade, contact, utcnow()),
        )
        user_ids[email] = int(cursor.lastrowid)

    posts = [
        (
            "林同学", "黄河灌区节水监测：找可视化与硬件伙伴",
            "我们正在做一个典型地块的水盐监测小站，已有导师意向，先跑通一个地块。希望找一位会做数据可视化、一位懂传感器/嵌入式的同学。",
            ["技术", "科研"], ["水文模型", "Python", "数据分析"],
            "每周 8–10 小时", "曲江校区",
        ),
        (
            "陈同学", "校园无障碍导航：找真实场景与设计伙伴",
            "想用多模态交互做校园无障碍路线，先跟走真实用户，记录高频路线上的障碍点。已有前端和产品，缺设计、无障碍研究。",
            ["设计", "科研"], ["前端", "小程序", "交互实现"],
            "每周 6–8 小时", "曲江校区",
        ),
        (
            "许同学", "书院门—城墙 AR 城市漫步：找技术合伙人",
            "把历史街巷做成轻量 AR 路线，已联系书院门周边商户，想做 3 个内容样片。缺一个能落地 AR/小程序的技術伙伴。",
            ["技术", "商业"], ["视觉设计", "包装结构", "AR 内容"],
            "每周 5–7 小时", "金花校区",
        ),
        (
            "赵同学", "绿色包装小批量试单：找技术与设计",
            "可降解快递包装已经做出结构原型，正在做校园驿站访谈和碳足迹测算。需要技术/设计一起把小批量试单跑起来。",
            ["技术", "设计"], ["商业计划", "财务测算", "用户访谈"],
            "每周 6 小时", "曲江校区",
        ),
        (
            "孙同学", "退役电池正极再生：找测试与仿真伙伴",
            "材料实验室可以支持小样制备，想先把短流程路线跑通。缺电化学测试和仿真同学，欢迎材料、化工、电池方向。",
            ["科研", "技术"], ["材料制备", "表征测试", "文献综述"],
            "每周 10 小时+", "金花校区",
        ),
        (
            "周同学", "猕猴桃轻量分选：找算法与市场伙伴",
            "结构样机已出第一版，正在联系合作社试用。缺机器视觉算法和市场/财务，希望一起把成本算清楚。",
            ["技术", "商业"], ["SolidWorks", "结构设计", "3D 打印"],
            "每周 8 小时", "曲江校区",
        ),
    ]
    post_ids: list[int] = []
    for owner_email, title, description, roles, skills, commitment, campus in posts:
        now = utcnow()
        cursor = conn.execute(
            """INSERT INTO team_posts
               (user_id,title,description,roles,skills,commitment,campus,status,created_at,updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (
                user_ids[{"林同学": "lin@xaut.edu.cn", "陈同学": "chen@xaut.edu.cn", "许同学": "xu@xaut.edu.cn",
                          "赵同学": "zhao@xaut.edu.cn", "孙同学": "sun@xaut.edu.cn", "周同学": "zhou@xaut.edu.cn"}[owner_email]],
                title, description, json.dumps(roles, ensure_ascii=False),
                json.dumps(skills, ensure_ascii=False), commitment, campus, "open", now, now,
            ),
        )
        post_ids.append(int(cursor.lastrowid))

    applications = [
        (post_ids[0], "chen@xaut.edu.cn", "技术", "我会前端和数据可视化，做过两个数据看板。想先看看地块数据长什么样，再一起定展示方式。", "微信：chen_xaut（演示）", "pending"),
        (post_ids[0], "xu@xaut.edu.cn", "科研", "我可以做现场调研和视觉表达，也愿意跑地块。之前做过乡村文旅项目。", "微信：xu_xaut（演示）", "accepted"),
        (post_ids[1], "zhao@xaut.edu.cn", "设计", "我可以补用户研究和商业测算，也能帮忙做访谈提纲。", "微信：zhao_xaut（演示）", "pending"),
    ]
    for post_id, email, role, message, contact, status in applications:
        now = utcnow()
        conn.execute(
            """INSERT INTO applications
               (post_id,applicant_id,role,message,contact,status,created_at,updated_at)
               VALUES (?,?,?,?,?,?,?,?)""",
            (post_id, user_ids[email], role, message, contact, status, now, now),
        )
    conn.commit()


# ---------------------------------------------------------------- request helpers


class ApiError(Exception):
    def __init__(self, status: int, message: str, code: str = "api_error"):
        super().__init__(message)
        self.status = status
        self.message = message
        self.code = code


def clean_text(value, field: str, minimum: int, maximum: int) -> str:
    text = str(value or "").strip()
    if len(text) < minimum or len(text) > maximum:
        raise ApiError(400, f"{field}长度需在 {minimum}–{maximum} 个字符之间", "validation_error")
    return text


def clean_email(value) -> str:
    email = str(value or "").strip().lower()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise ApiError(400, "请填写有效的邮箱地址", "validation_error")
    return email


def clean_list(value, field: str, allowed: set[str] | None, minimum: int = 1, maximum: int = 6) -> list[str]:
    if not isinstance(value, list):
        raise ApiError(400, f"{field}格式不正确", "validation_error")
    result = []
    for item in value:
        text = str(item).strip()
        if text and text not in result:
            result.append(text)
    if len(result) < minimum or len(result) > maximum:
        raise ApiError(400, f"{field}数量需在 {minimum}–{maximum} 之间", "validation_error")
    if allowed is not None:
        invalid = [item for item in result if item not in allowed]
        if invalid:
            raise ApiError(400, f"{field}包含不支持的选项", "validation_error")
    if any(len(item) > 20 for item in result):
        raise ApiError(400, f"{field}单项不能超过 20 个字符", "validation_error")
    return result


def user_public(row: sqlite3.Row, include_email: bool = True) -> dict:
    data = {
        "id": row["id"],
        "name": row["name"],
        "college": row["college"],
        "grade": row["grade"],
    }
    if include_email:
        data["email"] = row["email"]
        data["contact"] = row["contact"]
    return data


def load_post_row(conn: sqlite3.Connection, post_id: int):
    return conn.execute("SELECT * FROM team_posts WHERE id = ?", (post_id,)).fetchone()


def serialize_post(row: sqlite3.Row, viewer_id: int | None) -> dict:
    has_applied = bool(row["has_applied"]) if "has_applied" in row.keys() else False
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "owner_name": row["owner_name"],
        "owner_college": row["owner_college"],
        "owner_grade": row["owner_grade"],
        "title": row["title"],
        "description": row["description"],
        "roles": json.loads(row["roles"]),
        "skills": json.loads(row["skills"]),
        "commitment": row["commitment"],
        "campus": row["campus"],
        "status": row["status"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "application_count": row["application_count"] if "application_count" in row.keys() else 0,
        "is_owner": viewer_id is not None and row["user_id"] == viewer_id,
        "has_applied": has_applied,
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "XUTInnovation/1.0"

    def log_message(self, fmt, *args):
        print("[%s] %s" % (self.log_date_time_string(), fmt % args))

    # ------------------------------------------------------------ low-level output
    def send_json(self, status: int, payload: dict, headers: dict | None = None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if headers:
            for key, value in headers.items():
                self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def send_ok(self, data=None, headers: dict | None = None):
        self.send_json(200, {"ok": True, "data": data}, headers)

    def send_error_json(self, error: ApiError):
        self.send_json(error.status, {"ok": False, "error": {"code": error.code, "message": error.message}})

    def read_json(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ApiError(400, "请求长度不正确")
        if length <= 0:
            return {}
        if length > MAX_BODY:
            raise ApiError(413, "请求内容过大")
        raw = self.rfile.read(length)
        try:
            value = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ApiError(400, "请求内容不是有效 JSON")
        if not isinstance(value, dict):
            raise ApiError(400, "请求内容格式不正确")
        return value

    def get_cookie(self, name: str) -> str:
        raw = self.headers.get("Cookie", "")
        for part in raw.split(";"):
            if "=" in part:
                key, value = part.split("=", 1)
                if key.strip() == name:
                    return value.strip()
        return ""

    def set_session_cookie(self, token: str):
        self._session_cookie = (
            f"{COOKIE_NAME}={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age={SESSION_DAYS * 86400}{COOKIE_SECURE_SUFFIX}"
        )

    def clear_session_cookie(self):
        self._session_cookie = f"{COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0{COOKIE_SECURE_SUFFIX}"

    def session_headers(self) -> dict:
        cookie = getattr(self, "_session_cookie", None)
        return {"Set-Cookie": cookie} if cookie else {}

    # ------------------------------------------------------------ db/session
    def current_user(self) -> sqlite3.Row | None:
        token = self.get_cookie(COOKIE_NAME)
        if not token:
            return None
        now = utcnow()
        with closing(connect_db()) as conn:
            row = conn.execute(
                """SELECT u.*, s.token_hash AS session_token FROM sessions s
                   JOIN users u ON u.id = s.user_id
                   WHERE s.token_hash = ? AND s.expires_at > ?""",
                (token_hash(token), now),
            ).fetchone()
            if row:
                conn.execute(
                    "UPDATE sessions SET last_seen = ? WHERE token_hash = ?",
                    (now, token_hash(token)),
                )
                conn.commit()
        return row

    def require_user(self) -> sqlite3.Row:
        row = self.current_user()
        if not row:
            raise ApiError(401, "请先登录后再操作", "unauthorized")
        return row

    def issue_session(self, user_id: int) -> str:
        token = secrets.token_urlsafe(32)
        now = utcnow()
        with closing(connect_db()) as conn:
            conn.execute(
                "INSERT INTO sessions (token_hash,user_id,expires_at,created_at,last_seen) VALUES (?,?,?,?,?)",
                (token_hash(token), user_id, plus_days(SESSION_DAYS), now, now),
            )
            conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
            conn.commit()
        self.set_session_cookie(token)
        return token

    # ------------------------------------------------------------ routing
    def do_GET(self):
        path = urlparse(self.path).path
        if path.startswith("/api/"):
            self.handle_api("GET", path)
            return
        self.serve_static(path)

    def do_POST(self):
        path = urlparse(self.path).path
        if path.startswith("/api/"):
            self.handle_api("POST", path)
            return
        self.send_error_json(ApiError(404, "页面不存在", "not_found"))

    def do_PATCH(self):
        path = urlparse(self.path).path
        if path.startswith("/api/"):
            self.handle_api("PATCH", path)
            return
        self.send_error_json(ApiError(404, "页面不存在", "not_found"))

    def do_DELETE(self):
        path = urlparse(self.path).path
        if path.startswith("/api/"):
            self.handle_api("DELETE", path)
            return
        self.send_error_json(ApiError(404, "页面不存在", "not_found"))

    def handle_api(self, method: str, path: str):
        try:
            self.dispatch_api(method, path)
        except ApiError as error:
            self.send_error_json(error)
        except sqlite3.IntegrityError:
            self.send_error_json(ApiError(409, "这条记录已经存在", "conflict"))
        except Exception as error:
            print("API ERROR:", repr(error))
            self.send_error_json(ApiError(500, "服务器开小差了，请稍后重试", "internal_error"))

    def dispatch_api(self, method: str, path: str):
        # health
        if method == "GET" and path == "/api/health":
            self.send_ok({"status": "ok", "time": utcnow()})
            return
        if method == "GET" and path == "/api/presence":
            cutoff = (datetime.now(timezone.utc) - timedelta(minutes=5)).replace(microsecond=0).isoformat()
            with closing(connect_db()) as conn:
                count = conn.execute(
                    """SELECT COUNT(DISTINCT user_id) AS n FROM sessions
                       WHERE expires_at > ? AND last_seen > ?""",
                    (utcnow(), cutoff),
                ).fetchone()["n"]
            self.send_ok({"activeUsers": int(count), "windowMinutes": 5, "time": utcnow()})
            return

        # auth
        if method == "POST" and path == "/api/auth/register":
            self.api_register()
            return
        if method == "POST" and path == "/api/auth/login":
            self.api_login()
            return
        if method == "POST" and path == "/api/auth/logout":
            self.api_logout()
            return
        if method == "GET" and path == "/api/auth/me":
            user = self.require_user()
            self.send_ok({"user": user_public(user)})
            return

        # team posts
        if method == "GET" and path == "/api/team-posts":
            self.api_list_posts()
            return
        if method == "POST" and path == "/api/team-posts":
            self.api_create_post()
            return
        if method == "GET" and path == "/api/me/posts":
            self.api_my_posts()
            return
        if method == "GET" and path == "/api/me/applications":
            self.api_my_applications()
            return

        match = re.fullmatch(r"/api/team-posts/(\d+)/apply", path)
        if method == "POST" and match:
            self.api_apply(int(match.group(1)))
            return
        match = re.fullmatch(r"/api/team-posts/(\d+)/applications", path)
        if method == "GET" and match:
            self.api_post_applications(int(match.group(1)))
            return
        match = re.fullmatch(r"/api/team-posts/(\d+)", path)
        if method == "PATCH" and match:
            self.api_update_post(int(match.group(1)))
            return
        match = re.fullmatch(r"/api/applications/(\d+)", path)
        if method == "PATCH" and match:
            self.api_update_application(int(match.group(1)))
            return

        raise ApiError(404, "接口不存在", "not_found")

    # ------------------------------------------------------------ auth api
    def api_register(self):
        data = self.read_json()
        name = clean_text(data.get("name"), "姓名", 2, 20)
        email = clean_email(data.get("email"))
        password = str(data.get("password") or "")
        if len(password) < 8 or len(password) > 128:
            raise ApiError(400, "密码至少 8 位", "validation_error")
        college = clean_text(data.get("college"), "学院", 2, 40)
        grade = str(data.get("grade") or "")
        if grade not in GRADES:
            raise ApiError(400, "请选择年级", "validation_error")
        contact = str(data.get("contact") or "").strip()[:80]
        digest, salt = hash_password(password)
        with closing(connect_db()) as conn:
            cursor = conn.execute(
                """INSERT INTO users (name,email,password_hash,salt,college,grade,contact,created_at)
                   VALUES (?,?,?,?,?,?,?,?)""",
                (name, email, digest, salt, college, grade, contact, utcnow()),
            )
            conn.commit()
            user_id = int(cursor.lastrowid)
        self.issue_session(user_id)
        with closing(connect_db()) as conn:
            row = conn.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        self.send_ok({"user": user_public(row)}, self.session_headers())

    def api_login(self):
        data = self.read_json()
        email = clean_email(data.get("email"))
        password = str(data.get("password") or "")
        with closing(connect_db()) as conn:
            row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not row or not verify_password(password, row["salt"], row["password_hash"]):
            raise ApiError(401, "邮箱或密码不正确", "unauthorized")
        self.issue_session(int(row["id"]))
        self.send_ok({"user": user_public(row)}, self.session_headers())

    def api_logout(self):
        token = self.get_cookie(COOKIE_NAME)
        if token:
            with closing(connect_db()) as conn:
                conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash(token),))
                conn.commit()
        self.clear_session_cookie()
        self.send_ok({"loggedOut": True}, self.session_headers())

    # ------------------------------------------------------------ team posts
    def api_list_posts(self):
        viewer = self.current_user()
        viewer_id = int(viewer["id"]) if viewer else 0
        with closing(connect_db()) as conn:
            rows = conn.execute(
                """SELECT p.*, u.name AS owner_name, u.college AS owner_college, u.grade AS owner_grade,
                          (SELECT COUNT(*) FROM applications a WHERE a.post_id = p.id) AS application_count,
                          EXISTS(SELECT 1 FROM applications a WHERE a.post_id = p.id AND a.applicant_id = ?) AS has_applied
                   FROM team_posts p JOIN users u ON u.id = p.user_id
                   ORDER BY p.created_at DESC, p.id DESC
                   LIMIT 100""",
                (viewer_id,),
            ).fetchall()
        self.send_ok({
            "posts": [serialize_post(row, viewer_id) for row in rows],
            "viewer": user_public(viewer) if viewer else None,
        })

    def api_create_post(self):
        user = self.require_user()
        data = self.read_json()
        title = clean_text(data.get("title"), "项目方向", 4, 80)
        description = clean_text(data.get("description"), "项目介绍", 15, 1000)
        roles = clean_list(data.get("roles"), "招募角色", ROLES, 1, 4)
        skills = clean_list(data.get("skills"), "技能标签", None, 0, 8) if data.get("skills") else []
        commitment = clean_text(data.get("commitment"), "投入时间", 2, 30)
        campus = clean_text(data.get("campus"), "校区", 1, 20)
        now = utcnow()
        with closing(connect_db()) as conn:
            cursor = conn.execute(
                """INSERT INTO team_posts
                   (user_id,title,description,roles,skills,commitment,campus,status,created_at,updated_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?)""",
                (
                    user["id"], title, description,
                    json.dumps(roles, ensure_ascii=False),
                    json.dumps(skills, ensure_ascii=False),
                    commitment, campus, "open", now, now,
                ),
            )
            conn.commit()
            post_id = int(cursor.lastrowid)
            row = conn.execute(
                """SELECT p.*, u.name AS owner_name, u.college AS owner_college, u.grade AS owner_grade,
                          (SELECT COUNT(*) FROM applications a WHERE a.post_id = p.id) AS application_count,
                          0 AS has_applied
                   FROM team_posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?""",
                (post_id,),
            ).fetchone()
        self.send_ok({"post": serialize_post(row, int(user["id"]))})

    def api_update_post(self, post_id: int):
        user = self.require_user()
        data = self.read_json()
        status = str(data.get("status") or "")
        if status not in {"open", "closed"}:
            raise ApiError(400, "状态不正确", "validation_error")
        with closing(connect_db()) as conn:
            post = load_post_row(conn, post_id)
            if not post:
                raise ApiError(404, "招募不存在", "not_found")
            if post["user_id"] != user["id"]:
                raise ApiError(403, "只能管理自己发布的招募", "forbidden")
            conn.execute(
                "UPDATE team_posts SET status=?, updated_at=? WHERE id=?",
                (status, utcnow(), post_id),
            )
            conn.commit()
        self.send_ok({"id": post_id, "status": status})

    def api_apply(self, post_id: int):
        user = self.require_user()
        data = self.read_json()
        role = clean_text(data.get("role"), "申请角色", 1, 10)
        message = clean_text(data.get("message"), "申请说明", 10, 500)
        contact = clean_text(data.get("contact"), "联系方式", 3, 80)
        with closing(connect_db()) as conn:
            post = load_post_row(conn, post_id)
            if not post:
                raise ApiError(404, "招募不存在", "not_found")
            if post["user_id"] == user["id"]:
                raise ApiError(400, "不能申请自己发布的招募", "validation_error")
            if post["status"] != "open":
                raise ApiError(409, "这条招募已经停止接收申请", "closed")
            roles = json.loads(post["roles"])
            if role not in roles:
                raise ApiError(400, "请选择该招募需要的角色", "validation_error")
            existing = conn.execute(
                "SELECT id FROM applications WHERE post_id=? AND applicant_id=?",
                (post_id, user["id"]),
            ).fetchone()
            if existing:
                raise ApiError(409, "你已经申请过这条招募", "already_applied")
            now = utcnow()
            cursor = conn.execute(
                """INSERT INTO applications
                   (post_id,applicant_id,role,message,contact,status,created_at,updated_at)
                   VALUES (?,?,?,?,?,?,?,?)""",
                (post_id, user["id"], role, message, contact, "pending", now, now),
            )
            conn.commit()
            application_id = int(cursor.lastrowid)
        self.send_ok({"id": application_id, "status": "pending"})

    def api_post_applications(self, post_id: int):
        user = self.require_user()
        with closing(connect_db()) as conn:
            post = load_post_row(conn, post_id)
            if not post:
                raise ApiError(404, "招募不存在", "not_found")
            if post["user_id"] != user["id"]:
                raise ApiError(403, "只能查看自己招募的申请", "forbidden")
            rows = conn.execute(
                """SELECT a.*, u.name AS applicant_name, u.college AS applicant_college, u.grade AS applicant_grade
                   FROM applications a JOIN users u ON u.id = a.applicant_id
                   WHERE a.post_id = ? ORDER BY a.created_at DESC, a.id DESC""",
                (post_id,),
            ).fetchall()
        applications = [
            {
                "id": row["id"],
                "role": row["role"],
                "message": row["message"],
                "contact": row["contact"] if row["status"] == "accepted" else "",
                "status": row["status"],
                "created_at": row["created_at"],
                "applicant_name": row["applicant_name"],
                "applicant_college": row["applicant_college"],
                "applicant_grade": row["applicant_grade"],
            }
            for row in rows
        ]
        self.send_ok({"post": {"id": post["id"], "title": post["title"], "status": post["status"]}, "applications": applications})

    def api_update_application(self, application_id: int):
        user = self.require_user()
        data = self.read_json()
        status = str(data.get("status") or "")
        if status not in {"accepted", "rejected"}:
            raise ApiError(400, "申请状态不正确", "validation_error")
        with closing(connect_db()) as conn:
            row = conn.execute(
                """SELECT a.*, p.user_id AS owner_id, p.title AS post_title
                   FROM applications a JOIN team_posts p ON p.id = a.post_id
                   WHERE a.id = ?""",
                (application_id,),
            ).fetchone()
            if not row:
                raise ApiError(404, "申请不存在", "not_found")
            if row["owner_id"] != user["id"]:
                raise ApiError(403, "只能处理自己招募的申请", "forbidden")
            conn.execute(
                "UPDATE applications SET status=?, updated_at=? WHERE id=?",
                (status, utcnow(), application_id),
            )
            conn.commit()
        self.send_ok({"id": application_id, "status": status})

    def api_my_posts(self):
        user = self.require_user()
        with closing(connect_db()) as conn:
            rows = conn.execute(
                """SELECT p.*, u.name AS owner_name, u.college AS owner_college, u.grade AS owner_grade,
                          (SELECT COUNT(*) FROM applications a WHERE a.post_id = p.id) AS application_count,
                          0 AS has_applied
                   FROM team_posts p JOIN users u ON u.id = p.user_id
                   WHERE p.user_id = ? ORDER BY p.created_at DESC, p.id DESC""",
                (user["id"],),
            ).fetchall()
        self.send_ok({"posts": [serialize_post(row, int(user["id"])) for row in rows]})

    def api_my_applications(self):
        user = self.require_user()
        with closing(connect_db()) as conn:
            rows = conn.execute(
                """SELECT a.*, p.title AS post_title, p.status AS post_status,
                          u.name AS owner_name, u.college AS owner_college, u.contact AS owner_contact
                   FROM applications a
                   JOIN team_posts p ON p.id = a.post_id
                   JOIN users u ON u.id = p.user_id
                   WHERE a.applicant_id = ?
                   ORDER BY a.created_at DESC, a.id DESC""",
                (user["id"],),
            ).fetchall()
        self.send_ok({
            "applications": [
                {
                    "id": row["id"],
                    "post_id": row["post_id"],
                    "post_title": row["post_title"],
                    "post_status": row["post_status"],
                    "owner_name": row["owner_name"],
                    "owner_college": row["owner_college"],
                    "owner_contact": row["owner_contact"] if row["status"] == "accepted" else "",
                    "role": row["role"],
                    "message": row["message"],
                    "status": row["status"],
                    "created_at": row["created_at"],
                }
                for row in rows
            ]
        })

    # ------------------------------------------------------------ static files
    def serve_static(self, path: str):
        if path in {"/", "/index.html"}:
            file_path = BASE_DIR / "index.html"
        elif path in {"/styles.css", "/app.js"}:
            file_path = BASE_DIR / path.lstrip("/")
        elif path.startswith("/assets/"):
            candidate = (BASE_DIR / path.lstrip("/")).resolve()
            assets_root = (BASE_DIR / "assets").resolve()
            if assets_root not in candidate.parents:
                self.send_error(403)
                return
            file_path = candidate
        elif path == "/favicon.ico":
            file_path = BASE_DIR / "assets" / "xaut-emblem.png"
        else:
            self.send_error(404)
            return

        if not file_path.is_file():
            self.send_error(404)
            return
        content_type = mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
        data = file_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.end_headers()
        self.wfile.write(data)


def lan_addresses(port: int) -> list[str]:
    addresses: list[str] = []
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in addresses:
                addresses.append(f"http://{ip}:{port}")
    except OSError:
        pass
    return addresses


def main():
    init_db()
    default_host = "0.0.0.0" if os.environ.get("PORT") else "127.0.0.1"
    host = os.environ.get("HOST", default_host)
    try:
        port = int(os.environ.get("PORT", "8000"))
    except ValueError:
        port = 8000
    try:
        server = ThreadingHTTPServer((host, port), Handler)
    except OSError as error:
        print(f"启动失败：端口 {port} 无法监听（可能已被占用）。")
        print(f"详细信息：{error}")
        print("可以设置 PORT=8010 换一个端口后重试。")
        raise SystemExit(1)
    server.daemon_threads = True
    print("=" * 62)
    print("  西安理工大学大创申报交流平台 · 后端")
    print(f"  本地访问: http://127.0.0.1:{port}")
    if host == "0.0.0.0":
        for address in lan_addresses(port):
            print(f"  局域网访问: {address}")
        print("  提示：其他设备需要与本机在同一网络，并在防火墙中允许 Python。")
    print(f"  数据库:   {DB_PATH}")
    print("  演示账号: lin@xaut.edu.cn / xaut2027")
    print("  停止服务: Ctrl+C")
    print("=" * 62)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在关闭服务…")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
