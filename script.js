/*
 * 学校宝探しサイト
 * ・謎解き4問（No.1は全3問のカタカナ選択式小問セット、No.2～4は答え入力）
 * ・ミニゲーム3問（石取りゲーム、ドミネアリング、未解明の盤面）
 * ・進捗は localStorage に保存（同じ端末・同じブラウザのみ）
 * 　　　　謎解き4の答えは183行目
 */

const STORAGE_KEY = "schoolTreasureProgress_v2";
const DOMINEERING_TASK_RESET_KEY = "schoolTreasureDomineeringTaskReset_v1";
const MYSTERY_6X6_RESET_KEY = "schoolTreasureMystery6x6Reset_v1";
const PUZZLE1_RESET_KEY = "schoolTreasurePuzzle1FiveQuestionsReset_v1";
const PUZZLE1_PROGRESS_KEY = "schoolTreasurePuzzle1Progress_v1";
const PUZZLE1_PENDING_CLEAR_KEY = "schoolTreasurePuzzle1PendingClear_v1";
const PUZZLE1_CONTENT_VERSION_KEY = "schoolTreasurePuzzle1ContentVersion";
const PUZZLE1_CONTENT_VERSION = "2026-12-22-v5"; // No.1の問題・ヒント・入力方法を変更したため更新。
const PUZZLE1_VISUAL_UPDATE_KEY = "schoolTreasurePuzzle1VisualQuestionUpdate_v1";
// 答え入力式の謎解き（No.2～4）。問題内容を変更したら、該当番号の値を v2, v3... と更新します。
const TEXT_PUZZLE_VERSIONS = {
  2: "2026-12-26-v5", // 謎解き2の出題順を3→1→2に変更したため、謎解き2だけ再挑戦にします。
  3: "2026-12-25-v2", // 謎解き3を画像問題2問＋ソーラーパネルの問題に変更。
  4: "2026-12-25-v2" // 謎解き4を1問の隠し問題に変更。
};
const TEXT_PUZZLE_IDS = Object.keys(TEXT_PUZZLE_VERSIONS).map(Number);
const HINT_RECORD_KEY = "schoolTreasureHintRecord_v1";
// 謎解き1～3の正解判定API。Cloudflare Workerを公開した後、発行されたURLに置き換えてください。
// 例：https://treasure-answer-checker.<your-subdomain>.workers.dev/check
const ANSWER_CHECK_API_URL = "https://treasure-answer-checker.yu912mo.workers.dev/check";
const app = document.getElementById("app");

// 初回アクセス時にだけ表示する「始める前の心構え」画面。
const START_GUIDANCE_KEY = "schoolTreasureStartGuidanceSeen_v1";
let startGuidanceAcceptedInMemory = false;

function hasSeenStartGuidance() {
  if (startGuidanceAcceptedInMemory) return true;
  try {
    return localStorage.getItem(START_GUIDANCE_KEY) === "done";
  } catch (error) {
    return false;
  }
}

function startTreasureHunt() {
  startGuidanceAcceptedInMemory = true;
  try {
    localStorage.setItem(START_GUIDANCE_KEY, "done");
  } catch (error) {
    console.warn("開始確認を保存できませんでした。このタブを開いている間は続行できます。", error);
  }

  currentTaskId = null;
  isClearPage = false;
  try {
    history.replaceState({ task: null }, "", location.pathname + location.search);
  } catch (error) {
    console.warn("開始時の画面履歴を設定できませんでした。", error);
  }

  window.scrollTo(0, 0);
  if (allTasksCleared()) {
    openClearPage();
  } else {
    render();
  }
}

// ===== 全データの初期化（この更新版を最初に開いたときだけ実行） =====
// 石取りゲーム・ドミネアリング・未解明の盤面・謎解きの進捗やヒント記録など、
// このサイトが保存する schoolTreasure で始まるデータを一度だけ削除します。
const FULL_INITIALIZATION_KEY = "schoolTreasureFullInitialization_20261225_v1";
function initializeTreasureDataOnce() {
  try {
    if (localStorage.getItem(FULL_INITIALIZATION_KEY) === "done") return;

    const keysToRemove = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key && key.startsWith("schoolTreasure")) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));

    // 初期化済みの印は最後に保存し、次回以降は通常どおり記録を使います。
    localStorage.setItem(FULL_INITIALIZATION_KEY, "done");

    // 以前の課題画面・クリア画面の履歴が残っていても、トップ画面から始めます。
    if (window.history && window.location) {
      window.history.replaceState(
        { task: null },
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }
  } catch (error) {
    console.warn("進捗データの初期化を完了できませんでした。", error);
  }
}
initializeTreasureDataOnce();

// ===== 謎解きの内容をここで編集します（No.1～3は現在3問ずつ） =====
const PUZZLES = [
  {
    id: 1,
    title: "謎解き 1",
    subQuestions: [
      {
        question: "",
        answerLength: 4,
        image: "images/puzzle1-question1.webp",
        hints: ["スマホの画面", "2文字使ってある文字をもう一度作ろう"]
      },
      {
        question: "",
        answerLength: 4,
        image: "images/puzzle1-question2.webp",
        counterKana: "ク",
        hint: "画面を隅々まで見よう"
      },
      {
        question: "",
        // 正しい配置はWorker側で判定し、ここには枠の配置情報だけを残します。
        answerLayout: true,
        image: "images/puzzle1-question3.webp",
        hint: "二文字を使って漢字を作ろう"
      }
    ]
  },
  {
    id: 2,
    title: "謎解き 2",
    subQuestions: [
      {
        // 表示順は旧第3問。Worker側では従来どおり questionNumber: 3 として判定します。
        serverQuestionNumber: 3,
        question: "答えを入力せよ",
        hint: "なにも隠れてない"
      },
      {
        // 表示順は旧第1問。Worker側では従来どおり questionNumber: 1 として判定します。
        serverQuestionNumber: 1,
        question: "このページのどこかに答えが隠れています。",
        hiddenCenterText: "たから", // 白文字でページの真ん中に表示されます。
        hint: "今も堂々と表示されているのにあなたが気づけていないだけです"
      },
      {
        // 表示順は旧第2問。Worker側では従来どおり questionNumber: 2 として判定します。
        serverQuestionNumber: 2,
        question: "このページのどこかに答えが隠れています。",
        hint: "ハイフンで区切られた部分の最後に注目してみよう スマホでやってる方へ　おそらくあるものが省略されてみえなくなってます"
      }
    ]
  },
  {
    id: 3,
    title: "謎解き 3",
    subQuestions: [
      {
        question: "",
        image: "images/puzzle3-question1.webp",
        imageAlt: "謎解き3 第1問の問題画像",
        hint: "64分の1に分ける"
      },
      {
        question: "",
        image: "images/puzzle3-question2.webp",
        imageAlt: "謎解き3 第2問の問題画像",
        hint: "1つめの数字は棟を示している"
      },
      {
        question: "中学棟の上にあるソーラーパネルのマス目はいくつか",
        hint: "文明の利器を頼ろう"
      }
    ]
  },
  {
    id: 4,
    title: "謎解き 4",
    subQuestions: [
      {
        question: "正しい答えを入力せよ",
        answers: ["meidaifu"],
        hint: "ズルをしよう　Javascript  script.js."
      }
    ]
  }
];

