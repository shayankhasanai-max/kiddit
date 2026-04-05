const express = require("express");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "kiddit-dev-secret-change-me";

const db = new sqlite3.Database(path.join(__dirname, "kiddit.db"));

const BAD_WORD_REPLACEMENTS = {
  stupid: "silly",
  dumb: "goofy",
  hate: "dislike",
  idiot: "friend",
  ugly: "different",
  bitch: "mean person",
  bastard: "unkind person",
  asshole: "unkind person",
  dick: "unkind word",
  prick: "unkind person",
  slut: "unkind word",
  whore: "unkind word",
  cunt: "unkind word",
  arse: "unkind word",
  arsehole: "unkind person",
  fuck: "oops",
  fucking: "very",
  fucked: "messed up",
  motherfucker: "very unkind person",
  mf: "unkind word",
  shit: "oops",
  bullshit: "not true",
  damn: "oh wow",
  crap: "oops",
  piss: "upset",
  loser: "learner",
  moron: "friend",
  imbecile: "friend",
  retard: "person",
  retarded: "not okay",
  nerd: "smart friend",
  kill: "defeat in a game",
  murder: "hurt badly",
  die: "lose",
  dead: "inactive",
  sex: "private topic",
  sexy: "private word",
  nude: "unsafe",
  naked: "unsafe",
  porn: "unsafe content",
  porno: "unsafe content",
  penis: "private body part",
  vagina: "private body part",
  boob: "private body part",
  boobs: "private body parts",
  tit: "private body part",
  tits: "private body parts",
  horny: "excited",
  rape: "harm",
  raped: "harm",
  rapist: "harmful person",
  molest: "harm",
  molester: "harmful person",
  pervert: "unsafe person",
  creep: "unsafe person",
  pedo: "unsafe person",
  pedophile: "unsafe person",
  suicide: "get help",
  selfharm: "get help",
  suck: "not good",
  sucks: "is not great",
  nasty: "unkind",
  freak: "friend",
  trash: "not nice",
  noob: "beginner",
  shutup: "let us talk kindly",
  stfu: "let us talk kindly",
  wtf: "what happened"
};

const badWordPattern = new RegExp(
  `\\b(${Object.keys(BAD_WORD_REPLACEMENTS).join("|")})\\b`,
  "gi"
);
const BAD_PHRASE_PATTERNS = [
  { pattern: /\bshut\s+up\b/gi, replacement: "let us talk kindly" },
  { pattern: /\bgo\s+to\s+hell\b/gi, replacement: "please be kind" },
  { pattern: /\bson\s+of\s+a\s+bitch\b/gi, replacement: "please be kind" },
  { pattern: /\bfuck\s+you\b/gi, replacement: "please be kind" },
  { pattern: /\bkill\s+yourself\b/gi, replacement: "please talk kindly" },
  { pattern: /\bkys\b/gi, replacement: "please talk kindly" },
  { pattern: /\bi\s+hate\s+you\b/gi, replacement: "let us be respectful" },
  { pattern: /\byou\s+suck\b/gi, replacement: "let us be respectful" },
  { pattern: /\bsend\s+nudes?\b/gi, replacement: "unsafe request blocked" },
  { pattern: /\bnude\s+pics?\b/gi, replacement: "unsafe request blocked" },
  { pattern: /\bsend\s+pics?\b/gi, replacement: "unsafe request blocked" },
  { pattern: /\bmeet\s+me\s+alone\b/gi, replacement: "unsafe request blocked" },
  { pattern: /\bf\W*u\W*c\W*k\b/gi, replacement: "oops" },
  { pattern: /\bb\W*i\W*t\W*c\W*h\b/gi, replacement: "mean person" },
  { pattern: /\bsh\W*i\W*t\b/gi, replacement: "oops" }
];

function maskPhoneNumbers(input) {
  // Mask phone-like values across many country formats by requiring 7-15 digits.
  return input.replace(/(?:\+?\d[\d\s().-]{5,}\d)/g, (candidate) => {
    const digitCount = (candidate.match(/\d/g) || []).length;
    if (digitCount >= 7 && digitCount <= 15) {
      return "[phone hidden]";
    }
    return candidate;
  });
}

function sanitizeForKids(input) {
  if (!input || typeof input !== "string") {
    return "";
  }

  let value = input.trim();

  // Replace harmful words with softer alternatives.
  value = value.replace(badWordPattern, (match) => {
    const replacement = BAD_WORD_REPLACEMENTS[match.toLowerCase()];
    return replacement || "kind";
  });
  BAD_PHRASE_PATTERNS.forEach(({ pattern, replacement }) => {
    value = value.replace(pattern, replacement);
  });

  // Mask links and contact details to reduce off-platform risks.
  value = value.replace(/https?:\/\/\S+|www\.\S+/gi, "[link hidden for safety]");
  value = value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email hidden]");
  value = maskPhoneNumbers(value);

  return value;
}

function isValidGmail(email) {
  return /^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(email);
}

function isValidUsername(username) {
  return /^[a-zA-Z0-9_]{3,20}$/.test(username);
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

async function initDb() {
  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS discussions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      question TEXT NOT NULL,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      discussion_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (discussion_id) REFERENCES discussions(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Missing auth token." });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: "200kb" }));
app.use(express.static(path.join(__dirname, "public")));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: { error: "Too many auth attempts. Please wait 15 minutes." }
});

const contentLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 100,
  message: { error: "You are posting too fast. Please slow down." }
});

