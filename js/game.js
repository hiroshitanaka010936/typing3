/* TYPE FIGHTER: KEYBOARD CLASH - game.js
 * 戦闘ロジック・スコア計算・設定検証(DOM非依存)。
 * 時間は tick(dtSec) で外部から与えるため、ポーズ中は tick を呼ばなければ何も進まない。
 */
import { TypingMatcher, recommendedLength } from "./typing.js";
import {
  BALANCE, DIFFICULTIES, RANK_RULES, CHARACTERS, ENEMIES,
  TASKS, GUARD_TASKS, SPECIAL_TASKS, GAME_CONFIG
} from "./data.js";

/* ====================================================================
 * 純粋関数
 * ==================================================================== */

export function num(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}
export function clamp(v, lo, hi) {
  const n = num(v, lo);
  return Math.min(hi, Math.max(lo, n));
}

/** 正確性(%)。入力が無ければ100。 */
export function calcAccuracy(correct, miss) {
  const c = Math.max(0, num(correct));
  const m = Math.max(0, num(miss));
  const total = c + m;
  if (total <= 0) return 100;
  return Math.round((c / total) * 1000) / 10;
}

/**
 * WPM(1語=5キー換算): 正しく入力したキー数 / 5 / 経過分
 * 経過時間が極端に短い場合は 0 とする(異常値防止)。
 */
export function calcWpm(correctKeys, elapsedSec) {
  const k = Math.max(0, num(correctKeys));
  const s = num(elapsedSec);
  if (s < 1) return 0;
  const wpm = (k / 5) / (s / 60);
  return Math.round(clamp(wpm, 0, 400));
}

/**
 * ダメージ計算(一元管理)。
 * @param {{len:number, elapsedSec:number, accuracy:number(0..1), combo:number, mods:object, diff:object}} p
 * @returns {number} 整数ダメージ
 */
export function calcDamage(p) {
  const D = BALANCE.damage;
  const len = Math.max(1, num(p.len, 1));
  const elapsed = Math.max(0.2, num(p.elapsedSec, 1));
  const speed = len / elapsed; // キー/秒
  const speedMult = clamp(speed / D.speedRef, D.speedMin, D.speedMax);
  const acc = clamp(num(p.accuracy, 1), 0, 1);
  const mods = p.mods || {};
  const accMult = clamp(0.6 + acc * 0.5 + acc * num(mods.accDamageMult), D.accMin, D.accMax + num(mods.accDamageMult));
  const comboStep = D.comboStep * num(mods.comboStepMult, 1);
  const comboCap = D.comboCap + num(mods.comboCapAdd, 0);
  const comboMult = clamp(1 + Math.max(0, num(p.combo)) * comboStep, 1, comboCap);
  const base = (D.base + len * D.perChar) * num(mods.baseMult, 1);
  const raw = base * speedMult * accMult * comboMult;
  return Math.round(clamp(raw, D.min, D.max));
}

/** コンボ倍率(表示用)。 */
export function comboMultiplier(combo, mods = {}) {
  const D = BALANCE.damage;
  const cap = D.comboCap + num(mods.comboCapAdd, 0);
  return clamp(1 + Math.max(0, num(combo)) * D.comboStep * num(mods.comboStepMult, 1), 1, cap);
}

/** ランク判定。stats: {accuracy, wpm, damageTaken} */
export function rankFor(stats) {
  const acc = num(stats && stats.accuracy, 0);
  const wpm = num(stats && stats.wpm, 0);
  const dmg = num(stats && stats.damageTaken, Infinity);
  for (const r of RANK_RULES) {
    if (acc >= r.minAcc && wpm >= r.minWpm && dmg <= r.maxDamageTaken) return r.rank;
  }
  return "D";
}

/** 時間フォーマット mm:ss */
export function formatTime(sec) {
  const s = Math.max(0, Math.floor(num(sec)));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
}