// カタカナ五十音、長音記号、小さい「ッ」（濁音・半濁音は含みません）
const KATAKANA = [
  "ア", "イ", "ウ", "エ", "オ",
  "カ", "キ", "ク", "ケ", "コ",
  "サ", "シ", "ス", "セ", "ソ",
  "タ", "チ", "ツ", "テ", "ト",
  "ナ", "ニ", "ヌ", "ネ", "ノ",
  "ハ", "ヒ", "フ", "ヘ", "ホ",
  "マ", "ミ", "ム", "メ", "モ",
  "ヤ", "ユ", "ヨ",
  "ラ", "リ", "ル", "レ", "ロ",
  "ワ", "ヲ", "ン", "ー", "ッ"
];

// ===== 7つの課題一覧 =====
// 内部IDは以前の進捗記録との互換性のため維持し、displayNoで画面上の番号を1～7にそろえます。
const TASKS = [
  ...PUZZLES.map(puzzle => ({
    id: puzzle.id,
    displayNo: puzzle.id,
    title: puzzle.title,
    kind: "puzzle"
  })),
  { id: 6, displayNo: 5, title: "石取りゲーム", kind: "game", gameKey: "game6" },
  { id: 7, displayNo: 6, title: "ドミネアリング", kind: "game", gameKey: "game7" },
  { id: 8, displayNo: 7, title: "未解明の盤面", kind: "game", gameKey: "game8" }
];

// 画面遷移はブラウザの履歴（history）と連動させ、スマホの戻る操作で課題一覧に戻れるようにします。
let currentTaskId = getInitialTaskId();
let progress = loadProgress();
let isClearPage = Boolean(
  (history.state && history.state.clear) || location.hash === "#clear"
) && TASKS.every(task => progress.cleared.includes(task.id));

// ===== ヒントを見た記録（問題ごとに1回だけ数えます） =====
function loadHintRecord() {
  try {
    const value = JSON.parse(localStorage.getItem(HINT_RECORD_KEY) || "[]");
    return Array.isArray(value) ? value.filter(item => typeof item === "string") : [];
  } catch (error) {
    return [];
  }
}

function saveHintRecord(record) {
  try {
    localStorage.setItem(HINT_RECORD_KEY, JSON.stringify(record));
  } catch (error) {
    console.warn("ヒントの記録を保存できませんでした。", error);
  }
}

function recordHintView(key) {
  const record = loadHintRecord();
  if (!record.includes(key)) {
    record.push(key);
    saveHintRecord(record);
  }
}

function clearHintRecords(id) {
  const prefix = `${id}-`;
  saveHintRecord(loadHintRecord().filter(key => !key.startsWith(prefix)));
}

function hintViewCount() {
  return loadHintRecord().length;
}

// ヒントの表示切り替え。初めて開いたときだけ recordKey を記録します。
function setupHintToggle(toggle, hint, recordKey) {
  toggle.addEventListener("click", () => {
    const isOpening = hint.hidden;
    hint.hidden = !isOpening;
    toggle.setAttribute("aria-expanded", String(isOpening));
    toggle.textContent = isOpening ? "ヒントを隠す" : "ヒントを見る";
    if (isOpening) recordHintView(recordKey);
  });
}

// 1問に複数のヒントがある場合。どちらを開いてもヒント使用回数はその問題で1回だけです。
function setupHintListToggles(recordKey) {
  document.querySelectorAll("[data-hint-toggle]").forEach(toggle => {
    const index = toggle.dataset.hintToggle;
    const hint = document.getElementById(`puzzle-hint-${index}`);
    if (!hint) return;
    toggle.addEventListener("click", () => {
      const isOpening = hint.hidden;
      hint.hidden = !isOpening;
      toggle.setAttribute("aria-expanded", String(isOpening));
      toggle.textContent = isOpening ? `ヒント${Number(index) + 1}を隠す` : `ヒント${Number(index) + 1}を見る`;
      if (isOpening) recordHintView(recordKey);
    });
  });
}

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    let cleared = Array.isArray(saved.cleared) ? saved.cleared : [];

    // No.1の旧形式のクリア記録だけを一度リセットします。
    if (localStorage.getItem(PUZZLE1_RESET_KEY) !== "done") {
      cleared = cleared.filter(id => id !== 1);
      localStorage.setItem(PUZZLE1_RESET_KEY, "done");
    }

    // No.1の第1問を図形・矢印の新しい問題に変更したため、No.1の記録と途中位置だけを一度リセットします。
    if (localStorage.getItem(PUZZLE1_VISUAL_UPDATE_KEY) !== "done") {
      cleared = cleared.filter(id => id !== 1);
      localStorage.removeItem(PUZZLE1_PROGRESS_KEY);
      localStorage.setItem(PUZZLE1_VISUAL_UPDATE_KEY, "done");
    }

    // No.1の問題内容・構成が変わったときは、バージョン差分でNo.1だけを再挑戦にします。
    if (localStorage.getItem(PUZZLE1_CONTENT_VERSION_KEY) !== PUZZLE1_CONTENT_VERSION) {
      cleared = cleared.filter(id => id !== 1);
      localStorage.removeItem(PUZZLE1_PROGRESS_KEY);
      localStorage.removeItem(PUZZLE1_PENDING_CLEAR_KEY);
      clearHintRecords(1);
      localStorage.setItem(PUZZLE1_CONTENT_VERSION_KEY, PUZZLE1_CONTENT_VERSION);
    }

    // No.2～4の問題内容・構成が変わったときは、バージョン差分でその課題だけを再挑戦にします。
    // No.3は新しい3問構成への変更を確実に反映するため、旧形式・未保存の場合も一度だけ記録をリセットします。No.4は旧形式の記録を維持します。
    for (const id of TEXT_PUZZLE_IDS) {
      const versionKey = `schoolTreasurePuzzle${id}ContentVersion`;
      const storedVersion = localStorage.getItem(versionKey);
      if (storedVersion !== TEXT_PUZZLE_VERSIONS[id]) {
        if (storedVersion !== null || id === 2 || id === 3) {
          cleared = cleared.filter(clearedId => clearedId !== id);
          localStorage.removeItem(`schoolTreasurePuzzle${id}Progress_v1`);
          localStorage.removeItem(`schoolTreasurePuzzle${id}PendingClear_v1`);
          clearHintRecords(id);
        }
        localStorage.setItem(versionKey, TEXT_PUZZLE_VERSIONS[id]);
      }
    }

    // 内部ID 7（画面表示No.6）はドミネアリングに変更したため、旧ゲームのクリア記録だけを一度リセットします。
    if (localStorage.getItem(DOMINEERING_TASK_RESET_KEY) !== "done") {
      cleared = cleared.filter(id => id !== 7);
      localStorage.setItem(DOMINEERING_TASK_RESET_KEY, "done");
    }

    // 内部ID 8（画面表示No.7）を4×4から6×6に拡大した際の旧盤面記録だけを一度リセットします。
    if (localStorage.getItem(MYSTERY_6X6_RESET_KEY) !== "done") {
      cleared = cleared.filter(id => id !== 8);
      localStorage.setItem(MYSTERY_6X6_RESET_KEY, "done");
    }

    // 削除した四目並べ（内部ID 9）の記録は除き、現在の7課題だけを残します。
    // 四目並べの連勝記録も不要になるため削除します。
    localStorage.removeItem("schoolTreasureConnectFourChallengeStreak_v1");
    const validTaskIds = new Set(TASKS.map(task => task.id));
    const safeCleared = [...new Set(cleared)].filter(id => Number.isInteger(id) && validTaskIds.has(id));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ cleared: safeCleared }));
    return { cleared: safeCleared };
  } catch (error) {
    console.warn("進捗を読み込めませんでした。", error);
    return { cleared: [] };
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ cleared: progress.cleared }));
  } catch (error) {
    console.error("進捗を保存できませんでした。", error);
    alert("このブラウザでは進捗を保存できませんでした。通常のブラウザ画面で開いているか確認してください。");
  }
}

