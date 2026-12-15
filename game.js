import { initializeApp } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js";

import {
  getDatabase,
  ref,
  set,
  remove,
  update as firebaseUpdate,
  onValue,
  onDisconnect,
  get,
  runTransaction
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-database.js";
import { getAuth, signInAnonymously, signOut, setPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";


// ========================================
// FIREBASE
// ========================================

const firebaseConfig = {
  apiKey: "AIzaSyDcIIJrzofnRBw8woPz339R3ESbVGjZuO4",
  authDomain: "mmg-server-a8cf2.firebaseapp.com",
  databaseURL: "https://mmg-server-a8cf2-default-rtdb.firebaseio.com",
  projectId: "mmg-server-a8cf2",
  storageBucket: "mmg-server-a8cf2.firebasestorage.app",
  messagingSenderId: "812316801603",
  appId: "1:812316801603:web:441a0c8f8a9bce39cab2f6"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);
// Each page instance must have its own Firebase UID. Some browsers clone
// sessionStorage (including the auth marker) when duplicating a tab, so a
// marker-based approach can still make both tabs share one player identity.
// Rotate the anonymous identity on every fresh page load, then keep it in
// session persistence for the lifetime of this tab.
await setPersistence(auth, browserSessionPersistence);
if (auth.currentUser) await signOut(auth);
await signInAnonymously(auth);


// ========================================
// HTML
// ========================================

const menu = document.querySelector("#menu");

const nameInput = document.querySelector("#player-name");
const colorInput = document.querySelector("#player-color");
const cosmeticInput = document.querySelector("#player-cosmetic");
const gamemodeSelect = document.querySelector("#gamemode");
const roundTimeSelect = document.querySelector("#round-time");

const singleplayerButton = document.querySelector("#singleplayer");
const createButton = document.querySelector("#create-room");
const joinButton = document.querySelector("#join-room");

const roomInput = document.querySelector("#room-code");
const roomNameInput = document.querySelector("#room-name");
const ownerControls = document.querySelector("#owner-controls");
const ownerApproveJoins = document.querySelector("#owner-approve-joins");
const ownerListPublicly = document.querySelector("#owner-list-publicly");
const joinRequestsList = document.querySelector("#join-requests");
const settingsPanel = document.querySelector("#settings-panel");
const openSettingsButton = document.querySelector("#open-settings");
const closeSettingsButton = document.querySelector("#close-settings");
const roomSettingInputs = {
  playerSize: document.querySelector("#room-player-size"),
  playerSpeed: document.querySelector("#room-player-speed"),
  showCoordinates: document.querySelector("#room-show-coordinates"),
  chatEnabled: document.querySelector("#room-chat-enabled"),
  dashEnabled: document.querySelector("#room-dash-enabled")
};
const publicRoomList = document.querySelector("#public-room-list");
const refreshRoomsButton = document.querySelector("#refresh-rooms");
const rerollRoomButton = document.querySelector("#reroll-room");
const menuStatus = document.querySelector("#menu-status");

const gameUI = document.querySelector("#game-ui");
const gameStatus = document.querySelector("#game-status");
const coordinates = document.querySelector("#coordinates");
const modeStatus = document.querySelector("#mode-status");
const roundTimerDisplay = document.querySelector("#round-timer");

const startRoundButton = document.querySelector("#start-round");
const leaveButton = document.querySelector("#leave-game");

const countdown = document.querySelector("#countdown");

const pauseMenu = document.querySelector("#pause-menu");
const resumeButton = document.querySelector("#resume-game");
const pauseExitButton = document.querySelector("#pause-exit");

const exitMenu = document.querySelector("#exit-menu");
const exitMessage = document.querySelector("#exit-message");
const confirmExitButton = document.querySelector("#confirm-exit");
const cancelExitButton = document.querySelector("#cancel-exit");

const deathMenu = document.querySelector("#death-menu");
const deathStatus = document.querySelector("#death-status");
const deathExitButton = document.querySelector("#death-exit");


// ========================================
// CANVAS
// ========================================

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");

function resize() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}

addEventListener("resize", resize);
resize();


// ========================================
// PLAYER
// ========================================

const playerId = auth.currentUser.uid;

const player = {
  x: 0,
  y: 0,

  size: 40,
  speed: 4,

  name: "Cubey",
  color: "#ffffff",
  cosmetic: "none",
  alive: true
};

const players = {};
const visualPlayers = {};


// ========================================
// CAMERA
// ========================================

const camera = {
  x: 0,
  y: 0
};

function resetCamera() {
  camera.x = player.x;
  camera.y = player.y;
}

function updateCamera() {
  const smoothness = 0.12;

  camera.x +=
    (player.x - camera.x) *
    smoothness;

  camera.y +=
    (player.y - camera.y) *
    smoothness;
}

function worldToScreenX(worldX) {
  return (
    worldX -
    camera.x +
    canvas.width / 2 -
    player.size / 2
  );
}

function worldToScreenY(worldY) {
  return (
    worldY -
    camera.y +
    canvas.height / 2 -
    player.size / 2
  );
}


// ========================================
// GAME STATE
// ========================================

let playing = false;
let paused = false;
let multiplayer = false;

let room = null;
let myPlayerRef = null;

let currentGamemode = "free-roam";

let hostPlayerId = null;

let unsubscribePlayers = null;
let unsubscribeGamemode = null;
let unsubscribeRoundState = null;
let unsubscribeCountdown = null;
let unsubscribeTag = null;
let unsubscribeHost = null;
let unsubscribeRoomStatus = null;
let unsubscribeJoinRequests = null;
let pendingRequestUnsubscribe = null;
let roomOwnerUid = null;
let roomEndedByHost = false;
let rerollingRoom = false;

let roundState = "running";
let countdownStartedAt = null;

let tagPlayerId = null;
let lastTagTime = 0;
let modeState = {};
let unsubscribeModeState = null;
let unsubscribeRoomSettings = null;
let lastModeAction = 0;
let lastPotatoCheck = 0;
let lastHillScore = 0;
let pvpHealth = 100;
let pvpCharge = 0;
let charging = false;
let roundStartedAt = 0;
let keybinds = { up: "w", down: "s", left: "a", right: "d", dash: "shift", action: " " };
const DEFAULT_ROOM_SETTINGS = { playerSize: 40, playerSpeed: 4, showCoordinates: true, chatEnabled: true, dashEnabled: true };
let roomSettings = { ...DEFAULT_ROOM_SETTINGS };

let lastNetworkSend = 0;
const NETWORK_INTERVAL = 50;
let dashReadyAt = 0;
let lastMoveDirection = { x: 0, y: -1 };
let forceNetworkSend = false;
let roomMoveUnsubscribe = null;
let publicRoomsUnsubscribe = null;
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";


// ========================================
// HOST
// ========================================

function amIHost() {
  /*
    Singleplayer is always effectively host.
  */

  if (!multiplayer) {
    return true;
  }

  return hostPlayerId === playerId;
}


// ========================================
// TRAILS
// ========================================

const trails = [];

let lastTrailTime = 0;

function addTrail(now) {
  if (
    now - lastTrailTime <
    70
  ) {
    return;
  }

  trails.push({
    x:
      player.x +
      player.size / 2,

    y:
      player.y +
      player.size / 2,

    color:
      player.color,

    created:
      now
  });

  lastTrailTime = now;
}

function updateTrails(now) {
  for (
    let i =
      trails.length - 1;

    i >= 0;

    i--
  ) {
    if (
      now -
      trails[i].created >
      500
    ) {
      trails.splice(i, 1);
    }
  }
}


// ========================================
// SURVIVAL
// ========================================

const hazards = [];

let survivalStartTime = 0;
let lastHazardSpawn = 0;
let checkingSurvivalEnd = false;

function prepareSurvival() {
  hazards.length = 0;

  player.alive = true;

  deathMenu.classList.add(
    "hidden"
  );

  updateModeStatus();
}

function beginSurvival() {
  hazards.length = 0;

  player.alive = true;

  survivalStartTime =
    performance.now();

  lastHazardSpawn =
    performance.now();

  deathMenu.classList.add(
    "hidden"
  );

  if (
    multiplayer &&
    myPlayerRef
  ) {
    firebaseUpdate(
      myPlayerRef,
      {
        alive: true
      }
    ).catch(console.error);
  }

  updateModeStatus();
}

function spawnHazard() {
  const width =
    30 +
    Math.random() * 40;

  const height =
    30 +
    Math.random() * 40;

  hazards.push({
    x:
      player.x -
      canvas.width / 2 +
      Math.random() *
      canvas.width,

    y:
      player.y -
      canvas.height / 2 -
      100,

    width,
    height,

    speed:
      2.5 +
      Math.random() * 2.5
  });
}

function updateSurvival(now) {
  if (
    !["survival", "tag-survival"].includes(currentGamemode) ||
    roundState !== "running" ||
    !player.alive
  ) {
    return;
  }

  const seconds =
    (
      now -
      survivalStartTime
    ) / 1000;

  const baseDelay = 900;
  const spawnDelay = Math.max(180, baseDelay - seconds * 10);

  if (
    now -
    lastHazardSpawn >=
    spawnDelay
  ) {
    spawnHazard();

    lastHazardSpawn =
      now;
  }


  for (
    const hazard
    of hazards
  ) {
    hazard.y +=
      hazard.speed;
  }


  for (
    let i =
      hazards.length - 1;

    i >= 0;

    i--
  ) {
    if (
      hazards[i].y >
      player.y +
      canvas.height +
      500
    ) {
      hazards.splice(
        i,
        1
      );
    }
  }


  for (
    const hazard
    of hazards
  ) {
    if (
      rectanglesTouch(
        player.x,
        player.y,
        player.size,
        player.size,

        hazard.x,
        hazard.y,
        hazard.width,
        hazard.height
      )
    ) {
      killPlayer();
      break;
    }
  }
}

async function killPlayer() {
  if (!player.alive) {
    return;
  }

  player.alive = false;

  clearKeys();

  deathStatus.textContent =
    "waiting for the round to end...";

  deathMenu.classList.remove(
    "hidden"
  );


  if (
    multiplayer &&
    myPlayerRef
  ) {
    try {
      await firebaseUpdate(
        myPlayerRef,
        {
          alive: false
        }
      );
    } catch (error) {
      console.error(error);
    }

    checkSurvivalRoundEnd();
  } else {
    finishSingleplayerSurvival();
  }


  updateModeStatus();
}

function finishSingleplayerSurvival() {
  roundState = "waiting";

  hazards.length = 0;

  deathMenu.classList.add(
    "hidden"
  );

  player.alive = true;

  updateRoundButton();
  updateModeStatus();
}

async function checkSurvivalRoundEnd() {
  if (
    checkingSurvivalEnd ||
    !multiplayer ||
    !amIHost() ||
    !["survival", "tag-survival"].includes(currentGamemode) ||
    roundState !==
      "running"
  ) {
    return;
  }

  checkingSurvivalEnd = true;

  try {
    const snapshot =
      await get(
        ref(
          db,
          `rooms/${room}/players`
        )
      );

    const data =
      snapshot.val() || {};

    const ids =
      Object.keys(data);

    if (
      ids.length === 0
    ) {
      return;
    }

    const everybodyDead =
      ids.every(
        id =>
          data[id].alive ===
          false
      );

    if (everybodyDead) {
      await runTransaction(
        ref(
          db,
          `rooms/${room}/roundState`
        ),

        current => {
          if (
            current ===
            "running"
          ) {
            return "waiting";
          }

          return current;
        }
      );
    }

  } catch (error) {
    console.error(error);

  } finally {
    checkingSurvivalEnd = false;
  }
}


// ========================================
// CONTROLS
// ========================================

const keys = {};

addEventListener(
  "keydown",

  event => {
    const key =
      event.key.toLowerCase();


    if (
      key === "escape" &&
      playing
    ) {
      event.preventDefault();


      if (
        !exitMenu.classList.contains(
          "hidden"
        )
      ) {
        closeExitMenu();
        return;
      }


      if (
        !deathMenu.classList.contains(
          "hidden"
        )
      ) {
        return;
      }


      if (paused) {
        resumeGame();
      } else {
        pauseGame();
      }

      return;
    }


    if (
      !playing ||
      paused ||
      !player.alive
    ) {
      return;
    }


    if (
      roundState ===
      "countdown"
    ) {
      return;
    }

    if (key === keybinds.dash && !event.repeat && Date.now() >= dashReadyAt && roomSettings.dashEnabled) {
      let dx = (keys[keybinds.right] || keys.arrowright ? 1 : 0) - (keys[keybinds.left] || keys.arrowleft ? 1 : 0);
      let dy = (keys[keybinds.down] || keys.arrowdown ? 1 : 0) - (keys[keybinds.up] || keys.arrowup ? 1 : 0);
      if (dx === 0 && dy === 0) {
        dx = lastMoveDirection.x;
        dy = lastMoveDirection.y;
      }
      const length = Math.hypot(dx, dy) || 1;
      const burstDistance = Math.max(72, player.size * 2.4);
      player.x += (dx / length) * burstDistance;
      player.y += (dy / length) * burstDistance;
      addTrail(performance.now());
      forceNetworkSend = true;
      dashReadyAt = Date.now() + 15000;
    }
    if (key === keybinds.action && currentGamemode === "pvp") { event.preventDefault(); charging = true; }
    keys[key] = true;
  }
);


addEventListener(
  "keyup",

  event => {
    const key = event.key.toLowerCase();
    keys[key] = false;
    if (key === keybinds.action) charging = false;
  }
);


function clearKeys() {
  for (
    const key
    in keys
  ) {
    keys[key] = false;
  }
}


addEventListener(
  "blur",
  clearKeys
);


// ========================================
// PAUSE
// ========================================

function pauseGame() {
  if (!playing) {
    return;
  }

  paused = true;

  clearKeys();

  pauseMenu.classList.remove(
    "hidden"
  );
}

function resumeGame() {
  paused = false;

  clearKeys();

  pauseMenu.classList.add(
    "hidden"
  );
}

resumeButton.addEventListener(
  "click",
  resumeGame
);


// ========================================
// EXIT MESSAGES
// ========================================

const exitMessages = [
  "abandoning cubey? :(",
  "cubey will remember this",
  "touching grass already?",
  "cowardice detected",
  "fine. leave.",
  "🧊 goodbye gamer",
  "bro JUST got here 😭",
  "the cubes will miss you",
  "leaving the cube dimension?",
  "you sure about that chief?"
];

function openExitMenu() {
  if (!playing) {
    return;
  }

  clearKeys();

  pauseMenu.classList.add(
    "hidden"
  );

  deathMenu.classList.add(
    "hidden"
  );

  paused = true;

  const message =
    exitMessages[
      Math.floor(
        Math.random() *
        exitMessages.length
      )
    ];

  exitMessage.textContent =
    message;

  exitMenu.classList.remove(
    "hidden"
  );
}

function closeExitMenu() {
  exitMenu.classList.add(
    "hidden"
  );

  paused = false;

  clearKeys();

  if (
    currentGamemode ===
      "survival" &&
    !player.alive
  ) {
    deathMenu.classList.remove(
      "hidden"
    );
  }
}

pauseExitButton.addEventListener(
  "click",
  openExitMenu
);

leaveButton.addEventListener(
  "click",
  openExitMenu
);

deathExitButton.addEventListener(
  "click",
  openExitMenu
);

cancelExitButton.addEventListener(
  "click",
  closeExitMenu
);

confirmExitButton.addEventListener(
  "click",
  leaveGame
);


// ========================================
// PLAYER SETTINGS
// ========================================

function getPlayerName() {
  const name =
    nameInput.value.trim();

  if (name) {
    return name.substring(
      0,
      16
    );
  }

  return "Cubey";
}

function applyPlayerSettings() {
  player.name =
    getPlayerName();

  player.color = colorInput.value;
  player.cosmetic = cosmeticInput?.value || "none";

  currentGamemode =
    gamemodeSelect.value;
}


// ========================================
// RESET
// ========================================

function resetPlayer() {
  player.x = 0;
  player.y = 0;

  player.alive = true;
  player.size = currentGamemode === "tiny" ? 20 : (Number(roomSettings.playerSize) || 40);
  player.speed = Number(roomSettings.playerSpeed) || 4;
  player.infected = false;
  player.points = 0;
  player.finished = false;
  player.eliminatedForPotato = false;
  dashReadyAt = 0;
  forceNetworkSend = false;

  trails.length = 0;
  hazards.length = 0;

  resetCamera();

  lastNetworkSend = 0;
}

function prepareGamemode() {
  lastTagTime = 0;

  countdownStartedAt = null;

  hazards.length = 0;

  player.size = currentGamemode === "tiny" ? 20 : (roomSettings.playerSize || 40);
  player.speed = roomSettings.playerSpeed || 4;
  pvpHealth = 100;
  pvpCharge = 0;
  charging = false;
  modeState = {};

  if (
    currentGamemode ===
    "free-roam"
  ) {
    roundState = "running";

    player.alive = true;
  } else {
    roundState = "waiting";

    player.alive = true;
  }

  deathMenu.classList.add(
    "hidden"
  );

  countdown.classList.add(
    "hidden"
  );

  updateRoundButton();
  updateModeStatus();
}


// ========================================
// ROOM CODE
// ========================================

function generateRoomCode() {
  const characters = ROOM_ALPHABET;

  let code = "";

  for (
    let i = 0;
    i < 4;
    i++
  ) {
    code +=
      characters[
        Math.floor(
          Math.random() *
          characters.length
        )
      ];
  }

  return code;
}


// ========================================
// SINGLEPLAYER
// ========================================

function startSingleplayer() {
  applyPlayerSettings();
  roomSettings = { ...DEFAULT_ROOM_SETTINGS };
  coordinates.classList.remove("hidden");
  const chatElement = document.querySelector("#chat");
  if (chatElement) { chatElement.dataset.roomDisabled = "false"; chatElement.classList.remove("hidden"); }
  ownerControls?.classList.add("hidden");
  settingsPanel?.classList.add("hidden");
  if (roundTimerDisplay) roundTimerDisplay.textContent = "";

  playing = true;
  paused = false;

  multiplayer = false;

  room = null;
  myPlayerRef = null;

  hostPlayerId = playerId;
  tagPlayerId = null;

  resetPlayer();
  clearRemotePlayers();

  prepareGamemode();

  menu.classList.add(
    "hidden"
  );

  gameUI.classList.remove(
    "hidden"
  );

  pauseMenu.classList.add(
    "hidden"
  );

  exitMenu.classList.add(
    "hidden"
  );

  deathMenu.classList.add(
    "hidden"
  );

  updateGameStatus();
  updateCoordinates();
  updateModeStatus();
  updateRoundButton();
}


// ========================================
// MULTIPLAYER
// ========================================

async function enterRoomInternal(
  code,
  createdRoom = false
) {
  const cleanedCode =
    code
      .trim()
      .toUpperCase()
      .substring(0, 4);


  if (!cleanedCode) {
    menuStatus.textContent =
      "enter a room code";

    return;
  }


  applyPlayerSettings();
  roomSettings = { ...DEFAULT_ROOM_SETTINGS };

  room = cleanedCode;

  multiplayer = true;
  playing = false; // Do not run the game loop until Firebase setup succeeds.
  paused = false;

  resetPlayer();
  clearRemotePlayers();


  const roomRef =
    ref(
      db,
      `rooms/${room}`
    );

  const hostRef =
    ref(
      db,
      `rooms/${room}/host`
    );

  const gamemodeRef =
    ref(
      db,
      `rooms/${room}/gamemode`
    );

  const roundStateRef =
    ref(
      db,
      `rooms/${room}/roundState`
    );

  const countdownRef =
    ref(
      db,
      `rooms/${room}/countdown`
    );

  const tagRef =
    ref(
      db,
      `rooms/${room}/tagPlayer`
    );


  if (!createdRoom) {
    const roomSnapshot =
      await get(roomRef);


    if (
      !roomSnapshot.exists()
    ) {
      playing = false;
      multiplayer = false;

      room = null;

      menuStatus.textContent =
        "room doesn't exist";

      return;
    }


    if (roomSnapshot.child("status").val() === "ended") {
      throw new Error("the host has ended this room");
    }

    const mode =
      roomSnapshot
        .child("gamemode")
        .val();


    if (mode) {
      currentGamemode =
        mode;
    }


    hostPlayerId = roomSnapshot.child("host").val();
    roomOwnerUid = roomSnapshot.child("ownerUid").val();
    if (!roomOwnerUid) throw new Error("This room was created with an older version. Create a new room.");
    const requiresApproval = roomSnapshot.child("approveJoins").val() === true;
    const alreadyApproved = roomSnapshot.child("players").child(playerId).exists();
    if (requiresApproval && playerId !== roomOwnerUid && !alreadyApproved) {
      const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await set(ref(db, `joinRequests/${room}/${playerId}`), {
        uid: playerId, name: player.name, color: player.color, cosmetic: player.cosmetic, requestedAt: Date.now(), requestId
      });
      const requestedRoom = room;
      menuStatus.textContent = "join request sent — waiting for the room owner";
      room = null; multiplayer = false; playing = false;
      if (pendingRequestUnsubscribe) pendingRequestUnsubscribe();
      let stopPlayerWatch = null;
      let stopDecisionWatch = null;
      const stopPendingWatches = () => {
        stopPlayerWatch?.(); stopDecisionWatch?.();
        pendingRequestUnsubscribe = null;
      };
      stopPlayerWatch = onValue(ref(db, `rooms/${requestedRoom}/players/${playerId}`), snap => {
        if (snap.exists()) {
          stopPendingWatches();
          menuStatus.textContent = "approved! joining room…";
          enterRoom(requestedRoom, false);
        }
      });
      stopDecisionWatch = onValue(ref(db, `joinDecisions/${requestedRoom}/${playerId}`), snap => {
        if (snap.val()?.status === "denied" && snap.val()?.requestId === requestId) {
          stopPendingWatches();
          menuStatus.textContent = "the room owner declined your request";
        }
      });
      pendingRequestUnsubscribe = stopPendingWatches;
      return;
    }
  }


  myPlayerRef =
    ref(
      db,
      `rooms/${room}/players/${playerId}`
    );

  if (roomMoveUnsubscribe) roomMoveUnsubscribe();
  roomMoveUnsubscribe = onValue(ref(db, `rooms/${room}/movedTo`), async snap => {
    const destination = snap.val();
    if (rerollingRoom) return;
    if (destination && destination !== room) {
      await leaveGame();
      await enterRoom(destination, false);
    }
  });


  await onDisconnect(
    myPlayerRef
  ).remove();


  if (createdRoom) {

    const roomName = (roomNameInput?.value.trim() || `${player.name}'s room`).slice(0, 28);
    roomOwnerUid = playerId;
    await set(ref(db, `rooms/${room}`), {
      ownerUid: playerId,
      host: playerId,
      name: roomName,
      createdAt: Date.now(),
      approveJoins: false,
      public: false,
      status: "active",
      gamemode: currentGamemode,
      roundDuration: Number(roundTimeSelect?.value) || 0,
      roundState: currentGamemode === "free-roam" ? "running" : "waiting",
      settings: { ...roomSettings },
      players: {}
    });
    onDisconnect(ref(db, `rooms/${room}/status`)).set("ended");
    onDisconnect(ref(db, `publicRooms/${room}`)).remove();

    /*
      CREATOR BECOMES HOST.
    */

    hostPlayerId =
      playerId;


    await set(hostRef, playerId);


    /*
      If the host's connection dies,
      remove the host field.

      This does NOT automatically transfer
      host yet. That's a future Cubey problem.
    */

    await onDisconnect(
      hostRef
    ).remove();


    await remove(countdownRef);
    await remove(tagRef);
  }


  if (playerId === roomOwnerUid) {
    await onDisconnect(ref(db, `rooms/${room}/status`)).set("ended");
    await onDisconnect(ref(db, `publicRooms/${room}`)).remove();
    await onDisconnect(hostRef).remove();
  }

  await set(
    myPlayerRef,
    {
      x:
        player.x,

      y:
        player.y,

      name:
        player.name,

      color: player.color,
      cosmetic: player.cosmetic,
      alive: true,
      hp: 100,
      infected: false,
      points: 0
    }
  );


  const roomPlayersRef =
    ref(
      db,
      `rooms/${room}/players`
    );


  unsubscribePlayers =
    onValue(
      roomPlayersRef,

      snapshot => {
        const data =
          snapshot.val() || {};

        for (const id in players) delete players[id];
        Object.assign(players, data);
        if (data[playerId]) {
          player.alive = data[playerId].alive !== false;
          player.infected = data[playerId].infected === true || (currentGamemode === "infection" && modeState.infected === playerId);
          if (data[playerId].hp != null) pvpHealth = Number(data[playerId].hp) || 0;
          if (data[playerId].points != null) player.points = Number(data[playerId].points) || 0;
        }
        for (const [id, value] of Object.entries(data)) {
          if (!visualPlayers[id]) visualPlayers[id] = { ...value };
          else {
            for (const [key, field] of Object.entries(value)) {
              if (key !== "x" && key !== "y") visualPlayers[id][key] = field;
            }
          }
        }
        for (const id of Object.keys(visualPlayers)) if (!data[id]) delete visualPlayers[id];

        updateGameStatus();
        updateModeStatus();

        if (multiplayer && amIHost() && roundState === "running" && currentGamemode === "pvp") {
          const survivors = Object.entries(data).filter(([, p]) => p?.alive !== false && (p?.hp == null || Number(p.hp) > 0));
          if (Object.keys(data).length > 1 && survivors.length <= 1) set(ref(db, `rooms/${room}/roundState`), "waiting").catch(console.error);
        }
        if (multiplayer && amIHost() && roundState === "running" && currentGamemode === "infection") {
          const ids = Object.keys(data);
          if (ids.length > 1 && ids.every(id => data[id]?.infected === true)) set(ref(db, `rooms/${room}/roundState`), "waiting").catch(console.error);
        }
        if (multiplayer && amIHost() && roundState === "running" && currentGamemode === "speedrun" && Object.values(data).some(p => p?.finished === true)) {
          set(ref(db, `rooms/${room}/roundState`), "waiting").catch(console.error);
        }
        if (multiplayer && amIHost() && roundState === "running" && currentGamemode === "hot-potato") {
          const ids = Object.keys(data);
          if (ids.length > 0 && ids.every(id => data[id]?.alive === false)) set(ref(db, `rooms/${room}/roundState`), "waiting").catch(console.error);
        }

        if (
          ["survival", "tag-survival"].includes(currentGamemode) &&
          roundState ===
            "running"
        ) {
          const ids =
            Object.keys(data);

          if (
            ids.length > 0 &&
            ids.every(
              id =>
                data[id].alive ===
                false
            )
          ) {
            checkSurvivalRoundEnd();
          }
        }
      }
    );


  /*
    HOST LISTENER

    Everyone knows who owns the room.
  */

  unsubscribeHost =
    onValue(
      hostRef,

      snapshot => {
        hostPlayerId =
          snapshot.val();

        updateRoundButton();
        updateModeStatus();
      }
    );


  unsubscribeGamemode =
    onValue(
      gamemodeRef,

      snapshot => {
        const mode =
          snapshot.val();

        if (!mode) {
          return;
        }

        currentGamemode =
          mode;

        updateGameStatus();
        updateModeStatus();
        updateRoundButton();
      }
    );


  unsubscribeRoundState =
    onValue(
      roundStateRef,

      snapshot => {
        const newState =
          snapshot.val();

        if (!newState) {
          return;
        }

        const oldState =
          roundState;

        roundState =
          newState;


        if (roundState === "countdown") {
          clearKeys();
          player.alive = true;
          player.finished = false;
          player.eliminatedForPotato = false;
          pvpHealth = 100;
          deathMenu.classList.add("hidden");
          if (currentGamemode === "speedrun") { player.x = -900; player.y = -900; resetCamera(); }
        }


        if (
          oldState !==
            "running" &&
          roundState ===
            "running" &&
          ["survival", "tag-survival"].includes(currentGamemode)
        ) {
          beginSurvival();
        }


        if (
          roundState ===
            "waiting" &&
          ["survival", "tag-survival"].includes(currentGamemode)
        ) {
          prepareSurvival();
        }


        if (
          roundState ===
          "running"
        ) {
          countdown.classList.add(
            "hidden"
          );
        }


        updateRoundButton();
        updateModeStatus();
      }
    );


  unsubscribeCountdown =
    onValue(
      countdownRef,

      snapshot => {
        countdownStartedAt =
          snapshot.val();

        if (
          countdownStartedAt
        ) {
          clearKeys();
        }
      }
    );


  if (unsubscribeModeState) unsubscribeModeState();
  if (unsubscribeRoomSettings) unsubscribeRoomSettings();
  unsubscribeModeState = onValue(ref(db, `rooms/${room}/modeState`), snap => {
    modeState = snap.val() || {};
    if (currentGamemode === "hot-potato") {
      tagPlayerId = modeState.potatoHolder || null;
      if (modeState.lastExplodedHolder === playerId && !player.eliminatedForPotato) {
        player.eliminatedForPotato = true;
        killPlayer();
      }
    }
    if (currentGamemode === "infection") {
      tagPlayerId = modeState.infected || null;
      player.infected = modeState.infected === playerId || players[playerId]?.infected === true;
      if (player.infected) updateModeStatus();
    }
    updateModeStatus();
  });
  unsubscribeRoomSettings = onValue(ref(db, `rooms/${room}/settings`), snap => {
    roomSettings = { ...roomSettings, ...(snap.val() || {}) };
    player.size = currentGamemode === "tiny" ? 20 : Number(roomSettings.playerSize) || 40;
    player.speed = Number(roomSettings.playerSpeed) || 4;
    coordinates.classList.toggle("hidden", roomSettings.showCoordinates === false);
    const chatElement = document.querySelector("#chat");
    if (chatElement) { chatElement.dataset.roomDisabled = String(roomSettings.chatEnabled === false); chatElement.classList.toggle("hidden", roomSettings.chatEnabled === false); }
  });

  unsubscribeTag =
    onValue(
      tagRef,

      snapshot => {
        tagPlayerId =
          snapshot.val();

        updateModeStatus();
      }
    );


  roomOwnerUid = roomOwnerUid || playerId;
  if (unsubscribeRoomStatus) unsubscribeRoomStatus();
  unsubscribeRoomStatus = onValue(ref(db, `rooms/${room}/status`), snap => {
    if (snap.val() === "ended" && playing) {
      roomEndedByHost = true;
      playing = false;
      menuStatus.textContent = "the host left — this game has ended";
      leaveGame({ hostEnded: true, skipOwnerEnd: true }).then(() => {
        menuStatus.textContent = "the host left — this game has ended";
      });
    }
  });
  if (unsubscribeJoinRequests) unsubscribeJoinRequests();
  if (playerId === roomOwnerUid) {
    ownerControls?.classList.remove("hidden");
    ownerApproveJoins.checked = (await get(ref(db, `rooms/${room}/approveJoins`))).val() === true;
    ownerListPublicly.checked = (await get(ref(db, `rooms/${room}/public`))).val() === true;
    const savedSettings = (await get(ref(db, `rooms/${room}/settings`))).val() || {};
    roomSettings = { ...roomSettings, ...savedSettings };
    syncRoomSettingInputs();
    unsubscribeJoinRequests = onValue(ref(db, `joinRequests/${room}`), snap => renderJoinRequests(snap.val() || {}));
  } else { ownerControls?.classList.add("hidden"); }

  roomInput.value = room;


  menu.classList.add(
    "hidden"
  );

  gameUI.classList.remove(
    "hidden"
  );

  pauseMenu.classList.add(
    "hidden"
  );

  exitMenu.classList.add(
    "hidden"
  );

  deathMenu.classList.add(
    "hidden"
  );


  // Commit the transition only after the room and all listeners are ready.
  playing = true;
  updateGameStatus();
  updateCoordinates();
  updateModeStatus();
  updateRoundButton();
}

// Keep every room-entry path (create, join, reroll, redirect) on the same
// rollback path. A failed Firebase write must never leave the game running
// invisibly behind the menu.
async function enterRoom(code, createdRoom = false) {
  try {
    await enterRoomInternal(code, createdRoom);
  } catch (error) {
    console.error("Room entry failed:", error);
    await leaveGame();
    menuStatus.textContent = `couldn't enter room: ${error?.message || "Firebase error"}`;
  }
}


// ========================================
// START ROUND
// ========================================

startRoundButton.addEventListener(
  "click",
  startRound
);

async function startRound() {
  if (
    currentGamemode ===
      "free-roam" ||
    roundState !==
      "waiting"
  ) {
    return;
  }


  /*
    EXTRA CHECK:

    Even if somebody manually unhides the
    button in DevTools, a non-host client
    won't start the round through this code.
  */

  if (
    multiplayer &&
    !amIHost()
  ) {
    return;
  }


  /*
    SINGLEPLAYER
  */

  if (!multiplayer) {
    resetPlayer();

    if (["tag", "tag-survival"].includes(currentGamemode)) tagPlayerId = playerId;
    if (currentGamemode === "hot-potato") { modeState.potatoHolder = playerId; modeState.potatoDeadline = Date.now() + 12000; tagPlayerId = playerId; player.eliminatedForPotato = false; }
    if (currentGamemode === "infection") { modeState.infected = true; player.infected = true; tagPlayerId = playerId; }
    if (currentGamemode === "pvp") pvpHealth = 100;
    if (currentGamemode === "speedrun") { player.x = -900; player.y = -900; }
    roundStartedAt = Date.now();
    beginSurvival();

    roundState =
      "countdown";

    countdownStartedAt =
      Date.now();

    clearKeys();

    updateRoundButton();
    updateModeStatus();

    return;
  }


  /*
    MULTIPLAYER HOST ONLY
  */

  const stateRef =
    ref(
      db,
      `rooms/${room}/roundState`
    );


  const transaction =
    await runTransaction(
      stateRef,

      current => {
        if (
          current ===
            "waiting" ||
          current ===
            null
        ) {
          return "starting";
        }

        return;
      }
    );


  if (
    !transaction.committed
  ) {
    return;
  }


  const playersRef =
    ref(
      db,
      `rooms/${room}/players`
    );

  const snapshot =
    await get(playersRef);

  const currentPlayers =
    snapshot.val() || {};

  const ids =
    Object.keys(
      currentPlayers
    );


  if (ids.length === 0 || (["pvp", "hot-potato", "infection", "tag"].includes(currentGamemode) && ids.length < 2 && multiplayer)) {
    await set(
      stateRef,
      "waiting"
    );

    return;
  }


  const updates = {};

  for (const id of ids) {
    updates[`${id}/alive`] = true;
    updates[`${id}/hp`] = 100;
    updates[`${id}/infected`] = false;
    updates[`${id}/points`] = 0;
    updates[`${id}/finished`] = false;
    if (currentGamemode === "speedrun") { updates[`${id}/x`] = -900; updates[`${id}/y`] = -900; }
  }


  await firebaseUpdate(
    playersRef,
    updates
  );


  /*
    TAG:
    HOST PICKS ONE RANDOM CONNECTED PLAYER.
  */

  if (["tag", "tag-survival"].includes(currentGamemode)) {
    const randomId =
      ids[
        Math.floor(
          Math.random() *
          ids.length
        )
      ];


    await set(
      ref(
        db,
        `rooms/${room}/tagPlayer`
      ),
      randomId
    );
  }


  const initialModeState = {};
  if (currentGamemode === "hot-potato") {
    initialModeState.potatoHolder = ids[Math.floor(Math.random() * ids.length)];
    initialModeState.potatoDeadline = Date.now() + 12000;
    initialModeState.lastExplodedHolder = null;
  }
  if (currentGamemode === "infection") initialModeState.infected = ids[Math.floor(Math.random() * ids.length)];
  if (Object.keys(initialModeState).length) await set(ref(db, `rooms/${room}/modeState`), initialModeState);
  roundStartedAt = Date.now();

  const startedAt =
    Date.now();


  await set(
    ref(
      db,
      `rooms/${room}/countdown`
    ),
    startedAt
  );


  await set(
    stateRef,
    "countdown"
  );
}


// ========================================
// COUNTDOWN
// ========================================

let finishingCountdown =
  false;

async function updateCountdown() {
  if (
    currentGamemode === "free-roam" ||
    roundState !==
      "countdown" ||
    !countdownStartedAt
  ) {
    countdown.classList.add(
      "hidden"
    );

    return;
  }


  const elapsed =
    Date.now() -
    countdownStartedAt;


  let text = "";


  if (
    elapsed < 1000
  ) {
    text = "3";

  } else if (
    elapsed < 2000
  ) {
    text = "2";

  } else if (
    elapsed < 3000
  ) {
    text = "1";

  } else if (
    elapsed < 3500
  ) {
    text = "GO";

  } else {

    countdown.classList.add(
      "hidden"
    );


    if (
      finishingCountdown
    ) {
      return;
    }


    /*
      Only the HOST advances multiplayer
      countdown -> running.

      Everyone else just waits for Firebase.
    */

    if (
      multiplayer &&
      !amIHost()
    ) {
      return;
    }


    finishingCountdown =
      true;


    if (multiplayer) {
      try {
        await runTransaction(
          ref(
            db,
            `rooms/${room}/roundState`
          ),

          current => {
            if (
              current ===
              "countdown"
            ) {
              return "running";
            }

            return current;
          }
        );
      } catch (error) {
        console.error(error);
      }

    } else {
      roundState = "running";
      roundStartedAt = Date.now();

      if (["survival", "tag-survival"].includes(currentGamemode)) beginSurvival();

      updateRoundButton();
      updateModeStatus();
    }


    finishingCountdown =
      false;

    return;
  }


  countdown.textContent =
    text;

  countdown.classList.remove(
    "hidden"
  );
}


// ========================================
// START BUTTON
// ========================================

function updateRoundButton() {
  if (currentGamemode === "free-roam" || roundState !== "waiting" || (multiplayer && !amIHost())) {
    startRoundButton.classList.add("hidden");
    return;
  }
  const names = {
    tag: "tag", survival: "survival", "tag-survival": "tag x survival",
    pvp: "pvp", "hot-potato": "hot potato",
    infection: "infection", "king-hill": "king of the hill", speedrun: "origin escape", tiny: "tiny cubey"
  };
  startRoundButton.textContent = `start ${names[currentGamemode] || currentGamemode}`;
  startRoundButton.classList.remove("hidden");
}


// ========================================
// OWNER CONTROLS / JOIN APPROVAL
// ========================================

async function publishRoomListing() {
  if (!room || playerId !== roomOwnerUid) return;
  const info = await get(ref(db, `rooms/${room}`));
  const data = info.val() || {};
  await set(ref(db, `publicRooms/${room}`), {
    name: data.name || `${player.name}'s room`,
    hostName: player.name, gamemode: data.gamemode || currentGamemode,
    createdAt: data.createdAt || Date.now()
  });
}

function renderJoinRequests(requests) {
  if (!joinRequestsList) return;
  const rows = Object.entries(requests);
  joinRequestsList.innerHTML = rows.length ? rows.map(([uid, req]) =>
    `<div class="join-request"><span>${String(req?.name || "player").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[c]))}</span><button data-approve="${uid}">approve</button><button data-reject="${uid}">deny</button></div>`
  ).join("") : "<small>no pending join requests</small>";
  joinRequestsList.querySelectorAll("[data-approve]").forEach(btn => btn.addEventListener("click", async () => {
    if (!room || playerId !== roomOwnerUid) return;
    const uid = btn.dataset.approve;
    const request = (await get(ref(db, `joinRequests/${room}/${uid}`))).val();
    if (!request) return;
    await set(ref(db, `rooms/${room}/players/${uid}`), { x: 0, y: 0, name: request.name || "Cubey", color: request.color || "#ffffff", cosmetic: request.cosmetic || "none", alive: true, hp: 100 });
    await remove(ref(db, `joinRequests/${room}/${uid}`));
  }));
  joinRequestsList.querySelectorAll("[data-reject]").forEach(btn => btn.addEventListener("click", async () => {
    if (!room || playerId !== roomOwnerUid) return;
    const request = (await get(ref(db, `joinRequests/${room}/${btn.dataset.reject}`))).val();
    if (!request) return;
    await set(ref(db, `joinDecisions/${room}/${btn.dataset.reject}`), { status: "denied", requestId: request.requestId || "" });
    await remove(ref(db, `joinRequests/${room}/${btn.dataset.reject}`));
  }));
}

function syncRoomSettingInputs() {
  for (const [key, input] of Object.entries(roomSettingInputs)) {
    if (!input) continue;
    if (input.type === "checkbox") input.checked = roomSettings[key] !== false;
    else input.value = roomSettings[key] ?? (key === "playerSize" ? 40 : 4);
  }
}

for (const [key, input] of Object.entries(roomSettingInputs)) {
  input?.addEventListener("change", async () => {
    if (!room || playerId !== roomOwnerUid) return;
    const value = input.type === "checkbox" ? input.checked : Number(input.value);
    roomSettings[key] = value;
    await set(ref(db, `rooms/${room}/settings/${key}`), value);
    player.size = currentGamemode === "tiny" ? 20 : (Number(roomSettings.playerSize) || 40);
    player.speed = Number(roomSettings.playerSpeed) || 4;
    coordinates.classList.toggle("hidden", roomSettings.showCoordinates === false);
    const chatElement = document.querySelector("#chat");
    if (chatElement) { chatElement.dataset.roomDisabled = String(roomSettings.chatEnabled === false); chatElement.classList.toggle("hidden", roomSettings.chatEnabled === false); }
  });
}

openSettingsButton?.addEventListener("click", () => settingsPanel?.classList.toggle("hidden"));
closeSettingsButton?.addEventListener("click", () => settingsPanel?.classList.add("hidden"));
for (const [action, id] of Object.entries({ up: "bind-up", down: "bind-down", left: "bind-left", right: "bind-right", dash: "bind-dash", action: "bind-action" })) {
  const input = document.querySelector(`#${id}`);
  input?.addEventListener("change", () => {
    const value = input.value.trim().toLowerCase();
    if (!value) return;
    keybinds[action] = value === "space" ? " " : value;
    input.value = value;
  });
  input?.addEventListener("keydown", event => event.stopPropagation());
  input?.addEventListener("keyup", event => event.stopPropagation());
}

ownerApproveJoins?.addEventListener("change", async () => {
  if (room && playerId === roomOwnerUid) await set(ref(db, `rooms/${room}/approveJoins`), ownerApproveJoins.checked);
});
ownerListPublicly?.addEventListener("change", async () => {
  if (!room || playerId !== roomOwnerUid) return;
  await set(ref(db, `rooms/${room}/public`), ownerListPublicly.checked);
  if (ownerListPublicly.checked) await publishRoomListing();
  else await remove(ref(db, `publicRooms/${room}`));
});

// ========================================
// PUBLIC ROOM DIRECTORY
// ========================================

function renderPublicRooms(data = {}) {
  if (!publicRoomList) return;
  const entries = Object.entries(data).sort((a, b) => (b[1]?.createdAt || 0) - (a[1]?.createdAt || 0));
  if (!entries.length) {
    publicRoomList.innerHTML = '<p class="empty-rooms">no public rooms yet. make one!</p>';
    return;
  }
  publicRoomList.innerHTML = entries.map(([code, info]) => {
    const safeName = String(info?.name || "unnamed room").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const safeMode = String(info?.gamemode || "free-roam").replace(/[^a-z-]/g, "");
    return `<button class="public-room" data-code="${code}"><span><strong>${safeName}</strong><small>${safeMode} · ${String(info?.hostName || "Cubey").replace(/[&<>]/g, "")}</small></span><code>${code}</code></button>`;
  }).join("");
  publicRoomList.querySelectorAll("[data-code]").forEach(button => button.addEventListener("click", () => {
    roomInput.value = button.dataset.code;
    joinButton.click();
  }));
}

function watchPublicRooms() {
  if (publicRoomsUnsubscribe) publicRoomsUnsubscribe();
  publicRoomList.innerHTML = '<p class="empty-rooms">loading rooms…</p>';
  publicRoomsUnsubscribe = onValue(ref(db, "publicRooms"), snap => renderPublicRooms(snap.val() || {}), error => {
    publicRoomList.innerHTML = '<p class="empty-rooms">could not load rooms — check Firebase rules.</p>';
    console.error(error);
  });
}

refreshRoomsButton?.addEventListener("click", watchPublicRooms);
watchPublicRooms();

async function rerollRoomCode() {
  if (!multiplayer || !room || !amIHost()) return;
  rerollRoomButton.disabled = true;
  const oldCode = room;
  const oldRef = ref(db, `rooms/${oldCode}`);
  rerollingRoom = true;
  try {
    const snapshot = await get(oldRef);
    if (!snapshot.exists()) throw new Error("Room no longer exists");
    let nextCode = generateRoomCode();
    for (let attempt = 0; attempt < 20; attempt++) {
      const occupied = await get(ref(db, `rooms/${nextCode}`));
      if (!occupied.exists()) break;
      nextCode = generateRoomCode();
    }
    const roomData = snapshot.val();
    await set(ref(db, `rooms/${nextCode}`), roomData);
    if (roomData.public === true) {
      await set(ref(db, `publicRooms/${nextCode}`), {
        name: roomData.name || `${player.name}'s room`,
        hostName: player.name,
        gamemode: roomData.gamemode || currentGamemode,
        createdAt: Date.now()
      });
    }
    await set(ref(db, `rooms/${oldCode}/movedTo`), nextCode);
    await remove(ref(db, `publicRooms/${oldCode}`));
    // Keep a tiny redirect record so connected clients can follow the new code.
    await set(oldRef, { movedTo: nextCode, ownerUid: playerId });
    await leaveGame({ preserveRoom: true });
    await enterRoom(nextCode, false);
  } catch (error) {
    console.error(error);
    menuStatus.textContent = `couldn't reroll code: ${error.message}`;
  } finally {
    rerollingRoom = false;
    rerollRoomButton.disabled = false;
  }
}

rerollRoomButton?.addEventListener("click", rerollRoomCode);


// ========================================
// MENU BUTTONS
// ========================================

singleplayerButton.addEventListener(
  "click",
  startSingleplayer
);


createButton.addEventListener(
  "click",
  async () => {
    if (createButton.disabled) return;
    createButton.disabled = true;
    joinButton.disabled = true;
    singleplayerButton.disabled = true;
    menuStatus.textContent = "creating your room…";

    try {
      let code = null;
      for (let attempt = 0; attempt < 30; attempt++) {
        const candidate = generateRoomCode();
        const occupied = await get(ref(db, `rooms/${candidate}`));
        if (!occupied.exists()) {
          code = candidate;
          break;
        }
      }

      if (!code) throw new Error("couldn't find an unused room code. try again.");
      await enterRoom(code, true);
    } catch (error) {
      console.error("Room creation failed:", error);
      menuStatus.textContent = `couldn't create room: ${error?.message || "Firebase error"}`;
    } finally {
      createButton.disabled = false;
      joinButton.disabled = false;
      singleplayerButton.disabled = false;
    }
  }
);


joinButton.addEventListener(
  "click",
  async () => {
    if (joinButton.disabled) return;
    joinButton.disabled = true;
    menuStatus.textContent = "joining room…";
    try {
      await enterRoom(roomInput.value, false);
    } finally {
      joinButton.disabled = false;
    }
  }
);


roomInput.addEventListener(
  "keydown",

  event => {
    if (
      event.key ===
      "Enter"
    ) {
      joinButton.click();
    }
  }
);


// ========================================
// LEAVE
// ========================================

async function leaveGame(options = {}) {
  const leavingRoom = room;
  const wasOwner = multiplayer && room && playerId === roomOwnerUid;
  playing = false;
  if (wasOwner && !options.skipOwnerEnd && !options.preserveRoom) {
    try {
      await set(ref(db, `rooms/${leavingRoom}/status`), "ended");
      await remove(ref(db, `publicRooms/${leavingRoom}`));
    } catch (error) { console.error("Could not end hosted room:", error); }
  }
  if (roomMoveUnsubscribe) { roomMoveUnsubscribe(); roomMoveUnsubscribe = null; }
  paused = false;

  clearKeys();


  pauseMenu.classList.add(
    "hidden"
  );

  exitMenu.classList.add(
    "hidden"
  );

  deathMenu.classList.add(
    "hidden"
  );

  countdown.classList.add(
    "hidden"
  );


  if (myPlayerRef) {
    try {
      await remove(
        myPlayerRef
      );
    } catch (error) {
      console.error(error);
    }
  }


  if (
    unsubscribePlayers
  ) {
    unsubscribePlayers();

    unsubscribePlayers =
      null;
  }


  if (
    unsubscribeHost
  ) {
    unsubscribeHost();

    unsubscribeHost =
      null;
  }


  if (
    unsubscribeGamemode
  ) {
    unsubscribeGamemode();

    unsubscribeGamemode =
      null;
  }


  if (
    unsubscribeRoundState
  ) {
    unsubscribeRoundState();

    unsubscribeRoundState =
      null;
  }


  if (
    unsubscribeCountdown
  ) {
    unsubscribeCountdown();

    unsubscribeCountdown =
      null;
  }


  if (unsubscribeRoomStatus) { unsubscribeRoomStatus(); unsubscribeRoomStatus = null; }
  if (unsubscribeModeState) { unsubscribeModeState(); unsubscribeModeState = null; }
  if (unsubscribeRoomSettings) { unsubscribeRoomSettings(); unsubscribeRoomSettings = null; }
  if (unsubscribeJoinRequests) { unsubscribeJoinRequests(); unsubscribeJoinRequests = null; }
  if (pendingRequestUnsubscribe) { pendingRequestUnsubscribe(); pendingRequestUnsubscribe = null; }
  ownerControls?.classList.add("hidden");
  settingsPanel?.classList.add("hidden");
  roomSettings = { ...DEFAULT_ROOM_SETTINGS };
  coordinates.classList.remove("hidden");
  const chatElement = document.querySelector("#chat");
  if (chatElement) { chatElement.dataset.roomDisabled = "false"; chatElement.classList.remove("hidden"); }

  if (
    unsubscribeTag
  ) {
    unsubscribeTag();

    unsubscribeTag =
      null;
  }


  clearRemotePlayers();


  multiplayer = false;

  room = null;
  myPlayerRef = null;

  hostPlayerId = null;
  roomOwnerUid = null;
  tagPlayerId = null;

  roundState =
    "running";

  countdownStartedAt =
    null;

  hazards.length = 0;
  trails.length = 0;

  resetPlayer();


  menu.classList.remove(
    "hidden"
  );

  gameUI.classList.add("hidden");
  if (roundTimerDisplay) roundTimerDisplay.textContent = "";
  document.querySelector("#pvp-hud")?.classList.add("hidden");
  settingsPanel?.classList.add("hidden");

  menuStatus.textContent = "";
}


// ========================================
// PLAYERS
// ========================================

function clearRemotePlayers() {
  for (const id in players) delete players[id];
  for (const id in visualPlayers) delete visualPlayers[id];
}


function getPlayerCount() {
  if (!multiplayer) {
    return 1;
  }

  return Object.keys(
    players
  ).length;
}


// ========================================
// HUD
// ========================================

function gamemodeName(mode) {
  if (
    mode ===
    "free-roam"
  ) {
    return "free roam";
  }

  if (
    mode ===
    "tag"
  ) {
    return "tag";
  }

  if (mode === "survival") return "survival";
  const labels = { "tag-survival": "tag x survival", pvp: "pvp", "hot-potato": "hot potato", infection: "infection", "king-hill": "king of the hill", speedrun: "origin escape", tiny: "tiny cubey" };
  return labels[mode] || mode;
}


function updateGameStatus() {
  const mode =
    gamemodeName(
      currentGamemode
    );


  if (multiplayer) {
    const count =
      getPlayerCount();

    gameStatus.textContent =
      `${room} · ${mode} · ${count} player${count === 1 ? "" : "s"}`;
    rerollRoomButton?.classList.toggle("hidden", !amIHost());
  } else {
    gameStatus.textContent =
      `singleplayer · ${mode}`;
    rerollRoomButton?.classList.add("hidden");
  }
}


function updateCoordinates() {
  coordinates.textContent =
    `x: ${Math.round(player.x)} · y: ${Math.round(player.y)}`;
}


function updateModeStatus() {
  if (
    currentGamemode ===
    "free-roam"
  ) {
    modeStatus.textContent =
      "";

    return;
  }


  if (
    roundState ===
    "waiting"
  ) {
    if (
      multiplayer &&
      !amIHost()
    ) {
      modeStatus.textContent =
        "waiting for host";
    } else {
      modeStatus.textContent =
        "waiting to start";
    }

    return;
  }


  if (
    roundState ===
      "starting" ||
    roundState ===
      "countdown"
  ) {
    modeStatus.textContent =
      "get ready";

    return;
  }


  if (["tag", "tag-survival"].includes(currentGamemode)) {
    const tagText = tagPlayerId === playerId ? "YOU'RE IT" : "don't get tagged";
    modeStatus.textContent = currentGamemode === "tag-survival" ? `${tagText} · stay alive` : tagText;
    return;
  }


  if (["survival", "tag-survival"].includes(currentGamemode)) {
    if (
      !player.alive
    ) {
      modeStatus.textContent =
        "eliminated";
    } else {
      modeStatus.textContent =
        "stay alive";
    }

    return;
  }


  if (currentGamemode === "pvp") {
    modeStatus.textContent = `hp: ${pvpHealth}`;
    document.querySelector("#pvp-hud")?.classList.remove("hidden");
    const hp = document.querySelector("#pvp-health");
    if (hp) hp.textContent = `hp: ${pvpHealth}`;
    const charge = document.querySelector("#charge-green");
    if (charge) charge.style.width = `${pvpCharge}%`;
    const chargeLabel = document.querySelector("#charge-label");
    if (chargeLabel) chargeLabel.textContent = charging ? `charging ${Math.round(pvpCharge)}%` : `hold ${keybinds.action === " " ? "space" : keybinds.action} to charge`;
  } else {
    document.querySelector("#pvp-hud")?.classList.add("hidden");
    if (currentGamemode === "hot-potato") {
      const seconds = Math.max(0, Math.ceil(((modeState.potatoDeadline || Date.now()) - Date.now()) / 1000));
      modeStatus.textContent = `${tagPlayerId === playerId ? "YOU HAVE THE POTATO" : "don't get the potato"} · ${seconds}s`;
    } else if (currentGamemode === "infection") modeStatus.textContent = player.infected ? "INFECTED · spread it" : "stay uninfected";
    else if (currentGamemode === "king-hill") modeStatus.textContent = `hold the center · ${Number(player.points) || 0} points`;
    else if (currentGamemode === "speedrun") modeStatus.textContent = player.finished ? "origin reached!" : "reach the origin";
    else if (currentGamemode === "tiny") modeStatus.textContent = "tiny cubey · don't get stepped on";
    else modeStatus.textContent = "";
  }
}


// ========================================
// COLLISION
// ========================================

function rectanglesTouch(
  ax,
  ay,
  aw,
  ah,

  bx,
  by,
  bw,
  bh
) {
  return (
    ax < bx + bw &&
    ax + aw > bx &&
    ay < by + bh &&
    ay + ah > by
  );
}


// ========================================
// TAG
// ========================================

async function updateTag(now) {
  if (
    !["tag", "tag-survival", "infection", "hot-potato"].includes(currentGamemode) ||
    roundState !== "running" ||
    (multiplayer && currentGamemode !== "infection" && tagPlayerId !== playerId) ||
    (multiplayer && currentGamemode === "infection" && !player.infected)
  ) {
    return;
  }


  if (
    now -
    lastTagTime <
    1000
  ) {
    return;
  }


  for (
    const id
    in players
  ) {
    if (
      id ===
      playerId
    ) {
      continue;
    }


    const other =
      players[id];


    if (
      typeof other.x !==
        "number" ||
      typeof other.y !==
        "number"
    ) {
      continue;
    }


    if (
      rectanglesTouch(
        player.x,
        player.y,
        player.size,
        player.size,

        other.x,
        other.y,
        player.size,
        player.size
      )
    ) {
      lastTagTime =
        now;


      try {
        if (currentGamemode === "infection") {
          await firebaseUpdate(ref(db, `rooms/${room}/players/${id}`), { infected: true });
          if (multiplayer) await set(ref(db, `rooms/${room}/modeState/infected`), id);
          else modeState.infected = true;
        } else if (currentGamemode === "hot-potato") {
          await runTransaction(ref(db, `rooms/${room}/modeState/potatoHolder`), current => current === playerId ? id : current);
        } else {
          await runTransaction(ref(db, `rooms/${room}/tagPlayer`), current => current === playerId ? id : current);
        }
      } catch (error) { console.error(error); }
      break;
    }
  }
}


// ========================================
// SPECIAL MODE LOGIC
// ========================================

function updateSpecialModes(now) {
  if (roundState !== "running") return;
  const inCenter = Math.hypot(player.x, player.y) < 150;
  if (currentGamemode === "hot-potato" && multiplayer && modeState.potatoDeadline && now >= modeState.potatoDeadline && now - lastPotatoCheck > 1000) {
    lastPotatoCheck = now;
    runTransaction(ref(db, `rooms/${room}/modeState`), current => {
      if (!current || Number(current.potatoDeadline) > Date.now()) return current;
      const candidates = Object.keys(players).filter(id => players[id]?.alive !== false && id !== current.potatoHolder);
      const nextHolder = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
      return { ...current, lastExplodedHolder: current.potatoHolder, potatoHolder: nextHolder, potatoDeadline: Date.now() + 12000 };
    }).catch(console.error);
  }
  if (currentGamemode === "king-hill" && inCenter && now - lastHillScore > 1000) {
    lastHillScore = now;
    player.points = (Number(player.points) || 0) + 1;
    if (multiplayer && myPlayerRef) firebaseUpdate(myPlayerRef, { points: player.points }).catch(console.error);
  }
  if (currentGamemode === "speedrun" && Math.hypot(player.x, player.y) < 80 && !player.finished) {
    player.finished = true;
    modeStatus.textContent = "origin reached!";
    if (multiplayer && myPlayerRef) firebaseUpdate(myPlayerRef, { finished: true }).catch(console.error);
    if (!multiplayer || amIHost()) {
      roundState = "waiting";
      if (multiplayer) set(ref(db, `rooms/${room}/roundState`), "waiting").catch(console.error);
      updateRoundButton();
    }
  }
  if (currentGamemode === "pvp" && charging) pvpCharge = Math.min(100, pvpCharge + 1.8);
  if (currentGamemode === "pvp") {
    const charge = document.querySelector("#charge-green"); if (charge) charge.style.width = `${pvpCharge}%`;
    const hp = document.querySelector("#pvp-health"); if (hp) hp.textContent = `hp: ${pvpHealth}`;
  }
  if (currentGamemode === "pvp" && multiplayer && myPlayerRef && now - lastModeAction > 250) {
    for (const [id, other] of Object.entries(players)) {
      if (id === playerId || !other || other.alive === false) continue;
      if (rectanglesTouch(player.x - 10, player.y - 10, player.size + 20, player.size + 20, other.x, other.y, player.size, player.size) && pvpCharge >= 40) {
        lastModeAction = now; pvpCharge = 0;
        runTransaction(ref(db, `rooms/${room}/players/${id}/hp`), hp => Math.max(0, (Number(hp) || 100) - 25)).catch(console.error);
      }
    }
  }
  if (currentGamemode === "pvp" && multiplayer) {
    const mine = players[playerId];
    if (mine && Number.isFinite(mine.hp)) pvpHealth = mine.hp;
    if (pvpHealth <= 0 && player.alive) killPlayer();
  }
}


// ========================================
// MOVEMENT
// ========================================

function update(now) {
  if (!playing) {
    return;
  }

  if (!multiplayer && roundState !== "running" && roundTimerDisplay) roundTimerDisplay.textContent = "";

  updateCountdown();
  if (!multiplayer && currentGamemode !== "free-roam" && roundState === "running") {
    const duration = Number(roundTimeSelect?.value) || 0;
    if (duration > 0 && roundStartedAt) {
      const remaining = Math.max(0, Math.ceil((duration * 1000 - (Date.now() - roundStartedAt)) / 1000));
      if (roundTimerDisplay) roundTimerDisplay.textContent = `time: ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;
      if (remaining <= 0) {
        roundState = "waiting";
        player.alive = true;
        deathMenu.classList.add("hidden");
        updateRoundButton();
        updateModeStatus();
      }
    } else if (roundTimerDisplay) roundTimerDisplay.textContent = "";
  }
  if (multiplayer) {
    for (const [id, target] of Object.entries(players)) {
      if (id === playerId) continue;
      if (!visualPlayers[id]) visualPlayers[id] = { ...target };
      visualPlayers[id].x += ((Number(target.x) || 0) - (Number(visualPlayers[id].x) || 0)) * 0.28;
      visualPlayers[id].y += ((Number(target.y) || 0) - (Number(visualPlayers[id].y) || 0)) * 0.28;
    }
  }

  if (
    paused ||
    !player.alive
  ) {
    updateCamera();
    updateTrails(now);

    return;
  }


  if (
    roundState ===
    "countdown"
  ) {
    updateCamera();
    updateCoordinates();
    updateTrails(now);

    return;
  }


  const oldX =
    player.x;

  const oldY =
    player.y;


  const movementSpeed = player.speed;

  if (keys[keybinds.up] || keys.arrowup) player.y -= movementSpeed;
  if (keys[keybinds.down] || keys.arrowdown) player.y += movementSpeed;
  if (keys[keybinds.left] || keys.arrowleft) player.x -= movementSpeed;
  if (keys[keybinds.right] || keys.arrowright) player.x += movementSpeed;

  const directionX = (keys[keybinds.right] || keys.arrowright ? 1 : 0) - (keys[keybinds.left] || keys.arrowleft ? 1 : 0);
  const directionY = (keys[keybinds.down] || keys.arrowdown ? 1 : 0) - (keys[keybinds.up] || keys.arrowup ? 1 : 0);
  if (directionX || directionY) {
    const directionLength = Math.hypot(directionX, directionY);
    lastMoveDirection = { x: directionX / directionLength, y: directionY / directionLength };
  }

  const moved =
    oldX !== player.x ||
    oldY !== player.y;


  if (moved) {
    addTrail(now);
  }


  updateTrails(now);
  updateCamera();
  updateCoordinates();
  const dashStatus = document.querySelector("#dash-status");
  if (dashStatus) dashStatus.textContent = Date.now() >= dashReadyAt ? "dash ready" : `dash: ${Math.ceil((dashReadyAt - Date.now()) / 1000)}s`;

  if (["survival", "tag-survival"].includes(currentGamemode)) updateSurvival(now);
  if (["tag", "tag-survival", "infection", "hot-potato"].includes(currentGamemode)) updateTag(now);
  updateSpecialModes(now);


  if (
    multiplayer &&
    myPlayerRef &&
    (moved || forceNetworkSend) &&
    now -
      lastNetworkSend >=
      NETWORK_INTERVAL
  ) {
    firebaseUpdate(
      myPlayerRef,

      {
        x:
          player.x,

        y:
          player.y,

        name:
          player.name,

        color: player.color,
        cosmetic: player.cosmetic,
        alive: player.alive,
        hp: pvpHealth,
        infected: !!player.infected,
        points: Number(player.points) || 0
      }
    ).catch(
      console.error
    );


    lastNetworkSend =
      now;
    forceNetworkSend = false;
  }
}


// ========================================
// GRID
// ========================================

function drawGrid() {
  const gridSize =
    100;


  const left =
    camera.x -
    canvas.width / 2;

  const top =
    camera.y -
    canvas.height / 2;


  const startX =
    Math.floor(
      left / gridSize
    ) * gridSize;

  const startY =
    Math.floor(
      top / gridSize
    ) * gridSize;


  ctx.beginPath();

  ctx.strokeStyle =
    "#1d1d1d";

  ctx.lineWidth =
    1;


  for (
    let worldX =
      startX;

    worldX <
      left +
      canvas.width +
      gridSize;

    worldX +=
      gridSize
  ) {
    const screenX =
      worldX -
      camera.x +
      canvas.width / 2;


    ctx.moveTo(
      Math.round(
        screenX
      ) + 0.5,
      0
    );

    ctx.lineTo(
      Math.round(
        screenX
      ) + 0.5,
      canvas.height
    );
  }


  for (
    let worldY =
      startY;

    worldY <
      top +
      canvas.height +
      gridSize;

    worldY +=
      gridSize
  ) {
    const screenY =
      worldY -
      camera.y +
      canvas.height / 2;


    ctx.moveTo(
      0,
      Math.round(
        screenY
      ) + 0.5
    );

    ctx.lineTo(
      canvas.width,
      Math.round(
        screenY
      ) + 0.5
    );
  }


  ctx.stroke();
}


// ========================================
// ORIGIN
// ========================================

function drawOrigin() {
  const x =
    0 -
    camera.x +
    canvas.width / 2;

  const y =
    0 -
    camera.y +
    canvas.height / 2;


  if (
    x < -100 ||
    x >
      canvas.width + 100 ||
    y < -100 ||
    y >
      canvas.height + 100
  ) {
    return;
  }


  ctx.strokeStyle =
    "#444";

  ctx.lineWidth =
    2;


  ctx.beginPath();

  ctx.moveTo(
    x - 15,
    y
  );

  ctx.lineTo(
    x + 15,
    y
  );

  ctx.moveTo(
    x,
    y - 15
  );

  ctx.lineTo(
    x,
    y + 15
  );

  ctx.stroke();

  if (currentGamemode === "king-hill") {
    ctx.beginPath();
    ctx.strokeStyle = "#777";
    ctx.lineWidth = 2;
    ctx.arc(x, y, 150, 0, Math.PI * 2);
    ctx.stroke();
  } else if (currentGamemode === "speedrun") {
    ctx.beginPath();
    ctx.strokeStyle = "#aaa";
    ctx.lineWidth = 3;
    ctx.arc(x, y, 80, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle =
    "#666";

  ctx.font =
    "11px monospace";

  ctx.textAlign =
    "left";

  ctx.textBaseline =
    "top";


  ctx.fillText(
    "0, 0",
    x + 8,
    y + 8
  );
}


// ========================================
// TRAILS
// ========================================

function drawTrails(now) {
  for (
    const trail
    of trails
  ) {
    const age =
      now -
      trail.created;

    const alpha =
      Math.max(
        0,
        1 -
        age / 500
      );


    const x =
      worldToScreenX(
        trail.x
      ) +
      player.size / 2;

    const y =
      worldToScreenY(
        trail.y
      ) +
      player.size / 2;


    ctx.globalAlpha =
      alpha * 0.35;

    ctx.fillStyle =
      trail.color;


    const size =
      8 * alpha;


    ctx.fillRect(
      x -
      size / 2,

      y -
      size / 2,

      size,
      size
    );
  }


  ctx.globalAlpha =
    1;
}


// ========================================
// HAZARDS
// ========================================

function drawHazards() {
  if (
    !["survival", "tag-survival"].includes(currentGamemode) ||
    roundState !==
      "running"
  ) {
    return;
  }


  ctx.fillStyle =
    "#c92d2d";


  for (
    const hazard
    of hazards
  ) {
    const x =
      worldToScreenX(
        hazard.x
      );

    const y =
      worldToScreenY(
        hazard.y
      );


    ctx.fillRect(
      x,
      y,
      hazard.width,
      hazard.height
    );
  }
}


// ========================================
// CUBEY
// ========================================

function drawCubey(
  cubey,
  id,
  isLocal = false
) {
  const size =
    player.size;


  const screenX =
    worldToScreenX(
      cubey.x
    );

  const screenY =
    worldToScreenY(
      cubey.y
    );


  if (
    screenX < -100 ||
    screenX >
      canvas.width + 100 ||
    screenY < -100 ||
    screenY >
      canvas.height + 100
  ) {
    return;
  }


  if (
    cubey.alive ===
    false
  ) {
    ctx.globalAlpha =
      0.25;
  }


  ctx.fillStyle =
    cubey.color ||
    "#ffffff";


  ctx.fillRect(screenX, screenY, size, size);
  if (cubey.cosmetic === "outline") {
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.strokeRect(screenX - 2, screenY - 2, size + 4, size + 4);
  } else if (cubey.cosmetic === "crown") {
    ctx.fillStyle = "#f5d76e"; ctx.beginPath();
    ctx.moveTo(screenX + size * 0.18, screenY - 4); ctx.lineTo(screenX + size * 0.28, screenY - 15);
    ctx.lineTo(screenX + size * 0.48, screenY - 6); ctx.lineTo(screenX + size * 0.7, screenY - 15);
    ctx.lineTo(screenX + size * 0.82, screenY - 4); ctx.closePath(); ctx.fill();
  } else if (cubey.cosmetic === "checker") {
    ctx.fillStyle = "rgba(0,0,0,.24)"; ctx.fillRect(screenX, screenY, size / 2, size / 2); ctx.fillRect(screenX + size / 2, screenY + size / 2, size / 2, size / 2);
  } else if (cubey.cosmetic === "sunglasses") {
    ctx.fillStyle = "#171717";
    ctx.fillRect(screenX + size * .12, screenY + size * .28, size * .32, size * .18);
    ctx.fillRect(screenX + size * .56, screenY + size * .28, size * .32, size * .18);
    ctx.fillRect(screenX + size * .43, screenY + size * .33, size * .14, size * .06);
  } else if (cubey.cosmetic === "halo") {
    ctx.strokeStyle = "#ffe36e"; ctx.lineWidth = Math.max(2, size * .07);
    ctx.beginPath(); ctx.ellipse(screenX + size / 2, screenY - size * .18, size * .32, size * .11, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (cubey.cosmetic === "antenna") {
    ctx.strokeStyle = "#e9e9e9"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(screenX + size / 2, screenY); ctx.lineTo(screenX + size / 2, screenY - size * .32); ctx.stroke();
    ctx.fillStyle = "#ff6b8a"; ctx.beginPath(); ctx.arc(screenX + size / 2, screenY - size * .36, size * .1, 0, Math.PI * 2); ctx.fill();
  } else if (cubey.cosmetic === "bowtie") {
    ctx.fillStyle = "#ff5c8a"; ctx.beginPath(); ctx.moveTo(screenX + size * .28, screenY + size * .78); ctx.lineTo(screenX + size * .48, screenY + size * .88); ctx.lineTo(screenX + size * .28, screenY + size * .98); ctx.moveTo(screenX + size * .72, screenY + size * .78); ctx.lineTo(screenX + size * .52, screenY + size * .88); ctx.lineTo(screenX + size * .72, screenY + size * .98); ctx.fill();
  } else if (cubey.cosmetic === "stripes") {
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(2, size * .08);
    for (let i = 1; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(screenX + size * i / 3, screenY + size * .08); ctx.lineTo(screenX + size * i / 3, screenY + size * .92); ctx.stroke(); }
  } else if (cubey.cosmetic === "sparkle") {
    ctx.fillStyle = "#fff2a8"; ctx.font = `${Math.max(12, size * .48)}px Arial`; ctx.textAlign = "center"; ctx.fillText("✦", screenX + size / 2, screenY - size * .12);
  }

  ctx.globalAlpha =
    1;


  ctx.font =
    "14px Arial";

  ctx.textAlign =
    "center";

  ctx.textBaseline =
    "bottom";

  ctx.fillStyle = cubey.color || "#ffffff";


  let label =
    cubey.name ||
    "Cubey";


  if (
    multiplayer &&
    id ===
      hostPlayerId
  ) {
    label +=
      " · HOST";
  }


  if (
    ["tag", "tag-survival"].includes(currentGamemode) &&
    roundState ===
      "running" &&
    id ===
      tagPlayerId
  ) {
    label +=
      " · IT";
  }


  if (["survival", "tag-survival"].includes(currentGamemode) && cubey.alive === false) label += " · dead";
  if (currentGamemode === "infection" && cubey.infected) label += " · infected";
  if (currentGamemode === "hot-potato" && id === tagPlayerId) label += " · POTATO";
  if (currentGamemode === "pvp" && Number.isFinite(cubey.hp)) label += ` · ${cubey.hp}hp`;
  if (currentGamemode === "speedrun" && cubey.finished) label += " · FINISHED";


  ctx.fillText(
    label,
    screenX +
      size / 2,
    screenY - 5
  );


  if (isLocal) {
    ctx.fillStyle =
      "#ffffff";

    ctx.fillRect(
      screenX +
        size / 2 -
        2,

      screenY +
        size +
        4,

      4,
      4
    );
  }
}


// ========================================
// DRAW
// ========================================

function draw(now) {
  ctx.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );


  if (!playing) {
    return;
  }


  drawGrid();
  drawOrigin();

  drawTrails(now);
  drawHazards();


  if (multiplayer) {
    for (const id in players) {
      if (id === playerId) {
        drawCubey(player, id, true);
      } else {
        drawCubey(visualPlayers[id] || players[id], id, false);
      }
    }
    if (!players[playerId]) drawCubey(player, playerId, true);

  } else {

    drawCubey(
      player,
      playerId,
      true
    );
  }
}


// ========================================
// LOOP
// ========================================

function loop(now) {
  update(now);
  draw(now);

  requestAnimationFrame(
    loop
  );
}


requestAnimationFrame(
  loop
);
