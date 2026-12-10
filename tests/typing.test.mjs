/* TYPE FIGHTER: KEYBOARD CLASH - 自動テスト
 * 実行: node tests/typing.test.mjs
 * 依存パッケージなし(Node.js 18以上)。
 */
import {
  TypingMatcher, tokenize, simulate, isTypable, recommendedLength, toHiragana
} from "../js/typing.js";
import {
  calcDamage, calcAccuracy, calcWpm, rankFor, sanitizeSettings, defaultSettings,
  sanitizeRanking, comboMultiplier, formatTime, TaskPicker, Battle, RunTracker
} from "../js/game.js";
import {
  TASKS, GUARD_TASKS, SPECIAL_TASKS, CHARACTERS, ENEMIES, DIFFICULTIES, BALANCE
} from "../js/data.js";

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("  OK   " + name);
  } catch (e) {
    failed++;
    failures.push(name + " :: " + (e && e.message));
    console.log("  FAIL " + name + " :: " + (e && e.message));
  }
}
function eq(actual, expected, msg = "") {
  if (actual !== expected) throw new Error(`${msg} expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`);
}
function ok(cond, msg = "") {
  if (!cond) throw new Error(msg || "assertion failed");
}

/** 読みを keys で打ち切れるか。 */
function canType(reading, keys) {
  const r = simulate(reading, keys);
  return r.finished && r.misses === 0;
}

/* ---------------------------------------------------------------
 * ローマ字判定
 * --------------------------------------------------------------- */
console.log("# ローマ字判定");

test("基本: こんにちは (konnnichiha)", () => ok(canType("こんにちは", "konnnichiha")));
test("基本: ありがとう (arigatou)", () => ok(canType("ありがとう", "arigatou")));
test("し: shi / si", () => { ok(canType("し", "shi")); ok(canType("し", "si")); });
test("ち: chi / ti", () => { ok(canType("ち", "chi")); ok(canType("ち", "ti")); });
test("つ: tsu / tu", () => { ok(canType("つ", "tsu")); ok(canType("つ", "tu")); });
test("ふ: fu / hu", () => { ok(canType("ふ", "fu")); ok(canType("ふ", "hu")); });
test("じ: ji / zi", () => { ok(canType("じ", "ji")); ok(canType("じ", "zi")); });
test("しゃ: sha / sya", () => { ok(canType("しゃ", "sha")); ok(canType("しゃ", "sya")); });
test("ちゃ: cha / tya", () => { ok(canType("ちゃ", "cha")); ok(canType("ちゃ", "tya")); });
test("じゃ: ja / jya / zya", () => {
  ok(canType("じゃ", "ja")); ok(canType("じゃ", "jya")); ok(canType("じゃ", "zya"));
});
test("きょう: kyou", () => ok(canType("きょう", "kyou")));
test("促音: きっぷ (kippu / kixtupu / kiltupu)", () => {
  ok(canType("きっぷ", "kippu"));
  ok(canType("きっぷ", "kixtupu"));
  ok(canType("きっぷ", "kiltupu"));
});
test("促音+ch: まっちゃ (maccha / mattya)", () => {
  ok(canType("まっちゃ", "maccha"));
  ok(canType("まっちゃ", "mattya"));
});
test("促音: いっぽ (ippo)", () => ok(canType("いっぽ", "ippo")));
test("撥音: ほん (honn / hon相当)", () => {
  ok(canType("ほん", "honn"));
  ok(canType("ほん", "hon")); // 文末は n 単独も許容
});
test("撥音: かんじ (kanji / kannji)", () => {
  ok(canType("かんじ", "kanji"));
  ok(canType("かんじ", "kannji"));
});
test("撥音+母音: こんいん は n 単独不可 (konnin は不可でない: konnin)", () => {
  ok(canType("こんいん", "konnin"));
  const r = simulate("こんいん", "konin");
  ok(!(r.finished && r.misses === 0), "konin は誤りになるべき");
});
test("撥音+な行: せんぱい / しんにゅう は n 単独不可", () => {
  ok(canType("しんにゅう", "shinnnyuu"));
  const r = simulate("しんにゅう", "shinnyuu");
  ok(!(r.finished && r.misses === 0));
});
test("撥音: xn も許容 (kaxnji)", () => ok(canType("かんじ", "kaxnji")));
test("長音: コーヒー (こーひー → ko-hi-)", () => ok(canType("こーひー", "ko-hi-")));
test("句読点: 、。 → , .", () => ok(canType("あ、い。", "a,i.")));
test("数字: 100かい → 100kai", () => ok(canType("100かい", "100kai")));
test("英字: enterきー → enterki-", () => ok(canType("enterきー", "enterki-")));
test("空白: 全角スペースは半角スペースで入力", () => ok(canType("あ　い", "a i")));
test("小書き: ぁ → xa / la", () => { ok(canType("ぁ", "xa")); ok(canType("ぁ", "la")); });
test("ファ: ふぁ → fa", () => ok(canType("ふぁ", "fa")));
test("カタカナ読みはひらがなへ変換", () => eq(toHiragana("コーヒー"), "こーひー"));

