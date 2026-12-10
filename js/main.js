/* TYPE FIGHTER: KEYBOARD CLASH - main.js
 * 画面遷移・入力・演出・保存・PWA登録。
 */
import { GAME_CONFIG, CHARACTERS, ENEMIES, DIFFICULTIES, STATE_LABELS, BALANCE } from "./data.js";
import {
  Battle, RunTracker, defaultSettings, sanitizeSettings, sanitizeRanking,
  formatTime, num, calcAccuracy, calcWpm, rankFor
} from "./game.js";
import { AudioEngine } from "./audio.js";

/* ====================================================================
 * ユーティリティ
 * ==================================================================== */
const $ = (id) => document.getElementById(id);
const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const safeText = (v, fallback = "-") => {
  if (v === undefined || v === null) return fallback;
  if (typeof v === "number" && !Number.isFinite(v)) return fallback;
  return String(v);
};

/* ====================================================================
 * 保存(localStorage不可でもメモリで継続)
 * ==================================================================== */
const memoryStore = {};
const storage = {
  available: true,
  get(key) {
    try {
      const v = window.localStorage.getItem(key);
      return v;
    } catch (e) {
      this.available = false;
      return memoryStore[key] ?? null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (e) {
      this.available = false;
      memoryStore[key] = value;
      return false;
    }
  },
  remove(key) {
    try { window.localStorage.removeItem(key); } catch (e) { this.available = false; }
    delete memoryStore[key];
  }
};

function loadSettings() {
  try {
    const raw = storage.get(GAME_CONFIG.storageKeys.settings);
    if (!raw) return defaultSettings();
    return sanitizeSettings(JSON.parse(raw));
  } catch (e) {
    return defaultSettings(); // 破損データは既定へ
  }
}
function saveSettings() {
  return storage.set(GAME_CONFIG.storageKeys.settings, JSON.stringify(state.settings));
}
function loadRanking() {
  try {
    const raw = storage.get(GAME_CONFIG.storageKeys.ranking);
    if (!raw) return [];
    return sanitizeRanking(JSON.parse(raw));
  } catch (e) {
    return [];
  }
}
function saveRanking(list) {
  return storage.set(GAME_CONFIG.storageKeys.ranking, JSON.stringify(list));
}

/* ====================================================================
 * アプリ状態
 * ==================================================================== */
const state = {
  settings: loadSettings(),
  screen: "boot",
  prevScreens: [],
  difficulty: "normal",
  characterId: "hayate",
  stageIndex: 0,
  battle: null,
  run: null,
  carry: { hp: null, sp: 0 },
  paused: false,
  inBattleInput: false,
  loopId: 0,
  lastFrame: 0,
  countdownTimer: 0,
  introTimer: 0,
  battleActive: false,       // 入力・tick を受け付ける状態か
  menuIndex: {},
  lastResult: null,
  pendingSettingsFromPause: false
};
state.difficulty = state.settings.difficulty;
state.characterId = state.settings.lastCharacter;

const audio = new AudioEngine();

/* ====================================================================
 * 画面遷移
 * ==================================================================== */
const SCREENS = qsa(".screen").reduce((m, el) => { m[el.dataset.screen] = el; return m; }, {});

function show(name, { push = true, anim = true } = {}) {
  if (!SCREENS[name]) name = "title";
  if (push && state.screen && state.screen !== name && !["pause", "boot", "error"].includes(state.screen)) {
    state.prevScreens.push(state.screen);
    if (state.prevScreens.length > 20) state.prevScreens.shift();
  }
  const run = () => {
    for (const [k, el] of Object.entries(SCREENS)) {
      if (k === "pause") continue; // ポーズは重ね表示のため別管理
      el.hidden = k !== name;
    }
    if (name !== "pause") SCREENS.pause.hidden = true;
    state.screen = name;
    document.body.dataset.screen = name;
    onScreenEnter(name);
  };
  if (anim && state.settings.anim !== "off") {
    const t = $("transition");
    t.classList.remove("run");
    void t.offsetWidth;
    t.classList.add("run");
    setTimeout(run, state.settings.anim === "reduced" ? 40 : 160);
  } else {
    run();
  }
}

function goBack() {
  const prev = state.prevScreens.pop();
  show(prev || "title", { push: false });
}

function onScreenEnter(name) {
  setupMenuFocus(name);
  if (name === "title") {
    audio.stopBgm();
    updateNetState();
    $("mobile-warn").hidden = !isMobileLike();
  } else if (name === "difficulty") {
    renderDifficulty();
  } else if (name === "character") {
    renderCharacters();
  } else if (name === "settings") {
    syncSettingsUi();
  } else if (name === "ranking") {
    renderRanking();
  }
}

function isMobileLike() {
  try {
    return window.matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  } catch (e) { return false; }
}

/* ====================================================================
 * メニュー操作(矢印/WASD/Enter)
 * ==================================================================== */
function focusables(screenName) {
  const el = SCREENS[screenName];
  if (!el) return [];
  return qsa("button:not([hidden]):not(:disabled), .card", el).filter((b) => !b.closest("[hidden]"));
}

function setupMenuFocus(name) {
  if (name === "battle") return;
  const items = focusables(name);
  if (!items.length) return;
  let idx = 0;
  if (name === "difficulty") idx = Math.max(0, ["easy", "normal", "hard"].indexOf(state.difficulty));
  if (name === "character") idx = Math.max(0, CHARACTERS.findIndex((c) => c.id === state.characterId));
  state.menuIndex[name] = idx;
  setTimeout(() => { try { items[idx].focus({ preventScroll: true }); } catch (e) { /* 無視 */ } }, 30);
}

function moveMenu(dir) {
  const name = state.screen === "pause" || !SCREENS.pause.hidden ? "pause" : state.screen;
  const items = focusables(name);
  if (!items.length) return;
  let idx = items.indexOf(document.activeElement);
  if (idx < 0) idx = state.menuIndex[name] || 0;
  idx = (idx + dir + items.length) % items.length;
  state.menuIndex[name] = idx;
  items[idx].focus();
  audio.sfx("ui");
}

/* ====================================================================
 * 難易度・キャラ選択
 * ==================================================================== */
function renderDifficulty() {
  const box = $("difficulty-list");
  box.innerHTML = "";
  for (const d of Object.values(DIFFICULTIES)) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "card" + (d.id === state.difficulty ? " selected" : "");
    b.dataset.diff = d.id;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", d.id === state.difficulty ? "true" : "false");
    b.innerHTML =
      `<h3>${d.label}</h3><p>${d.desc}</p>` +
      `<ul><li>敵HP:×${d.enemyHp}</li><li>敵攻撃力:×${d.enemyAtk}</li>` +
      `<li>防御の猶予:${d.guardTime}秒</li><li>ミス時ダメージ:${d.missPenalty}</li>` +
      `<li>スコア倍率:×${d.scoreMult}</li></ul>`;
    b.addEventListener("click", () => selectDifficulty(d.id, true));
    box.appendChild(b);
  }
}
function selectDifficulty(id, proceed) {
  if (!DIFFICULTIES[id]) return;
  state.difficulty = id;
  state.settings.difficulty = id;
  saveSettings();
  audio.sfx("ok");
  renderDifficulty();
  if (proceed) show("character");
}

