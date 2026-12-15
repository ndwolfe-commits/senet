// ============================================================================
// SENET SCREEN
// ----------------------------------------------------------------------------
// Draws the game and handles taps. All game decisions are made by engine.js;
// this file only shows the state and passes actions on.
// ============================================================================

import { RULES, rulesSummary } from "./rules.js";
import { newGame, throwSticks, applyMove, explainTap, legalMoves, resign } from "./engine.js?v=27";
import { createNet, newRoomCode } from "./net.js?v=27";
import { sound } from "./sound.js?v=27";
import { fireworks } from "./fireworks.js";
import { chooseMove } from "./ai.js?v=27";
import { runChecks, insideAnotherApp, deviceLine } from "./check.js?v=27";

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const params = new URLSearchParams(location.search);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
};

const app = {
  mode: null, // "local" | "host" | "guest"
  me: "A",
  game: null,
  room: params.get("room"),
  net: null,
  stream: null,
  peerStream: null,
  conn: "",
  pieces: [],
  nextPieceId: 1,
  flash: null,
  flashTimer: null,
  inGame: false,
  selected: null, // the move being previewed: tap once to see it, again to make it
};
const root = $("#app");

const ICON = {
  mic: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  chat: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  eye: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  cam: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 11l6-3v8l-6-3"/></svg>',
};
const SYMBOL = {
  15: '<svg aria-hidden="true" viewBox="0 0 24 28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><ellipse cx="12" cy="7" rx="4" ry="5"/><path d="M12 12v14M5 15h14"/></svg>',
  26: '<svg aria-hidden="true" viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 4v16M3 7h8M3 11h8M18 4v16M14 7h8M14 11h8M29 4v16M25 7h8M25 11h8"/><circle cx="7" cy="23" r="3"/><circle cx="18" cy="23" r="3"/><circle cx="29" cy="23" r="3"/></svg>',
  27: '<svg aria-hidden="true" viewBox="0 0 36 26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6l4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3M2 14l4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3M2 22l4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3"/></svg>',
  28: '<svg aria-hidden="true" viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="6" r="3"/><path d="M7 10l-4 14h8z"/><circle cx="18" cy="6" r="3"/><path d="M18 10l-4 14h8z"/><circle cx="29" cy="6" r="3"/><path d="M29 10l-4 14h8z"/></svg>',
  29: '<svg aria-hidden="true" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="6" r="3"/><path d="M8 10l-4 14h8z"/><circle cx="20" cy="6" r="3"/><path d="M20 10l-4 14h8z"/></svg>',
};

// Where square n sits on the upright board: up the first column, down the
// middle, up the last.
function place(n) {
  if (n <= 10) return { col: 0, row: 10 - n };
  if (n <= 20) return { col: 1, row: n - 11 };
  return { col: 2, row: 30 - n };
}

// ------------------------------------------------------------------ home ---

function showHome(note = "") {
  app.inGame = false;
  const name = store.get("senet-name") || "";
  const last = lastGame();
  // An invite link for a game that isn't ours: offer to join it.
  const joining = app.room && !(last && last.room === app.room);
  const resumable = !joining && last && !last.over;
  const opponent = resumable ? last.names[last.me === "A" ? "B" : "A"] : "";
  const otherApp = insideAnotherApp();
  const solo = soloGame();
  const soloSaved = !joining && solo && solo.game && solo.game.phase !== "over";
  clearTimeout(app.aiTimer);
  const outside = otherApp ? `<div class="warnbox">This page is open inside ${otherApp === "an app" ? "another app" : esc(otherApp)}, where the camera often doesn't work. Open it in ${/Android/.test(navigator.userAgent) ? "Chrome" : "Safari"} instead.
        <div class="row"><button class="btn gold" data-act="open-out">Open in ${/Android/.test(navigator.userAgent) ? "Chrome" : "Safari"}</button><button class="btn plain" data-act="copy-here">Copy link</button></div></div>` : "";
  app.screen = showHome;
  if (joining) {
    root.innerHTML = `
    <div class="home">
      <h1>SENET</h1>
      <p class="lead">You've been invited to a game of Senet.</p>
      ${filmCard()}
      <label class="field">Your name
        <input id="name" maxlength="14" autocomplete="given-name" value="${esc(name)}" placeholder="Your name">
      </label>
      <p id="name-note"></p>
      <button class="btn gold" data-act="guest">Join the game</button>
      ${facesSwitch()}
      ${outside}
      <p id="home-note">${esc(note)}</p>
    </div>`;
    return;
  }
  root.innerHTML = `
    <div class="home">
      <h1>SENET</h1>
      <p class="lead">The board game of ancient Egypt,<br>played for five thousand years.</p>
      ${filmCard()}
      ${resumable ? `<button class="btn gold" data-act="resume">Continue your game with ${esc(opponent)}</button>` : ""}
      <button class="btn ${resumable ? "plain" : "gold"} big" data-act="friend">Play a friend<small>Send a link. See and hear each other.</small></button>
      <button class="btn plain big" data-act="solo-pick">Play the computer<small>${soloSaved ? "Continue your game, or start a new one" : "Easy, medium or hard"}</small></button>
      <button class="btn plain big" data-act="local">Two players, one phone<small>Pass it back and forth</small></button>
      ${outside}
      <p id="home-note">${esc(note)}</p>
      <p class="foot"><button class="link" data-act="check">Check my connection</button> · Version ${VERSION}</p>
    </div>`;
}

// The film, offered first: most people have never played.
function filmCard() {
  return `<button class="filmcard" data-act="film" aria-label="How to play: 3-minute film">
    <img src="film-poster.jpg" alt=""><span class="play">▶</span>
    <span class="label">How to play<small>3-minute film</small></span></button>`;
}

function facesSwitch() {
  return `<button class="btn plain small" data-act="faces">${facesOff() ? "Faces and voice: off (board only). Tap to turn on." : "Faces and voice: on. Tap to turn off."}</button>`;
}