function isCleared(id) {
  return progress.cleared.includes(id);
}

function allTasksCleared() {
  return TASKS.every(task => isCleared(task.id));
}

function openClearPage() {
  if (!allTasksCleared()) return;
  currentTaskId = null;
  setPuzzle2ClueUrl();
  isClearPage = true;
  try {
    history.pushState({ clear: true }, "", `${location.pathname}${location.search}#clear`);
  } catch (error) {
    console.warn("クリアページの履歴を追加できませんでした。", error);
  }
  window.scrollTo(0, 0);
  render();
}

function clearTask(id) {
  if (!isCleared(id)) {
    progress.cleared.push(id);
    progress.cleared.sort((a, b) => a - b);
    saveProgress();
  }
  if (allTasksCleared()) {
    openClearPage();
    return;
  }
  render();
}

function normalizeAnswer(value) {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s　。、・,.]/g, "");
}

// 謎解き1～3の正解判定をCloudflare Workersに依頼します。
// API URLが未設定の場合は、端末内の答えで代用せず、設定不足として扱います。
async function checkServerAnswer(puzzleId, questionNumber, answer) {
  if (!ANSWER_CHECK_API_URL || !/^https:\/\//i.test(ANSWER_CHECK_API_URL)) {
    throw new Error("ANSWER_CHECK_API_URLが設定されていません。");
  }

  const response = await fetch(ANSWER_CHECK_API_URL, {
    method: "POST",
    mode: "cors",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ puzzleId, questionNumber, answer })
  });

  if (!response.ok) {
    throw new Error(`正解判定サーバーからHTTP ${response.status}が返されました。`);
  }

  const result = await response.json();
  if (!result || typeof result.correct !== "boolean") {
    throw new Error("正解判定サーバーの応答形式が正しくありません。");
  }
  return result.correct;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function getTask(id) {
  return TASKS.find(task => task.id === id);
}

function render() {
  if (!hasSeenStartGuidance()) {
    renderStartGuidance();
  } else if (isClearPage && allTasksCleared()) {
    renderClearPage();
  } else if (currentTaskId === null) {
    renderHome();
  } else {
    renderTask(currentTaskId);
  }
}

function renderStartGuidance() {
  app.innerHTML = `
    ${renderTopbar()}
    <section class="welcome-page" aria-labelledby="welcome-title">
      <p class="welcome-eyebrow">BEFORE YOU START</p>
    
      
     

      <h2>参加するうえでの心構え</h2>
      <ol class="welcome-rules">
       
        <li>
          <strong>難易度について</strong>
          <p>かなり難易度を高めにしています。友達と協力して挑む、検索を使用するなどを推奨します</p>
        </li>
        <li>
          <strong>常識を持って</strong>
          <p>非常識な場所に宝は隠していないので常識的な探索をしよう</p>
        </li>
       
      </ol>

      <div class="welcome-footer">
        <p>準備はできましたか？</p>
        <button class="primary-button full-button" id="start-treasure-hunt" type="button">宝探しを始める</button>
      </div>
    </section>`;

  document.getElementById("start-treasure-hunt").addEventListener("click", startTreasureHunt);
}

function renderTopbar() {
  return `
    <header class="topbar">
      <div class="brand"><span>学校宝探し</span></div>
    </header>`;
}

function renderHome() {
  const count = TASKS.filter(task => isCleared(task.id)).length;
  const percent = Math.round((count / TASKS.length) * 100);
  // 謎解き4は一覧にカードを出さず、見出し「7つ目の難題」から開く隠し課題です。
  const puzzleCards = TASKS.filter(task => task.kind === "puzzle" && task.id !== 4).map(renderTaskCard).join("");
  const gameCards = TASKS.filter(task => task.kind === "game").map(renderTaskCard).join("");
  const puzzleCleared = TASKS.filter(task => task.kind === "puzzle" && isCleared(task.id)).length;
  const gameCleared = TASKS.filter(task => task.kind === "game" && isCleared(task.id)).length;

  app.innerHTML = `
    ${renderTopbar()}
    <section class="hero">
      <h1><button class="hero-title-trigger" id="open-secret-puzzle" type="button">7つ目の難題</button></h1>
      <div class="progress-wrap">
        <div class="progress-line"><span>進捗</span><span class="progress-number">${count} / ${TASKS.length}</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div>
        <p class="hint-usage">ヒント使用：${hintViewCount()}回</p>
      </div>
    </section>

    ${count === TASKS.length ? `
      <section class="all-done">
        <h2>全ミッションクリア</h2>
        <button class="primary-button full-button" id="open-clear-page" type="button">クリアページを見る</button>
      </section>
    ` : ""}

    <div class="section-head">
      <div><h2>謎解き（全4問）</h2></div>
      <p>${puzzleCleared} / 4 CLEAR</p>
    </div>
    <section class="task-grid">${puzzleCards}</section>

    <div class="section-head">
      <div><h2>ミニゲーム（全3問）</h2></div>
      <p>${gameCleared} / 3 CLEAR</p>
    </div>
    <section class="task-grid">${gameCards}</section>

    <div class="notice">
      クリア状況は、この端末のブラウザに保存されます。別の端末には引き継がれません。
    </div>
    <div class="footer-actions"><button class="text-button" id="reset-progress" type="button">進捗をリセット（テスト用）</button></div>
    <p class="home-secret-hint">ヒント：いつも目にしている言葉にも、別の役目が隠れているかもしれない。</p>
  `;

  app.querySelectorAll("[data-open]").forEach(button => {
    button.addEventListener("click", () => openTask(Number(button.dataset.open)));
  });
  document.getElementById("open-secret-puzzle").addEventListener("click", () => openTask(4));
  const openClearButton = document.getElementById("open-clear-page");
  if (openClearButton) openClearButton.addEventListener("click", openClearPage);
  document.getElementById("reset-progress").addEventListener("click", resetProgress);
}