function renderCharacters() {
  const box = $("character-list");
  box.innerHTML = "";
  for (const c of CHARACTERS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "card" + (c.id === state.characterId ? " selected" : "");
    b.dataset.char = c.id;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", c.id === state.characterId ? "true" : "false");
    b.innerHTML =
      `<h3>${c.mark} ${c.name}</h3>` +
      `<p>通常:${c.normalAttack}<br>必殺:${c.special.name}</p>` +
      `<ul><li>${c.passive}</li><li class="plus">${c.pros}</li><li class="minus">${c.cons}</li></ul>`;
    b.addEventListener("click", () => selectCharacter(c.id, true));
    box.appendChild(b);
  }
}
function selectCharacter(id, proceed) {
  if (!CHARACTERS.some((c) => c.id === id)) return;
  state.characterId = id;
  state.settings.lastCharacter = id;
  saveSettings();
  audio.sfx("ok");
  renderCharacters();
  if (proceed) startRun();
}

/* ====================================================================
 * 通しプレイ開始・ステージ進行
 * ==================================================================== */
function startRun() {
  state.run = new RunTracker(state.characterId, state.difficulty);
  state.stageIndex = 0;
  state.carry = { hp: null, sp: 0 };
  showIntro();
}

function currentCharacter() { return CHARACTERS.find((c) => c.id === state.characterId) || CHARACTERS[0]; }
function currentEnemy() { return ENEMIES[Math.min(state.stageIndex, ENEMIES.length - 1)]; }

function applyFighterLook(el, colors, mark, boss) {
  el.style.setProperty("--c1", colors.c1);
  el.style.setProperty("--c2", colors.c2);
  el.style.setProperty("--c3", colors.c3);
  el.classList.toggle("boss", !!boss);
}

function fighterInner(mark) {
  return `<span class="arm l"></span><span class="arm r"></span><span class="leg l"></span><span class="leg r"></span><span class="tag-mark">${mark}</span>`;
}

function showIntro() {
  stopBattleLoop();
  const ch = currentCharacter();
  const en = currentEnemy();
  $("intro-stage-no").textContent = en.boss ? "FINAL STAGE" : `STAGE ${state.stageIndex + 1} / ${ENEMIES.length}`;
  $("intro-player").textContent = ch.name;
  $("intro-enemy").textContent = en.name;
  $("intro-line").textContent = `「${en.lines.start}」`;
  $("intro-skill").textContent = en.ability && en.ability.label ? `敵能力:${en.ability.label}` : "";
  const pa = $("intro-player-art"), ea = $("intro-enemy-art");
  applyFighterLook(pa, ch.colors, ch.mark, false);
  applyFighterLook(ea, en.colors, en.mark, en.boss);
  pa.innerHTML = `<span class="tag-mark" style="position:absolute;left:50%;top:56px;transform:translateX(-50%);z-index:2">${ch.mark}</span>`;
  ea.innerHTML = `<span class="tag-mark" style="position:absolute;left:50%;top:56px;transform:translateX(-50%) scaleX(-1);z-index:2">${en.mark}</span>`;
  show("intro");
  clearTimeout(state.introTimer);
  const ms = en.boss ? 3200 : 2400;
  state.introTimer = setTimeout(() => { if (state.screen === "intro") beginBattle(); }, ms);
}

function beginBattle() {
  clearTimeout(state.introTimer);
  const ch = currentCharacter();
  const en = currentEnemy();

  state.battle = new Battle({
    character: ch, enemy: en, difficulty: state.difficulty,
    settings: state.settings, onEvent: handleBattleEvent,
    carry: state.carry
  });
  state.paused = false;
  state.battleActive = false;

  // HUD初期化
  $("hud-player-name").textContent = ch.name;
  $("hud-enemy-name").textContent = en.name;
  $("hud-stage").textContent = en.boss ? "FINAL STAGE" : `STAGE ${state.stageIndex + 1}`;
  $("hud-enemy-skill").textContent = `敵能力:${en.ability && en.ability.label ? en.ability.label : "-"}`;
  $("battle-log").innerHTML = "";
  $("float-layer").innerHTML = "";
  $("battle-stage").dataset.theme = en.theme;
  const fp = $("fighter-player"), fe = $("fighter-enemy");
  fp.className = "fighter player anim-idle";
  fe.className = "fighter enemy anim-idle" + (en.boss ? " boss" : "");
  applyFighterLook(fp, ch.colors, ch.mark, false);
  applyFighterLook(fe, en.colors, en.mark, en.boss);
  fp.innerHTML = fighterInner(ch.mark);
  fe.innerHTML = fighterInner(en.mark);
  fe.classList.toggle("boss", !!en.boss);
  $("task-ja").textContent = "";
  $("task-yomi").textContent = "";
  $("roma-done").textContent = ""; $("roma-cur").textContent = ""; $("roma-rest").textContent = "";
  $("miss-indicator").textContent = "";
  $("hud-warning").hidden = true;
  updateHud(state.battle.snapshot());
  $("bs-guide").textContent = state.settings.backspace ? "Backspace:可" : "Backspace:不可";
  $("battle-mute-btn").textContent = state.settings.mute ? "🔇 ミュート中" : "🔊 音";
  $("battle-mute-btn").setAttribute("aria-pressed", state.settings.mute ? "true" : "false");

  show("battle");
  audio.unlock();
  audio.stopBgm();
  setTimeout(() => audio.startBgm(en.boss ? "boss" : "battle"), 100);
  resizeCanvas();
  focusInput();
  runCountdown(() => {
    state.battle.start();
    state.battleActive = true;
    startBattleLoop();
    focusInput();
  }, en.boss);
}

