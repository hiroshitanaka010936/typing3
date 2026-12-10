/* TYPE FIGHTER: KEYBOARD CLASH - typing.js
 * ローマ字判定エンジン(DOM非依存・純粋ロジック)
 *
 * 方式:
 *  1. 読み(ひらがな・数字・英字・記号)を「トークン」に分解する。
 *     各トークンは複数の許容ローマ字候補(patterns)を持つ。
 *  2. TypingMatcher はトークン列を先頭から消化し、1文字入力ごとに
 *     現在トークンの候補を絞り込む(prefixが一致する候補のみ残す)。
 *  3. 促音「っ」は次トークンの先頭子音を重ねる候補を動的に生成する。
 *  4. 撥音「ん」は後続トークンの先頭文字により「n」単独の可否を決める。
 */

/* ---------- 基本テーブル ---------- */

// 単独かな → 許容ローマ字(先頭が推奨表記)
const BASE = {
  "あ": ["a"], "い": ["i"], "う": ["u", "wu"], "え": ["e"], "お": ["o"],
  "か": ["ka", "ca"], "き": ["ki"], "く": ["ku", "cu", "qu"], "け": ["ke"], "こ": ["ko", "co"],
  "さ": ["sa"], "し": ["shi", "si", "ci"], "す": ["su"], "せ": ["se", "ce"], "そ": ["so"],
  "た": ["ta"], "ち": ["chi", "ti"], "つ": ["tsu", "tu"], "て": ["te"], "と": ["to"],
  "な": ["na"], "に": ["ni"], "ぬ": ["nu"], "ね": ["ne"], "の": ["no"],
  "は": ["ha"], "ひ": ["hi"], "ふ": ["fu", "hu"], "へ": ["he"], "ほ": ["ho"],
  "ま": ["ma"], "み": ["mi"], "む": ["mu"], "め": ["me"], "も": ["mo"],
  "や": ["ya"], "ゆ": ["yu"], "よ": ["yo"],
  "ら": ["ra"], "り": ["ri"], "る": ["ru"], "れ": ["re"], "ろ": ["ro"],
  "わ": ["wa"], "を": ["wo"],
  "が": ["ga"], "ぎ": ["gi"], "ぐ": ["gu"], "げ": ["ge"], "ご": ["go"],
  "ざ": ["za"], "じ": ["ji", "zi"], "ず": ["zu"], "ぜ": ["ze"], "ぞ": ["zo"],
  "だ": ["da"], "ぢ": ["di"], "づ": ["du"], "で": ["de"], "ど": ["do"],
  "ば": ["ba"], "び": ["bi"], "ぶ": ["bu"], "べ": ["be"], "ぼ": ["bo"],
  "ぱ": ["pa"], "ぴ": ["pi"], "ぷ": ["pu"], "ぺ": ["pe"], "ぽ": ["po"],
  "ぁ": ["xa", "la"], "ぃ": ["xi", "li"], "ぅ": ["xu", "lu"], "ぇ": ["xe", "le"], "ぉ": ["xo", "lo"],
  "ゃ": ["xya", "lya"], "ゅ": ["xyu", "lyu"], "ょ": ["xyo", "lyo"],
  "ゎ": ["xwa", "lwa"],
  "ゔ": ["vu"]
};

