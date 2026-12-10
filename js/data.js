/* TYPE FIGHTER: KEYBOARD CLASH - data.js
 * ゲームデータとバランス値の一元管理。
 * ここを編集するだけで、タイトル・キャラ・敵・難易度・課題文・ランク条件を調整できる。
 */

export const GAME_CONFIG = {
  title: "TYPE FIGHTER: KEYBOARD CLASH",
  version: "1.0.0",
  storageKeys: {
    settings: "typefighter.settings.v1",
    ranking: "typefighter.ranking.v1"
  },
  rankingMax: 20
};

/* ---------- バランス値 ---------- */
export const BALANCE = {
  player: { maxHp: 100, maxSp: 100 },
  // ダメージ計算(game.js の calcDamage が参照)
  damage: {
    base: 6,                // 基礎ダメージ
    perChar: 0.55,          // 文字数(推奨表記キー数)あたり
    speedRef: 4.0,          // 基準速度 (キー/秒)。これを1.0倍とする
    speedMin: 0.7, speedMax: 1.6,
    accMin: 0.6, accMax: 1.25,
    comboStep: 0.06,        // コンボ1つあたりの倍率加算
    comboCap: 1.8,          // コンボ倍率の上限
    min: 3, max: 120        // 1撃のダメージ範囲
  },
  combo: {
    milestones: [5, 10, 20, 30, 50], // 演出が変わるコンボ数
    names: ["NICE", "GREAT", "EXCELLENT", "AMAZING", "LEGENDARY"]
  },
  special: {
    gainPerTask: 12,        // 通常課題完了での基礎ゲージ増加
    gainPerfectBonus: 6,    // ノーミス完了ボーナス
    gainComboBonusPer10: 3, // 10コンボごとの追加
    gainGuard: 10,          // 防御成功
    gainCounter: 18,        // カウンター成功
    hurtGain: 4,            // 被弾時
    damageMult: 3.2,        // 必殺技ダメージ = 基本ダメージ × これ
    successAcc: 0.85,       // 成功の正確性しきい値
    greatAcc: 0.95,         // 大成功のしきい値
    greatMult: 1.5,
    failMult: 0.35,
    timeLimitSec: 18
  },
  guard: {
    // 防御課題の猶予時間(秒) = 難易度ごとの guardTime
    counterRatio: 0.55,     // 猶予の何割以内で打ち切ればカウンター
    counterDamageMult: 1.6,
    failDamageMult: 1.0
  },
  miss: {
    comboBreak: true,       // ミス入力でコンボ途切れ
    spLoss: 3,              // ミス時のゲージ減少
    selfDamageBase: 0       // 難易度側で設定
  },
  time: {
    stageLimitSec: 120,     // 1ステージの制限時間(難易度で補正)
    lowWarnSec: 15
  },
  score: {
    perDamage: 10, perCombo: 5, perSpecial: 500, perGuard: 120, perCounter: 300,
    stageClearBonus: 1000, timeBonusPerSec: 8, hpBonusPerPoint: 6,
    accBonusMax: 2000
  }
};

/* ---------- 難易度 ---------- */
export const DIFFICULTIES = {
  easy: {
    id: "easy", label: "EASY", desc: "短い文・ゆるい猶予。初めての人向け。",
    taskLen: [1, 2],          // 課題文の難易度ランク(1..3)のプール
    enemyHp: 0.8, enemyAtk: 0.7, guardTime: 9.0, missPenalty: 0,
    scoreMult: 0.8, stageTime: 1.3, bossPhaseAggro: 0.85, attackInterval: 1.3
  },
  normal: {
    id: "normal", label: "NORMAL", desc: "標準的な難しさ。",
    taskLen: [1, 2, 3],
    enemyHp: 1.0, enemyAtk: 1.0, guardTime: 7.0, missPenalty: 1,
    scoreMult: 1.0, stageTime: 1.0, bossPhaseAggro: 1.0, attackInterval: 1.0
  },
  hard: {
    id: "hard", label: "HARD", desc: "長めの文・厳しい猶予。腕に自信のある人向け。",
    taskLen: [2, 3],
    enemyHp: 1.25, enemyAtk: 1.3, guardTime: 5.2, missPenalty: 2,
    scoreMult: 1.5, stageTime: 0.85, bossPhaseAggro: 1.2, attackInterval: 0.8
  }
};