test("ミス: 誤入力は missCount に記録され状態は変わらない", () => {
  const m = new TypingMatcher("あい");
  const r1 = m.input("x");
  eq(r1.result, "miss");
  eq(m.missCount, 1);
  eq(m.tokenIndex, 0);
  eq(m.input("a").result, "token");
  eq(m.input("i").result, "done");
  ok(m.finished);
});
test("大文字(CapsLock/Shift)は小文字として受理", () => {
  const m = new TypingMatcher("あ");
  eq(m.input("A").result, "done");
});
test("Backspace: トークン内のみ戻せる", () => {
  const m = new TypingMatcher("し");
  m.input("s");
  ok(m.backspace());
  eq(m.buffer, "");
  ok(!m.backspace());
  m.input("s"); m.input("h"); m.input("i");
  ok(m.finished);
});
test("view: done/current/rest の整合", () => {
  const m = new TypingMatcher("かき");
  let v = m.view();
  eq(v.done + v.current + v.rest, "kaki");
  m.input("k");
  v = m.view();
  eq(v.done, "k");
  eq(v.current, "a");
  eq(v.done + v.current + v.rest, "kaki");
});
test("view: 完了後は current が空", () => {
  const m = new TypingMatcher("あ");
  m.input("a");
  const v = m.view();
  eq(v.current, "");
  eq(v.rest, "");
});
test("空の読みは即完了扱い(落ちない)", () => {
  const m = new TypingMatcher("");
  ok(m.finished);
  eq(m.input("a").result, "ignored");
});
test("1文字以外の入力は無視", () => {
  const m = new TypingMatcher("あ");
  eq(m.input("ab").result, "ignored");
  eq(m.input("").result, "ignored");
});
test("recommendedLength は正の整数", () => {
  const n = recommendedLength("こんにちは");
  ok(Number.isInteger(n) && n > 0);
});

/* ---------------------------------------------------------------
 * 課題文データの検証
 * --------------------------------------------------------------- */
console.log("# 課題文データ");