/* ---------- 設定 ---------- */
export function defaultSettings() {
  return {
    difficulty: "normal",
    master: 80, bgm: 50, sfx: 80, mute: false,
    shake: true, anim: "full", particles: "mid", simpleSpecial: false,
    missMode: "continue", backspace: true, guide: true,
    contrast: false, lastCharacter: "hayate"
  };
}

const ENUMS = {
  difficulty: ["easy", "normal", "hard"],
  anim: ["full", "reduced", "off"],
  particles: ["high", "mid", "low", "off"],
  missMode: ["continue", "restart"]
};

/** 保存値を検証して安全な設定を返す。壊れた値は既定へ戻す。 */
export function sanitizeSettings(raw) {
  const d = defaultSettings();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return d;
  const out = { ...d };
  for (const k of ["master", "bgm", "sfx"]) {
    if (Number.isFinite(raw[k])) out[k] = Math.round(clamp(raw[k], 0, 100));
  }
  for (const k of ["mute", "shake", "simpleSpecial", "backspace", "guide", "contrast"]) {
    if (typeof raw[k] === "boolean") out[k] = raw[k];
  }
  for (const k of Object.keys(ENUMS)) {
    if (ENUMS[k].includes(raw[k])) out[k] = raw[k];
  }
  if (typeof raw.lastCharacter === "string" && CHARACTERS.some((c) => c.id === raw.lastCharacter)) {
    out.lastCharacter = raw.lastCharacter;
  }
  return out;
}

/* ---------- ランキング検証 ---------- */
export function sanitizeRanking(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    if (!Number.isFinite(r.score)) continue;
    out.push({
      score: Math.max(0, Math.round(r.score)),
      rank: ["S", "A", "B", "C", "D"].includes(r.rank) ? r.rank : "D",
      difficulty: ENUMS.difficulty.includes(r.difficulty) ? r.difficulty : "normal",
      character: typeof r.character === "string" ? r.character.slice(0, 20) : "-",
      wpm: Math.round(clamp(r.wpm, 0, 400)),
      accuracy: clamp(r.accuracy, 0, 100),
      maxCombo: Math.max(0, Math.round(num(r.maxCombo))),
      time: Math.max(0, Math.round(num(r.time))),
      date: typeof r.date === "string" ? r.date.slice(0, 10) : ""
    });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, GAME_CONFIG.rankingMax);
}

/* ====================================================================
 * 課題文プール(同一対戦での重複抑制)
 * ==================================================================== */
export class TaskPicker {
  constructor(pool, rng = Math.random) {
    this.pool = pool.slice();
    this.rng = rng;
    this.used = new Set();
  }
  /** 重複を避けて1つ選ぶ。候補が尽きたらリセット。 */
  pick(filterFn = null, biasCats = null) {
    let cands = this.pool.filter((t) => !this.used.has(t.yomi) && (!filterFn || filterFn(t)));
    if (cands.length === 0) {
      this.used.clear();
      cands = this.pool.filter((t) => !filterFn || filterFn(t));
    }
    if (cands.length === 0) cands = this.pool.slice();
    if (cands.length === 0) return { ja: "拳", yomi: "こぶし", level: 1, cat: "battle" };
    if (biasCats && biasCats.length) {
      const biased = cands.filter((t) => biasCats.includes(t.cat));
      if (biased.length && this.rng() < 0.65) cands = biased;
    }
    const t = cands[Math.floor(this.rng() * cands.length) % cands.length];
    this.used.add(t.yomi);
    return t;
  }
}

/* ====================================================================
 * 戦闘ロジック
 * ==================================================================== */