function renderClearPage() {
  // クリア画面を初めて表示したときだけ、匿名の完了イベントを送信します。
  if (window.schoolTreasureAnalytics && typeof window.schoolTreasureAnalytics.recordAllClear === "function") {
    window.schoolTreasureAnalytics.recordAllClear();
  }

  app.innerHTML = `
    ${renderTopbar()}
    <section class="clear-page" aria-labelledby="clear-page-title">
      <p class="clear-page-eyebrow">ALL CLEAR</p>
      <h1 id="clear-page-title">すべての難題をクリアしました</h1>
      <p class="clear-page-message">謎解き4問とミニゲーム3問、全7課題を達成しました。</p>
      <div class="clear-page-count">7 / 7 CLEAR</div>
      <button class="primary-button full-button" id="clear-page-home" type="button">課題一覧に戻る</button>
    </section>`;
    document.getElementById("clear-page-home").addEventListener("click", goHome);
}

function renderTaskCard(task) {
  const done = isCleared(task.id);
  return `
    <button class="task-card" type="button" data-open="${task.id}">
      <span class="task-main"><span class="task-title">${escapeHTML(task.title)}</span></span>
      <span class="task-status ${done ? "done" : ""}">${done ? "CLEAR" : "挑戦する"}</span>
    </button>`;
}