// 拗音(2文字) → 許容ローマ字
const YOON = {
  "きゃ": ["kya"], "きゅ": ["kyu"], "きょ": ["kyo"], "きぃ": ["kyi"], "きぇ": ["kye"],
  "しゃ": ["sha", "sya"], "しゅ": ["shu", "syu"], "しょ": ["sho", "syo"], "しぃ": ["syi"], "しぇ": ["she", "sye"],
  "ちゃ": ["cha", "tya", "cya"], "ちゅ": ["chu", "tyu", "cyu"], "ちょ": ["cho", "tyo", "cyo"], "ちぃ": ["tyi", "cyi"], "ちぇ": ["che", "tye", "cye"],
  "にゃ": ["nya"], "にゅ": ["nyu"], "にょ": ["nyo"], "にぃ": ["nyi"], "にぇ": ["nye"],
  "ひゃ": ["hya"], "ひゅ": ["hyu"], "ひょ": ["hyo"], "ひぃ": ["hyi"], "ひぇ": ["hye"],
  "みゃ": ["mya"], "みゅ": ["myu"], "みょ": ["myo"], "みぃ": ["myi"], "みぇ": ["mye"],
  "りゃ": ["rya"], "りゅ": ["ryu"], "りょ": ["ryo"], "りぃ": ["ryi"], "りぇ": ["rye"],
  "ぎゃ": ["gya"], "ぎゅ": ["gyu"], "ぎょ": ["gyo"], "ぎぃ": ["gyi"], "ぎぇ": ["gye"],
  "じゃ": ["ja", "jya", "zya"], "じゅ": ["ju", "jyu", "zyu"], "じょ": ["jo", "jyo", "zyo"], "じぃ": ["jyi", "zyi"], "じぇ": ["je", "jye", "zye"],
  "ぢゃ": ["dya"], "ぢゅ": ["dyu"], "ぢょ": ["dyo"],
  "びゃ": ["bya"], "びゅ": ["byu"], "びょ": ["byo"], "びぃ": ["byi"], "びぇ": ["bye"],
  "ぴゃ": ["pya"], "ぴゅ": ["pyu"], "ぴょ": ["pyo"], "ぴぃ": ["pyi"], "ぴぇ": ["pye"],
  "ふぁ": ["fa", "fwa"], "ふぃ": ["fi", "fyi"], "ふぇ": ["fe", "fye"], "ふぉ": ["fo", "fwo"], "ふゅ": ["fyu"],
  "うぃ": ["wi"], "うぇ": ["we"], "うぉ": ["who", "wo"],
  "ゔぁ": ["va"], "ゔぃ": ["vi"], "ゔぇ": ["ve"], "ゔぉ": ["vo"],
  "てぃ": ["thi"], "てゅ": ["thu"], "でぃ": ["dhi"], "でゅ": ["dhu"],
  "とぅ": ["twu"], "どぅ": ["dwu"],
  "つぁ": ["tsa"], "つぃ": ["tsi"], "つぇ": ["tse"], "つぉ": ["tso"],
  "くぁ": ["qa", "kwa"], "くぃ": ["qi"], "くぇ": ["qe"], "くぉ": ["qo"],
  "ぐぁ": ["gwa"]
};

// 記号・全角→許容入力(半角/全角どちらでも打てるように、表示側の記号は半角を推奨)
const SYMBOLS = {
  "、": [",", ","], "。": [".", "."],
  "，": [","], "．": ["."],
  "ー": ["-"], "−": ["-"], "－": ["-"],
  "!": ["!"], "！": ["!"],
  "?": ["?"], "？": ["?"],
  "「": ["["], "」": ["]"],
  "・": ["/"],
  "〜": ["~"], "～": ["~"],
  "(": ["("], ")": [")"], "（": ["("], "）": [")"],
  ":": [":"], "：": [":"],
  ";": [";"], "；": [";"],
  "'": ["'"], "\"": ["\""],
  "#": ["#"], "%": ["%"], "&": ["&"], "+": ["+"], "=": ["="], "*": ["*"],
  "@": ["@"], "/": ["/"], "-": ["-"], ",": [","], ".": ["."],
  "　": [" "], " ": [" "]
};

const VOWEL_OR_N_Y = /^[aiueony]/; // 「ん」を n 単独で許す条件の否定に使用

/* ---------- ユーティリティ ---------- */

/** カタカナ→ひらがな。範囲外はそのまま返す。 */
export function toHiragana(str) {
  if (typeof str !== "string") return "";
  let out = "";
  for (const ch of str) {
    const code = ch.codePointAt(0);
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCodePoint(code - 0x60);
    } else {
      out += ch;
    }
  }
  return out;
}