/* ---------- ランク条件 ---------- */
// 評価は上から順に判定。score は 総合スコア(難易度補正後)ではなく「正確性・WPM・被ダメ」で判定。
export const RANK_RULES = [
  { rank: "S", minAcc: 97, minWpm: 60, maxDamageTaken: 40 },
  { rank: "A", minAcc: 94, minWpm: 45, maxDamageTaken: 80 },
  { rank: "B", minAcc: 88, minWpm: 30, maxDamageTaken: 160 },
  { rank: "C", minAcc: 80, minWpm: 18, maxDamageTaken: 300 },
  { rank: "D", minAcc: 0, minWpm: 0, maxDamageTaken: Infinity }
];

/* ---------- キャラクター ---------- */
export const CHARACTERS = [
  {
    id: "hayate", name: "疾風のハヤテ",
    colors: { c1: "#4de1ff", c2: "#1b5a8a", c3: "#ffd447" },
    mark: "⚡",
    normalAttack: "疾風連打",
    special: { name: "雷迅乱舞", text: "らいじんらんぶ", cutin: "雷迅乱舞!!" },
    passive: "コンボ倍率の上昇が早い(+30%)・コンボ上限も高い",
    pros: "コンボを維持できれば火力が伸びる",
    cons: "基礎ダメージがやや低い",
    mods: { comboStepMult: 1.3, comboCapAdd: 0.3, baseMult: 0.92, accDamageMult: 0, spGainMult: 1.0, longBonus: 0, maxHp: 100 }
  },
  {
    id: "sumire", name: "静寂のスミレ",
    colors: { c1: "#c58bff", c2: "#4a2a8a", c3: "#ffe3f0" },
    mark: "❖",
    normalAttack: "紫電一閃",
    special: { name: "月影断罪斬", text: "つきかげだんざいざん", cutin: "月影断罪斬!!" },
    passive: "正確性が高いほど攻撃力アップ(最大+25%)",
    pros: "ミスをしない人ほど強い",
    cons: "HPがやや低い",
    mods: { comboStepMult: 1.0, comboCapAdd: 0, baseMult: 1.0, accDamageMult: 0.25, spGainMult: 1.0, longBonus: 0, maxHp: 90 }
  },
  {
    id: "gantetsu", name: "鉄壁のガンテツ",
    colors: { c1: "#ffb347", c2: "#8a4a1a", c3: "#f2d0a0" },
    mark: "◆",
    normalAttack: "鉄拳制裁",
    special: { name: "大地砕き", text: "だいちくだき", cutin: "大地砕き!!" },
    passive: "長文を打つとゲージが増えやすい・HPが高い",
    pros: "HPが高く、長文でゲージが溜まる",
    cons: "コンボ倍率の伸びが遅い",
    mods: { comboStepMult: 0.75, comboCapAdd: -0.1, baseMult: 1.05, accDamageMult: 0, spGainMult: 1.0, longBonus: 0.5, maxHp: 125 }
  }
];

/* ---------- 敵 ---------- */
/*
 * ability の種類(game.js が解釈する):
 *  rush     : 一定時間入力が無いと攻撃を受ける(idleLimit 秒)
 *  vengeful : ミス時の被ダメージ増(missDamage)
 *  wobble   : 課題文が揺れる(表示のみ。読めなくはならない)
 *  armor    : コンボ n 未満だと被ダメージ半減(armorCombo)
 *  longbane : 長文(minLen 以上)で大ダメージ。短文は軽減
 *  hurry    : 一定間隔で制限時間が短縮(hurrySec)
 *  phases   : ボスのフェーズ変化(game.js の bossPhases を参照)
 */
