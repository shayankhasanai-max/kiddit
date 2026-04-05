const tokenKey = "kiddit_token";
let token = localStorage.getItem(tokenKey) || "";
let currentUser = null;
let activeDiscussionId = null;
let allDiscussions = [];
let selectedDiscussionData = null;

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
  trash: "not nice",
  noob: "beginner",
  freak: "friend",
  shutup: "let us talk kindly",
  hell: "oh wow",
  stfu: "let us talk kindly",
  wtf: "what happened"
};

const badWordPattern = new RegExp(`\\b(${Object.keys(BAD_WORD_REPLACEMENTS).join("|")})\\b`, "gi");
const badPhrasePatterns = [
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
  return input.replace(/(?:\+?\d[\d\s().-]{5,}\d)/g, (candidate) => {
    const digitCount = (candidate.match(/\d/g) || []).length;
    if (digitCount >= 7 && digitCount <= 15) {
      return "[phone hidden]";
    }
    return candidate;
  });
}

const authSection = document.getElementById("authSection");
const appSection = document.getElementById("appSection");
const dashboardView = document.getElementById("dashboardView");
const chatScreen = document.getElementById("chatScreen");
const statusBar = document.getElementById("statusBar");
const welcomeText = document.getElementById("welcomeText");

const discussionsList = document.getElementById("discussionsList");
const startedList = document.getElementById("startedList");
const participatedList = document.getElementById("participatedList");

const chatQuestionCard = document.getElementById("chatQuestionCard");
const chatMessages = document.getElementById("chatMessages");
const chatMessageForm = document.getElementById("chatMessageForm");
const chatMessageText = document.getElementById("chatMessageText");

function sanitizeTypingText(value) {
  if (!value) return "";
  let next = value.replace(badWordPattern, (match) => BAD_WORD_REPLACEMENTS[match.toLowerCase()] || match);
  badPhrasePatterns.forEach(({ pattern, replacement }) => {
    next = next.replace(pattern, replacement);
  });
  next = next.replace(/https?:\/\/\S+|www\.\S+/gi, "[link hidden for safety]");
  next = next.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email hidden]");
  next = maskPhoneNumbers(next);
  return next;
}

function attachLiveAutoCorrection(element) {
  if (!element) return;

  element.addEventListener("input", () => {
    const oldValue = element.value;
    const caretPos = element.selectionStart || oldValue.length;
    const beforeCaret = oldValue.slice(0, caretPos);

    const newValue = sanitizeTypingText(oldValue);
    const newBeforeCaret = sanitizeTypingText(beforeCaret);

    if (newValue !== oldValue) {
      element.value = newValue;
      const nextPos = newBeforeCaret.length;
      element.setSelectionRange(nextPos, nextPos);
    }
  });
}