function runCountdown(done, boss) {
  clearTimeout(state.countdownTimer);
  const steps = ["3", "2", "1", boss ? "FIGHT!!" : "FIGHT!"];
  let i = 0;
  const step = () => {
    if (state.screen !== "battle") return;
    showBanner(steps[i]);
    audio.sfx(i < 3 ? "countdown" : "go");
    srSay(steps[i] === "FIGHT!" || steps[i] === "FIGHT!!" ? "戦闘開始" : steps[i]);
    i++;
    if (i < steps.length) state.countdownTimer = setTimeout(step, 650);
    else state.countdownTimer = setTimeout(done, 650);
  };
  step();
}

/* ====================================================================
 * バトルループ(requestAnimationFrame 1本のみ)
 * ==================================================================== */
function startBattleLoop() {
  stopBattleLoop();
  state.lastFrame = performance.now();
  const loop = (now) => {
    state.loopId = requestAnimationFrame(loop);
    const dt = (now - state.lastFrame) / 1000;
    state.lastFrame = now;
    if (!state.battle || state.paused || !state.battleActive || document.hidden) return;
    state.battle.tick(dt);
    stepParticles(dt);
  };
  state.loopId = requestAnimationFrame(loop);
  startFxLoop();
}
function stopBattleLoop() {
  if (state.loopId) cancelAnimationFrame(state.loopId);
  state.loopId = 0;
  clearTimeout(state.countdownTimer);
}

/* ====================================================================
 * バトルイベント → HUD・演出・音
 * ==================================================================== */
let lastTickHud = 0;
function handleBattleEvent(type, p) {
  const b = state.battle;
  switch (type) {
    case "tick": {
      const now = performance.now();
      if (now - lastTickHud > 50) { lastTickHud = now; updateHud(p); }
      break;
    }
    case "taskStart": renderTask(p); break;
    case "key":
      renderRoma(p.view);
      if (p.ok && !p.back && !p.reset) {
        audio.sfx("key");
        flash($("task-area"), "hitok");
        $("miss-indicator").textContent = "";
      } else if (!p.ok) {
        audio.sfx("miss");
        flash($("task-area"), "miss");
        $("miss-indicator").textContent = `✖ ミス:「${p.ch}」ではなく「${p.view.current || ""}」を入力`;
        markMiss();
      }
      break;
    case "miss": break;
    case "taskComplete":
      audio.sfx("attack");
      animate("fighter-player", "anim-attack-player");
      spawnHit("enemy", p.crit ? 26 : 14);
      break;
    case "damageEnemy": {
      audio.sfx("hit");
      animate("fighter-enemy", "anim-hit");
      floatText("enemy", `-${p.damage}`, p.kind === "special" || p.kind === "counter" ? "crit" : "");
      if (p.tag) floatText("enemy", p.tag, "guard", 28);
      shake(p.kind === "special" ? "big" : "small");
      spawnHit("enemy", p.kind === "special" ? 40 : 16);
      updateHud(b.snapshot());
      srSay(`敵に${p.damage}ダメージ`);
      break;
    }
    case "damagePlayer": {
      audio.sfx("hurt");
      animate("fighter-player", "anim-hit");
      floatText("player", `-${p.damage}`, "hurt");
      if (!p.fromMiss) shake("big"); else shake("small");
      spawnHit("player", 10);
      updateHud(b.snapshot());
      srSay(`${p.source}で${p.damage}ダメージを受けた`);
      break;
    }
    case "enemyAttack":
      animate("fighter-enemy", "anim-attack-enemy");
      showBanner(p.label === "速攻" ? "速攻!" : "攻撃!", true);
      break;
    case "comboUp": {
      audio.sfx("combo");
      const cp = $("combo-pop");
      cp.textContent = p.milestone ? `${p.combo} COMBO! ${p.name}` : `${p.combo} COMBO`;
      cp.classList.remove("pop"); void cp.offsetWidth; cp.classList.add("pop");
      if (p.milestone) { spawnBurst(12 + p.level * 6); srSay(`${p.combo}コンボ`); }
      break;
    }
    case "comboBreak":
      $("combo-pop").textContent = "";
      $("miss-indicator").textContent = `コンボ途切れ(${p.reason})`;
      break;
    case "guardStart":
      audio.sfx("warn");
      $("task-area").classList.add("guard");
      $("hud-state").classList.add("guard");
      showBanner("⚠ 攻撃予告!", true);
      srSay("敵の攻撃予告。防御課題を入力してください");
      break;
    case "guardSuccess":
      audio.sfx("guard");
      endGuardUi();
      animate("fighter-player", "anim-guard", 500);
      floatText("player", "GUARD!", "guard");
      srSay("防御成功");
      break;
    case "counter":
      audio.sfx("counter");
      endGuardUi();
      floatText("player", "COUNTER!", "crit");
      showBanner("COUNTER!", true);
      srSay("カウンター成功");
      break;
    case "guardFail":
      endGuardUi();
      srSay("防御失敗");
      break;
    case "specialReady":
      audio.sfx("specialReady");
      showBanner("必殺技 READY! [Tab]", true);
      srSay("必殺技ゲージが満タン。Tabキーで発動");
      break;
    case "specialStart":
      audio.sfx("special");
      $("task-area").classList.add("special");
      cutin(p.cutin);
      break;
    case "specialResult":
      $("task-area").classList.remove("special");
      showBanner(p.grade === "great" ? "大成功!!" : p.grade === "success" ? "成功!" : "失敗…", true);
      spawnBurst(p.grade === "fail" ? 8 : 40);
      srSay(`必殺技${p.grade === "great" ? "大成功" : p.grade === "success" ? "成功" : "失敗"}`);
      break;
    case "phase":
      audio.sfx("warn");
      showBanner(p.phase.name, true);
      shake("big");
      $("hud-enemy-skill").textContent = `敵能力:${p.phase.name}(${p.phase.note})`;
      break;
    case "warn":
      if (p.kind === "hp") $("hud-warning").hidden = false;
      if (p.kind === "time") srSay("残り時間わずか");
      break;
    case "log": addLog(p.text); break;
    case "victory": onBattleEnd(true, p); break;
    case "defeat": onBattleEnd(false, p); break;
    default: break;
  }
}