// Playing a friend: only now do we ask for a name.
function showFriend() {
  app.screen = showFriend;
  const name = store.get("senet-name") || "";
  showLobby(`
    <p class="lead">Play a friend</p>
    <label class="field">Your name, so they know who's inviting them
      <input id="name" maxlength="14" autocomplete="given-name" value="${esc(name)}" placeholder="Your name">
    </label>
    <p id="name-note"></p>
    <button class="btn gold" data-act="host">Send an invite link</button>
    ${facesSwitch()}
    <p>${facesOff() ? "Board only. You can still send typed messages." : "You'll be asked for your camera and microphone so you can see and hear each other."}</p>
    <button class="btn plain" data-act="home">Back</button>`);
}

// The name typed on this screen, else the one this phone remembers.
// Only a name actually typed here changes what the phone remembers.
function myName(fallback) {
  const input = $("#name");
  if (!input) return store.get("senet-name") || fallback;
  const name = input.value.trim() || fallback;
  store.set("senet-name", name === fallback ? "" : name);
  return name;
}

// Online games need a name, so the other player sees who they're playing.
function needName(why) {
  const input = $("#name");
  if (!input || input.value.trim()) return false;
  input.focus();
  const note = $("#name-note");
  if (note) note.textContent = why;
  return true;
}

function showLobby(html) {
  app.inGame = false;
  root.innerHTML = `<div class="home"><h1>SENET</h1>${html}</div>`;
}

// Inside the iPhone app the page has no web address of its own, so invitations
// point at the public web version, which anyone can open on any phone.
const PUBLIC_URL = "https://ndwolfe-commits.github.io/senet/";
const inApp = !/^https?:$/.test(location.protocol);
function inviteLink() {
  return `${inApp ? PUBLIC_URL : location.origin + location.pathname}?room=${app.room}`;
}

function showInvite() {
  showLobby(`
    <p>Send this link to the other player. The game starts when they open it.</p>
    <div class="linkbox">${esc(inviteLink())}</div>
    <button class="btn gold" data-act="whatsapp">Send by WhatsApp</button>
    <div class="row">
      <button class="btn plain" data-act="share">Another way</button>
      <button class="btn plain" data-act="copy">Copy link</button>
    </div>
    <p id="lobby-note">Connecting…</p>`);
}

// --------------------------------------------------------------- joining ---

const facesOff = () => store.get("senet-faces") === "off";