/** 全角英数字→半角。 */
export function toHalfWidth(str) {
  if (typeof str !== "string") return "";
  let out = "";
  for (const ch of str) {
    const code = ch.codePointAt(0);
    if (code >= 0xff01 && code <= 0xff5e) {
      out += String.fromCodePoint(code - 0xfee0);
    } else {
      out += ch;
    }
  }
  return out;
}

function uniq(arr) {
  return Array.from(new Set(arr));
}

/* ---------- トークン化 ---------- */

/**
 * 読み文字列をトークン列へ変換する。
 * トークン: { kana: string, patterns: string[], kind: "kana"|"sokuon"|"n"|"char" }
 *  - sokuon: 「っ」。patterns は後で次トークンから動的に決める(resolvePatterns)
 *  - n: 「ん」。後続によって "n" 単独の可否を決める
 * @param {string} reading
 * @returns {Array<{kana:string, patterns:string[], kind:string}>}
 */
export function tokenize(reading) {
  const src = toHiragana(String(reading == null ? "" : reading));
  const tokens = [];
  const chars = Array.from(src);
  let i = 0;
  while (i < chars.length) {
    const c = chars[i];
    const pair = i + 1 < chars.length ? c + chars[i + 1] : "";

    if (pair && YOON[pair]) {
      tokens.push({ kana: pair, patterns: YOON[pair].slice(), kind: "kana" });
      i += 2;
      continue;
    }
    if (c === "っ") {
      tokens.push({ kana: c, patterns: [], kind: "sokuon" });
      i += 1;
      continue;
    }
    if (c === "ん") {
      tokens.push({ kana: c, patterns: [], kind: "n" });
      i += 1;
      continue;
    }
    if (BASE[c]) {
      tokens.push({ kana: c, patterns: BASE[c].slice(), kind: "kana" });
      i += 1;
      continue;
    }
    if (SYMBOLS[c]) {
      tokens.push({ kana: c, patterns: uniq(SYMBOLS[c]), kind: "char" });
      i += 1;
      continue;
    }
    // 英数字(大文字は大文字小文字を区別せず小文字で受理)
    const half = toHalfWidth(c);
    if (/^[0-9]$/.test(half)) {
      tokens.push({ kana: c, patterns: [half], kind: "char" });
      i += 1;
      continue;
    }
    if (/^[a-zA-Z]$/.test(half)) {
      tokens.push({ kana: c, patterns: [half.toLowerCase()], kind: "char" });
      i += 1;
      continue;
    }
    // 未対応文字: 入力不能にならないようスキップ(データ検証で検出)
    i += 1;
  }
  return tokens;
}

/**
 * トークンの許容候補を、次のトークンを考慮して確定する。
 * @param {Array} tokens
 * @param {number} idx
 * @returns {string[]}
 */
export function resolvePatterns(tokens, idx) {
  const t = tokens[idx];
  if (!t) return [];
  if (t.kind === "kana" || t.kind === "char") return t.patterns;

  if (t.kind === "sokuon") {
    const next = tokens[idx + 1];
    const out = [];
    if (next && next.kind !== "sokuon" && next.kind !== "n") {
      const nextPatterns = resolvePatterns(tokens, idx + 1);
      for (const p of nextPatterns) {
        const f = p[0];
        // 子音を重ねる(a,i,u,e,o や記号・数字は重ねない)
        if (/^[bcdfghjklmpqrstvwxyz]$/.test(f)) out.push(f);
      }
    }
    // 単独入力(次トークンが何であっても許容): xtu / ltu / xtsu / ltsu
    out.push("xtu", "ltu", "xtsu", "ltsu");
    return uniq(out);
  }

  if (t.kind === "n") {
    const next = tokens[idx + 1];
    const out = ["nn", "xn"];
    if (!next) {
      // 文末の「ん」は nn のみ(n単独だと打ち終わりが曖昧)。ただし n も許容する
      out.push("n");
    } else {
      const nextPatterns = resolvePatterns(tokens, idx + 1);
      // 次の入力が母音・な行(n)・や行(y)で始まり得る場合、n 単独は不可
      const ambiguous = nextPatterns.some((p) => VOWEL_OR_N_Y.test(p));
      if (!ambiguous) out.push("n");
    }
    return uniq(out);
  }
  return [];
}