function endGuardUi() {
  $("task-area").classList.remove("guard");
  $("hud-state").classList.remove("guard");
}

/* ---------- HUD ---------- */
function setBar(fillId, wrapId, textId, cur, max, label) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  $(fillId).style.width = pct.toFixed(1) + "%";
  $(wrapId).setAttribute("aria-valuenow", String(Math.round(pct)));
  $(wrapId).setAttribute("aria-valuetext", `${label} ${Math.round(cur)} / ${Math.round(max)}`);
  if (textId) $(textId).textContent = `${Math.ceil(cur)} / ${Math.round(max)}`;
  return pct;
}

function updateHud(s) {
  const pPct = setBar("hp-player", "hp-player-wrap", "hp-player-text", s.playerHp, s.playerMaxHp, "プレイヤーHP");
  $("hp-player-wrap").classList.toggle("low", pPct <= 30);
  $("hud-warning").hidden = pPct > 30;
  setBar("hp-enemy", "hp-enemy-wrap", "hp-enemy-text", s.enemyHp, s.enemyMaxHp, "敵HP");
  const spPct = setBar("sp-player", "sp-player-wrap", "sp-player-text", s.sp, s.maxSp, "必殺技ゲージ");
  $("sp-player-wrap").classList.toggle("ready", spPct >= 100);
  $("sp-player-text").textContent = spPct >= 100 ? "必殺技 READY [Tab]" : `SP ${Math.floor(s.sp)}`;
  // 敵側の2本目: 速攻タイマー(rush)またはボスフェーズ
  const eb = $("sp-enemy");
  if (s.idleLeft !== null && s.idleLeft !== undefined) {
    const lim = state.battle.enemy.ability.idleLimit || 9;
    eb.style.width = Math.max(0, Math.min(100, (s.idleLeft / lim) * 100)) + "%";
    $("sp-enemy-text").textContent = `速攻まで ${s.idleLeft.toFixed(1)}s`;
  } else if (s.phase) {
    eb.style.width = "100%";
    $("sp-enemy-text").textContent = s.phase.name;
  } else {
    eb.style.width = "100%";
    $("sp-enemy-text").textContent = "ガード";
  }

  const t = $("hud-timer");
  t.textContent = formatTime(s.timeLeft);
  t.classList.toggle("low", s.timeLeft <= BALANCE.time.lowWarnSec);

  $("st-combo").textContent = safeText(s.combo, "0");
  $("st-maxcombo").textContent = safeText(s.maxCombo, "0");
  $("st-score").textContent = safeText(Math.round(s.score), "0");
  $("st-wpm").textContent = safeText(s.wpm, "0");
  $("st-acc").textContent = safeText(s.accuracy, "100") + "%";

  let label = STATE_LABELS[s.state] || "待機";
  if (s.state === "guard") label = `${STATE_LABELS.guard}(残り${Math.max(0, s.guardLeft).toFixed(1)}秒)`;
  if (s.state === "special") label = `${STATE_LABELS.special}(残り${Math.max(0, s.specialLeft).toFixed(1)}秒)`;
  $("hud-state").textContent = `状態:${label}`;

  // 課題タイマーバー(防御・必殺技のみ)
  const wrap = $("task-timer-wrap"), fill = $("task-timer-fill");
  if (s.state === "guard" && s.guardTotal > 0) {
    wrap.hidden = false;
    const r = Math.max(0, Math.min(1, s.guardLeft / s.guardTotal));
    fill.style.width = (r * 100) + "%";
    fill.classList.toggle("urgent", r < 0.3);
  } else if (s.state === "special") {
    wrap.hidden = false;
    const r = Math.max(0, Math.min(1, s.specialLeft / s.specialTotal));
    fill.style.width = (r * 100) + "%";
    fill.classList.toggle("urgent", r < 0.3);
  } else {
    wrap.hidden = true;
  }
}

function renderTask(p) {
  const kind = $("task-kind");
  const area = $("task-area");
  area.classList.toggle("guard", p.mode === "guard");
  area.classList.toggle("special", p.mode === "special");
  kind.textContent = p.mode === "guard" ? "🛡 防御課題(素早く打てばカウンター)"
    : p.mode === "special" ? "★ 必殺技課題" : "⚔ 攻撃課題";
  const ja = $("task-ja");
  ja.textContent = p.task.ja;
  ja.classList.toggle("wobble", !!p.wobble);
  $("task-yomi").textContent = p.task.yomi;
  renderRoma(p.view);
  $("miss-indicator").textContent = "";
}

function renderRoma(view) {
  $("roma-done").textContent = view.done;
  const cur = $("roma-cur");
  cur.textContent = view.current === " " ? "␣" : view.current;
  cur.classList.remove("miss");
  $("roma-rest").textContent = view.rest;
}
function markMiss() {
  const cur = $("roma-cur");
  cur.classList.add("miss");
  setTimeout(() => cur.classList.remove("miss"), 250);
}

function addLog(text) {
  const box = $("battle-log");
  const p = document.createElement("p");
  p.textContent = text;
  box.appendChild(p);
  while (box.children.length > 4) box.removeChild(box.firstChild);
}

function srSay(text) {
  const el = $("sr-live");
  if (!el) return;
  el.textContent = "";
  setTimeout(() => { el.textContent = text; }, 30);
}

/* ---------- 演出ユーティリティ ---------- */
function flash(el, cls) {
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 300);
}
function animate(id, cls, ms = 380) {
  const el = $(id);
  if (!el) return;
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}
function shake(kind) {
  if (!state.settings.shake || state.settings.anim === "off") return;
  const st = $("battle-stage");
  const cls = kind === "big" ? "shake-big" : "shake";
  st.classList.remove("shake", "shake-big"); void st.offsetWidth;
  st.classList.add(cls);
  setTimeout(() => st.classList.remove(cls), 450);
}
function showBanner(text, short = false) {
  const b = $("banner");
  b.textContent = text;
  b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  setTimeout(() => b.classList.remove("show"), short ? 900 : 1100);
}
function cutin(text) {
  const c = $("cutin");
  if (state.settings.simpleSpecial) {
    showBanner(text, true);
    return;
  }
  c.textContent = `${currentCharacter().mark} ${text}`;
  c.classList.remove("show"); void c.offsetWidth; c.classList.add("show");
  setTimeout(() => c.classList.remove("show"), 900);
}
function floatText(side, text, cls = "", yOff = 0) {
  const layer = $("float-layer");
  const span = document.createElement("span");
  span.className = "dmg " + cls;
  span.textContent = text;
  const left = side === "enemy" ? 72 + Math.random() * 12 : 12 + Math.random() * 12;
  span.style.left = left + "%";
  span.style.top = (28 + Math.random() * 12 + yOff / 4) + "%";
  layer.appendChild(span);
  setTimeout(() => span.remove(), 1000);
  while (layer.children.length > 12) layer.removeChild(layer.firstChild);
}