app.post("/api/auth/register", authLimiter, async (req, res) => {
  try {
    const { email, username, password } = req.body;

    if (!isValidGmail(email || "")) {
      return res.status(400).json({ error: "Only Gmail addresses are allowed." });
    }

    if (!isValidUsername(username || "")) {
      return res.status(400).json({ error: "Username must be 3-20 chars (letters, numbers, underscore)." });
    }

    if (!password || password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters." });
    }

    const hash = await bcrypt.hash(password, 10);

    await run(
      "INSERT INTO users (email, username, password_hash) VALUES (?, ?, ?)",
      [email.toLowerCase(), username, hash]
    );

    return res.json({ message: "Account created. You can now log in." });
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) {
      return res.status(400).json({ error: "Email or username already exists." });
    }
    return res.status(500).json({ error: "Failed to create account." });
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  try {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({ error: "Identifier and password are required." });
    }

    const user = await get(
      "SELECT id, email, username, password_hash FROM users WHERE email = ? OR username = ?",
      [String(identifier).toLowerCase(), identifier]
    );

    if (!user) {
      return res.status(401).json({ error: "Invalid login credentials." });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid login credentials." });
    }

    const token = jwt.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, {
      expiresIn: "7d"
    });

    return res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  } catch {
    return res.status(500).json({ error: "Login failed." });
  }
});

app.get("/api/me", authMiddleware, async (req, res) => {
  const user = await get("SELECT id, username, email, created_at FROM users WHERE id = ?", [req.user.id]);
  if (!user) return res.status(404).json({ error: "User not found." });
  return res.json({ user });
});

app.post("/api/discussions", authMiddleware, contentLimiter, async (req, res) => {
  try {
    const question = sanitizeForKids(req.body.question || "").slice(0, 500);
    const titleFromQuestion = question.slice(0, 60) || "New discussion";

    if (question.length < 5) {
      return res.status(400).json({ error: "Question should be at least 5 characters." });
    }

    const create = await run(
      "INSERT INTO discussions (title, question, created_by) VALUES (?, ?, ?)",
      [titleFromQuestion, question, req.user.id]
    );

    return res.json({ message: "Discussion started.", discussionId: create.lastID });
  } catch {
    return res.status(500).json({ error: "Could not create discussion." });
  }
});

app.get("/api/discussions", authMiddleware, async (req, res) => {
  try {
    const rows = await all(
      `SELECT d.id, d.title, d.question, d.created_at, u.username AS creator,
              COUNT(m.id) AS message_count
       FROM discussions d
       JOIN users u ON u.id = d.created_by
       LEFT JOIN messages m ON m.discussion_id = d.id
       GROUP BY d.id
       ORDER BY d.created_at DESC`
    );

    return res.json({ discussions: rows });
  } catch {
    return res.status(500).json({ error: "Could not fetch discussions." });
  }
});

app.get("/api/discussions/:id", authMiddleware, async (req, res) => {
  try {
    const discussion = await get(
      `SELECT d.id, d.title, d.question, d.created_at, d.created_by, u.username AS creator
       FROM discussions d
       JOIN users u ON u.id = d.created_by
       WHERE d.id = ?`,
      [req.params.id]
    );

    if (!discussion) {
      return res.status(404).json({ error: "Discussion not found." });
    }

    const messages = await all(
      `SELECT m.id, m.text, m.created_at, u.username
       FROM messages m
       JOIN users u ON u.id = m.user_id
       WHERE m.discussion_id = ?
       ORDER BY m.created_at ASC`,
      [req.params.id]
    );

    return res.json({ discussion, messages });
  } catch {
    return res.status(500).json({ error: "Could not fetch discussion." });
  }
});

app.post("/api/discussions/:id/messages", authMiddleware, contentLimiter, async (req, res) => {
  try {
    const discussion = await get("SELECT id FROM discussions WHERE id = ?", [req.params.id]);
    if (!discussion) return res.status(404).json({ error: "Discussion not found." });

    const text = sanitizeForKids(req.body.text || "").slice(0, 400);
    if (text.length < 1) {
      return res.status(400).json({ error: "Message cannot be empty." });
    }

    await run("INSERT INTO messages (discussion_id, user_id, text) VALUES (?, ?, ?)", [
      req.params.id,
      req.user.id,
      text
    ]);

    return res.json({ message: "Message posted." });
  } catch {
    return res.status(500).json({ error: "Could not post message." });
  }
});

app.get("/api/my/discussions", authMiddleware, async (req, res) => {
  try {
    const started = await all(
      `SELECT id, title, question, created_at
       FROM discussions
       WHERE created_by = ?
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    const participated = await all(
      `SELECT DISTINCT d.id, d.title, d.question, d.created_at
       FROM discussions d
       JOIN messages m ON m.discussion_id = d.id
       WHERE m.user_id = ?
       ORDER BY d.created_at DESC`,
      [req.user.id]
    );

    return res.json({ started, participated });
  } catch {
    return res.status(500).json({ error: "Could not load your activity." });
  }
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Kiddit running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize database", error);
    process.exit(1);
  });