export const ENEMIES = [
  {
    id: "kagari", name: "炎拳のカガリ", boss: false, theme: "dojo",
    colors: { c1: "#ff7a59", c2: "#8a2a1a", c3: "#ffd0a0" }, mark: "🔥",
    hp: 70, atk: 8, attackEvery: 12,
    taskBias: ["daily", "battle"],
    ability: { type: "rush", idleLimit: 9, label: "速攻:9秒入力が無いと攻撃される" },
    lines: { start: "いくぞ! 拳の速さを見せてみな!", defeat: "ぐっ…いい拳だ…!" }
  },
  {
    id: "mizuki", name: "水鏡のミズキ", boss: false, theme: "harbor",
    colors: { c1: "#5ad6c0", c2: "#1a5a6a", c3: "#d0f5ff" }, mark: "≈",
    hp: 85, atk: 9, attackEvery: 11,
    taskBias: ["proverb", "daily"],
    ability: { type: "wobble", label: "水面揺らぎ:課題文が揺れる(読めます)" },
    lines: { start: "水面は静か。でも心は波立つわ…", defeat: "波が…引いていく…" }
  },
  {
    id: "tsukuyo", name: "鋼脚のツクヨ", boss: false, theme: "neon",
    colors: { c1: "#ff6ad5", c2: "#6a1a6a", c3: "#ffe0f5" }, mark: "✦",
    hp: 100, atk: 10, attackEvery: 10,
    taskBias: ["battle", "proverb"],
    ability: { type: "armor", armorCombo: 4, label: "鉄壁:コンボ4未満だと被ダメ半減" },
    lines: { start: "私の守りを崩せるかしら?", defeat: "守りが…崩れた…!" }
  },
  {
    id: "ougi", name: "怪力のオウギ", boss: false, theme: "forest",
    colors: { c1: "#8fdc5a", c2: "#2a5a1a", c3: "#f5f0b0" }, mark: "◉",
    hp: 120, atk: 12, attackEvery: 10,
    taskBias: ["daily", "proverb"],
    ability: { type: "longbane", minLen: 14, label: "剛力:長文(14キー以上)で大ダメージ、短文は軽減" },
    lines: { start: "ふんぬっ! 力比べだ!", defeat: "ま、負けたぁ…!" }
  },
  {
    id: "kuroten", name: "覇王クロテン", boss: true, theme: "sky",
    colors: { c1: "#ff3a4a", c2: "#2a0a2a", c3: "#ffe0a0" }, mark: "♛",
    hp: 220, atk: 14, attackEvery: 9,
    taskBias: ["battle", "proverb", "daily"],
    ability: { type: "phases", label: "三段変化:HPに応じて戦い方が変わる" },
    bossPhases: [
      { hpBelow: 1.0, name: "第一形態", note: "通常攻撃", atkMult: 1.0, everyMult: 1.0, extra: null },
      { hpBelow: 0.66, name: "第二形態", note: "攻撃が速くなる・課題が揺れる", atkMult: 1.15, everyMult: 0.85, extra: "wobble" },
      { hpBelow: 0.33, name: "最終形態", note: "さらに加速・ミス被害増", atkMult: 1.3, everyMult: 0.7, extra: "vengeful" }
    ],
    missDamage: 3,
    lines: { start: "我が覇道、止められると思うな!", defeat: "我が…覇道が…見事…!" }
  }
];

/* ---------- 課題文 ---------- */
/*
 * 形式: { ja: 表示文, yomi: 読み(ひらがな等), level: 1..3, cat: "daily"|"battle"|"proverb" }
 * yomi は typing.js の tokenize が対応する文字のみで記述すること(英数・記号は半角で)。
 * 追加時は tests/typing.test.mjs の「課題文の検証」でチェックされる。
 */