/* ---------- パーティクル(Canvas) ---------- */
const fx = { canvas: null, ctx: null, parts: [], running: false, w: 0, h: 0 };
function resizeCanvas() {
  fx.canvas = $("fx-canvas");
  if (!fx.canvas) return;
  const r = fx.canvas.getBoundingClientRect();
  fx.w = Math.max(1, Math.floor(r.width));
  fx.h = Math.max(1, Math.floor(r.height));
  fx.canvas.width = fx.w;
  fx.canvas.height = fx.h;
  fx.ctx = fx.canvas.getContext ? fx.canvas.getContext("2d") : null;
}
function particleFactor() {
  if (state.settings.anim === "off") return 0;
  const base = { off: 0, low: 0.4, mid: 1, high: 1.8 }[state.settings.particles] ?? 1;
  return state.settings.anim === "reduced" ? base * 0.4 : base;
}
function spawnHit(side, count) {
  const f = particleFactor();
  const n = Math.round(count * f);
  if (!fx.ctx || n <= 0) return;
  const x = fx.w * (side === "enemy" ? 0.78 : 0.22);
  const y = fx.h * 0.42;
  for (let i = 0; i < n && fx.parts.length < 160; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 180;
    fx.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.5 + Math.random() * 0.3, max: 0.8,
      color: side === "enemy" ? "#ffd447" : "#ff5a6e", size: 2 + Math.random() * 3 });
  }
}
function spawnBurst(count) {
  const f = particleFactor();
  const n = Math.round(count * f);
  if (!fx.ctx || n <= 0) return;
  for (let i = 0; i < n && fx.parts.length < 160; i++) {
    fx.parts.push({ x: fx.w * (0.3 + Math.random() * 0.4), y: fx.h * 0.5, vx: (Math.random() - .5) * 240, vy: -80 - Math.random() * 160,
      life: 0.8, max: 0.8, color: ["#4de1ff", "#ffd447", "#ff6ad5"][i % 3], size: 3 + Math.random() * 3 });
  }
}
function stepParticles(dt) {
  if (!fx.ctx) return;
  const c = fx.ctx;
  c.clearRect(0, 0, fx.w, fx.h);
  fx.parts = fx.parts.filter((p) => p.life > 0);
  for (const p of fx.parts) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
    c.globalAlpha = Math.max(0, p.life / p.max);
    c.fillStyle = p.color;
    c.fillRect(p.x, p.y, p.size, p.size);
  }
  c.globalAlpha = 1;
}
function startFxLoop() { fx.running = true; }

/* ====================================================================
 * 入力処理(keydown 1か所)
 * ==================================================================== */
function focusInput() {
  const inp = $("type-input");
  try { inp.focus({ preventScroll: true }); } catch (e) { /* 無視 */ }
  $("refocus-btn").hidden = document.activeElement === inp;
}

function isBattleInputActive() {
  return state.screen === "battle" && SCREENS.pause.hidden && state.battle && state.battleActive && !state.paused;
}

document.addEventListener("keydown", (e) => {
  // IME変換中・IME処理中は無視(ゲーム状態を壊さない)
  if (e.isComposing || e.key === "Process" || e.keyCode === 229) {
    if (isBattleInputActive()) $("ime-warn").hidden = false;
    return;
  }
  // 最初のキー操作でオーディオを有効化
  audio.unlock();

  // ポーズ中
  if (!SCREENS.pause.hidden) {
    handleMenuKey(e, "pause");
    return;
  }

  if (state.screen === "battle") {
    handleBattleKey(e);
    return;
  }
  handleMenuKey(e, state.screen);
}, true);

function handleBattleKey(e) {
  // カウントダウン中・開始前
  if (!state.battleActive) {
    if (e.key === "Escape") { e.preventDefault(); }
    return;
  }
  if (e.key === "Escape") { e.preventDefault(); pauseGame(); return; }
  if (!isBattleInputActive()) return;

  // フォーカス喪失からの復帰
  if (document.activeElement !== $("type-input")) {
    if (e.key === "Enter" || e.key.length === 1) {
      e.preventDefault();
      focusInput();
      if (e.key === "Enter") return;
    }
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return; // ブラウザのショートカットは妨げない

  if (e.key === "Tab") {
    e.preventDefault();
    if (state.battle.startSpecial()) { /* 開始 */ }
    else addLog("必殺技ゲージが足りません。");
    return;
  }
  if (e.key === "Backspace") {
    e.preventDefault();
    if (state.settings.backspace) state.battle.backspace();
    return;
  }
  if (e.key === " " || e.code === "Space") e.preventDefault(); // スクロール防止
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End"].includes(e.key)) {
    e.preventDefault(); return;
  }
  if (e.key.length !== 1) return;
  if (e.repeat) { e.preventDefault(); return; } // 押しっぱなしの連続入力を抑制
  e.preventDefault();
  $("ime-warn").hidden = true;
  state.battle.input(e.key);
}