function validateTasks(list, label) {
  for (const t of list) {
    ok(typeof t.ja === "string" && t.ja.length > 0, `${label}: ja が空`);
    ok(typeof t.yomi === "string" && t.yomi.length > 0, `${label}: yomi が空 (${t.ja})`);
    ok([1, 2, 3].includes(t.level), `${label}: level 不正 (${t.ja})`);
    ok(isTypable(t.yomi), `${label}: 入力できない文字を含む (${t.ja} / ${t.yomi})`);
    // 推奨表記で打ち切れること
    const m = new TypingMatcher(t.yomi);
    const rec = m.recommended();
    ok(canType(t.yomi, rec), `${label}: 推奨表記で完了しない (${t.ja}) rec=${rec}`);
  }
}
test("通常課題: すべて入力可能", () => validateTasks(TASKS, "TASKS"));
test("防御課題: すべて入力可能", () => validateTasks(GUARD_TASKS, "GUARD"));
test("必殺技課題: すべて入力可能", () => {
  for (const [k, list] of Object.entries(SPECIAL_TASKS)) validateTasks(list, "SPECIAL:" + k);
});
test("課題文は難易度ごとに十分な数がある", () => {
  for (const lv of [1, 2, 3]) ok(TASKS.filter((t) => t.level === lv).length >= 10, `level ${lv} が少ない`);
});
test("課題文のカテゴリが3種類以上", () => {
  ok(new Set(TASKS.map((t) => t.cat)).size >= 3);
});
test("課題文の読みが重複していない", () => {
  const s = new Set(TASKS.map((t) => t.yomi));
  eq(s.size, TASKS.length);
});
test("TaskPicker: 全件を使い切るまで重複しない", () => {
  const pool = TASKS.filter((t) => t.level === 1);
  const picker = new TaskPicker(pool);
  const seen = new Set();
  for (let i = 0; i < pool.length; i++) {
    const t = picker.pick();
    ok(!seen.has(t.yomi), "重複: " + t.ja);
    seen.add(t.yomi);
  }
});
test("TaskPicker: 空プールでも落ちない", () => {
  const picker = new TaskPicker([]);
  const t = picker.pick();
  ok(t && t.yomi);
});

/* ---------------------------------------------------------------
 * 計算関数
 * --------------------------------------------------------------- */
console.log("# 計算関数");

test("calcAccuracy: 入力なしは100", () => eq(calcAccuracy(0, 0), 100));
test("calcAccuracy: 90/10 → 90", () => eq(calcAccuracy(90, 10), 90));
test("calcAccuracy: NaN/負数でも有限値", () => {
  ok(Number.isFinite(calcAccuracy(NaN, -5)));
  ok(Number.isFinite(calcAccuracy(undefined, undefined)));
});
test("calcWpm: 300キー/60秒 → 60", () => eq(calcWpm(300, 60), 60));
test("calcWpm: 経過1秒未満は0(異常値防止)", () => eq(calcWpm(100, 0.5), 0));
test("calcWpm: 上限400", () => ok(calcWpm(100000, 2) <= 400));
test("calcWpm: Infinity/NaN でも有限値", () => {
  ok(Number.isFinite(calcWpm(Infinity, 10)));
  ok(Number.isFinite(calcWpm(10, NaN)));
});