/* ---------- マッチャー(状態遷移) ---------- */

/**
 * 結果コード:
 *  "ok"       : 正しい入力(続行)
 *  "token"    : 正しい入力でトークンが1つ完了
 *  "done"     : 全入力完了
 *  "miss"     : ミス(状態は変化しない)
 *  "ignored"  : 無視した入力(制御文字など)
 */
export class TypingMatcher {
  /**
   * @param {string} reading ひらがな等の読み
   */
  constructor(reading) {
    this.reading = String(reading == null ? "" : reading);
    this.tokens = tokenize(this.reading);
    this.reset();
  }

  reset() {
    this.tokenIndex = 0;
    this.buffer = "";        // 現在トークンで入力済みの文字列
    this.typed = "";         // 全体の入力済みローマ字(実際に打った表記)
    this.missCount = 0;
    this.correctCount = 0;
    this._candidates = null;
  }

  get finished() {
    return this.tokenIndex >= this.tokens.length;
  }

  get totalTokens() {
    return this.tokens.length;
  }

  /** 現在トークンの有効候補(bufferをprefixに持つもの)。 */
  candidates() {
    if (this.finished) return [];
    if (!this._candidates) {
      this._candidates = resolvePatterns(this.tokens, this.tokenIndex);
    }
    return this._candidates.filter((p) => p.startsWith(this.buffer));
  }

  /**
   * 1文字入力を処理する。
   * @param {string} ch 入力された1文字
   * @returns {{result:string, char:string}}
   */
  input(ch) {
    if (this.finished) return { result: "ignored", char: "" };
    if (typeof ch !== "string" || ch.length !== 1) return { result: "ignored", char: "" };
    let c = ch;
    // 英字は小文字化して比較(Shift/CapsLockによる誤判定を避ける)
    if (/^[A-Z]$/.test(c)) c = c.toLowerCase();

    const next = this.buffer + c;
    const matched = this.candidates().filter((p) => p.startsWith(next));
    if (matched.length === 0) {
      // 「ん」の n 単独確定後に次トークン先頭へ進むケースを試す
      if (this._tryAdvanceAfterN(c)) {
        this.correctCount++;
        return { result: this.finished ? "done" : "ok", char: c };
      }
      this.missCount++;
      return { result: "miss", char: c };
    }
    this.buffer = next;
    this.typed += c;
    this.correctCount++;

    // いずれかの候補が完全一致したらトークン完了を判定
    const complete = matched.find((p) => p === this.buffer);
    if (complete) {
      // さらに長い候補が残る場合(例: "n" と "nn")は、完全一致で確定させず待つ。
      // ただし「ん」の n は次入力で判断するため、特別扱いして保留する。
      const longer = matched.some((p) => p.length > this.buffer.length);
      const tok = this.tokens[this.tokenIndex];
      if (!longer) {
        this._completeToken();
        return { result: this.finished ? "done" : "token", char: c };
      }
      if (tok.kind === "n" && this.buffer === "n") {
        // 保留: 次の入力で "n"(単独確定)か "nn"/"nx" 等を判断
        this._pendingN = true;
      }
    }
    return { result: "ok", char: c };
  }

  /** 「ん」を n 単独で確定し、次トークンの入力として c を処理する。 */
  _tryAdvanceAfterN(c) {
    const tok = this.tokens[this.tokenIndex];
    if (!tok || tok.kind !== "n" || this.buffer !== "n") return false;
    const nextTok = this.tokens[this.tokenIndex + 1];
    if (!nextTok) return false;
    // n 単独が許容される(= 次が母音/n/y 始まりでない)場合のみ進める
    const allowed = resolvePatterns(this.tokens, this.tokenIndex).includes("n");
    if (!allowed) return false;
    const nextPatterns = resolvePatterns(this.tokens, this.tokenIndex + 1);
    if (!nextPatterns.some((p) => p.startsWith(c))) return false;
    // n を確定し次トークンへ
    this._completeToken();
    this.buffer = c;
    this.typed += c;
    this._candidates = null;
    const cands = this.candidates();
    if (cands.some((p) => p === this.buffer) && !cands.some((p) => p.length > this.buffer.length)) {
      this._completeToken();
    }
    return true;
  }