function handleMenuKey(e, screenName) {
  const k = e.key;
  const vertical = screenName !== "difficulty" && screenName !== "character";
  if (k === "ArrowDown" || (k.toLowerCase() === "s" && !isFormField(e.target)) || (!vertical && false)) {
    e.preventDefault(); moveMenu(1); return;
  }
  if (k === "ArrowUp" || (k.toLowerCase() === "w" && !isFormField(e.target))) {
    e.preventDefault(); moveMenu(-1); return;
  }
  if (k === "ArrowRight" || (k.toLowerCase() === "d" && !isFormField(e.target))) {
    if (isRange(e.target)) return;
    e.preventDefault(); moveMenu(1); return;
  }
  if (k === "ArrowLeft" || (k.toLowerCase() === "a" && !isFormField(e.target))) {
    if (isRange(e.target)) return;
    e.preventDefault(); moveMenu(-1); return;
  }
  if (k === "Escape") {
    e.preventDefault();
    if (screenName === "pause") resumeGame();
    else if (screenName === "intro") beginBattle();
    else if (["difficulty", "character", "howto", "settings", "ranking", "credits"].includes(screenName)) { audio.sfx("ui"); goBack(); }
    return;
  }
  if (k === "Enter") {
    if (screenName === "intro") { e.preventDefault(); beginBattle(); return; }
    // ボタンやカードにフォーカスがあれば既定のクリックに任せる(textarea等は無し)
    const t = e.target;
    if (t && (t.tagName === "BUTTON")) return; // ネイティブのclick発火
  }
}
function isFormField(t) { return t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA"); }
function isRange(t) { return t && t.tagName === "INPUT" && t.type === "range"; }

// IME入力が input イベントで入ってきた場合のフォールバック(誤動作防止のため入力欄を空に保つ)
$("type-input").addEventListener("input", (e) => {
  const v = e.target.value;
  e.target.value = "";
  if (!isBattleInputActive()) return;
  if (e.isComposing) return;
  // 英数字が直接入ってきた場合のみ処理(通常は keydown で処理済みのため基本到達しない)
  if (v && /^[\x20-\x7e]$/.test(v) && e.inputType === "insertText" && !state._handledByKeydown) {
    /* keydown 側で処理するため何もしない */
  }
});
$("type-input").addEventListener("compositionstart", () => {
  if (isBattleInputActive()) $("ime-warn").hidden = false;
});
$("type-input").addEventListener("compositionend", (e) => { e.target.value = ""; });
$("type-input").addEventListener("blur", () => {
  if (state.screen === "battle" && state.battleActive && SCREENS.pause.hidden) $("refocus-btn").hidden = false;
});
$("type-input").addEventListener("focus", () => { $("refocus-btn").hidden = true; });
$("refocus-btn").addEventListener("click", focusInput);
$("task-area").addEventListener("click", focusInput);
$("battle-stage").addEventListener("click", (e) => { if (!e.target.closest("button")) focusInput(); });

// 対戦中のスクロール・ブラウザの既定動作を抑制
window.addEventListener("wheel", (e) => { if (state.screen === "battle") e.preventDefault(); }, { passive: false });
window.addEventListener("keydown", (e) => {
  if (state.screen === "battle" && e.key === " " && !isFormField(e.target)) e.preventDefault();
});

/* ====================================================================
 * ポーズ
 * ==================================================================== */
function pauseGame() {
  if (state.paused || !state.battle || state.battle.ended || !state.battleActive) return;
  state.paused = true;
  SCREENS.pause.hidden = false;
  audio.sfx("ui");
  setupMenuFocus("pause");
  const first = focusables("pause")[0];
  if (first) setTimeout(() => first.focus(), 30);
}
function resumeGame() {
  if (!state.paused) return;
  state.paused = false;
  SCREENS.pause.hidden = true;
  state.lastFrame = performance.now();
  focusInput();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (state.screen === "battle" && state.battleActive && !state.paused) pauseGame();
    audio.suspend();
  } else {
    audio.resume();
    state.lastFrame = performance.now();
  }
});
window.addEventListener("blur", () => {
  if (state.screen === "battle" && state.battleActive && !state.paused && SCREENS.pause.hidden) {
    $("refocus-btn").hidden = false;
  }
});

/* ====================================================================
 * 戦闘終了・結果
 * ==================================================================== */
function onBattleEnd(victory, p) {
  state.battleActive = false;
  stopBattleLoop();
  audio.stopBgm();
  const res = p.result;
  state.lastResult = res;
  updateHud(state.battle.snapshot());
  const en = currentEnemy();
  const ch = currentCharacter();

  if (victory) {
    audio.sfx("win");
    animate("fighter-enemy", "anim-ko", 1200);
    $("fighter-enemy").classList.add("anim-ko");
    showBanner("K.O.!");
    spawnBurst(50);
    state.run.addStage(res);
    state.carry = { hp: Math.min(state.battle.playerMaxHp, res.hpLeft + 15), sp: res.spLeft };
  } else {
    audio.sfx("lose");
    $("fighter-player").classList.add("anim-ko");
    showBanner(p.reason === "timeout" ? "TIME UP" : "K.O.…");
  }
  setTimeout(() => {
    if (state.screen !== "battle") return;
    if (victory) showVictory(res, en);
    else showDefeat(res, p.reason, en);
  }, state.settings.anim === "off" ? 300 : 1400);
}