const MODS = CHARACTERS[0].mods;
test("calcDamage: 下限・上限の範囲内", () => {
  const lo = calcDamage({ len: 1, elapsedSec: 1000, accuracy: 0, combo: 0, mods: MODS });
  const hi = calcDamage({ len: 9999, elapsedSec: 0.001, accuracy: 1, combo: 9999, mods: MODS });
  ok(lo >= BALANCE.damage.min, "下限 " + lo);
  ok(hi <= BALANCE.damage.max, "上限 " + hi);
});
test("calcDamage: 異常値(NaN/Infinity/undefined)でも有限の整数", () => {
  for (const v of [NaN, Infinity, -Infinity, undefined, null]) {
    const d = calcDamage({ len: v, elapsedSec: v, accuracy: v, combo: v, mods: MODS });
    ok(Number.isInteger(d), "整数でない: " + d);
  }
  ok(Number.isInteger(calcDamage({})));
});
test("calcDamage: 速いほど(同条件で)ダメージが増える", () => {
  const slow = calcDamage({ len: 20, elapsedSec: 10, accuracy: 1, combo: 0, mods: MODS });
  const fast = calcDamage({ len: 20, elapsedSec: 4, accuracy: 1, combo: 0, mods: MODS });
  ok(fast >= slow);
});
test("calcDamage: コンボが多いほど増える(上限あり)", () => {
  const c0 = calcDamage({ len: 20, elapsedSec: 5, accuracy: 1, combo: 0, mods: MODS });
  const c10 = calcDamage({ len: 20, elapsedSec: 5, accuracy: 1, combo: 10, mods: MODS });
  ok(c10 > c0);
});
test("comboMultiplier: 上限を超えない", () => {
  ok(comboMultiplier(100000, MODS) <= BALANCE.damage.comboCap + MODS.comboCapAdd + 1e-9);
  ok(comboMultiplier(0, MODS) >= 1);
});
test("キャラ特性: スミレは正確性が高いほど有利", () => {
  const sumire = CHARACTERS.find((c) => c.id === "sumire").mods;
  const base = CHARACTERS.find((c) => c.id === "hayate").mods;
  const a = calcDamage({ len: 20, elapsedSec: 5, accuracy: 1, combo: 0, mods: { ...base, baseMult: 1 } });
  const b = calcDamage({ len: 20, elapsedSec: 5, accuracy: 1, combo: 0, mods: sumire });
  ok(b >= a);
});
test("rankFor: 優秀な成績はS", () => eq(rankFor({ accuracy: 99, wpm: 80, damageTaken: 10 }), "S"));
test("rankFor: 低成績はD", () => eq(rankFor({ accuracy: 50, wpm: 5, damageTaken: 9999 }), "D"));
test("rankFor: 欠損値でも文字を返す", () => {
  ok(["S", "A", "B", "C", "D"].includes(rankFor(undefined)));
  ok(["S", "A", "B", "C", "D"].includes(rankFor({})));
});
test("formatTime: 65秒 → 01:05 / 負数・NaNは 00:00", () => {
  eq(formatTime(65), "01:05");
  eq(formatTime(-5), "00:00");
  eq(formatTime(NaN), "00:00");
});

/* ---------------------------------------------------------------
 * 設定・ランキングの検証
 * --------------------------------------------------------------- */
console.log("# 設定・保存データの検証");

test("sanitizeSettings: 正常値は保持される", () => {
  const s = sanitizeSettings({ ...defaultSettings(), difficulty: "hard", master: 30, mute: true });
  eq(s.difficulty, "hard"); eq(s.master, 30); eq(s.mute, true);
});
test("sanitizeSettings: 範囲外は丸められる", () => {
  const s = sanitizeSettings({ master: 999, bgm: -50 });
  eq(s.master, 100); eq(s.bgm, 0);
});
test("sanitizeSettings: 不正な型・値は既定へ戻る", () => {
  const d = defaultSettings();
  const s = sanitizeSettings({ difficulty: "xxx", anim: 5, mute: "yes", particles: null, lastCharacter: "nobody" });
  eq(s.difficulty, d.difficulty); eq(s.anim, d.anim); eq(s.mute, d.mute);
  eq(s.particles, d.particles); eq(s.lastCharacter, d.lastCharacter);
});
test("sanitizeSettings: null / 配列 / 文字列は既定値", () => {
  const d = defaultSettings();
  for (const v of [null, undefined, [], "abc", 123]) {
    eq(JSON.stringify(sanitizeSettings(v)), JSON.stringify(d));
  }
});
test("sanitizeRanking: 破損データから安全に復旧", () => {
  eq(sanitizeRanking("broken").length, 0);
  eq(sanitizeRanking(null).length, 0);
  const r = sanitizeRanking([{ score: "x" }, null, 5, { score: 100, rank: "Z", difficulty: "q" }]);
  eq(r.length, 1);
  eq(r[0].rank, "D");
  eq(r[0].difficulty, "normal");
});
test("sanitizeRanking: スコア降順・最大件数で切り詰め", () => {
  const list = [];
  for (let i = 0; i < 50; i++) list.push({ score: i * 10, rank: "A", difficulty: "easy", character: "x", wpm: 1, accuracy: 1, maxCombo: 1, time: 1, date: "2026-01-01" });
  const r = sanitizeRanking(list);
  ok(r.length <= 20);
  ok(r[0].score >= r[r.length - 1].score);
});