async function getMedia() {
  app.mediaOff = "";
  if (params.has("novideo") || facesOff()) return null;
  if (!navigator.mediaDevices) { app.mediaOff = "missing"; return null; }
  const video = { facingMode: "user", width: { ideal: 480 }, height: { ideal: 480 } };
  try { return await navigator.mediaDevices.getUserMedia({ audio: true, video }); } catch (e) { /* try sound only */ }
  try { return await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { app.mediaOff = e && e.name === "NotAllowedError" ? "refused" : "missing"; return null; }
}

const VERSION = 27;

function connect() {
  if (app.net) app.net.close();
  app.net = createNet({
    room: app.room,
    me: app.me,
    getPing: () => ({ name: app.name, rev: app.game ? app.game.rev || 0 : -1 }),
    stream: app.stream,
    onMessage,
    onPeerStream(remote) { app.peerStream = remote; attachVideo(); },
    onStatus,
    onCallState,
  });
}

function onStatus(status) {
  const was = app.conn;
  app.conn = status;
  // Whenever the link comes up, put our copy of the game on the relay.
  if (status !== "offline" && was !== status && app.game && app.mode === "host") app.net.sendState(app.game);
  const note = $("#lobby-note");
  if (note) {
    note.textContent = status === "offline" ? "No connection yet. Trying…"
      : app.mode === "host" ? "Waiting for them to join…"
      : "Connected. Fetching the game…";
  }
  if (app.inGame) update();
}

function adopt(game) {
  const first = !app.inGame;
  app.selected = null;
  app.game = game;
  save();
  app.net.sendState(game); // keep our stored copy on the relay up to date too
  if (first) { if (app.mode === "guest" || app.game.phase !== "opening") showGame(); } else { react(); update(); }
}

function onMessage(msg, { stored }) {
  if (msg.t === "state" && msg.game) {
    const mine = app.game ? app.game.rev || 0 : -1;
    if ((msg.game.rev || 0) > mine) adopt(msg.game);
    return;
  }
  if (msg.t === "chat" && !stored && typeof msg.text === "string") return gotChat(msg.text.slice(0, 200));
  if (msg.t === "note" && !stored) return gotNote(msg);
  if (msg.t !== "ping" || stored) return;
  // They're behind us (they reloaded, say): send them the game again.
  if (app.game && typeof msg.rev === "number" && msg.rev < (app.game.rev || 0)) app.net.sendState(app.game);
  if (app.mode === "host") {
    // The guest is here: record their name, show the board, and send the game.
    const named = msg.name && app.game.names.B !== msg.name;
    if (named) app.game = { ...app.game, names: { ...app.game.names, B: msg.name }, rev: (app.game.rev || 0) + 1, fx: [] };
    if (named || !app.inGame) { save(); app.net.sendState(app.game); }
    if (!app.inGame) showGame(); else if (named) update();
  }
}

async function startHost(resume) {
  app.mode = "host";
  app.solo = null;
  app.me = "A";
  const kept = resume && savedGame(app.room);
  app.name = myName((kept && kept.names.A) || "Player 1");
  if (!resume) app.room = newRoomCode();
  try { history.replaceState(null, "", `?room=${app.room}${params.has("novideo") ? "&novideo=1" : ""}`); } catch (e) { /* no address bar inside the app */ }
  app.game = (resume && savedGame(app.room)) || newGame({ A: app.name, B: "Player 2" });
  save();
  showLobby(facesOff() ? "<p>Starting…</p>" : "<p>Getting your camera ready…</p>");
  app.chat = [];
  app.stream = await getMedia();
  // Resuming a game that's already under way: go straight to the board.
  if (resume && app.game.phase !== "opening") showGame(); else showInvite();
  connect();
}

async function startGuest() {
  app.mode = "guest";
  app.solo = null;
  app.me = "B";
  const kept = savedGame(app.room);
  app.name = myName((kept && kept.names.B) || "Player 2");
  showLobby(facesOff() ? "<p>Starting…</p>" : "<p>Getting your camera ready…</p>");
  app.chat = [];
  app.stream = await getMedia();
  app.game = savedGame(app.room);
  if (app.game) showGame(); else showLobby('<p id="lobby-note">Joining the game…</p>');
  connect();
}

// Pick up the last online game, as whichever player we were.
function resumeLast() {
  const last = lastGame();
  if (!last) return showHome();
  app.room = last.room;
  if (last.me === "A") startHost(true); else startGuest();
}

function startLocal() {
  app.mode = "local";
  app.solo = null;
  app.me = "A";
  app.name = myName("Player 1");
  app.game = newGame({ A: app.name, B: "Player 2" });
  showGame();
}

// ------------------------------------------------- against the computer ---
// You are always player A; the computer is player B and plays by itself.

function pickLevel() {
  clearTimeout(app.aiTimer);
  app.name = $("#name") ? myName("You") : (app.game && app.game.names.A) || "You";
  const saved = soloGame();
  const can = saved && saved.game && saved.game.phase !== "over" && !app.inGame;
  app.screen = pickLevel;
  showLobby(`${can ? `<button class="btn gold" data-act="solo-resume">Continue your game (${esc(saved.level)})</button><p>Or start a new game:</p>` : `<p class="lead">How strong should the computer be?</p>`}
    <button class="btn plain" data-act="solo" data-level="easy">Easy</button>
    <button class="btn plain" data-act="solo" data-level="medium">Medium</button>
    <button class="btn plain" data-act="solo" data-level="hard">Hard</button>
    <button class="btn plain" data-act="home">Back</button>`);
}

function startSolo(level, saved) {
  if (app.net) { app.net.close(); app.net = null; }
  app.mode = "local";
  app.solo = level;
  app.me = "A";
  app.game = saved || newGame({ A: app.name || "You", B: "Computer" });
  save();
  showGame();
  soloStep();
}

function soloGame() {
  try { return JSON.parse(store.get("senet-solo")); } catch (e) { return null; }
}

// When it is the computer's turn, it throws, pauses, then moves, at a pace you can follow.
function soloStep() {
  clearTimeout(app.aiTimer);
  if (!app.solo || !app.inGame) return;
  const g = app.game;
  if (g.phase === "over" || g.turn !== "B") return;
  app.aiTimer = setTimeout(() => {
    const now = app.game;
    if (!app.solo || !app.inGame || now.phase === "over" || now.turn !== "B") return;
    if (!now.pending) return commit(throwSticks(now));
    commit(applyMove(now, chooseMove(now, app.solo)));
  }, g.pending ? 1400 : 1000);
}

// ------------------------------------------------------------------ game ---

function showGame() {
  window.scrollTo(0, 0);
  app.inGame = true;
  app.pieces = [];
  const remote = app.mode !== "local";
  let cells = "";
  for (let row = 0; row < 10; row++) {
    for (const n of [10 - row, 11 + row, 30 - row]) {
      const special = RULES.squareInfo[n];
      cells += `<button class="cell${n % 2 === 0 ? " red" : ""}${special ? " special" : ""}" data-n="${n}"
        aria-label="Square ${n}${special ? ", " + special.name : ""}"><span class="num">${n}</span>${SYMBOL[n] || ""}</button>`;
    }
  }
  root.innerHTML = `
    <div class="top"><div class="carved">SENET <span class="ver">v${VERSION}</span></div><span class="topbtns"><button data-act="rules">Rules</button><button data-act="menu">Menu</button></span></div>
    <div class="game">
      <div class="frame"><div class="board" id="board">${cells}</div></div>
      <div class="side">
        <div class="tile them"><div class="initial" id="them-initial"></div><video id="them-video" autoplay playsinline muted hidden></video><audio id="them-audio" playsinline></audio><div class="vstat" id="vstat"></div><button class="bubble" id="bubble" data-act="chat" hidden></button>
          <div class="tag"><i class="dot" id="them-dot"></i><span id="them-name"></span></div>
          <button class="hear" data-act="hear" hidden>Tap to hear them</button></div>
        <div class="card status"><div class="carved" id="headline"></div><div class="sub" id="sub"></div></div>
        <div class="card sticks" id="sticks"><div class="set">${'<div class="stick idle"></div>'.repeat(RULES.sticks.count)}</div><div class="val" id="val"></div></div>
        <button class="btn gold" id="throw" data-act="throw">Throw sticks</button>
        <div class="card off"><div><span id="off-me-label"></span><span id="off-me"></span></div><div><span id="off-them-label"></span><span id="off-them"></span></div></div>
        <div class="tile me"><div class="initial" id="me-initial"></div><video id="me-video" autoplay playsinline muted hidden></video>
          <div class="tag"><i class="dot" id="me-dot"></i><span id="me-name"></span></div>
          ${remote ? `<div class="av"><button data-act="chat" id="chat-btn" aria-label="Send a typed message">${ICON.chat}</button><button data-act="mic" aria-label="Mute microphone">${ICON.mic}</button><button data-act="cam" aria-label="Turn camera off">${ICON.cam}</button><button data-act="selfview" aria-label="Hide my own picture from me">${ICON.eye}</button></div>` : ""}
        </div>
      </div>
    </div>`;
  attachVideo();
  if (app.call) onCallState(app.call);
  update();
}

function attachVideo() {
  if (!app.inGame) return;
  const pairs = [["#me-video", "#me-initial", app.stream], ["#them-video", "#them-initial", app.peerStream]];
  for (const [vSel, iSel, stream] of pairs) {
    const video = $(vSel);
    const hasPicture = stream && stream.getVideoTracks().length > 0;
    if (stream && video.srcObject !== stream) {
      video.srcObject = stream;
      const playing = video.play();
      if (playing) playing.catch(() => {});
    }
    // You can hide your own picture from yourself; the other player still sees you.
    const show = hasPicture && !(vSel === "#me-video" && store.get("senet-hide-self") === "1");
    video.hidden = !show;
    $(iSel).hidden = !!show;
  }
  // No pictures at all (board-only game, the computer, or two on one phone): shrink the tiles to name bars.
  const anyPicture = pairs.some(([, , stream]) => stream && stream.getVideoTracks().length > 0);
  $(".side").classList.toggle("clean", !anyPicture);
  for (const act of ["mic", "cam", "selfview"]) { const b = $(`[data-act="${act}"]`); if (b) b.hidden = !app.stream || (act !== "mic" && !app.stream.getVideoTracks().length); }
  const eye = $('[data-act="selfview"]');
  if (eye) {
    const hidden = store.get("senet-hide-self") === "1";
    eye.classList.toggle("off", hidden);
    eye.setAttribute("aria-label", hidden ? "Show my own picture to me" : "Hide my own picture from me");
  }
  soundNote();
}

// Their picture plays silently in the video tile. Their voice plays through a
// separate audio element that carries only the sound, started by a tap,
// because phones refuse to start sound without one.
function wakeSound() {
  const remote = app.peerStream;
  const audio = $("#them-audio");
  if (!remote || !audio) return;
  const tracks = remote.getAudioTracks();
  if (!tracks.length) { app.sound = "none"; return soundNote(); }
  if (!audio.srcObject || audio.srcObject.getAudioTracks()[0] !== tracks[0]) {
    audio.srcObject = new MediaStream(tracks);
    tracks[0].onmute = soundNote;
    tracks[0].onunmute = soundNote;
    app.sound = "";
  }
  if (app.sound === "on" && !audio.paused) return;
  audio.muted = false;
  audio.volume = 1;
  const playing = audio.play();
  const ok = () => { app.sound = "on"; soundNote(); };
  if (playing) playing.then(ok).catch(() => { app.sound = "blocked"; soundNote(); });
  else ok();
}

const CALL_TEXT = {
  calling: "Starting video…",
  checking: "Connecting video…",
  connected: "",
  dropped: "Video dropped. Reconnecting…",
  failed: "Faces not connecting. Trying again…",
  blocked: "Faces can't connect on this network. The game still works.",
};

// One line on their tile saying where video and sound have got to.
function soundNote() {
  const el = $("#vstat");
  if (!el) return;
  let text = CALL_TEXT[app.call] || "";
  if (app.call === "connected") {
    const track = app.peerStream && app.peerStream.getAudioTracks()[0];
    if (!track || app.sound === "none") text = "Their microphone isn't on";
    else if (app.sound !== "on") text = "Tap anywhere to turn sound on";
    else if (track.muted || track.readyState === "ended") text = "No sound coming from their phone";
  }
  if (app.call === "blocked") text += " Tap the speech bubble to type to them.";
  if (!text && app.mediaOff && app.mode !== "local") {
    text = app.mediaOff === "refused" ? "Your camera and mic are not allowed. Allow them in your browser settings, then reload." : "Your camera and mic aren't available in this browser.";
  }
  el.textContent = text;
}

function onCallState(state) {
  app.call = state;
  soundNote();
}

// Phones cut the camera and microphone when you leave the page (to send the
// link, say). On coming back, check them and start fresh ones if they died.
async function refreshMedia() {
  if (!app.inGame || app.mode === "local" || !app.stream || document.visibilityState !== "visible") return;
  await new Promise((done) => setTimeout(done, 1500));
  const dead = app.stream.getTracks().some((t) => t.readyState === "ended" || (t.kind === "audio" && t.muted));
  if (!dead) return;
  const fresh = await getMedia();
  if (!fresh) return;
  app.stream.getTracks().forEach((t) => t.stop());
  app.stream = fresh;
  app.net.replaceStream(fresh);
  document.querySelectorAll(".av button").forEach((b) => b.classList.remove("off"));
  attachVideo();
}
document.addEventListener("visibilitychange", refreshMedia);

const them = () => (app.me === "A" ? "B" : "A");
const twoOnOne = () => app.mode === "local" && !app.solo; // two people sharing this phone
const canAct = () => app.game.phase !== "over" && (twoOnOne() || app.game.turn === app.me);

function headline() {
  const g = app.game;
  const local = twoOnOne();
  const turnName = g.names[g.turn];
  if (g.phase === "over") return [local || g.winner !== app.me ? `${g.names[g.winner]} wins` : "You win", `${g.resigned ? g.names[g.resigned] + " resigned. " : ""}Tap New game to play again.`];
  const mine = !local && g.turn === app.me;
  const who = mine ? "Your turn" : `${turnName}'s turn`;
  if (g.phase === "opening") {
    return [who, `${mine ? "Throw" : "Throwing"} for the start. The first ${RULES.opening.throwNeeded} begins.`];
  }
  if (g.pending) {
    const what = g.pending.leftover ? `Leftover ${g.pending.value}` : `${mine ? "You threw" : "Threw"} ${g.pending.value}`;
    return [what, mine || local ? "The glowing pieces can move. Tap one." : `${turnName} is choosing a move.`];
  }
  return [who, mine || local ? "Throw the sticks." : g.log[g.log.length - 2] || ""];
}

function setFlash(text) {
  app.flash = text;
  clearTimeout(app.flashTimer);
  app.flashTimer = setTimeout(() => { app.flash = null; if (app.inGame) update(); }, 2600);
  update();
}

function dots(count, side) {
  return count ? `<i class="dot ${side === "dark" ? "dark" : ""}"></i>`.repeat(count) : "none";
}

function update() {
  const g = app.game;
  const me = app.me, op = them();
  const [head, sub] = headline();
  $("#headline").textContent = head;
  const subEl = $("#sub");
  const remote = app.mode !== "local";
  const lost = remote && app.conn !== "connected";
  const lostText = app.conn === "offline" ? "No connection. Trying to get it back…"
    : `${g.names[op]} isn't on the game page right now. Waiting for them…`;
  const sel = app.selected;
  subEl.textContent = app.flash || (sel ? previewText(sel) : lost ? lostText : sub);
  subEl.classList.toggle("warn", !!app.flash || (lost && !sel));

  for (const [who, key] of [[me, "me"], [op, "them"]]) {
    const side = g.colour[who];
    $(`#${key}-name`).textContent = g.names[who] + (!twoOnOne() && who === me && g.names[who] !== "You" ? " (you)" : "");
    $(`#${key}-dot`).className = `dot ${side === "dark" ? "dark" : side ? "" : "none"}`;
    $(`#${key}-initial`).textContent = (g.names[who][0] || "?").toUpperCase();
    $(`#off-${key}-label`).textContent = `${g.names[who]} off`;
    $(`#off-${key}`).innerHTML = side ? dots(g.off[side], side) : "none";
  }

  const sticks = [...document.querySelectorAll(".stick")];
  const thrown = g.lastThrow && g.lastThrow.sticks && g.lastThrow.sticks.length === sticks.length;
  sticks.forEach((el, i) => { el.className = `stick ${thrown ? (g.lastThrow.sticks[i] ? "" : "dark") : "idle"}`; });
  $("#val").textContent = g.lastThrow ? g.lastThrow.value : "";

  const btn = $("#throw");
  if (g.phase === "over") { btn.textContent = "New game"; btn.disabled = false; }
  else if (app.selected) { btn.textContent = "Move"; btn.disabled = false; }
  else if (g.pending && canAct()) { btn.textContent = "Tap a piece"; btn.disabled = true; }
  else { btn.textContent = "Throw sticks"; btn.disabled = !canAct() || !!g.pending; }

  syncPieces();

  // Show the other player's last move: a faint ring where the piece came from,
  // which fades away after a few seconds, and one soft pulse where it landed.
  // Your own moves get no ring: you know where you moved from.
  const lm = g.lastMove;
  const key = lm ? `${g.rev || 0}:${lm.from}:${lm.to}` : "";
  if (app.lastPulse !== key) document.querySelectorAll(".cell.from").forEach((el) => el.classList.remove("from", "from-dark", "fading"));
  if (lm && lm.from && app.lastPulse !== key) {
    const moved = lm.to ? app.pieces.find((p) => p.sq === lm.to) : null;
    const mine = !twoOnOne() && lm.by === app.me;
    const cell = $(`.cell[data-n="${lm.from}"]`);
    if (cell && !g.board[lm.from] && !mine) {
      cell.classList.add("from");
      if (moved ? moved.side === "dark" : g.colour[g.turn] !== "dark") cell.classList.add("from-dark");
      clearTimeout(app.ghostTimer);
      app.ghostTimer = setTimeout(() => cell.classList.add("fading"), 2500);
    }
    if (moved) {
      app.lastPulse = key;
      moved.el.classList.remove("landed"); void moved.el.offsetWidth; moved.el.classList.add("landed");
    }
  }

  document.querySelectorAll(".cell.target, .cell.target2").forEach((el) => el.classList.remove("target", "target2"));
  for (const p of app.pieces) p.el.classList.toggle("picked", !!sel && p.sq === sel.from);
  // After a throw, the pieces that can move glow, so nobody has to guess.
  const movable = !sel && g.pending && canAct() ? new Set(legalMoves(g).map((m) => m.from)) : new Set();
  for (const p of app.pieces) p.el.classList.toggle("can", movable.has(p.sq));
  // A piece covers the square's symbol completely: hide the symbol underneath.
  document.querySelectorAll(".cell[data-n]").forEach((el) => el.classList.toggle("occupied", !!g.board[+el.dataset.n]));
  if (sel && sel.to !== "off") {
    $(`.cell[data-n="${sel.to}"]`).classList.add("target");
    if (sel.waters) $(`.cell[data-n="${sel.finalTo}"]`).classList.add("target2");
  }
}

// Keep one element per piece so pieces slide between squares.
function syncPieces() {
  const board = $("#board");
  const g = app.game;
  for (const side of ["light", "dark"]) {
    const want = [];
    for (let n = 1; n <= RULES.squares; n++) if (g.board[n] === side) want.push(n);
    const mine = app.pieces.filter((p) => p.side === side);
    const lost = mine.filter((p) => !want.includes(p.sq));
    const gained = want.filter((n) => !mine.some((p) => p.sq === n));
    lost.forEach((p, i) => {
      if (i < gained.length) { p.sq = gained[i]; return; }
      p.el.classList.add("gone");
      setTimeout(() => p.el.remove(), 350);
      app.pieces = app.pieces.filter((q) => q !== p);
    });
    gained.slice(lost.length).forEach((n) => {
      const el = document.createElement("div");
      el.className = `piece ${side}`;
      el.innerHTML = "<i></i>";
      board.appendChild(el);
      app.pieces.push({ id: app.nextPieceId++, side, sq: n, el });
    });
  }
  for (const p of app.pieces) {
    const { col, row } = place(p.sq);
    p.el.style.left = `calc((100% + 3px) / 3 * ${col})`;
    p.el.style.top = `calc((100% + 3px) / 10 * ${row})`;
  }
}

// Sounds and animation for whatever just happened.
function react() {
  const fx = app.game.fx || [];
  if (fx.includes("throw")) {
    sound.throwSticks();
    const el = $("#sticks");
    if (el) { el.classList.remove("toss"); void el.offsetWidth; el.classList.add("toss"); }
  }
  for (const name of ["move", "swap", "waters", "off"]) if (fx.includes(name)) sound[name]();
  if (fx.includes("win")) celebrate();
}

// The winner gets fireworks. The loser gets a raspberry.
function celebrate() {
  const g = app.game;
  const iWon = twoOnOne() || g.winner === app.me;
  const banner = document.createElement("div");
  if (g.resigned && !iWon) {                                  // you gave up: no raspberry for that
    banner.className = "banner lost";
    banner.innerHTML = `<div class="carved">You resigned</div><div>${esc(g.names[g.winner])} wins.</div>`;
    root.appendChild(banner);
    return setTimeout(() => banner.remove(), 3500);
  }
  banner.className = `banner ${iWon ? "" : "lost"}`;
  if (iWon) {
    banner.innerHTML = `<div class="carved">${twoOnOne() ? esc(g.names[g.winner]) + " wins!" : "You win!"}</div>${g.resigned ? `<div>${esc(g.names[g.resigned])} resigned.</div>` : ""}`;
    fireworks(root);
    sound.win();
  } else {
    banner.innerHTML = `<div class="carved">Pfffffft!</div><div>${esc(g.names[g.winner])} wins.</div>`;
    sound.raspberry();
    cryingFace();
  }
  root.appendChild(banner);
  setTimeout(() => banner.remove(), 5200);
}

// The loser's own face (their live camera) bounces around the screen in tears.
function cryingFace(seconds = 8) {
  const box = document.createElement("div");
  box.className = "cry";
  const hasCamera = app.stream && app.stream.getVideoTracks().some((t) => t.enabled && t.readyState === "live");
  box.innerHTML = `<div class="face">${hasCamera ? "<video autoplay playsinline muted></video>"
    : `<span class="carved">${esc((app.game.names[app.me][0] || "?").toUpperCase())}</span>`}</div>
    <i class="tear"></i><i class="tear right"></i><i class="tear late"></i><i class="tear right late"></i>`;
  root.appendChild(box);
  if (hasCamera) { const v = $("video", box); v.srcObject = app.stream; v.play().catch(() => {}); }
  const size = 124;
  let x = 30, y = 60, vx = 2.6, vy = 2.1;
  const start = performance.now();
  function step(now) {
    const w = root.clientWidth - size, h = root.clientHeight - size - 40;
    x += vx; y += vy;
    if (x < 0 || x > w) { vx = -vx; x = Math.max(0, Math.min(w, x)); }
    if (y < 0 || y > h) { vy = -vy; y = Math.max(0, Math.min(h, y)); }
    box.style.transform = `translate(${x}px, ${y}px)`;
    if ((now - start) / 1000 < seconds && box.isConnected) requestAnimationFrame(step); else box.remove();
  }
  requestAnimationFrame(step);
}

// Every change is saved on this phone, so a crash or a closed app loses nothing.
function save() {
  if (app.solo && app.game) return store.set("senet-solo", JSON.stringify({ level: app.solo, game: app.game }));
  if (app.mode === "local" || !app.room || !app.game) return;
  store.set("senet-game-" + app.room, JSON.stringify(app.game));
  store.set("senet-last", JSON.stringify({ room: app.room, me: app.me, names: app.game.names, over: app.game.phase === "over" }));
}

function lastGame() {
  try { return JSON.parse(store.get("senet-last")); } catch (e) { return null; }
}

function savedGame(room) {
  try { return JSON.parse(store.get("senet-game-" + room)); } catch (e) { return null; }
}

function commit(next, bump = 1) {
  if (next === app.game) return;
  next = { ...next, rev: (app.game.rev || 0) + bump };
  app.selected = null;
  app.game = next;
  save();
  if (app.net) app.net.sendState(next);
  react();
  update();
  soloStep();
}

// Tap any piece to see where it would go; tap others to compare. Nothing moves
// until you press the gold "Move" button (or tap the square it lands on).
function tapCell(n) {
  if (!canAct()) return setFlash(app.game.phase === "over" ? "The game is over." : "Wait for your turn.");
  const sel = app.selected;
  if (sel && (n === sel.to || n === sel.finalTo)) return commit(applyMove(app.game, sel.from));
  app.selected = null;
  if (sel && n === sel.from) return update(); // tapped the same piece: put it down
  const reason = explainTap(app.game, n);
  if (!reason) {
    app.selected = legalMoves(app.game).find((m) => m.from === n);
    app.flash = null;
    return update();
  }
  if (sel && !app.game.board[n]) return update(); // tapped an empty square: just cancel the preview
  sound.nope();
  const piece = app.pieces.find((p) => p.sq === n);
  if (piece) { piece.el.classList.remove("shake"); void piece.el.offsetWidth; piece.el.classList.add("shake"); }
  setFlash(reason);
}

function previewText(m) {
  if (m.to === "off") return "This piece would leave the board.";
  if (m.waters) return `Would fall in the Waters and go back to ${m.finalTo}.`;
  if (m.swap) return `Would swap places with the piece on ${m.to}.`;
  return `Would move ${m.dir < 0 ? "back " : ""}to ${m.to}.`;
}

function showRules() {
  const sheet = document.createElement("div");
  sheet.className = "sheet";
  sheet.innerHTML = `<h2>Rules</h2><ol>${rulesSummary().map((line) => `<li>${esc(line)}</li>`).join("")}</ol>
    <button class="btn plain" data-act="film">Watch the 3-minute film</button>
    <button class="btn gold" data-act="close-rules">Back to the game</button>`;
  root.appendChild(sheet);
}

// Restart or leave. The sheet itself is the "are you sure?".
function showMenu() {
  const old = $(".sheet"); if (old) old.remove();
  const sheet = document.createElement("div");
  sheet.className = "sheet menu";
  const online = app.mode !== "local";
  const playing = app.game.phase !== "over";
  sheet.innerHTML = `<h2>Menu</h2>
    ${online && playing ? `<button class="btn plain" data-act="ask-restart">Ask ${esc(app.game.names[them()])} to start again</button>
      <button class="btn plain" data-act="resign-ask">Resign this game</button>` : ""}
    ${!online ? `<button class="btn plain" data-act="restart">Start this game again</button>` : ""}
    ${app.solo ? `<button class="btn plain" data-act="solo-pick">Change level (now ${esc(app.solo)})</button>` : ""}
    <button class="btn plain" data-act="exit">${online ? "Leave for now (the game is kept)" : "Exit to the first screen"}</button>
    <button class="btn gold" data-act="close-rules">Back to the game</button>`;
  root.appendChild(sheet);
}

function sheet(html, cls = "menu") {
  const old = $(".sheet"); if (old) old.remove();
  const el = document.createElement("div");
  el.className = `sheet ${cls}`;
  el.innerHTML = html;
  root.appendChild(el);
}

// Giving up: the other player wins. Asked twice, because it can't be undone.
function askResign() {
  sheet(`<h2>Resign?</h2><p>${esc(app.game.names[them()])} wins this game. This can't be undone.</p>
    <button class="btn plain" data-act="resign">Yes, resign</button>
    <button class="btn gold" data-act="close-rules">No, keep playing</button>`);
}

// Starting again mid-game needs both players to agree.
function askRestart() {
  if (!app.net || app.conn !== "connected") { $(".sheet").remove(); return setFlash(`${app.game.names[them()]} isn't here to ask right now.`); }
  app.net.sendNote({ ask: "restart" });
  app.asked = Date.now();
  $(".sheet").remove();
  setFlash(`Asked ${app.game.names[them()]} to start again…`);
}

function gotNote(msg) {
  const name = app.game ? app.game.names[them()] : "They";
  if (msg.ask === "restart" && app.inGame) {
    sound.move();
    return sheet(`<h2>Start again?</h2><p>${esc(name)} would like to scrap this game and start a new one.</p>
      <button class="btn plain" data-act="agree-restart">Yes, start again</button>
      <button class="btn gold" data-act="refuse-restart">No, keep playing</button>`);
  }
  if (msg.answer === "restart" && app.asked && Date.now() - app.asked < 5 * 60000) {
    app.asked = 0;
    if (msg.yes) { commit(newGame(app.game.names), 10); setFlash("New game."); }
    else setFlash(`${name} would rather keep playing.`);
  }
}

function restartGame() {
  if (app.mode !== "local") return;
  clearTimeout(app.aiTimer);
  app.game = newGame(app.game.names);
  app.selected = null;
  save();
  showGame();
  soloStep();
}

function exitGame() {
  clearTimeout(app.aiTimer);
  if (app.net) { app.net.close(); app.net = null; }
  if (app.stream) { app.stream.getTracks().forEach((t) => t.stop()); app.stream = null; }
  app.peerStream = null;
  app.call = "";
  showHome();
}

function showFilm() {
  const old = $(".sheet"); if (old) old.remove();
  const sheet = document.createElement("div");
  sheet.className = "sheet film";
  sheet.innerHTML = `<video src="film.mp4?v=${VERSION}" poster="film-poster.jpg" controls playsinline preload="metadata"></video>
    <button class="btn gold" data-act="close-rules">${app.inGame ? "Back to the game" : "Back"}</button>`;
  root.appendChild(sheet);
  const playing = $("video", sheet).play();
  if (playing) playing.catch(() => {});
}

const CHECKS = [["browser", "Browser"], ["camera", "Camera"], ["mic", "Microphone"], ["game", "Game link"], ["direct", "Faces: direct path"], ["relay", "Faces: relay for difficult networks"]];
const MARK = { ok: "✓", warn: "!", bad: "✕", wait: "…" };
function showCheck() {
  const sheet = document.createElement("div");
  sheet.className = "sheet";
  sheet.innerHTML = `<h2>Connection check</h2>
    <div class="checks">${CHECKS.map(([key, label]) => `<div class="check wait" data-check="${key}"><b>${MARK.wait}</b><div><span>${label}</span><small></small></div></div>`).join("")}</div>
    <p id="check-sum">Testing… this takes about 20 seconds.</p>
    <div class="row"><button class="btn plain" data-act="copy-check">Copy results</button><button class="btn gold" data-act="close-rules">Back</button></div>`;
  root.appendChild(sheet);
  const got = {};
  runChecks((key, state, text) => {
    got[key] = { state, text };
    const row = $(`[data-check="${key}"]`, sheet);
    if (!row) return;
    row.className = `check ${state}`;
    $("b", row).textContent = MARK[state];
    $("small", row).textContent = text;
  }).then(() => {
    const bad = (k) => got[k] && got[k].state === "bad";
    const sum = $("#check-sum", sheet);
    if (!sum) return;
    sum.textContent = bad("game") ? "The game itself can't connect from here. Try another network."
      : bad("camera") || bad("mic") ? "You can play, but the other player won't see or hear you until the camera and microphone are allowed."
      : got.browser.state === "warn" ? "Open this page in Safari or Chrome for faces and voice."
      : got.direct.state !== "ok" && got.relay.state !== "ok" ? "You can play, but this network will probably block faces and voice."
      : got.relay.state !== "ok" ? "Ready to play. Faces and voice should work on this network, but may not if the other player's network is strict."
      : "Everything works.";
    app.checkText = `Senet v${VERSION} check (${deviceLine()})\n` + CHECKS.map(([key, label]) => `${MARK[got[key].state]} ${label}${got[key].text ? ": " + got[key].text : ""}`).join("\n") + `\n${sum.textContent}`;
  });
}

async function copyText(text, where, done) {
  try { await navigator.clipboard.writeText(text); if (where) where.textContent = done; }
  catch (e) { if (where) where.textContent = "Couldn't copy. Press and hold the text to copy it."; }
}

// ------------------------------------------------------- typed messages ---
// A fallback for when faces and voice can't connect, or are switched off.
const QUICK = ["Good move!", "Your turn", "I can't hear you", "Back in a minute", "Ha!"];

function gotChat(text) {
  app.chat = (app.chat || []).concat({ mine: false, text }).slice(-40);
  sound.move();
  if ($("#chat-list")) return drawChat();
  const bubble = $("#bubble");
  if (!bubble) return;
  bubble.textContent = text;
  bubble.hidden = false;
  clearTimeout(app.bubbleTimer);
  app.bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 9000);
  const btn = $("#chat-btn");
  if (btn) btn.classList.add("unread");
}