function statsList(res) {
  const rows = [
    ["スコア", Math.round(num(res.score))],
    ["WPM", num(res.wpm)],
    ["正確性", num(res.accuracy) + "%"],
    ["正解入力", num(res.correct)],
    ["ミス入力", num(res.miss)],
    ["最大コンボ", num(res.maxCombo)],
    ["与ダメージ", num(res.damageDealt)],
    ["被ダメージ", num(res.damageTaken)],
    ["必殺技", num(res.specials) + "回"],
    ["防御成功", num(res.guards) + "回"],
    ["カウンター", num(res.counters) + "回"],
    ["時間", formatTime(res.time)]
  ];
  return rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${safeText(v, "0")}</dd></div>`).join("");
}

function showVictory(res, en) {
  $("victory-line").textContent = `「${en.lines.defeat}」`;
  $("victory-stats").innerHTML = statsList(res);
  const isLast = state.stageIndex >= ENEMIES.length - 1;
  qsa('[data-action="next-stage"]', SCREENS.victory).forEach((b) => {
    b.textContent = isLast ? "最終結果へ" : "ステージ結果へ";
  });
  show("victory", { push: false });
}

function showDefeat(res, reason, en) {
  $("defeat-reason").textContent = reason === "timeout"
    ? "時間切れ…。もう少し速く打とう!" : `「${en.name}」に敗れた…。防御課題を素早く打とう!`;
  $("defeat-stats").innerHTML = statsList(res);
  show("defeat", { push: false });
}

function showStageResult() {
  const res = state.lastResult;
  $("sr-rank").textContent = res.rank;
  $("sr-stats").innerHTML = statsList(res);
  show("stageResult", { push: false });
}

function showFinal() {
  const total = state.run.total();
  $("final-rank").textContent = total.rank;
  const rows = {
    ...total,
    damageDealt: total.damageDealt
  };
  $("final-stats").innerHTML = statsList(rows);
  // ランキング保存
  const list = loadRanking();
  const ch = currentCharacter();
  list.push({
    score: total.score, rank: total.rank, difficulty: state.difficulty, character: ch.name,
    wpm: total.wpm, accuracy: total.accuracy, maxCombo: total.maxCombo,
    time: Math.round(total.time), date: new Date().toISOString().slice(0, 10)
  });
  const sorted = sanitizeRanking(list);
  const ok = saveRanking(sorted);
  $("save-state").textContent = ok
    ? "ランキングに保存しました(このブラウザ内のみ)。"
    : "このブラウザでは保存できませんでした。今回の結果は一時的にのみ保持されます。";
  audio.sfx("win");
  show("final", { push: false });
}

/* ---------- ランキング表示 ---------- */
function renderRanking() {
  const list = loadRanking();
  const body = $("rank-body");
  body.innerHTML = "";
  $("rank-empty").hidden = list.length > 0;
  list.forEach((r, i) => {
    const tr = document.createElement("tr");
    const cells = [
      i + 1, r.score, r.rank, (DIFFICULTIES[r.difficulty] || {}).label || r.difficulty, r.character,
      r.wpm, r.accuracy + "%", r.maxCombo, formatTime(r.time), r.date || "-"
    ];
    for (const c of cells) {
      const td = document.createElement("td");
      td.textContent = safeText(c);
      tr.appendChild(td);
    }
    body.appendChild(tr);
  });
}

/* ====================================================================
 * 設定UI
 * ==================================================================== */
function applySettings() {
  const s = state.settings;
  document.body.dataset.contrast = s.contrast ? "high" : "normal";
  document.body.dataset.anim = s.anim;
  document.body.dataset.shake = s.shake ? "on" : "off";
  document.body.dataset.guide = s.guide ? "on" : "off";
  audio.setVolumes({ master: s.master / 100, bgm: s.bgm / 100, sfx: s.sfx / 100, mute: s.mute });
}

function syncSettingsUi() {
  const s = state.settings;
  $("set-master").value = s.master; $("out-master").textContent = s.master + "%";
  $("set-bgm").value = s.bgm; $("out-bgm").textContent = s.bgm + "%";
  $("set-sfx").value = s.sfx; $("out-sfx").textContent = s.sfx + "%";
  $("set-mute").checked = s.mute;
  $("set-shake").checked = s.shake;
  $("set-anim").value = s.anim;
  $("set-particles").value = s.particles;
  $("set-simple-special").checked = s.simpleSpecial;
  $("set-contrast").checked = s.contrast;
  $("set-miss").value = s.missMode;
  $("set-backspace").checked = s.backspace;
  $("set-guide").checked = s.guide;
  $("set-difficulty").value = s.difficulty;
}

function bindSettings() {
  const upd = (key, val) => {
    state.settings[key] = val;
    state.settings = sanitizeSettings(state.settings);
    if (key === "difficulty") state.difficulty = state.settings.difficulty;
    applySettings();
    saveSettings();
    syncSettingsUi();
  };
  $("set-master").addEventListener("input", (e) => upd("master", Number(e.target.value)));
  $("set-bgm").addEventListener("input", (e) => upd("bgm", Number(e.target.value)));
  $("set-sfx").addEventListener("input", (e) => { upd("sfx", Number(e.target.value)); audio.sfx("ui"); });
  $("set-mute").addEventListener("change", (e) => upd("mute", e.target.checked));
  $("set-shake").addEventListener("change", (e) => upd("shake", e.target.checked));
  $("set-anim").addEventListener("change", (e) => upd("anim", e.target.value));
  $("set-particles").addEventListener("change", (e) => upd("particles", e.target.value));
  $("set-simple-special").addEventListener("change", (e) => upd("simpleSpecial", e.target.checked));
  $("set-contrast").addEventListener("change", (e) => upd("contrast", e.target.checked));
  $("set-miss").addEventListener("change", (e) => upd("missMode", e.target.value));
  $("set-backspace").addEventListener("change", (e) => upd("backspace", e.target.checked));
  $("set-guide").addEventListener("change", (e) => upd("guide", e.target.checked));
  $("set-difficulty").addEventListener("change", (e) => upd("difficulty", e.target.value));
  $("reset-settings-btn").addEventListener("click", () => {
    state.settings = defaultSettings();
    state.difficulty = state.settings.difficulty;
    state.characterId = state.settings.lastCharacter;
    applySettings(); saveSettings(); syncSettingsUi();
    showNotice("設定を初期化しました。");
  });
  $("fullscreen-btn").addEventListener("click", toggleFullscreen);
  $("battle-mute-btn").addEventListener("click", () => {
    upd("mute", !state.settings.mute);
    $("battle-mute-btn").textContent = state.settings.mute ? "🔇 ミュート中" : "🔊 音";
    $("battle-mute-btn").setAttribute("aria-pressed", state.settings.mute ? "true" : "false");
    focusInput();
  });
  $("clear-ranking-btn").addEventListener("click", () => {
    if (window.confirm("ランキング記録をすべて消去しますか?")) {
      storage.remove(GAME_CONFIG.storageKeys.ranking);
      renderRanking();
    }
  });
}

function toggleFullscreen() {
  try {
    if (!document.fullscreenEnabled) { showNotice("このブラウザはフルスクリーンに対応していません。"); return; }
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => showNotice("フルスクリーンにできませんでした。"));
  } catch (e) { showNotice("フルスクリーンにできませんでした。"); }
}

/* ====================================================================
 * 通知バー・PWA
 * ==================================================================== */
let noticeAction = null;
function showNotice(text, actionLabel = "", action = null) {
  $("notice-text").textContent = text;
  const btn = $("notice-action");
  if (actionLabel && action) {
    btn.textContent = actionLabel; btn.hidden = false; noticeAction = action;
  } else {
    btn.hidden = true; noticeAction = null;
  }
  $("notice-bar").hidden = false;
}
$("notice-action").addEventListener("click", () => { if (noticeAction) noticeAction(); });
$("notice-close").addEventListener("click", () => { $("notice-bar").hidden = true; });

function updateNetState() {
  const el = $("net-state");
  if (!el) return;
  el.textContent = navigator.onLine === false
    ? "📴 オフライン(保存済みのデータで動作中)"
    : (swReady ? "✔ オフライン利用の準備ができています" : "");
}
window.addEventListener("online", () => { showNotice("オンラインに戻りました。"); updateNetState(); });
window.addEventListener("offline", () => { showNotice("オフラインです。保存済みのデータで遊べます。"); updateNetState(); });

let deferredInstall = null;
let swReady = false;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstall = e;
  const b = $("install-btn");
  if (b) b.hidden = false;
});
window.addEventListener("appinstalled", () => {
  deferredInstall = null;
  $("install-btn").hidden = true;
  showNotice("インストールしました。");
});

async function installApp() {
  if (!deferredInstall) {
    showNotice("このブラウザでは、メニューの「インストール」または「ホーム画面に追加」から追加できます。");
    return;
  }
  try {
    deferredInstall.prompt();
    await deferredInstall.userChoice;
  } catch (e) { /* 無視 */ }
  deferredInstall = null;
  $("install-btn").hidden = true;
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (!(location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) return;
  navigator.serviceWorker.register("service-worker.js").then((reg) => {
    swReady = true;
    updateNetState();
    const notifyWaiting = (w) => {
      showNotice("新しいバージョンがあります。", "更新する", () => {
        try { w.postMessage({ type: "SKIP_WAITING" }); } catch (e) { /* 無視 */ }
      });
    };
    if (reg.waiting && navigator.serviceWorker.controller) notifyWaiting(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener("statechange", () => {
        if (nw.state === "installed" && navigator.serviceWorker.controller) notifyWaiting(nw);
        if (nw.state === "installed" && !navigator.serviceWorker.controller) {
          showNotice("オフラインでも遊べるように準備しました。");
        }
      });
    });
    // 定期的に更新確認(失敗しても無視)
    setInterval(() => { reg.update().catch(() => {}); }, 60 * 60 * 1000);
  }).catch(() => {
    /* 登録失敗でも通常のWebゲームとして動作 */
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    // 対戦中は強制リロードしない
    if (state.screen === "battle") {
      showNotice("更新が適用されました。次回の起動から新しい版になります。");
    } else {
      location.reload();
    }
  });
}

/* ====================================================================
 * ボタン動作(data-action)
 * ==================================================================== */
function onAction(action) {
  audio.unlock();
  audio.sfx("ui");
  switch (action) {
    case "start": show("difficulty"); break;
    case "howto": show("howto"); break;
    case "ranking": show("ranking"); break;
    case "settings": show("settings"); break;
    case "credits": show("credits"); break;
    case "install": installApp(); break;
    case "back": goBack(); break;
    case "pause": pauseGame(); break;
    case "resume": resumeGame(); break;
    case "retry": retryStage(); break;
    case "retry-all": startRun(); break;
    case "pause-settings":
      state.pendingSettingsFromPause = true;
      SCREENS.pause.hidden = true;
      state.paused = true; // 設定中も進行は止める
      show("settings", { push: false });
      break;
    case "to-title":
      toTitle();
      break;
    case "change-difficulty": show("difficulty", { push: false }); break;
    case "next-stage":
      if (state.stageIndex >= ENEMIES.length - 1) showFinal();
      else showStageResult();
      break;
    case "continue":
      state.stageIndex++;
      showIntro();
      break;
    default: break;
  }
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  // 設定画面から戻る場合、ポーズ元へ復帰
  if (action === "back" && state.screen === "settings" && state.pendingSettingsFromPause) {
    state.pendingSettingsFromPause = false;
    show("battle", { push: false, anim: false });
    SCREENS.pause.hidden = false;
    state.paused = true;
    setupMenuFocus("pause");
    const f = focusables("pause")[0];
    if (f) setTimeout(() => f.focus(), 30);
    return;
  }
  onAction(action);
});

function retryStage() {
  // 敗北後・ポーズからのやり直し: 現在ステージを最初から(HP/ゲージは引き継ぎ前の状態へ)
  state.paused = false;
  SCREENS.pause.hidden = true;
  state.battleActive = false;
  stopBattleLoop();
  if (state.stageIndex === 0 || !state.run || state.run.stages.length === 0) {
    state.carry = { hp: null, sp: 0 };
  } else {
    // 直前ステージ終了時の持ち越しを再計算
    const prev = state.run.stages[state.run.stages.length - 1];
    state.carry = { hp: Math.min(currentCharacter().mods.maxHp, num(prev.hpLeft, 100) + 15), sp: num(prev.spLeft) };
  }
  showIntro();
}

function toTitle() {
  state.paused = false;
  state.battleActive = false;
  state.pendingSettingsFromPause = false;
  SCREENS.pause.hidden = true;
  stopBattleLoop();
  clearTimeout(state.introTimer);
  audio.stopBgm();
  state.prevScreens = [];
  show("title", { push: false });
}

/* ====================================================================
 * エラー処理・初期化
 * ==================================================================== */
window.addEventListener("error", () => {
  // 技術的なメッセージは表示せず、復帰案内のみ
  try {
    if (state.screen !== "error" && state.screen !== "boot") {
      $("error-text").textContent = "予期しない問題が発生しました。タイトルへ戻って続けてください。";
      state.battleActive = false;
      stopBattleLoop();
      show("error", { push: false, anim: false });
    }
  } catch (e) { /* 無視 */ }
});
window.addEventListener("unhandledrejection", (e) => { e.preventDefault(); });
window.addEventListener("resize", () => { if (state.screen === "battle") resizeCanvas(); });

function initTitles() {
  document.title = GAME_CONFIG.title;
  qsa("[data-game-title]").forEach((el) => { el.textContent = GAME_CONFIG.title; });
}

function init() {
  initTitles();
  applySettings();
  bindSettings();
  // prefers-reduced-motion を初回に反映(保存値が標準の場合のみ控えめへ)
  try {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const saved = storage.get(GAME_CONFIG.storageKeys.settings);
    if (mq.matches && (!saved || state.settings.anim === "full")) {
      state.settings.anim = "reduced";
      applySettings();
    }
  } catch (e) { /* 無視 */ }
  if (!storage.available) showNotice("このブラウザでは設定やランキングを保存できません。遊ぶことはできます。");
  registerServiceWorker();
  // 起動画面 → タイトル
  setTimeout(() => show("title", { push: false, anim: false }), 700);
}

init();