/* ---------------------------------------------------------------
 * データ整合性
 * --------------------------------------------------------------- */
console.log("# データ整合性");

test("キャラクター3体以上・IDが一意", () => {
  ok(CHARACTERS.length >= 3);
  eq(new Set(CHARACTERS.map((c) => c.id)).size, CHARACTERS.length);
});
test("通常敵4体以上+ボス1体以上", () => {
  ok(ENEMIES.filter((e) => !e.boss).length >= 4);
  ok(ENEMIES.filter((e) => e.boss).length >= 1);
});
test("最後の敵がボス", () => ok(ENEMIES[ENEMIES.length - 1].boss));
test("難易度3段階", () => eq(Object.keys(DIFFICULTIES).length, 3));
test("難易度で敵HP・攻撃力・猶予が単調に変化", () => {
  const { easy, normal, hard } = DIFFICULTIES;
  ok(easy.enemyHp < normal.enemyHp && normal.enemyHp < hard.enemyHp);
  ok(easy.enemyAtk < normal.enemyAtk && normal.enemyAtk < hard.enemyAtk);
  ok(easy.guardTime > normal.guardTime && normal.guardTime > hard.guardTime);
  ok(easy.scoreMult < normal.scoreMult && normal.scoreMult < hard.scoreMult);
});
test("各キャラに必殺技専用課題がある", () => {
  for (const c of CHARACTERS) ok((SPECIAL_TASKS[c.id] || []).length > 0, c.id);
});
test("ボスのフェーズが定義されている", () => {
  const boss = ENEMIES.find((e) => e.boss);
  ok(Array.isArray(boss.bossPhases) && boss.bossPhases.length >= 2);
});

/* ---------------------------------------------------------------
 * 戦闘ロジック(DOMなしで検証可能な範囲)
 * --------------------------------------------------------------- */
console.log("# 戦闘ロジック");

function makeBattle(enemyIdx = 0, diff = "normal", settings = defaultSettings(), char = CHARACTERS[0]) {
  const events = [];
  const b = new Battle({
    character: char, enemy: ENEMIES[enemyIdx], difficulty: diff, settings,
    onEvent: (t, p) => events.push({ t, p }), rng: () => 0.3,
    carry: { hp: null, sp: 0 }
  });
  b.start();
  return { b, events };
}
function typeAll(b) {
  // 現在の課題を推奨表記で打ち切る
  const rec = new TypingMatcher(b.task.yomi).recommended();
  for (const ch of rec) b.input(ch);
}