export const TASKS = [
  // ---- level 1: 短文 ----
  { ja: "拳を握れ", yomi: "こぶしをにぎれ", level: 1, cat: "battle" },
  { ja: "気合を入れろ", yomi: "きあいをいれろ", level: 1, cat: "battle" },
  { ja: "一歩前へ", yomi: "いっぽまえへ", level: 1, cat: "battle" },
  { ja: "風を切る", yomi: "かぜをきる", level: 1, cat: "battle" },
  { ja: "反撃開始", yomi: "はんげきかいし", level: 1, cat: "battle" },
  { ja: "守りを固めろ", yomi: "まもりをかためろ", level: 1, cat: "battle" },
  { ja: "朝ごはんを食べる", yomi: "あさごはんをたべる", level: 1, cat: "daily" },
  { ja: "今日は晴れです", yomi: "きょうははれです", level: 1, cat: "daily" },
  { ja: "電車に乗る", yomi: "でんしゃにのる", level: 1, cat: "daily" },
  { ja: "お茶を飲もう", yomi: "おちゃをのもう", level: 1, cat: "daily" },
  { ja: "猫が眠る", yomi: "ねこがねむる", level: 1, cat: "daily" },
  { ja: "本を読む", yomi: "ほんをよむ", level: 1, cat: "daily" },
  { ja: "継続は力なり", yomi: "けいぞくはちからなり", level: 1, cat: "proverb" },
  { ja: "七転び八起き", yomi: "ななころびやおき", level: 1, cat: "proverb" },
  { ja: "急がば回れ", yomi: "いそがばまわれ", level: 1, cat: "proverb" },
  { ja: "笑う門には福来る", yomi: "わらうかどにはふくきたる", level: 1, cat: "proverb" },
  { ja: "百聞は一見に如かず", yomi: "ひゃくぶんはいっけんにしかず", level: 1, cat: "proverb" },
  { ja: "雨だれ石をうがつ", yomi: "あまだれいしをうがつ", level: 1, cat: "proverb" },

  // ---- level 2: 中文 ----
  { ja: "疾風のごとく駆け抜ける", yomi: "しっぷうのごとくかけぬける", level: 2, cat: "battle" },
  { ja: "全力で拳を振り抜け", yomi: "ぜんりょくでこぶしをふりぬけ", level: 2, cat: "battle" },
  { ja: "油断せずに間合いを詰める", yomi: "ゆだんせずにまあいをつめる", level: 2, cat: "battle" },
  { ja: "渾身の一撃を叩き込め", yomi: "こんしんのいちげきをたたきこめ", level: 2, cat: "battle" },
  { ja: "相手の動きをよく見極める", yomi: "あいてのうごきをよくみきわめる", level: 2, cat: "battle" },
  { ja: "連続攻撃で流れをつかめ", yomi: "れんぞくこうげきでながれをつかめ", level: 2, cat: "battle" },
  { ja: "最後まであきらめない心", yomi: "さいごまであきらめないこころ", level: 2, cat: "battle" },
  { ja: "拳に魂をこめて放つ", yomi: "こぶしにたましいをこめてはなつ", level: 2, cat: "battle" },
  { ja: "朝の散歩で気分転換する", yomi: "あさのさんぽできぶんてんかんする", level: 2, cat: "daily" },
  { ja: "友達と一緒に昼ごはんを食べる", yomi: "ともだちといっしょにひるごはんをたべる", level: 2, cat: "daily" },
  { ja: "図書館で静かに本を読む", yomi: "としょかんでしずかにほんをよむ", level: 2, cat: "daily" },
  { ja: "夕焼けの空がとても綺麗だ", yomi: "ゆうやけのそらがとてもきれいだ", level: 2, cat: "daily" },
  { ja: "週末は家族で買い物に行く", yomi: "しゅうまつはかぞくでかいものにいく", level: 2, cat: "daily" },
  { ja: "新しいキーボードを買った", yomi: "あたらしいきーぼーどをかった", level: 2, cat: "daily" },
  { ja: "毎日少しずつ練習を続ける", yomi: "まいにちすこしずつれんしゅうをつづける", level: 2, cat: "daily" },
  { ja: "千里の道も一歩から", yomi: "せんりのみちもいっぽから", level: 2, cat: "proverb" },
  { ja: "失敗は成功のもと", yomi: "しっぱいはせいこうのもと", level: 2, cat: "proverb" },
  { ja: "石の上にも三年", yomi: "いしのうえにもさんねん", level: 2, cat: "proverb" },
  { ja: "初心忘るべからず", yomi: "しょしんわするべからず", level: 2, cat: "proverb" },
  { ja: "好きこそ物の上手なれ", yomi: "すきこそもののじょうずなれ", level: 2, cat: "proverb" },
  { ja: "猿も木から落ちる", yomi: "さるもきからおちる", level: 2, cat: "proverb" },
  { ja: "転んでもただでは起きない", yomi: "ころんでもただではおきない", level: 2, cat: "proverb" },

  // ---- level 3: 長文 ----
  { ja: "どんなに苦しい時でも前を向いて進み続けよう", yomi: "どんなにくるしいときでもまえをむいてすすみつづけよう", level: 3, cat: "battle" },
  { ja: "一瞬の隙を見逃さずに必殺の一撃を放て", yomi: "いっしゅんのすきをみのがさずにひっさつのいちげきをはなて", level: 3, cat: "battle" },
  { ja: "鍛え抜いた技と心が今ここで試される", yomi: "きたえぬいたわざとこころがいまここでためされる", level: 3, cat: "battle" },
  { ja: "仲間との絆が最強の力になると信じている", yomi: "なかまとのきずながさいきょうのちからになるとしんじている", level: 3, cat: "battle" },
  { ja: "勝利への道は日々の努力の積み重ねである", yomi: "しょうりへのみちはひびのどりょくのつみかさねである", level: 3, cat: "battle" },
  { ja: "静かな湖面のように心を落ち着けて集中する", yomi: "しずかなこめんのようにこころをおちつけてしゅうちゅうする", level: 3, cat: "battle" },
  { ja: "休日の朝はゆっくり起きてコーヒーを淹れる", yomi: "きゅうじつのあさはゆっくりおきてこーひーをいれる", level: 3, cat: "daily" },
  { ja: "春になると公園の桜が満開になって賑やかだ", yomi: "はるになるとこうえんのさくらがまんかいになってにぎやかだ", level: 3, cat: "daily" },
  { ja: "夜遅くまで勉強したので今日は少し眠たい", yomi: "よるおそくまでべんきょうしたのできょうはすこしねむたい", level: 3, cat: "daily" },
  { ja: "新しい街を探検すると思わぬ発見がある", yomi: "あたらしいまちをたんけんするとおもわぬはっけんがある", level: 3, cat: "daily" },
  { ja: "旅行の計画を立てている時間も楽しい思い出だ", yomi: "りょこうのけいかくをたてているじかんもたのしいおもいでだ", level: 3, cat: "daily" },
  { ja: "雨が降った後の空には大きな虹がかかっていた", yomi: "あめがふったあとのそらにはおおきなにじがかかっていた", level: 3, cat: "daily" },
  { ja: "急がず焦らず一歩ずつ確実に前へ進んでいく", yomi: "いそがずあせらずいっぽずつかくじつにまえへすすんでいく", level: 3, cat: "proverb" },
  { ja: "継続は力なりという言葉を胸に毎日努力する", yomi: "けいぞくはちからなりということばをむねにまいにちどりょくする", level: 3, cat: "proverb" },
  { ja: "失敗を恐れずに挑戦する人だけが成長できる", yomi: "しっぱいをおそれずにちょうせんするひとだけがせいちょうできる", level: 3, cat: "proverb" },
  { ja: "小さな努力の積み重ねが大きな成果を生み出す", yomi: "ちいさなどりょくのつみかさねがおおきなせいかをうみだす", level: 3, cat: "proverb" },
  { ja: "笑顔は周りの人をも幸せにする不思議な力だ", yomi: "えがおはまわりのひとをもしあわせにするふしぎなちからだ", level: 3, cat: "proverb" },
  { ja: "Enterキーを押して技を決めろ", yomi: "enterきーをおしてわざをきめろ", level: 3, cat: "battle" },
  { ja: "コンボ数は100回を目指そう", yomi: "こんぼすうは100かいをめざそう", level: 3, cat: "battle" }
];