function getTaskIdFromUrl() {
  const match = location.hash.match(/^#task-([0-9]+)$/);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isInteger(id) && TASKS.some(task => task.id === id) ? id : null;
}

function getInitialTaskId() {
  const saved = history.state && history.state.task;
  if (Number.isInteger(saved) && TASKS.some(task => task.id === saved)) return saved;
  // スマートフォンで再読み込みされた場合など、履歴stateがないときはURLのhashから復元します。
  return getTaskIdFromUrl();
}

function openTask(id) {
  isClearPage = false;
  currentTaskId = id;
  try {
    // 課題を切り替えるときは古い検索文字列を引き継がず、謎解き2の第2問だけに付けます。
    const showClue = id === 2
      && loadTextPuzzleNumber(2, "Progress") === 2
      && loadTextPuzzleNumber(2, "PendingClear") === 0;
    const query = showClue ? "?2kome-kotae-sekai" : "";
    history.pushState({ task: id }, "", location.pathname + query + "#task-" + id);
  } catch (error) {
    console.warn("履歴を追加できませんでした。", error);
  }
  window.scrollTo(0, 0);
  render();
}

// 謎解き2の第3問（旧第2問）を表示している間だけ、URLに答えの手掛かりを含めます。
// 履歴stateの有無ではなく、保存された小問の進行状況から表示状態を判断します。
function setPuzzle2ClueUrl() {
  const clue = "?2kome-kotae-sekai";
  try {
    if (currentTaskId === 2) {
      const showClue = loadTextPuzzleNumber(2, "Progress") === 2
        && loadTextPuzzleNumber(2, "PendingClear") === 0;
      const query = showClue ? clue : "";
      const nextState = history.state && typeof history.state === "object"
        ? { ...history.state, task: 2 }
        : { task: 2 };
      history.replaceState(nextState, "", location.pathname + query + "#task-2");
      return;
    }

    // 別の課題・一覧・クリア画面では謎解き2専用の検索文字列を残しません。
    if (location.search === clue) {
      history.replaceState(history.state, "", location.pathname + location.hash);
    }
  } catch (error) {
    console.warn("URLを更新できませんでした。", error);
  }
}

function goHome() {
  if (isClearPage) {
    isClearPage = false;
    currentTaskId = null;
    try {
      history.pushState({ task: null }, "", location.pathname + location.search);
    } catch (error) {
      console.warn("課題一覧へ戻る履歴を追加できませんでした。", error);
    }
    render();
    return;
  }
  // 課題画面なら履歴を1つ戻します。履歴stateがない直リンクの場合はURLを一覧用に整えます。
  if (history.state && history.state.task != null) {
    history.back();
    return;
  }
  currentTaskId = null;
  try {
    const query = location.search === "?2kome-kotae-sekai" ? "" : location.search;
    history.replaceState({ task: null }, "", location.pathname + query);
  } catch (error) {
    console.warn("課題一覧のURLを更新できませんでした。", error);
  }
  render();
}

window.addEventListener("popstate", event => {
  isClearPage = Boolean((event.state && event.state.clear) || location.hash === "#clear") && allTasksCleared();
  const saved = event.state && event.state.task;
  const fromUrl = getTaskIdFromUrl();
  currentTaskId = isClearPage
    ? null
    : (Number.isInteger(saved) && getTask(saved) ? saved : fromUrl);
  window.scrollTo(0, 0);
  render();
});

function renderTask(id) {
  const task = getTask(id);
  if (!task) {
    currentTaskId = null;
    renderHome();
    return;
  }

  setPuzzle2ClueUrl();
  const done = isCleared(id);
  const isPuzzle = task.kind === "puzzle";
  const badge = isPuzzle ? "謎解き" : "ミニゲーム";
  let body = isPuzzle ? renderPuzzle(task, done) : renderGame(task, done);

  app.innerHTML = `
    ${renderTopbar()}
    <button class="back-button" id="back-home" type="button">課題一覧に戻る</button>
    <section class="panel">
      <span class="pill ${isPuzzle ? "" : "game"}">${badge}　No.${task.displayNo ?? id}</span>
      <h2>${escapeHTML(task.title)}</h2>
      ${body}
      ${done ? `<div class="complete-box"><h3>クリア</h3></div>` : ""}
    </section>`;

  document.getElementById("back-home").addEventListener("click", goHome);

  if (isPuzzle && !done) attachPuzzleEvents(task);
  if (!isPuzzle && !done) attachGameModule(task);
}

// ===== No.2～4：小問を順番に解く答え入力式 =====
function textPuzzleKey(id, kind) {
  return `schoolTreasurePuzzle${id}${kind}_v1`;
}

function textPuzzleCount(id) {
  const puzzle = PUZZLES.find(item => item.id === id);
  return puzzle && Array.isArray(puzzle.subQuestions) ? puzzle.subQuestions.length : 0;
}

function loadTextPuzzleNumber(id, kind) {
  try {
    const value = Number(localStorage.getItem(textPuzzleKey(id, kind)) || 0);
    return Number.isInteger(value) ? Math.min(textPuzzleCount(id), Math.max(0, value)) : 0;
  } catch (error) {
    return 0;
  }
}

function saveTextPuzzleNumber(id, kind, value) {
  try {
    localStorage.setItem(textPuzzleKey(id, kind), String(value));
  } catch (error) {
    console.warn(`謎解き${id}の途中経過を保存できませんでした。`, error);
  }
}

function removeTextPuzzleNumber(id, kind) {
  try {
    localStorage.removeItem(textPuzzleKey(id, kind));
  } catch (error) {
    console.warn(`謎解き${id}の途中状態を更新できませんでした。`, error);
  }
}

function renderTextPuzzleStepClear(id, step, total) {
  const isLast = step >= total;
  const percent = Math.round((step / total) * 100);
  return `
    <section class="kana-step-clear" aria-live="polite">
      <div class="kana-progress-line">
        <span>第 ${step} 問 / 全${total}問</span>
        <span>${step} / ${total} 問クリア</span>
      </div>
      <div class="kana-progress-track" aria-hidden="true">
        <span style="width:${percent}%"></span>
      </div>
      <div class="kana-step-clear-panel">
        <p class="kana-step-clear-title">クリア</p>
        <h3>第${step}問をクリアしました</h3>
        <p>${isLast ? `${total}問すべて正解しました。` : "次の問題に進みましょう。"}</p>
        <button class="primary-button" id="text-puzzle-next-step" type="button">
          ${isLast ? `謎解き${id}をクリア` : "次の問題へ"}
        </button>
      </div>
    </section>`;
}

function renderTextPuzzle(puzzle) {
  const id = puzzle.id;
  const total = puzzle.subQuestions.length;
  const pending = loadTextPuzzleNumber(id, "PendingClear");
  if (pending > 0) return renderTextPuzzleStepClear(id, pending, total);

  const step = loadTextPuzzleNumber(id, "Progress");
  const current = puzzle.subQuestions[step];
  if (!current) return `<p class="question">${total}問すべて正解しました。</p>`;

  // 小問が1つだけの課題は、進捗表示を出しません。
  const progressMarkup = total > 1 ? `
      <div class="kana-progress-line">
        <span>第 ${step + 1} 問 / 全${total}問</span>
        <span>${step} / ${total} 問クリア</span>
      </div>
      <div class="kana-progress-track" aria-hidden="true">
        <span style="width:${Math.round((step / total) * 100)}%"></span>
      </div>` : "";

  const hiddenText = current.hiddenCenterText
    ? `<div class="hidden-center-text"><span>${escapeHTML(current.hiddenCenterText)}</span></div>`
    : "";
  const imageMarkup = current.image
    ? `<div class="puzzle-image-frame text-puzzle-image-frame"><img class="puzzle-question-image" src="${escapeHTML(current.image)}" alt="${escapeHTML(current.imageAlt || `謎解き${id} 第${step + 1}問の問題画像`)}"></div>`
    : "";

  const hintRecommendation = id === 4
    ? `<p class="hint-recommendation"><strong>ヒントを見ることを強く推奨します</strong></p>`
    : "";

  return `
    <section class="puzzle2-step">
      ${hintRecommendation}
      ${progressMarkup}
      <p class="question">${escapeHTML(current.question || "")}</p>
      ${imageMarkup}
      ${hiddenText}
      <button class="secondary-button hint-toggle" id="hint-toggle" type="button" aria-expanded="false" aria-controls="puzzle-hint">ヒントを見る</button>
      <div class="hint" id="puzzle-hint" hidden>ヒント：${escapeHTML(current.hint || "")}</div>
      <form class="answer-form" id="answer-form">
        <label for="answer-input">答えを入力してください</label>
        <div class="answer-row">
          <input class="answer-input" id="answer-input" name="answer" type="text" autocomplete="off" placeholder="答えを入力" required>
          <button class="primary-button" type="submit">回答する</button>
        </div>
        <p class="feedback" id="answer-feedback" role="status"></p>
      </form>
    </section>`;
}

function attachTextPuzzleEvents(puzzle) {
  const id = puzzle.id;
  const total = puzzle.subQuestions.length;
  const nextButton = document.getElementById("text-puzzle-next-step");

  if (nextButton) {
    nextButton.addEventListener("click", () => {
      const pending = loadTextPuzzleNumber(id, "PendingClear");
      removeTextPuzzleNumber(id, "PendingClear");
      if (pending >= total) {
        if (id === 2) setPuzzle2ClueUrl();
        removeTextPuzzleNumber(id, "Progress");
        clearTask(id);
      } else {
        if (id === 2) setPuzzle2ClueUrl();
        renderTask(id);
      }
    });
    return;
  }

  const step = loadTextPuzzleNumber(id, "Progress");
  const current = puzzle.subQuestions[step];
  if (!current) return;

  const form = document.getElementById("answer-form");
  const input = document.getElementById("answer-input");
  const feedback = document.getElementById("answer-feedback");
  const submitButton = form.querySelector('button[type="submit"]');
  setupHintToggle(document.getElementById("hint-toggle"), document.getElementById("puzzle-hint"), `${id}-${step}`);

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submitButton.disabled) return;

    const answer = normalizeAnswer(input.value);
    submitButton.disabled = true;
    feedback.textContent = "答えを確認しています。";
    feedback.className = "feedback";

    try {
      // 謎解き4だけは従来どおりブラウザ内で判定します。
      // 謎解き2・3は正解をJavaScriptに置かず、Worker側で判定します。
      const accepted = id === 4
        ? current.answers.some(correct => normalizeAnswer(correct) === answer)
        : await checkServerAnswer(id, current.serverQuestionNumber || step + 1, answer);

      if (!accepted) {
        feedback.textContent = "もう一度考えてみよう";
        feedback.className = "feedback bad";
        input.focus();
        submitButton.disabled = false;
        return;
      }

      if (total === 1) {
        // 小問が1つだけなら、クリア画面を挟まずに課題をクリアします。
        removeTextPuzzleNumber(id, "Progress");
        clearTask(id);
        return;
      }

      saveTextPuzzleNumber(id, "Progress", step + 1);
      saveTextPuzzleNumber(id, "PendingClear", step + 1);
      renderTask(id);
    } catch (error) {
      console.error("正解判定に失敗しました。", error);
      feedback.textContent = "正解を確認できませんでした。通信状態を確認して、もう一度試してください。";
      feedback.className = "feedback bad";
      submitButton.disabled = false;
    }
  });
}