export class Battle {
  /**
   * @param {{character:object, enemy:object, difficulty:string, settings:object, onEvent:function, rng:function, carry:object}} opt
   *  carry: ステージ間で引き継ぐプレイヤー状態 {hp, sp}
   */
  constructor(opt) {
    this.character = opt.character;
    this.enemy = opt.enemy;
    this.diff = DIFFICULTIES[opt.difficulty] || DIFFICULTIES.normal;
    this.settings = opt.settings || defaultSettings();
    this.onEvent = typeof opt.onEvent === "function" ? opt.onEvent : () => {};
    this.rng = opt.rng || Math.random;
    this.mods = this.character.mods;

    this.playerMaxHp = this.mods.maxHp || BALANCE.player.maxHp;
    this.playerHp = clamp(opt.carry && opt.carry.hp != null ? opt.carry.hp : this.playerMaxHp, 1, this.playerMaxHp);
    this.sp = clamp(opt.carry && opt.carry.sp != null ? opt.carry.sp : 0, 0, BALANCE.player.maxSp);
    this.maxSp = BALANCE.player.maxSp;

    this.enemyMaxHp = Math.max(1, Math.round(this.enemy.hp * this.diff.enemyHp));
    this.enemyHp = this.enemyMaxHp;

    this.picker = new TaskPicker(TASKS, this.rng);
    this.guardPicker = new TaskPicker(GUARD_TASKS, this.rng);

    this.stageLimit = Math.round(BALANCE.time.stageLimitSec * this.diff.stageTime);
    this.timeLeft = this.stageLimit;
    this.elapsed = 0;

    this.state = "idle";   // idle | attack | guard | special | ended
    this.mode = "attack";  // 現在の入力課題種別
    this.matcher = null;
    this.task = null;
    this.taskElapsed = 0;
    this.taskMiss = 0;

    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;

    // 統計(ステージ単位)
    this.stats = {
      correct: 0, miss: 0, damageDealt: 0, damageTaken: 0,
      specials: 0, guards: 0, counters: 0, tasks: 0, activeSec: 0
    };

    // 敵の行動
    this.idleTimer = 0;                 // 最後の入力からの経過(rush用)
    this.attackTimer = 0;               // 次の攻撃予告までの経過
    this.guardTimeLeft = 0;
    this.guardTimeTotal = 0;
    this.guardActive = false;
    this.pendingAttackTask = null;      // 防御前に中断した攻撃課題(復帰用)
    this.phaseIndex = 0;
    this.hurryTimer = 0;
    this.warnedLow = false;
    this.ended = false;
    this.result = null;
    this.spReadyNotified = this.sp >= this.maxSp;
  }

  /* ---------- 内部ユーティリティ ---------- */
  emit(type, payload = {}) {
    try { this.onEvent(type, payload); } catch (e) { /* UI側の例外でロジックを止めない */ }
  }
  log(text) { this.emit("log", { text }); }

  get abilityType() {
    const a = this.enemy.ability;
    return a ? a.type : "";
  }

  /** 現在のボスフェーズ(ボス以外は null)。 */
  currentPhase() {
    if (!this.enemy.bossPhases) return null;
    const ratio = this.enemyHp / this.enemyMaxHp;
    let idx = 0;
    this.enemy.bossPhases.forEach((p, i) => { if (ratio <= p.hpBelow) idx = i; });
    return { index: idx, ...this.enemy.bossPhases[idx] };
  }

  /** 実効的な敵の特殊状態(ボスのフェーズ extra を含む)。 */
  hasWobble() {
    if (this.abilityType === "wobble") return true;
    const ph = this.currentPhase();
    return !!(ph && ph.extra === "wobble") || (ph && ph.index >= 2);
  }
  hasVengeful() {
    const ph = this.currentPhase();
    return !!(ph && (ph.extra === "vengeful"));
  }

  attackInterval() {
    const ph = this.currentPhase();
    const everyMult = ph ? ph.everyMult : 1;
    return Math.max(4, this.enemy.attackEvery * this.diff.attackInterval * everyMult);
  }

  enemyAtkPower() {
    const ph = this.currentPhase();
    const mult = ph ? ph.atkMult : 1;
    return Math.max(1, Math.round(this.enemy.atk * this.diff.enemyAtk * mult));
  }

  /* ---------- 開始 ---------- */
  start() {
    this.state = "idle";
    this.emit("start", { enemy: this.enemy });
    this.nextAttackTask();
  }