function setStatus(message, type = "ok") {
  statusBar.textContent = message;
  statusBar.className = `status ${type === "err" ? "err" : "ok"}`;
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function showApp(loggedIn) {
  authSection.classList.toggle("hidden", loggedIn);
  appSection.classList.toggle("hidden", !loggedIn);
}

function showChatScreen(show) {
  dashboardView.classList.toggle("hidden", show);
  chatScreen.classList.toggle("hidden", !show);
}

function renderActivityList(container, items) {
  if (!items.length) {
    container.innerHTML = '<div class="small">No discussions yet.</div>';
    return;
  }

  container.innerHTML = items
    .map(
      (item) => `<div class="list-item" data-id="${item.id}">
          <strong>${escapeHtml(item.question)}</strong>
          <div class="small">Tap to open full chat</div>
        </div>`
    )
    .join("");

  [...container.querySelectorAll(".list-item")].forEach((node) => {
    node.addEventListener("click", () => openDiscussion(Number(node.dataset.id)));
  });
}

function renderDiscussionReplies(messages) {
  if (!messages.length) {
    return '<div class="small">No replies yet. Be the first to reply kindly.</div>';
  }

  return messages
    .map(
      (msg) => `<div class="msg"><strong>${escapeHtml(msg.username)}</strong>: ${escapeHtml(msg.text)}
      <div class="small">${new Date(msg.created_at).toLocaleString()}</div></div>`
    )
    .join("");
}

function renderDiscussions() {
  if (!allDiscussions.length) {
    discussionsList.innerHTML = '<div class="small">No discussions yet.</div>';
    return;
  }

  discussionsList.innerHTML = allDiscussions
    .map((item) => {
      const count = item.message_count !== undefined ? `Replies: ${item.message_count}` : "Replies: 0";

      return `<div class="list-item" data-id="${item.id}">
          <strong>${escapeHtml(item.question)}</strong>
          <div class="small">${count}</div>
        </div>`;
    })
    .join("");

  [...discussionsList.querySelectorAll(".list-item")].forEach((node) => {
    node.addEventListener("click", () => {
      openDiscussion(Number(node.dataset.id));
    });
  });
}

function renderChatScreen() {
  if (!selectedDiscussionData) return;

  chatQuestionCard.innerHTML = `<strong>${escapeHtml(selectedDiscussionData.discussion.question)}</strong>
    <div class="small">Started by ${escapeHtml(selectedDiscussionData.discussion.creator)}</div>`;
  chatMessages.innerHTML = renderDiscussionReplies(selectedDiscussionData.messages);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  showChatScreen(true);
}

async function loadMe() {
  const me = await api("/api/me");
  currentUser = me.user;
  welcomeText.textContent = `Welcome, ${currentUser.username}!`;
}

async function loadDiscussions() {
  const data = await api("/api/discussions");
  allDiscussions = data.discussions;
  renderDiscussions();
}

async function loadMyActivity() {
  const data = await api("/api/my/discussions");
  renderActivityList(startedList, data.started);
  renderActivityList(participatedList, data.participated);
}

async function openDiscussion(id) {
  activeDiscussionId = id;
  selectedDiscussionData = await api(`/api/discussions/${id}`);
  renderChatScreen();
}

async function initLoggedInFlow() {
  try {
    await loadMe();
    await Promise.all([loadDiscussions(), loadMyActivity()]);
    showChatScreen(false);
    showApp(true);
  } catch (error) {
    token = "";
    localStorage.removeItem(tokenKey);
    showApp(false);
    setStatus(error.message, "err");
  }
}

document.getElementById("registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const email = document.getElementById("registerEmail").value.trim();
    const username = document.getElementById("registerUsername").value.trim();
    const password = document.getElementById("registerPassword").value;

    await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, username, password })
    });

    setStatus("Account created. Please login now.");
    event.target.reset();
  } catch (error) {
    setStatus(error.message, "err");
  }
});

document.getElementById("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const identifier = document.getElementById("loginIdentifier").value.trim();
    const password = document.getElementById("loginPassword").value;

    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password })
    });

    token = data.token;
    localStorage.setItem(tokenKey, token);

    await initLoggedInFlow();
    setStatus("Logged in successfully.");
    event.target.reset();
  } catch (error) {
    setStatus(error.message, "err");
  }
});

document.getElementById("newDiscussionForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const question = document.getElementById("discussionQuestion").value.trim();

    await api("/api/discussions", {
      method: "POST",
      body: JSON.stringify({ question })
    });

    setStatus("Discussion started.");
    event.target.reset();
    await Promise.all([loadDiscussions(), loadMyActivity()]);
  } catch (error) {
    setStatus(error.message, "err");
  }
});

chatMessageForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!activeDiscussionId) {
    setStatus("Select a discussion first.", "err");
    return;
  }

  try {
    const text = chatMessageText.value.trim();

    await api(`/api/discussions/${activeDiscussionId}/messages`, {
      method: "POST",
      body: JSON.stringify({ text })
    });

    chatMessageText.value = "";
    await Promise.all([openDiscussion(activeDiscussionId), loadMyActivity(), loadDiscussions()]);
    setStatus("Reply sent.");
  } catch (error) {
    setStatus(error.message, "err");
  }
});

document.getElementById("backToDiscussionsBtn").addEventListener("click", () => {
  showChatScreen(false);
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  token = "";
  currentUser = null;
  activeDiscussionId = null;
  selectedDiscussionData = null;
  localStorage.removeItem(tokenKey);
  showChatScreen(false);
  showApp(false);
  setStatus("Logged out.");
});

attachLiveAutoCorrection(document.getElementById("discussionQuestion"));
attachLiveAutoCorrection(chatMessageText);

if (token) {
  initLoggedInFlow();
} else {
  showApp(false);
}