  _completeToken() {
    this.tokenIndex++;
    this.buffer = "";
    this._candidates = null;
    this._pendingN = false;
  }

  /**
   * Backspace: 現在トークンのbufferを1文字戻す。
   * トークンをまたぐ巻き戻しは行わない(確定済みトークンは戻せない仕様)。
   * @returns {boolean} 戻せたか
   */
  backspace() {
    if (this.buffer.length === 0) return false;
    this.buffer = this.buffer.slice(0, -1);
    this.typed = this.typed.slice(0, -1);
    this._pendingN = false;
    return true;
  }

  /**
   * 表示用の3分割。
   * done: 入力済み(実際に打った表記)
   * current: 次に打つべき1文字
   * rest: 残り(推奨表記で表示)
   */
  view() {
    const done = this.typed;
    let current = "";
    let rest = "";
    if (!this.finished) {
      const best = this._bestPath();
      // best は「現在トークンの残り + 後続トークンの推奨表記」
      current = best.charAt(0);
      rest = best.slice(1);
    }
    return { done, current, rest };
  }

  /** 現在位置から最後まで打つ場合の推奨表記(buffer適合候補の先頭)。 */
  _bestPath() {
    if (this.finished) return "";
    let out = "";
    const cands = this.candidates();
    const cur = cands.length ? cands[0] : "";
    out += cur.slice(this.buffer.length);
    for (let i = this.tokenIndex + 1; i < this.tokens.length; i++) {
      out += this._preferred(i);
    }
    return out;
  }

  /** 後続トークンの推奨表記(先頭候補)。「っ」は子音重ねを優先。 */
  _preferred(idx) {
    const pats = resolvePatterns(this.tokens, idx);
    return pats.length ? pats[0] : "";
  }

  /** 推奨表記の全文(初期状態)。表示や文字数計算に使用。 */
  recommended() {
    let out = "";
    for (let i = 0; i < this.tokens.length; i++) out += this._preferred(i);
    return out;
  }

  /** 進捗率 0..1(トークン基準)。 */
  progress() {
    if (this.tokens.length === 0) return 1;
    return Math.min(1, this.tokenIndex / this.tokens.length);
  }
}

/* ---------- 補助関数(課題検証・文字数) ---------- */

/**
 * 読みが入力可能か(未対応文字を含まないか)を検証する。
 * @param {string} reading
 * @returns {boolean}
 */
export function isTypable(reading) {
  const src = toHiragana(String(reading == null ? "" : reading));
  const chars = Array.from(src);
  const tokens = tokenize(src);
  // tokenize で消費されなかった文字があるかをざっくり判定
  let consumed = 0;
  for (const t of tokens) consumed += Array.from(t.kana).length;
  return consumed === chars.length && tokens.length > 0;
}

/**
 * 与えた文字列(全文)を、最短の許容経路で打った場合のキー数を返す。
 * ダメージ・WPM計算用の「基準文字数」に使用する。
 */
export function recommendedLength(reading) {
  const m = new TypingMatcher(reading);
  return m.recommended().length;
}

/**
 * テスト用ヘルパー: 文字列をそのまま入力し、結果を返す。
 * @param {string} reading
 * @param {string} keys
 * @returns {{finished:boolean, misses:number, typed:string}}
 */
export function simulate(reading, keys) {
  const m = new TypingMatcher(reading);
  for (const ch of keys) m.input(ch);
  return { finished: m.finished, misses: m.missCount, typed: m.typed };
}