function renderPuzzle(task, done) {
  if (done) return "";
  const puzzle = PUZZLES.find(item => item.id === task.id);

  if (task.id === 1) {
    return renderKanaPuzzle1(puzzle);
  }

  return renderTextPuzzle(puzzle);
}

function puzzle1QuestionCount() {
  const puzzle = PUZZLES.find(item => item.id === 1);
  return puzzle && Array.isArray(puzzle.subQuestions) ? puzzle.subQuestions.length : 0;
}

function loadPuzzle1Step() {
  try {
    const value = Number(localStorage.getItem(PUZZLE1_PROGRESS_KEY) || 0);
    return Number.isInteger(value) ? Math.min(puzzle1QuestionCount(), Math.max(0, value)) : 0;
  } catch (error) {
    return 0;
  }
}

function savePuzzle1Step(step) {
  try {
    localStorage.setItem(PUZZLE1_PROGRESS_KEY, String(step));
  } catch (error) {
    console.warn("謎解き1の途中経過を保存できませんでした。", error);
  }
}

function renderSubQuestionImage(imagePath, questionNumber) {
  const altText = `謎解き1・第${questionNumber}問の問題画像`;
  return `
    <section class="rail-riddle" aria-label="${altText}">
      <div class="puzzle-image-frame">
        <img
          id="puzzle1-question-image"
          class="puzzle-question-image"
          src="${escapeHTML(imagePath)}"
          alt="${altText}"
          hidden
        >
        <div id="puzzle1-image-placeholder" class="puzzle-image-placeholder">
          <strong>問題画像は準備中です</strong>
          <span>自作した画像を指定の場所に追加すると、ここに表示されます。</span>
          <code>${escapeHTML(imagePath)}</code>
        </div>
      </div>
    </section>`;
}

function loadPuzzle1PendingStep() {
  try {
    const value = Number(localStorage.getItem(PUZZLE1_PENDING_CLEAR_KEY) || 0);
    return Number.isInteger(value) ? Math.min(puzzle1QuestionCount(), Math.max(0, value)) : 0;
  } catch (error) {
    return 0;
  }
}

function savePuzzle1PendingStep(step) {
  try {
    localStorage.setItem(PUZZLE1_PENDING_CLEAR_KEY, String(step));
  } catch (error) {
    console.warn("謎解き1のクリア表示を保存できませんでした。", error);
  }
}

function clearPuzzle1PendingStep() {
  try {
    localStorage.removeItem(PUZZLE1_PENDING_CLEAR_KEY);
  } catch (error) {
    console.warn("謎解き1の途中状態を更新できませんでした。", error);
  }
}

function renderKanaStepClear(step, total) {
  const isLast = step >= total;
  const percent = Math.round((step / total) * 100);
  return `
    <section class="kana-step-clear" aria-live="polite">
      <div class="kana-progress-line">
        <span>第 ${step} 問 / 全${total}問</span>
        <span>${step} / ${total} 問クリア</span>
      </div>
      <div class="kana-progress-track" aria-hidden="true">
        <span style="width:${percent}%"></span>
      </div>
      <div class="kana-step-clear-panel">
        <p class="kana-step-clear-title">クリア</p>
        <h3>第${step}問をクリアしました</h3>
        <p>${isLast ? `${total}問すべて正解しました。` : "次の問題に進みましょう。"}</p>
        <button class="primary-button" id="puzzle1-next-step" type="button">
          ${isLast ? "謎解き1をクリア" : "次の問題へ"}
        </button>
      </div>
    </section>`;
}

function renderKanaPuzzle1(puzzle) {
  const step = loadPuzzle1Step();
  const pendingStep = loadPuzzle1PendingStep();
  if (pendingStep > step) {
    return renderKanaStepClear(pendingStep, puzzle.subQuestions.length);
  }
  const current = puzzle.subQuestions[step];
  if (!current) return `<p class="question">${puzzle.subQuestions.length}問すべて正解しました。</p>`;

  const spatialPositions = ["leftTop", "leftBottom", "middle", "right"];
  const positionLabels = { leftTop: "左上", leftBottom: "左下", middle: "中央", right: "右" };
  const answerSlots = current.answerLayout
    ? `<div class="kana-answer-slots is-spatial" id="kana-answer-slots" aria-label="左上、左下、中央、右の順に入力される回答欄">
        ${spatialPositions.map(position => `
          <span class="kana-slot kana-spatial-slot" data-layout-slot="${position}" aria-label="${positionLabels[position]}：未入力">　</span>
        `).join("")}
      </div>`
    : `<div class="kana-answer-slots" id="kana-answer-slots" aria-label="選択した答え"></div>`;
  const hintMarkup = Array.isArray(current.hints)
    ? `<div class="kana-hints">${current.hints.map((hintText, index) => `
        <div class="kana-hint-item">
          <button class="secondary-button hint-toggle" type="button" data-hint-toggle="${index}" aria-expanded="false" aria-controls="puzzle-hint-${index}">ヒント${index + 1}を見る</button>
          <div class="hint" id="puzzle-hint-${index}" hidden>ヒント${index + 1}：${escapeHTML(hintText)}</div>
        </div>`).join("")}</div>`
    : `<button class="secondary-button hint-toggle" id="hint-toggle" type="button" aria-expanded="false" aria-controls="puzzle-hint">ヒントを見る</button>
      <div class="hint" id="puzzle-hint" hidden>ヒント：${escapeHTML(current.hint || "")}</div>`;

  return `
    <section class="kana-puzzle" aria-label="カタカナ選択式の謎解き">
      <div class="kana-progress-line">
        <span>第 ${step + 1} 問 / 全${puzzle.subQuestions.length}問</span>
        <span class="kana-progress-count">${step} / ${puzzle.subQuestions.length} 問${current.counterKana === "ク" ? '<span class="kana-progress-clear-word"><button class="kana-counter-kana" id="kana-counter-kana" type="button" data-counter-kana="ク" aria-label="枠で囲まれた特別なクを選択">ク</button>リア</span>' : "クリア"}</span>
      </div>
      <div class="kana-progress-track" aria-hidden="true">
        <span style="width:${Math.round((step / puzzle.subQuestions.length) * 100)}%"></span>
      </div>
      ${current.question ? `<p class="question kana-question">${escapeHTML(current.question)}</p>` : ""}
      ${current.image ? renderSubQuestionImage(current.image, step + 1) : ""}
      ${hintMarkup}

      <div class="kana-answer-area">
        <p class="kana-label">${current.answerLayout ? "左上→左下→真ん中→右の順に文字を選んでください。" : "文字を選んで答えを完成させてください。"}</p>
        ${answerSlots}
        <p class="kana-feedback" id="kana-feedback" role="status" aria-live="polite"></p>
      </div>

      <div class="kana-keyboard-wrap">
        <p class="kana-label">カタカナ五十音・長音記号</p>
        <div class="kana-keyboard" id="kana-keyboard" role="group" aria-label="カタカナ五十音から選択">
          ${KATAKANA.map(character => `
            <button class="kana-key" type="button" data-kana="${character}">${character}</button>
          `).join("")}
        </div>
      </div>

      <div class="kana-actions">
        <button class="secondary-button" type="button" data-kana-action="undo">1文字戻す</button>
        <button class="secondary-button" type="button" data-kana-action="clear">選び直す</button>
        <button class="primary-button" id="kana-submit" type="button" disabled>答え合わせ</button>
      </div>
      ${current.counterKana === "ク" ? "" : '<p class="kana-note">同じ文字は、1問の答えの中では1回だけ使えません。</p>'}
    </section>`;
}
function attachPuzzleEvents(task) {
  const puzzle = PUZZLES.find(item => item.id === task.id);

  if (task.id === 1) {
    attachKanaPuzzleEvents(puzzle);
    return;
  }

  attachTextPuzzleEvents(puzzle);
}