function drawChat() {
  const list = $("#chat-list");
  if (!list) return;
  const them = app.game.names[app.me === "A" ? "B" : "A"];
  list.innerHTML = (app.chat || []).map((m) => `<div class="msg ${m.mine ? "mine" : ""}"><small>${m.mine ? "You" : esc(them)}</small>${esc(m.text)}</div>`).join("")
    || "<p>No messages yet.</p>";
  list.scrollTop = list.scrollHeight;
}

function showChat() {
  const old = $(".sheet"); if (old) old.remove();
  const bubble = $("#bubble"); if (bubble) bubble.hidden = true;
  const btn = $("#chat-btn"); if (btn) btn.classList.remove("unread");
  const sheet = document.createElement("div");
  sheet.className = "sheet chat";
  sheet.innerHTML = `<h2>Messages</h2><div class="chat-list" id="chat-list"></div>
    <div class="quick">${QUICK.map((q) => `<button data-act="chat-quick">${esc(q)}</button>`).join("")}</div>
    <div class="row"><input id="chat-input" maxlength="200" placeholder="Type a message" autocomplete="off" enterkeyhint="send"><button class="btn gold send" data-act="chat-send">Send</button></div>
    <button class="btn plain" data-act="close-rules">Back to the game</button>`;
  root.appendChild(sheet);
  drawChat();
}

