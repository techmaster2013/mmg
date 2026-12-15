import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";
import {
  getDatabase,
  ref,
  push,
  query,
  limitToLast,
  onValue,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyDcIIJrzofnRBw8woPz339R3ESbVGjZuO4",
  authDomain: "mmg-server-a8cf2.firebaseapp.com",
  databaseURL: "https://mmg-server-a8cf2-default-rtdb.firebaseio.com",
  projectId: "mmg-server-a8cf2",
  storageBucket: "mmg-server-a8cf2.firebasestorage.app",
  messagingSenderId: "812316801603",
  appId: "1:812316801603:web:441a0c8f8a9bce39cab2f6"
};

const app = getApps()[0] || initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);
let authUid = null;
onAuthStateChanged(auth, user => { authUid = user?.uid || null; });
const chat = document.querySelector("#chat");
const log = document.querySelector("#chat-log");
const form = document.querySelector("#chat-form");
const input = document.querySelector("#chat-input");
const nameInput = document.querySelector("#player-name");
const gameUI = document.querySelector("#game-ui");
const gameStatus = document.querySelector("#game-status");
const coordinates = document.querySelector("#coordinates");
const hideChatButton = document.querySelector("#hide-chat");

let room = null;
let stopChat = null;

function esc(text="") {
  return String(text).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function currentRoom() {
  if (gameUI.classList.contains("hidden")) return null;
  const status = gameStatus.textContent || "";
  if (status.startsWith("singleplayer")) return null;
  const code = status.split(" · ")[0]?.trim();
  return /^[A-Z2-9]{4}$/.test(code || "") ? code : null;
}

function localMessage(name, text) {
  const row = document.createElement("div");
  row.className = "chat-message";
  const label = document.createElement("b");
  label.textContent = name;
  row.append(label, document.createTextNode(` ${text}`));
  log.append(row);
  log.scrollTop = log.scrollHeight;
}

function watchRoom(code) {
  if (stopChat) stopChat();
  room = code;
  log.innerHTML = "";
  if (!room) {
    const inGame = !gameUI.classList.contains("hidden");
    chat.classList.toggle("hidden", !inGame || chat.dataset.roomDisabled === "true");
    if (inGame && chat.dataset.roomDisabled !== "true") localMessage("MMG", "singleplayer chat is local. try /help");
    return;
  }

  chat.classList.toggle("hidden", chat.dataset.roomDisabled === "true");
  const q = query(ref(db, `rooms/${room}/chat`), limitToLast(40));
  stopChat = onValue(q, snap => {
    const rows = Object.values(snap.val() || {}).sort((a,b)=>(a.at||0)-(b.at||0));
    const myName = (nameInput.value.trim() || "Cubey").slice(0,16);
    log.innerHTML = rows.filter(m => !m.to || m.to === myName || m.name === myName).map(m => {
      const prefix = m.to ? `[whisper] ` : "";
      return `<div class="chat-message"><b>${esc(m.name || "Cubey")}</b> ${prefix}${esc(m.text || "")}</div>`;
    }).join("");
    log.scrollTop = log.scrollHeight;
  });
}

setInterval(() => {
  const next = currentRoom();
  if (next !== room) watchRoom(next);
}, 300);

form.addEventListener("submit", async event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  const myName = (nameInput.value.trim() || "Cubey").slice(0,16);
  if (text === "/help") {
    localMessage("MMG", "/help · /coords · /coordinates · /w name message");
    return;
  }
  if (text === "/coords" || text === "/coordinates") {
    localMessage("MMG", coordinates?.textContent || "coordinates unavailable");
    if (room) await push(ref(db, `rooms/${room}/chat`), { uid: authUid, name: myName, text: coordinates?.textContent || "coordinates unavailable", at: serverTimestamp() });
    return;
  }
  if (text.startsWith("/w ")) {
    const match = text.match(/^\/w\s+(\S+)\s+(.+)$/i);
    if (!match) { localMessage("MMG", "usage: /w name message"); return; }
    if (!room) { localMessage("MMG", "whispers only work in rooms"); return; }
    await push(ref(db, `rooms/${room}/chat`), { uid: authUid, name: myName, to: match[1].slice(0,16), text: match[2].slice(0,200), at: serverTimestamp() });
    localMessage("you → " + match[1], match[2]);
    return;
  }
  if (!room) { localMessage(myName, text.slice(0,240)); return; }
  await push(ref(db, `rooms/${room}/chat`), { uid: authUid, name: myName, text: text.slice(0,240), at: serverTimestamp() });
});

hideChatButton?.addEventListener("click", () => {
  chat.classList.toggle("collapsed");
  hideChatButton.textContent = chat.classList.contains("collapsed") ? "show" : "hide";
});

input.addEventListener("keydown", event => event.stopPropagation());
input.addEventListener("keyup", event => event.stopPropagation());