function attachKanaPuzzleEvents(puzzle) {
  const step = loadPuzzle1Step();
  const pendingStep = loadPuzzle1PendingStep();

  // 正解後は、次の問題へ進む前に1問ずつ「クリア」を表示します。
  if (pendingStep > step) {
    const nextButton = document.getElementById("puzzle1-next-step");
    if (nextButton) {
      nextButton.addEventListener("click", () => {
        if (pendingStep >= puzzle.subQuestions.length) {
          savePuzzle1Step(puzzle.subQuestions.length);
          clearPuzzle1PendingStep();
          clearTask(1);
          return;
        }
        savePuzzle1Step(pendingStep);
        clearPuzzle1PendingStep();
        render();
      });
    }
    return;
  }

  const current = puzzle.subQuestions[step];
  if (!current) return;

  // subQuestions の image に指定したファイルを表示します。
  const questionImage = document.getElementById("puzzle1-question-image");
  const imagePlaceholder = document.getElementById("puzzle1-image-placeholder");
  if (questionImage && imagePlaceholder) {
    const showQuestionImage = () => {
      questionImage.hidden = false;
      imagePlaceholder.hidden = true;
    };
    const showImagePlaceholder = () => {
      questionImage.hidden = true;
      imagePlaceholder.hidden = false;
    };
    questionImage.addEventListener("load", showQuestionImage, { once: true });
    questionImage.addEventListener("error", showImagePlaceholder, { once: true });
    if (questionImage.complete) {
      if (questionImage.naturalWidth > 0) showQuestionImage();
      else showImagePlaceholder();
    }
  }

  const keyboard = document.getElementById("kana-keyboard");
  const slots = document.getElementById("kana-answer-slots");
  const feedback = document.getElementById("kana-feedback");
  const submit = document.getElementById("kana-submit");
  const hintToggle = document.getElementById("hint-toggle");
  const hint = document.getElementById("puzzle-hint");
  const specialCounterKana = document.getElementById("kana-counter-kana");

  if (Array.isArray(current.hints)) {
    setupHintListToggles(`1-${step}`);
  } else {
    setupHintToggle(hintToggle, hint, `1-${step}`);
  }

  function showFeedback(message, isError = false) {
    feedback.textContent = message;
    feedback.className = isError ? "kana-feedback is-error" : "kana-feedback";
  }

  function markStepCorrect() {
    savePuzzle1PendingStep(step + 1);
    render();
  }

  // 第3問は、文字を選ぶたびに左上→左下→中央→右の順で自動入力します。
  if (current.answerLayout) {
    const positions = ["leftTop", "leftBottom", "middle", "right"];
    const labels = { leftTop: "左上", leftBottom: "左下", middle: "中央", right: "右" };
    let selected = [];

    function updateSpatialSelection() {
      slots.querySelectorAll("[data-layout-slot]").forEach((slot, index) => {
        const position = positions[index];
        const character = selected[index] || "";
        slot.textContent = character || "　";
        slot.classList.toggle("is-filled", Boolean(character));
        slot.setAttribute("aria-label", `${labels[position]}：${character || "未入力"}`);
      });

      keyboard.querySelectorAll("[data-kana]").forEach(button => {
        const used = selected.includes(button.dataset.kana);
        button.disabled = used || selected.length >= positions.length;
        button.classList.toggle("is-used", used);
      });
      submit.disabled = selected.length !== positions.length;
    }

    keyboard.addEventListener("click", event => {
      const button = event.target.closest("[data-kana]");
      if (!button || button.disabled) return;
      const character = button.dataset.kana;
      if (selected.includes(character)) {
        showFeedback("同じ文字は2回使えません。", true);
        return;
      }
      if (selected.length >= positions.length) return;
      selected.push(character);
      showFeedback("");
      updateSpatialSelection();
    });

    document.querySelectorAll("[data-kana-action]").forEach(button => {
      button.addEventListener("click", () => {
        if (button.dataset.kanaAction === "undo") {
          selected.pop();
        } else if (button.dataset.kanaAction === "clear") {
          selected = [];
        }
        showFeedback("");
        updateSpatialSelection();
      });
    });

    submit.addEventListener("click", async () => {
      if (selected.length !== positions.length || submit.disabled) return;
      submit.disabled = true;
      showFeedback("答えを確認しています。");
      try {
        const correct = await checkServerAnswer(1, step + 1, selected.join(""));
        if (correct) {
          markStepCorrect();
        } else {
          showFeedback("文字の順番を見直してください。", true);
          submit.disabled = false;
        }
      } catch (error) {
        console.error("正解判定に失敗しました。", error);
        showFeedback("正解を確認できませんでした。通信状態を確認して、もう一度試してください。", true);
        submit.disabled = false;
      }
    });

    updateSpatialSelection();
    return;
  }

  // 通常の順番入力式。正解の文字列はWorker側に置き、画面側には文字数だけを残します。
  const answerLength = Number(current.answerLength);
  let selected = [];

  function updateSelection() {
    slots.innerHTML = Array.from({ length: answerLength }, (_, index) => {
      const character = selected[index]?.character || "";
      return `<button class="kana-slot ${character ? "is-filled" : ""}" type="button" data-slot="${index}" aria-label="${index + 1}文字目${character ? ` ${character}` : " 空欄"}">${character || "　"}</button>`;
    }).join("");

    keyboard.querySelectorAll("[data-kana]").forEach(button => {
      const used = selected.some(item => item.source === "keyboard" && item.character === button.dataset.kana);
      button.disabled = used || selected.length >= answerLength;
      button.classList.toggle("is-used", used);
    });

    if (specialCounterKana) {
      const usedSpecial = selected.some(item => item.source === "counter");
      specialCounterKana.disabled = usedSpecial || selected.length >= answerLength;
      specialCounterKana.classList.toggle("is-used", usedSpecial);
    }
    submit.disabled = selected.length !== answerLength;
  }

  function addSelection(character, source) {
    if (selected.length >= answerLength) return;
    if (source === "keyboard" && selected.some(item => item.source === "keyboard" && item.character === character)) return;
    if (source === "counter" && selected.some(item => item.source === "counter")) return;
    selected.push({ character, source });
    showFeedback("");
    updateSelection();
  }

  keyboard.addEventListener("click", event => {
    const button = event.target.closest("[data-kana]");
    if (!button || button.disabled) return;
    addSelection(button.dataset.kana, "keyboard");
  });

  if (specialCounterKana) {
    specialCounterKana.addEventListener("click", () => {
      if (!specialCounterKana.disabled) addSelection(specialCounterKana.dataset.counterKana, "counter");
    });
  }

  slots.addEventListener("click", event => {
    const button = event.target.closest("[data-slot]");
    if (!button) return;
    const index = Number(button.dataset.slot);
    if (Number.isInteger(index) && selected[index]) {
      selected.splice(index, 1);
      showFeedback("");
      updateSelection();
    }
  });

  document.querySelectorAll("[data-kana-action]").forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.kanaAction === "undo") {
        selected.pop();
      } else if (button.dataset.kanaAction === "clear") {
        selected = [];
      }
      showFeedback("");
      updateSelection();
    });
  });

  submit.addEventListener("click", async () => {
    if (selected.length !== answerLength || submit.disabled) return;
    submit.disabled = true;
    showFeedback("答えを確認しています。");
    try {
      const correct = await checkServerAnswer(1, step + 1, selected.map(item => item.character).join(""));
      if (correct) {
        markStepCorrect();
      } else {
        showFeedback("答えが違います。文字を選び直してください。", true);
        submit.disabled = false;
      }
    } catch (error) {
      console.error("正解判定に失敗しました。", error);
      showFeedback("正解を確認できませんでした。通信状態を確認して、もう一度試してください。", true);
      submit.disabled = false;
    }
  });

  updateSelection();
}
function renderGame(task, done) {
  const gameModule = window.MINI_GAMES && window.MINI_GAMES[task.gameKey];

  if (done) return "";

  // games.js にゲームがまだ登録されていない場合は準備中と表示する
  if (!gameModule || typeof gameModule.render !== "function" || typeof gameModule.mount !== "function") {
    return `
      <div class="game-placeholder">
        <h3>このミニゲームは準備中です</h3>
      </div>`;
  }

  const hint = typeof gameModule.hint === "string" ? gameModule.hint.trim() : "";
  const hintRecommendation = task.id === 8
    ? `<p class="hint-recommendation"><strong>ヒントを見ることを強く推奨します</strong></p>`
    : "";
  const hintMarkup = hint ? `
    <div class="game-hint-wrap">
      <button class="secondary-button hint-toggle" id="game-hint-toggle" type="button" aria-expanded="false" aria-controls="game-hint">ヒントを見る</button>
      <div class="hint" id="game-hint" hidden>ヒント：${escapeHTML(hint)}</div>
    </div>` : "";

  return `${hintRecommendation}${hintMarkup}<div id="game-root" class="game-area">${gameModule.render()}</div>`;
}