  /** 次の攻撃課題を出題する。 */
  nextAttackTask() {
    if (this.ended) return;
    const levels = this.diff.taskLen;
    const task = this.picker.pick((t) => levels.includes(t.level), this.enemy.taskBias);
    this.setTask(task, "attack");
  }

  setTask(task, mode) {
    this.task = task;
    this.mode = mode;
    this.state = mode === "guard" ? "guard" : mode === "special" ? "special" : "attack";
    this.matcher = new TypingMatcher(task.yomi);
    this.taskElapsed = 0;
    this.taskMiss = 0;
    this.taskLen = Math.max(1, this.matcher.recommended().length);
    this.emit("taskStart", {
      mode, task, view: this.matcher.view(),
      len: this.taskLen,
      wobble: this.hasWobble(),
      guardTotal: this.guardTimeTotal,
      specialTotal: mode === "special" ? BALANCE.special.timeLimitSec : 0
    });
  }

  /* ---------- 時間経過 ---------- */
  /** dtSec: 前回からの経過秒(上限をかけて異常値を防ぐ)。ポーズ中は呼ばないこと。 */
  tick(dtSecRaw) {
    if (this.ended) return;
    const dt = clamp(dtSecRaw, 0, 0.25);
    if (dt <= 0) return;

    this.elapsed += dt;
    this.stats.activeSec += dt;
    this.timeLeft -= dt;
    this.taskElapsed += dt;

    // 時間切れ
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.finish(false, "timeout");
      return;
    }
    if (!this.warnedLow && this.timeLeft <= BALANCE.time.lowWarnSec) {
      this.warnedLow = true;
      this.emit("warn", { kind: "time" });
    }

    // ボスフェーズ変化検出
    const ph = this.currentPhase();
    if (ph && ph.index !== this.phaseIndex) {
      this.phaseIndex = ph.index;
      this.emit("phase", { phase: ph });
      this.log(`${this.enemy.name}:${ph.name}!(${ph.note})`);
    }

    // 敵能力: 時間圧縮(hurry)
    if (this.abilityType === "hurry") {
      this.hurryTimer += dt;
      if (this.hurryTimer >= (this.enemy.ability.hurrySec || 30)) {
        this.hurryTimer = 0;
        this.timeLeft = Math.max(5, this.timeLeft - 6);
        this.log("敵の能力:制限時間が短縮された!");
      }
    }

    if (this.state === "special") {
      // 必殺技入力の制限時間
      if (this.taskElapsed >= BALANCE.special.timeLimitSec) this.completeSpecial(true);
      this.emit("tick", this.snapshot());
      return;
    }