/* ---------- 防御課題(短いもの) ---------- */
export const GUARD_TASKS = [
  { ja: "ガード", yomi: "がーど", level: 1, cat: "guard" },
  { ja: "受け流せ", yomi: "うけながせ", level: 1, cat: "guard" },
  { ja: "見切った", yomi: "みきった", level: 1, cat: "guard" },
  { ja: "守り抜け", yomi: "まもりぬけ", level: 1, cat: "guard" },
  { ja: "腕で防ぐ", yomi: "うででふせぐ", level: 1, cat: "guard" },
  { ja: "身をかわせ", yomi: "みをかわせ", level: 1, cat: "guard" },
  { ja: "反撃の機会", yomi: "はんげきのきかい", level: 2, cat: "guard" },
  { ja: "冷静に受け止める", yomi: "れいせいにうけとめる", level: 2, cat: "guard" },
  { ja: "盾を構えて耐える", yomi: "たてをかまえてたえる", level: 2, cat: "guard" },
  { ja: "跳んで避けろ", yomi: "とんでさけろ", level: 2, cat: "guard" },
  { ja: "一撃を受け止めろ", yomi: "いちげきをうけとめろ", level: 2, cat: "guard" },
  { ja: "間一髪で回避する", yomi: "かんいっぱつでかいひする", level: 3, cat: "guard" },
  { ja: "守りを固めて好機を待つ", yomi: "まもりをかためてこうきをまつ", level: 3, cat: "guard" }
];