function attachGameModule(task) {
  const gameModule = window.MINI_GAMES && window.MINI_GAMES[task.gameKey];
  if (!gameModule || typeof gameModule.mount !== "function") return;

  const root = document.getElementById("game-root");
  if (!root) return;

  const hintToggle = document.getElementById("game-hint-toggle");
  const hint = document.getElementById("game-hint");
  if (hintToggle && hint) {
    setupHintToggle(hintToggle, hint, `${task.id}-game`);
  }

  try {
    // ゲーム側はクリア条件を満たしたとき markCleared() を呼びます。
    gameModule.mount(root, () => clearTask(task.id));
  } catch (error) {
    console.error(`ミニゲーム ${task.id} の読み込みに失敗しました。`, error);
    root.innerHTML = '<p class="feedback bad">ゲームを読み込めませんでした。設定を確認してください。</p>';
  }
}

function resetProgress() {
  const confirmed = confirm("このスマートフォンに保存されたクリア状況をすべて消します。よろしいですか？");
  if (!confirmed) return;
  progress = { cleared: [] };
  isClearPage = false;
  saveProgress();
  localStorage.removeItem(PUZZLE1_PROGRESS_KEY);
  clearPuzzle1PendingStep();
  TEXT_PUZZLE_IDS.forEach(id => {
    removeTextPuzzleNumber(id, "Progress");
    removeTextPuzzleNumber(id, "PendingClear");
  });
  saveHintRecord([]);
  goHome();
}

// 初回表示時にURLと履歴stateを同期します。
// #task-2 で直接開いた場合や、スマートフォンで再読み込みした場合も課題を維持します。
try {
  const clue = "?2kome-kotae-sekai";
  if (isClearPage) {
    const state = history.state && typeof history.state === "object"
      ? { ...history.state, clear: true }
      : { clear: true };
    const query = location.search === clue ? "" : location.search;
    history.replaceState(state, "", `${location.pathname}${query}#clear`);
  } else if (currentTaskId !== null) {
    const showClue = currentTaskId === 2
      && loadTextPuzzleNumber(2, "Progress") === 2
      && loadTextPuzzleNumber(2, "PendingClear") === 0;
    const query = showClue ? clue : (location.search === clue ? "" : location.search);
    const state = history.state && typeof history.state === "object"
      ? { ...history.state, task: currentTaskId }
      : { task: currentTaskId };
    history.replaceState(state, "", `${location.pathname}${query}#task-${currentTaskId}`);
  } else {
    const query = location.search === clue ? "" : location.search;
    const state = history.state && typeof history.state === "object"
      ? { ...history.state, task: null }
      : { task: null };
    history.replaceState(state, "", `${location.pathname}${query}`);
  }
} catch (error) {
  console.warn("履歴を初期化できませんでした。", error);
}

render();