    if (this.guardActive) {
      this.guardTimeLeft -= dt;
      if (this.guardTimeLeft <= 0) this.failGuard();
    } else {
      this.attackTimer += dt;
      this.idleTimer += dt;
      // 敵能力: 速攻(一定時間入力が無いと攻撃される)
      if (this.abilityType === "rush" && this.idleTimer >= (this.enemy.ability.idleLimit || 9)) {
        this.idleTimer = 0;
        this.enemyStrike(0.6, "速攻");
      }
      if (!this.ended && this.attackTimer >= this.attackInterval()) {
        this.attackTimer = 0;
        this.beginGuard();
      }
    }
    this.emit("tick", this.snapshot());
  }

  snapshot() {
    return {
      playerHp: this.playerHp, playerMaxHp: this.playerMaxHp,
      enemyHp: this.enemyHp, enemyMaxHp: this.enemyMaxHp,
      sp: this.sp, maxSp: this.maxSp,
      timeLeft: this.timeLeft, combo: this.combo, maxCombo: this.maxCombo,
      score: this.score,
      wpm: calcWpm(this.stats.correct, this.stats.activeSec),
      accuracy: calcAccuracy(this.stats.correct, this.stats.miss),
      state: this.state, mode: this.mode,
      guardLeft: this.guardTimeLeft, guardTotal: this.guardTimeTotal,
      specialLeft: this.state === "special" ? Math.max(0, BALANCE.special.timeLimitSec - this.taskElapsed) : 0,
      specialTotal: BALANCE.special.timeLimitSec,
      specialReady: this.sp >= this.maxSp,
      idleLeft: this.abilityType === "rush" ? Math.max(0, (this.enemy.ability.idleLimit || 9) - this.idleTimer) : null,
      phase: this.currentPhase()
    };
  }

  /* ---------- 入力 ---------- */
  /** 1文字入力。戻り値は matcher の結果。 */
  input(ch) {
    if (this.ended || !this.matcher) return { result: "ignored" };
    const r = this.matcher.input(ch);
    if (r.result === "ignored") return r;

    this.idleTimer = 0;

    if (r.result === "miss") {
      this.onMiss();
      this.emit("key", { ok: false, view: this.matcher.view(), ch });
      return r;
    }
    this.stats.correct++;
    this.emit("key", { ok: true, view: this.matcher.view(), ch });
    if (this.matcher.finished) this.completeTask();
    return r;
  }

  /** Backspace。設定で許可されている場合のみ呼ぶ(main側で判定)。 */
  backspace() {
    if (this.ended || !this.matcher) return false;
    const ok = this.matcher.backspace();
    if (ok) this.emit("key", { ok: true, view: this.matcher.view(), ch: "" , back: true });
    return ok;
  }

  onMiss() {
    this.stats.miss++;
    this.taskMiss++;
    this.sp = Math.max(0, this.sp - BALANCE.miss.spLoss);
    const hadCombo = this.combo;
    if (BALANCE.miss.comboBreak && this.combo > 0) {
      this.combo = 0;
      this.emit("comboBreak", { was: hadCombo, reason: "ミス" });
    }
    this.emit("miss", { count: this.taskMiss });

    // 難易度ペナルティ / 敵能力(vengeful・ボス最終形態)によるミス時ダメージ
    let penalty = this.diff.missPenalty;
    if (this.abilityType === "vengeful") penalty += this.enemy.ability.missDamage || 2;
    if (this.hasVengeful()) penalty += this.enemy.missDamage || 3;
    if (this.mode === "special") penalty = 0; // 必殺技中はミス自体が結果に反映されるため追加ダメージなし
    if (penalty > 0 && !this.ended) this.damagePlayer(penalty, "ミス", true);

    // 「その文を最初から」設定
    if (!this.ended && this.settings.missMode === "restart" && this.matcher) {
      this.matcher.reset();
      this.emit("key", { ok: true, view: this.matcher.view(), ch: "", reset: true });
    }
  }

  /* ---------- 課題完了 ---------- */
  completeTask() {
    if (this.mode === "special") { this.completeSpecial(false); return; }
    if (this.mode === "guard") { this.succeedGuard(); return; }

    const len = this.taskLen;
    const miss = this.taskMiss;
    const accuracy = len / (len + miss);
    const dmgInfo = this.computeAttackDamage(len, this.taskElapsed, accuracy);
    this.stats.tasks++;

    // コンボ増加
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.checkComboMilestone();

    // ダメージ(敵能力による補正)
    let dmg = dmgInfo.damage;
    let note = "";
    if (this.abilityType === "armor" && this.combo - 1 < (this.enemy.ability.armorCombo || 4)) {
      dmg = Math.max(1, Math.round(dmg * 0.5));
      note = "鉄壁で軽減";
    }
    if (this.abilityType === "longbane") {
      const minLen = this.enemy.ability.minLen || 14;
      if (len >= minLen) { dmg = Math.round(clamp(dmg * 1.5, 1, BALANCE.damage.max)); note = "剛力に長文が効いた!"; }
      else { dmg = Math.max(1, Math.round(dmg * 0.65)); note = "短文は軽減される"; }
    }
    dmg = Math.round(clamp(dmg, 1, BALANCE.damage.max));

    // ゲージ増加
    this.gainSp(this.calcSpGain(len, miss));

    this.emit("taskComplete", { mode: "attack", damage: dmg, len, miss, combo: this.combo, note, crit: dmgInfo.crit });
    this.damageEnemy(dmg, miss === 0 ? "ノーミス!" : "");
    if (note) this.log(note);

    // スコア
    const S = BALANCE.score;
    this.addScore(Math.round((dmg * S.perDamage + this.combo * S.perCombo) * (miss === 0 ? 1.2 : 1)));

    if (!this.ended) this.nextAttackTask();
  }

  computeAttackDamage(len, elapsed, accuracy) {
    const damage = calcDamage({
      len, elapsedSec: elapsed, accuracy,
      combo: this.combo, mods: this.mods, diff: this.diff
    });
    return { damage, crit: accuracy >= 1 && this.combo >= 5 };
  }

  calcSpGain(len, miss) {
    const S = BALANCE.special;
    let gain = S.gainPerTask;
    if (miss === 0) gain += S.gainPerfectBonus;
    gain += Math.floor(this.combo / 10) * S.gainComboBonusPer10;
    gain += (len / 20) * 8 * (1 + num(this.mods.longBonus)); // 文が長いほど増える(ガンテツは+50%)
    return Math.round(clamp(gain, 1, 40));
  }

  gainSp(amount) {
    const before = this.sp;
    this.sp = clamp(this.sp + amount, 0, this.maxSp);
    if (this.sp >= this.maxSp && !this.spReadyNotified && before < this.maxSp) {
      this.spReadyNotified = true;
      this.emit("specialReady", {});
      this.log("必殺技ゲージが満タン! Tab で発動!");
    }
  }

  checkComboMilestone() {
    const ms = BALANCE.combo.milestones;
    const i = ms.indexOf(this.combo);
    if (i >= 0) {
      this.emit("comboUp", { combo: this.combo, name: BALANCE.combo.names[i], milestone: true, level: i + 1 });
      this.log(`${this.combo} COMBO! ${BALANCE.combo.names[i]}`);
    } else if (this.combo >= 2) {
      this.emit("comboUp", { combo: this.combo, name: "", milestone: false, level: 0 });
    }
  }

  addScore(v) {
    this.score += Math.max(0, Math.round(num(v)));
  }

  /* ---------- 敵・プレイヤーのダメージ ---------- */
  damageEnemy(dmg, tag = "", kind = "attack") {
    const d = Math.max(0, Math.round(dmg));
    this.enemyHp = Math.max(0, this.enemyHp - d);
    this.stats.damageDealt += d;
    this.emit("damageEnemy", { damage: d, kind, tag, hp: this.enemyHp });
    if (this.enemyHp <= 0) this.finish(true, "ko");
  }

  damagePlayer(dmg, source = "", fromMiss = false) {
    const d = Math.max(0, Math.round(dmg));
    if (d <= 0) return;
    this.playerHp = Math.max(0, this.playerHp - d);
    this.stats.damageTaken += d;
    if (!fromMiss) {
      this.sp = clamp(this.sp + BALANCE.special.hurtGain, 0, this.maxSp);
      if (this.sp >= this.maxSp && !this.spReadyNotified) {
        this.spReadyNotified = true;
        this.emit("specialReady", {});
      }
    }
    this.emit("damagePlayer", { damage: d, source, hp: this.playerHp, fromMiss });
    if (this.playerHp / this.playerMaxHp <= 0.3) this.emit("warn", { kind: "hp" });
    if (this.playerHp <= 0) this.finish(false, "ko");
  }

  /* ---------- 敵の攻撃(防御) ---------- */
  beginGuard() {
    if (this.ended || this.state === "special") return;
    // 現在の攻撃課題を保存して防御課題へ切り替える
    this.pendingAttackTask = { task: this.task };
    const levels = this.diff.taskLen;
    const gt = this.guardPicker.pick((t) => levels.includes(t.level) || t.level === 1);
    this.guardActive = true;
    this.guardTimeTotal = this.diff.guardTime;
    this.guardTimeLeft = this.guardTimeTotal;
    this.setTask(gt, "guard");
    this.emit("guardStart", { total: this.guardTimeTotal });
    this.log(`⚠ ${this.enemy.name}の攻撃予告! 防御課題を打て!`);
  }

  endGuardCommon() {
    this.guardActive = false;
    this.guardTimeLeft = 0;
    this.attackTimer = 0;
    this.idleTimer = 0;
  }

  succeedGuard() {
    const ratioUsed = this.guardTimeTotal > 0 ? (this.guardTimeTotal - this.guardTimeLeft) / this.guardTimeTotal : 1;
    const counter = ratioUsed <= BALANCE.guard.counterRatio;
    this.endGuardCommon();
    this.stats.guards++;
    if (counter) {
      this.stats.counters++;
      const base = calcDamage({
        len: this.taskLen, elapsedSec: Math.max(0.5, this.taskElapsed), accuracy: 1,
        combo: this.combo, mods: this.mods, diff: this.diff
      });
      const dmg = Math.round(clamp(base * BALANCE.guard.counterDamageMult, 1, BALANCE.damage.max));
      this.gainSp(BALANCE.special.gainCounter);
      this.addScore(BALANCE.score.perCounter);
      this.emit("counter", { damage: dmg });
      this.log("カウンター成功!");
      this.damageEnemy(dmg, "カウンター", "counter");
    } else {
      this.gainSp(BALANCE.special.gainGuard);
      this.addScore(BALANCE.score.perGuard);
      this.emit("guardSuccess", {});
      this.log("防御成功! ダメージを受け流した。");
    }
    // 防御成功ではコンボを維持する(途切れない)
    if (!this.ended) this.nextAttackTask();
  }

  failGuard() {
    this.endGuardCommon();
    const hadCombo = this.combo;
    this.emit("guardFail", {});
    this.log("防御失敗! 被弾した!");
    this.enemyStrike(1.0, "攻撃");
    if (hadCombo > 0 && !this.ended) {
      this.combo = 0;
      this.emit("comboBreak", { was: hadCombo, reason: "被弾" });
    }
    if (!this.ended) this.nextAttackTask();
  }

  /** 敵の攻撃を受ける。mult は威力倍率。 */
  enemyStrike(mult, label) {
    const dmg = Math.max(1, Math.round(this.enemyAtkPower() * mult));
    this.emit("enemyAttack", { label });
    this.damagePlayer(dmg, label);
    if (label === "速攻" && !this.ended) {
      // 速攻で被弾した場合もコンボは途切れる
      if (this.combo > 0) {
        const was = this.combo;
        this.combo = 0;
        this.emit("comboBreak", { was, reason: "被弾" });
      }
    }
  }

  /* ---------- 必殺技 ---------- */
  canSpecial() {
    return !this.ended && this.sp >= this.maxSp && this.state !== "special";
  }

  startSpecial() {
    if (!this.canSpecial()) return false;
    // 防御中に発動した場合は防御を中断(防御失敗扱いにはしない)
    if (this.guardActive) this.endGuardCommon();
    const list = SPECIAL_TASKS[this.character.id] || SPECIAL_TASKS.hayate;
    const task = list[Math.floor(this.rng() * list.length) % list.length];
    this.stats.specials++;
    this.sp = 0;
    this.spReadyNotified = false;
    this.setTask(task, "special");
    this.emit("specialStart", { name: this.character.special.name, cutin: this.character.special.cutin });
    this.log(`必殺技「${this.character.special.name}」発動!`);
    return true;
  }

  /** timeout=true: 制限時間切れ(現状の進捗で判定)。 */
  completeSpecial(timeout) {
    const S = BALANCE.special;
    const m = this.matcher;
    const typedOk = m ? m.correctCount : 0;
    const total = Math.max(1, this.taskLen);
    const progress = m ? clamp(m.progress(), 0, 1) : 0;
    const acc = (typedOk > 0) ? typedOk / (typedOk + (m ? m.missCount : 0)) : 0;
    let grade = "fail";
    if (!timeout && acc >= S.greatAcc) grade = "great";
    else if (!timeout && acc >= S.successAcc) grade = "success";
    else if (timeout && progress >= 0.7 && acc >= S.successAcc) grade = "success";

    const baseDmg = calcDamage({
      len: total, elapsedSec: Math.max(1, this.taskElapsed), accuracy: clamp(acc, 0, 1),
      combo: this.combo, mods: this.mods, diff: this.diff
    });
    let mult = S.damageMult;
    if (grade === "great") mult *= S.greatMult;
    if (grade === "fail") mult = S.failMult * S.damageMult;
    const dmg = Math.round(clamp(baseDmg * mult, 1, BALANCE.damage.max * 3));

    this.attackTimer = 0;
    this.idleTimer = 0;
    this.emit("specialResult", { grade, damage: dmg, accuracy: Math.round(acc * 1000) / 10 });
    const label = grade === "great" ? "大成功!" : grade === "success" ? "成功!" : "失敗…";
    this.log(`必殺技 ${label} ${dmg}ダメージ`);

    if (grade !== "fail") {
      this.addScore(BALANCE.score.perSpecial * (grade === "great" ? 2 : 1));
      this.combo += 3;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    }
    this.damageEnemy(dmg, label, "special");
    if (!this.ended) {
      this.attackTimer = 0;
      this.nextAttackTask();
    }
  }

  /* ---------- 終了 ---------- */
  finish(victory, reason) {
    if (this.ended) return;
    this.ended = true;
    this.state = "ended";
    const S = BALANCE.score;
    let bonus = 0;
    if (victory) {
      bonus += S.stageClearBonus;
      bonus += Math.round(this.timeLeft * S.timeBonusPerSec);
      bonus += Math.round(this.playerHp * S.hpBonusPerPoint);
      bonus += Math.round(S.accBonusMax * (calcAccuracy(this.stats.correct, this.stats.miss) / 100) ** 3);
    }
    const mult = this.diff.scoreMult;
    this.score = Math.round((this.score + bonus) * mult);
    this.result = {
      victory, reason,
      score: this.score,
      accuracy: calcAccuracy(this.stats.correct, this.stats.miss),
      wpm: calcWpm(this.stats.correct, this.stats.activeSec),
      maxCombo: this.maxCombo,
      correct: this.stats.correct, miss: this.stats.miss,
      damageDealt: this.stats.damageDealt, damageTaken: this.stats.damageTaken,
      specials: this.stats.specials, guards: this.stats.guards, counters: this.stats.counters,
      time: this.elapsed,
      hpLeft: this.playerHp, spLeft: this.sp,
      rank: null
    };
    this.result.rank = rankFor({
      accuracy: this.result.accuracy, wpm: this.result.wpm, damageTaken: this.result.damageTaken
    });
    this.emit(victory ? "victory" : "defeat", { result: this.result, reason });
  }
}