function sendChat(text) {
  text = (text || "").trim().slice(0, 200);
  if (!text || !app.net) return;
  app.net.sendChat(text);
  app.chat = (app.chat || []).concat({ mine: true, text }).slice(-40);
  const input = $("#chat-input"); if (input) input.value = "";
  drawChat();
}

function toggleTrack(kind, button) {
  if (!app.stream) return setFlash("Camera and microphone are off for this game.");
  const tracks = kind === "mic" ? app.stream.getAudioTracks() : app.stream.getVideoTracks();
  if (!tracks.length) return;
  const on = !tracks[0].enabled;
  tracks.forEach((t) => { t.enabled = on; });
  button.classList.toggle("off", !on);
  button.setAttribute("aria-label", kind === "mic" ? (on ? "Mute microphone" : "Unmute microphone") : (on ? "Turn camera off" : "Turn camera on"));
}

const actions = {
  host: () => { if (!needName("Type your name first, so your friend knows who's inviting them.")) startHost(false); },
  resume: resumeLast,
  guest: () => { if (!needName("Type your name first, so the other player knows it's you.")) startGuest(); },
  local: startLocal,
  "solo-pick": pickLevel,
  solo: (button) => startSolo(button.dataset.level),
  "solo-resume": () => { const s = soloGame(); if (!s) return showHome(); app.name = s.game.names.A; startSolo(s.level, s.game); },
  home: () => showHome(),
  rules: showRules,
  "close-rules": () => { const v = $(".sheet video"); if (v) v.pause(); $(".sheet").remove(); },
  film: showFilm,
  menu: showMenu,
  "resign-ask": askResign,
  resign: () => { $(".sheet").remove(); commit(resign(app.game, app.me), 10); },
  "ask-restart": askRestart,
  "agree-restart": () => { $(".sheet").remove(); app.net.sendNote({ answer: "restart", yes: true }); },
  "refuse-restart": () => { $(".sheet").remove(); app.net.sendNote({ answer: "restart", yes: false }); },
  restart: restartGame,
  exit: exitGame,
  chat: showChat,
  "chat-send": () => sendChat($("#chat-input").value),
  "chat-quick": (button) => sendChat(button.textContent),
  faces: () => { const name = ($("#name") || {}).value; store.set("senet-faces", facesOff() ? "on" : "off"); if (name) store.set("senet-name", name.trim()); (app.screen || showHome)(); },
  friend: showFriend,
  check: showCheck,
  "copy-check": () => copyText(app.checkText || "Still testing.", $("#check-sum"), "Results copied. Paste them into a message."),
  "copy-here": () => copyText(location.href, $("#home-note"), "Link copied. Paste it into Safari or Chrome."),
  // Hand the page over to the phone's real browser.
  "open-out": () => {
    const rest = location.host + location.pathname + location.search;
    location.href = /Android/.test(navigator.userAgent) ? `intent://${rest}#Intent;scheme=https;package=com.android.chrome;end` : `x-safari-https://${rest}`;
  },
  hear: () => wakeSound(),
  selfview: () => {
    const hidden = store.get("senet-hide-self") === "1";
    store.set("senet-hide-self", hidden ? "0" : "1");
    attachVideo();
    setFlash(hidden ? "You can see your own picture again." : "Your picture is hidden from you. They can still see you.");
  },
  mic: (button) => toggleTrack("mic", button),
  cam: (button) => toggleTrack("cam", button),
  // Opens WhatsApp itself with the message ready, so it sends straight away.
  whatsapp: () => { location.href = `whatsapp://send?text=${encodeURIComponent("Play Senet with me: " + inviteLink())}`; },
  share: async () => {
    const data = { title: "Senet", text: "Play Senet with me", url: inviteLink() };
    if (navigator.share) { try { await navigator.share(data); } catch (e) { /* cancelled */ } }
    else actions.copy();
  },
  copy: async () => {
    try { await navigator.clipboard.writeText(inviteLink()); $("#lobby-note").textContent = "Link copied. Waiting for them to join…"; }
    catch (e) { $("#lobby-note").textContent = "Couldn't copy. Press and hold the link to copy it."; }
  },
  throw: () => {
    const g = app.game;
    if (g.phase === "over") return commit(newGame(g.names));
    if (!canAct()) return setFlash("Wait for your turn.");
    if (app.selected) return commit(applyMove(g, app.selected.from));
    commit(throwSticks(g));
  },
};