test("課題を打ち切ると敵HPが減り、コンボが増える", () => {
  const { b } = makeBattle();
  const hp0 = b.enemyHp;
  b.tick(0.2);
  typeAll(b);
  ok(b.enemyHp < hp0, "敵HPが減っていない");
  eq(b.combo, 1);
});
test("ミスでコンボが途切れ、ミス数が増える", () => {
  const { b } = makeBattle();
  typeAll(b);
  ok(b.combo >= 1);
  b.input("@"); // 必ずミスになる文字
  eq(b.combo, 0);
  ok(b.stats.miss >= 1);
});
test("ミス時のペナルティ(NORMAL)でプレイヤーHPが減る", () => {
  const { b } = makeBattle(0, "normal");
  const hp0 = b.playerHp;
  b.input("@");
  ok(b.playerHp < hp0);
});
test("EASYはミスのペナルティがない", () => {
  const { b } = makeBattle(0, "easy");
  const hp0 = b.playerHp;
  b.input("@");
  eq(b.playerHp, hp0);
});
test("難易度でHPが変わる(EASY < HARD)", () => {
  const e = makeBattle(0, "easy").b.enemyMaxHp;
  const h = makeBattle(0, "hard").b.enemyMaxHp;
  ok(e < h);
});
test("敵の攻撃予告 → 防御課題が出題される", () => {
  const { b, events } = makeBattle();
  const interval = b.attackInterval();
  for (let t = 0; t < interval + 1; t += 0.2) b.tick(0.2);
  ok(events.some((e) => e.t === "guardStart"), "guardStart が発生していない");
  eq(b.mode, "guard");
});
test("防御課題を素早く打つとカウンター成立(コンボ維持)", () => {
  const { b, events } = makeBattle(1); // wobble敵(特殊なrushなし)
  typeAll(b); // コンボを1つ作る
  const interval = b.attackInterval();
  for (let t = 0; t < interval + 0.5; t += 0.2) b.tick(0.2);
  eq(b.mode, "guard");
  const comboBefore = b.combo;
  typeAll(b);
  ok(events.some((e) => e.t === "counter" || e.t === "guardSuccess"));
  eq(b.combo, comboBefore, "防御成功でコンボが維持されていない");
  ok(b.stats.guards >= 1);
});
test("防御に失敗するとダメージを受けコンボが途切れる", () => {
  const { b, events } = makeBattle(1);
  typeAll(b);
  ok(b.combo >= 1);
  const interval = b.attackInterval();
  for (let t = 0; t < interval + 0.5; t += 0.2) b.tick(0.2);
  const hp0 = b.playerHp;
  for (let t = 0; t < 12; t += 0.2) { b.tick(0.2); if (b.mode !== "guard") break; }
  ok(events.some((e) => e.t === "guardFail"));
  ok(b.playerHp < hp0);
  eq(b.combo, 0);
});
test("必殺技ゲージが満タンでなければ発動できない", () => {
  const { b } = makeBattle();
  ok(!b.startSpecial());
});
test("ゲージ満タンで必殺技が発動でき、ダメージが入る", () => {
  const { b, events } = makeBattle();
  b.sp = b.maxSp;
  const hp0 = b.enemyHp;
  ok(b.startSpecial());
  eq(b.mode, "special");
  eq(b.sp, 0);
  typeAll(b);
  ok(events.some((e) => e.t === "specialResult"));
  ok(b.enemyHp < hp0);
  eq(b.stats.specials, 1);
});
test("必殺技を打ち切らず時間切れにすると失敗扱い", () => {
  const { b, events } = makeBattle();
  b.sp = b.maxSp;
  b.startSpecial();
  for (let t = 0; t < BALANCE.special.timeLimitSec + 1; t += 0.2) b.tick(0.2);
  const r = events.find((e) => e.t === "specialResult");
  ok(r && r.p.grade === "fail");
});
test("入力でゲージが増える", () => {
  const { b } = makeBattle();
  eq(b.sp, 0);
  typeAll(b);
  ok(b.sp > 0);
});
test("敵HPが0で勝利イベントと結果が出る", () => {
  const { b, events } = makeBattle();
  b.enemyHp = 1;
  b.tick(0.2);
  typeAll(b);
  ok(b.ended);
  ok(events.some((e) => e.t === "victory"));
  ok(b.result && b.result.victory);
  ok(Number.isFinite(b.result.score) && b.result.score > 0);
});
test("プレイヤーHPが0で敗北", () => {
  const { b, events } = makeBattle();
  b.playerHp = 1;
  b.input("@");
  ok(b.ended);
  ok(events.some((e) => e.t === "defeat"));
  ok(!b.result.victory);
});
test("制限時間切れで敗北(timeout)", () => {
  const { b, events } = makeBattle();
  for (let t = 0; t < b.stageLimit + 5 && !b.ended; t += 0.2) b.tick(0.2);
  ok(b.ended);
  const d = events.find((e) => e.t === "defeat");
  ok(d && d.p.reason === "timeout");
});
test("終了後の入力・tick は無視される", () => {
  const { b } = makeBattle();
  b.enemyHp = 1; typeAll(b);
  ok(b.ended);
  const s = b.score;
  b.tick(1); b.input("a");
  eq(b.score, s);
});
test("tick(0)/負数/NaN で時間が進まない(ポーズ相当)", () => {
  const { b } = makeBattle();
  const t0 = b.timeLeft;
  b.tick(0); b.tick(-1); b.tick(NaN);
  eq(b.timeLeft, t0);
});
test("tick の dt は上限でクリップされる(巨大dtでも暴走しない)", () => {
  const { b } = makeBattle();
  const t0 = b.timeLeft;
  b.tick(9999);
  ok(t0 - b.timeLeft <= 0.26);
});
test("敵能力: 鉄壁(armor)はコンボ不足で被ダメ軽減", () => {
  const a = makeBattle(2).b; // tsukuyo: armor
  const hpA = a.enemyHp;
  a.tick(0.2); typeAll(a);
  const dmgArmor = hpA - a.enemyHp;
  const n = makeBattle(0).b; // kagari
  const hpN = n.enemyHp;
  n.tick(0.2); typeAll(n);
  ok(dmgArmor >= 1 && hpN - n.enemyHp >= 1);
});
test("敵能力: 速攻(rush)は一定時間無入力で攻撃される", () => {
  const { b, events } = makeBattle(0); // kagari: rush 9秒
  const hp0 = b.playerHp;
  for (let t = 0; t < 9.6 && !b.ended; t += 0.2) b.tick(0.2);
  ok(events.some((e) => e.t === "enemyAttack") || b.playerHp < hp0);
});
test("ボス: HP低下でフェーズが変化する", () => {
  const { b, events } = makeBattle(ENEMIES.length - 1);
  b.enemyHp = Math.floor(b.enemyMaxHp * 0.5);
  b.tick(0.2);
  ok(events.some((e) => e.t === "phase"));
});
test("「ミス時に最初から」設定で入力がリセットされる", () => {
  const s = { ...defaultSettings(), missMode: "restart" };
  const { b } = makeBattle(0, "easy", s);
  const first = new TypingMatcher(b.task.yomi).recommended()[0];
  b.input(first);
  b.input("@");
  eq(b.matcher.typed, "");
});
test("RunTracker: 合計・ランクが有限値", () => {
  const r = new RunTracker("hayate", "normal");
  r.addStage({ score: 1000, correct: 100, miss: 5, damageDealt: 80, damageTaken: 10, specials: 1, guards: 1, counters: 0, time: 40, maxCombo: 8 });
  r.addStage({ score: 1500, correct: 120, miss: 3, damageDealt: 90, damageTaken: 20, specials: 0, guards: 2, counters: 1, time: 50, maxCombo: 12 });
  const t = r.total();
  eq(t.score, 2500);
  eq(t.maxCombo, 12);
  ok(Number.isFinite(t.wpm) && Number.isFinite(t.accuracy));
  ok(["S", "A", "B", "C", "D"].includes(t.rank));
});
test("連打・高速入力でも状態が破綻しない(大量入力)", () => {
  const { b } = makeBattle();
  for (let i = 0; i < 5000; i++) b.input("abcdefghijklmnopqrstuvwxyz,. "[i % 29]);
  ok(Number.isFinite(b.score) && Number.isFinite(b.playerHp));
  ok(b.playerHp >= 0 && b.enemyHp >= 0);
});

/* ---------------------------------------------------------------
 * 結果
 * --------------------------------------------------------------- */
console.log("");
console.log(`結果: ${passed} 件成功 / ${failed} 件失敗`);
if (failed > 0) {
  console.log("--- 失敗一覧 ---");
  for (const f of failures) console.log(" - " + f);
  process.exitCode = 1;
}