/* ====================================================================
 * 通しプレイ(複数ステージ)の集計
 * ==================================================================== */
export class RunTracker {
  constructor(characterId, difficulty) {
    this.characterId = characterId;
    this.difficulty = difficulty;
    this.stages = [];
    this.startedAt = Date.now();
  }
  addStage(result) { this.stages.push(result); }
  total() {
    const t = {
      score: 0, correct: 0, miss: 0, damageDealt: 0, damageTaken: 0,
      specials: 0, guards: 0, counters: 0, time: 0, maxCombo: 0
    };
    for (const s of this.stages) {
      t.score += num(s.score);
      t.correct += num(s.correct); t.miss += num(s.miss);
      t.damageDealt += num(s.damageDealt); t.damageTaken += num(s.damageTaken);
      t.specials += num(s.specials); t.guards += num(s.guards); t.counters += num(s.counters);
      t.time += num(s.time);
      t.maxCombo = Math.max(t.maxCombo, num(s.maxCombo));
    }
    t.accuracy = calcAccuracy(t.correct, t.miss);
    t.wpm = calcWpm(t.correct, t.time);
    t.rank = rankFor({ accuracy: t.accuracy, wpm: t.wpm, damageTaken: t.damageTaken });
    return t;
  }
}

export { recommendedLength, ENEMIES, CHARACTERS, DIFFICULTIES };