/* ---------- 必殺技専用課題(キャラごと+共通) ---------- */
export const SPECIAL_TASKS = {
  hayate: [
    { ja: "疾風迅雷、すべてを貫く雷の拳", yomi: "しっぷうじんらい、すべてをつらぬくかみなりのこぶし", level: 3, cat: "special" },
    { ja: "稲妻よ走れ、我が拳に宿れ", yomi: "いなずまよはしれ、わがこぶしにやどれ", level: 3, cat: "special" }
  ],
  sumire: [
    { ja: "月の光よ、迷いを断ち切れ", yomi: "つきのひかりよ、まよいをたちきれ", level: 3, cat: "special" },
    { ja: "静かなる刃が闇を切り裂く", yomi: "しずかなるやいばがやみをきりさく", level: 3, cat: "special" }
  ],
  gantetsu: [
    { ja: "大地よ揺れろ、鉄の拳が唸る", yomi: "だいちよゆれろ、てつのこぶしがうなる", level: 3, cat: "special" },
    { ja: "不動の山をも砕く渾身の一撃", yomi: "ふどうのやまをもくだくこんしんのいちげき", level: 3, cat: "special" }
  ]
};

/* ---------- 画面表示用ラベル ---------- */
export const STATE_LABELS = {
  idle: "待機",
  attack: "攻撃入力中",
  guard: "防御入力中",
  special: "必殺技入力中",
  hurt: "被弾",
  ko: "KO"
};

export const CATEGORY_LABELS = {
  daily: "日常文", battle: "戦闘文", proverb: "格言", guard: "防御", special: "必殺"
};