root.addEventListener("click", (event) => {
  wakeSound();
  const cell = event.target.closest(".cell");
  if (cell) return tapCell(Number(cell.dataset.n));
  const button = event.target.closest("[data-act]");
  if (button && actions[button.dataset.act]) actions[button.dataset.act](button);
});

root.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.id === "chat-input") sendChat(event.target.value);
});

// iPhones can leave the page pushed down after the keyboard closes or the
// phone is turned. Put it back whenever that could have happened.
const settle = () => setTimeout(() => window.scrollTo(0, 0), 60);
root.addEventListener("focusout", settle);
window.addEventListener("orientationchange", settle);
window.addEventListener("resize", settle);
document.addEventListener("visibilitychange", settle);

// Phones hold on to old copies of the page for a while. On opening, ask the
// server which version is current and, if this copy is older, load the new one.
async function checkForUpdate() {
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
    const latest = (await res.json()).version;
    if (latest > VERSION && params.get("fresh") !== String(latest) && !app.inGame) {
      const next = new URLSearchParams(location.search);
      next.set("fresh", latest);
      location.replace(`${location.pathname}?${next}`);
    }
  } catch (e) { /* offline: carry on with this copy */ }
}

window.__senet = { app, celebrate, gotChat, update }; // for testing from the browser console

showHome();
checkForUpdate();
