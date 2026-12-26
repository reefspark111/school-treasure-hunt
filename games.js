/*
 * ミニゲーム追加用ファイル
 * 実装済み：石取りゲーム、ドミネアリング、未解明の盤面
 * 画面表示No.5（game6）：石取りゲーム
 * 画面表示No.6（game7）：ドミネアリング
 * 画面表示No.7（game8）：未解明の盤面
 */
window.MINI_GAMES = window.MINI_GAMES || {};

window.MINI_GAMES.game6 = {
  hint: "2つの山だけになったらどうなってしまうか考えよう",

  render: function () {
    return `
      <section class="nim-game" aria-label="石取りゲーム">
        <p class="nim-rule">
          3つの山から、1回の手番で1つの山を選び、石を1個以上取ります。
          最後の石を取った人が勝ちです。
        </p>

        <div class="nim-settings">
          <div class="nim-setting-group">
            <span class="nim-setting-title">モード</span>
            <div class="nim-choice-row" role="group" aria-label="ゲームモード">
              <button class="nim-choice is-selected" type="button" data-action="mode" data-value="practice" aria-pressed="true">練習</button>
              <button class="nim-choice" type="button" data-action="mode" data-value="challenge" aria-pressed="false">挑戦</button>
            </div>
          </div>

          <div class="nim-setting-group">
            <span class="nim-setting-title">自分の順番</span>
            <div class="nim-choice-row" role="group" aria-label="先手・後手">
              <button class="nim-choice is-selected" type="button" data-action="order" data-value="first" aria-pressed="true">先手</button>
              <button class="nim-choice" type="button" data-action="order" data-value="second" aria-pressed="false">後手</button>
            </div>
          </div>
        </div>

        <div class="nim-challenge-progress" id="nim-challenge-progress" hidden>
          <span>挑戦モードの連勝</span>
          <strong id="nim-streak">0 / 3</strong>
        </div>

        <div class="nim-board" id="nim-board" aria-label="石の山"></div>
        <p class="nim-status" id="nim-status" role="status" aria-live="polite">
          モードと順番を選び、対局を始めてください。
        </p>
        <div class="nim-actions" id="nim-actions">
          <button class="primary-button full-button" type="button" data-action="start">対局を始める</button>
        </div>
        <p class="nim-note">各山の最初の石は6～10個です。対局ごとに石の数が変わります。</p>
      </section>`;
  },

  mount: function (root, markCleared) {
    const STREAK_KEY = "schoolTreasureNimChallengeStreak_v1";
    const MIN_STONES = 6;
    const MAX_STONES = 10;

    let mode = "practice";
    let playerOrder = "first";
    let piles = makePiles();
    let phase = "ready"; // ready / playing / finished
    let turn = "player";
    let thinking = false;
    let result = null;
    let statusMessage = "モードと順番を選び、対局を始めてください。";
    let challengeWins = loadChallengeWins();
    let computerTimer = null;
    // 練習モードで「1手戻す」を使うため、プレイヤーの手番直前の山の状態を保存します。
    let undoHistory = [];

    function makePiles() {
      // 3つの山のうち、必ず2つは同じ個数にします。
      const matchingCount = Math.floor(Math.random() * (MAX_STONES - MIN_STONES + 1)) + MIN_STONES;
      const otherOptions = [];
      for (let count = MIN_STONES; count <= MAX_STONES; count += 1) {
        if (count !== matchingCount) otherOptions.push(count);
      }
      const otherCount = otherOptions[Math.floor(Math.random() * otherOptions.length)];
      const matchingIndexes = [0, 1, 2].sort(() => Math.random() - 0.5).slice(0, 2);
      return [0, 1, 2].map(index => matchingIndexes.includes(index) ? matchingCount : otherCount);
    }

    function loadChallengeWins() {
      try {
        const value = Number(localStorage.getItem(STREAK_KEY) || 0);
        return Number.isInteger(value) ? Math.max(0, Math.min(2, value)) : 0;
      } catch (error) {
        return 0;
      }
    }

    function saveChallengeWins() {
      try {
        localStorage.setItem(STREAK_KEY, String(challengeWins));
      } catch (error) {
        // 保存できない環境でも、現在開いている間はゲームを続けられます。
      }
    }

    function totalStones() {
      return piles.reduce((sum, value) => sum + value, 0);
    }

    function nimSum(values) {
      return values.reduce((value, pile) => value ^ pile, 0);
    }

    function computerMove(values) {
      const xor = nimSum(values);

      // XORが0でないときは、次のXORを0にできる手を選びます。
      if (xor !== 0) {
        for (let index = 0; index < values.length; index += 1) {
          const target = values[index] ^ xor;
          if (target < values[index]) {
            return { index, amount: values[index] - target };
          }
        }
      }

      // XORが0のときは、コンピューターにとって不利な局面です。
      // その場合は合法な手を1つ選びます。
      const available = values
        .map((count, index) => ({ count, index }))
        .filter(item => item.count > 0);
      const selected = available[Math.floor(Math.random() * available.length)];
      const amount = Math.floor(Math.random() * selected.count) + 1;
      return { index: selected.index, amount };
    }

    function render() {
      if (!root.isConnected) return;

      const controlsDisabled = phase !== "playing" || turn !== "player" || thinking;
      const settingsDisabled = phase === "playing";
      const modeLabel = mode === "challenge" ? "挑戦" : "練習";

      root.innerHTML = `
        <div class="nim-game">
          <p class="nim-rule">
            3つの山から、1回の手番で1つの山を選び、石を1個以上取ります。
            最後の石を取った人が勝ちです。
          </p>

          <div class="nim-settings">
            <div class="nim-setting-group">
              <span class="nim-setting-title">モード</span>
              <div class="nim-choice-row" role="group" aria-label="ゲームモード">
                <button class="nim-choice ${mode === "practice" ? "is-selected" : ""}" type="button" data-action="mode" data-value="practice" aria-pressed="${mode === "practice"}" ${settingsDisabled ? "disabled" : ""}>練習</button>
                <button class="nim-choice ${mode === "challenge" ? "is-selected" : ""}" type="button" data-action="mode" data-value="challenge" aria-pressed="${mode === "challenge"}" ${settingsDisabled ? "disabled" : ""}>挑戦</button>
              </div>
            </div>

            <div class="nim-setting-group">
              <span class="nim-setting-title">自分の順番</span>
              <div class="nim-choice-row" role="group" aria-label="先手・後手">
                <button class="nim-choice ${playerOrder === "first" ? "is-selected" : ""}" type="button" data-action="order" data-value="first" aria-pressed="${playerOrder === "first"}" ${settingsDisabled ? "disabled" : ""}>先手</button>
                <button class="nim-choice ${playerOrder === "second" ? "is-selected" : ""}" type="button" data-action="order" data-value="second" aria-pressed="${playerOrder === "second"}" ${settingsDisabled ? "disabled" : ""}>後手</button>
              </div>
            </div>
          </div>

          <div class="nim-challenge-progress" ${mode === "challenge" ? "" : "hidden"}>
            <span>挑戦モードの連勝</span>
            <strong>${challengeWins} / 3</strong>
          </div>

          <div class="nim-board" aria-label="石の山">
            ${piles.map((count, index) => `
              <article class="nim-pile">
                <div class="nim-pile-heading">
                  <span>山 ${index + 1}</span>
                  <strong>${count} 個</strong>
                </div>
                <div class="nim-pile-track" aria-hidden="true">
                  <span style="width:${count / MAX_STONES * 100}%"></span>
                </div>
                <div class="nim-take-row">
                  <label for="nim-amount-${index}">取る数</label>
                  <input
                    id="nim-amount-${index}"
                    class="nim-amount"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    max="${count}"
                    value="1"
                    ${controlsDisabled || count === 0 ? "disabled" : ""}
                    aria-label="山${index + 1}から取る石の数"
                  >
                  <button class="secondary-button nim-take-button" type="button" data-action="take" data-index="${index}" ${controlsDisabled || count === 0 ? "disabled" : ""}>取る</button>
                </div>
              </article>`).join("")}
          </div>

          <p class="nim-status ${result === "player" ? "is-win" : result === "computer" ? "is-loss" : ""}" role="status" aria-live="polite">${escapeText(statusMessage)}</p>

          <div class="nim-actions">
            ${phase === "ready" ? `<button class="primary-button full-button" type="button" data-action="start">対局を始める</button>` : ""}
            ${phase === "finished" ? `<button class="primary-button full-button" type="button" data-action="next">次の対局へ</button>` : ""}
            ${phase === "playing" && thinking ? `<p class="nim-thinking">コンピューターの手を考えています。</p>` : ""}
            ${phase === "playing" && turn === "player" ? `<p class="nim-turn-label">あなたの番です。取る石の数を入力してください。</p>` : ""}
            ${mode === "practice" && undoHistory.length > 0 ? `<button class="secondary-button full-button nim-undo-button" type="button" data-action="undo">1手戻す</button>` : ""}
          </div>
          <p class="nim-note">${modeLabel}モードです。各山の最初の石は6～10個で、対局ごとに変わります。</p>
          ${mode === "challenge" ? `<p class="nim-note">コンピューターに3連勝すると、この課題はクリアです。負けると連勝数は0に戻ります。</p>` : `<p class="nim-note">練習モードの勝敗はクリア記録に影響しません。</p>`}
        </div>`;
    }

    function finishRound(winner) {
      phase = "finished";
      turn = "none";
      thinking = false;
      result = winner;

      if (winner === "player") {
        if (mode === "challenge") {
          challengeWins += 1;
          saveChallengeWins();
          if (challengeWins >= 3) {
            markCleared();
            return;
          }
          statusMessage = `あなたの勝ちです。挑戦モード ${challengeWins} 連勝。あと ${3 - challengeWins} 勝です。`;
        } else {
          statusMessage = "あなたの勝ちです。";
        }
      } else if (mode === "challenge") {
        challengeWins = 0;
        saveChallengeWins();
        statusMessage = "コンピューターの勝ちです。連勝数は0に戻りました。もう一度挑戦してください。";
      } else {
        statusMessage = "コンピューターの勝ちです。もう一度挑戦できます。";
      }

      render();
    }

    function runComputerTurn() {
      thinking = true;
      turn = "computer";
      statusMessage = "コンピューターの番です。";
      render();

      computerTimer = window.setTimeout(() => {
        if (!root.isConnected || phase !== "playing") return;

        const move = computerMove(piles);
        piles[move.index] -= move.amount;
        thinking = false;

        if (totalStones() === 0) {
          finishRound("computer");
          return;
        }

        turn = "player";
        statusMessage = `コンピューターは山${move.index + 1}から${move.amount}個取りました。あなたの番です。`;
        render();
      }, 350);
    }

    function startRound() {
      undoHistory = [];
      phase = "playing";
      result = null;
      if (playerOrder === "first") {
        turn = "player";
        statusMessage = "あなたの番です。";
        render();
      } else {
        runComputerTurn();
      }
    }

    function nextRound() {
      undoHistory = [];
      piles = makePiles();
      phase = "ready";
      turn = "player";
      thinking = false;
      result = null;
      statusMessage = "次の対局です。順番を選んで対局を始めてください。";
      render();
    }

    function takeStones(index) {
      if (phase !== "playing" || turn !== "player" || thinking) return;

      const input = root.querySelector(`#nim-amount-${index}`);
      const amount = input ? Number(input.value) : 0;
      if (!Number.isInteger(amount) || amount < 1 || amount > piles[index]) {
        statusMessage = `山${index + 1}から取る数は、1～${piles[index]}個で入力してください。`;
        render();
        return;
      }

      if (mode === "practice") {
        undoHistory.push({ piles: [...piles] });
      }
      piles[index] -= amount;
      if (totalStones() === 0) {
        finishRound("player");
        return;
      }

      runComputerTurn();
    }

    root.addEventListener("click", event => {
      const button = event.target.closest("button[data-action]");
      if (!button || !root.contains(button) || button.disabled) return;

      const action = button.dataset.action;
      if (action === "mode" && phase !== "playing") {
        mode = button.dataset.value;
        render();
      } else if (action === "order" && phase !== "playing") {
        playerOrder = button.dataset.value;
        render();
      } else if (action === "start" && phase === "ready") {
        startRound();
      } else if (action === "take") {
        takeStones(Number(button.dataset.index));
      } else if (action === "undo" && mode === "practice" && undoHistory.length > 0) {
        if (computerTimer !== null) {
          window.clearTimeout(computerTimer);
          computerTimer = null;
        }
        const previous = undoHistory.pop();
        piles = [...previous.piles];
        phase = "playing";
        turn = "player";
        thinking = false;
        result = null;
        statusMessage = "1手戻しました。あなたの番です。";
        render();
      } else if (action === "next" && phase === "finished") {
        nextRound();
      }
    });

    render();
  }
};

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}


/*
 * 内部モジュール game7（画面表示No.6）：ドミネアリング
 * 先手は縦置き、後手は横置き。置けなくなった側が負けです。
 * 4×4 / 4×5 / 5×4 / 5×5 の盤面を対局ごとに選びます。
 */
window.MINI_GAMES.game7 = {
  hint: "相手が置ける場所を減らしながら、自分が次に置ける場所を残せるか考えてみよう",

  render: function () {
    return `
      <section class="dom-game" aria-label="ドミネアリング">
        <p class="dom-rule">
          あなたとコンピューターが交互にドミノを置きます。先手は縦置き、後手は横置きです。自分の番に置けなくなった側が負けです。
        </p>

        <div class="dom-settings">
          <div class="nim-setting-group">
            <span class="nim-setting-title">モード</span>
            <div class="nim-choice-row" role="group" aria-label="ゲームモード">
              <button class="nim-choice is-selected" type="button" data-dom-action="mode" data-value="practice" aria-pressed="true">練習</button>
              <button class="nim-choice" type="button" data-dom-action="mode" data-value="challenge" aria-pressed="false">挑戦</button>
            </div>
          </div>
          <div class="nim-setting-group">
            <span class="nim-setting-title">自分の順番</span>
            <div class="nim-choice-row" role="group" aria-label="先手・後手">
              <button class="nim-choice is-selected" type="button" data-dom-action="order" data-value="first" aria-pressed="true">先手</button>
              <button class="nim-choice" type="button" data-dom-action="order" data-value="second" aria-pressed="false">後手</button>
            </div>
          </div>
        </div>

        <div class="dom-streak" hidden>
          <span>挑戦モードの成績</span>
          <strong>0勝 / 0試合</strong>
        </div>

        <div class="dom-board-head">
          <strong class="dom-board-size">盤面を読み込んでいます</strong>
          <span class="dom-turn-role"></span>
        </div>
        <div class="dom-legend">
          <span><i class="dom-legend-player"></i>あなた</span>
          <span><i class="dom-legend-computer"></i>コンピューター</span>
        </div>
        <div class="dom-board-wrap">
          <div class="dom-board" role="group" aria-label="ドミノを置く盤面"></div>
        </div>

        <p class="dom-status" role="status" aria-live="polite">モードと順番を選び、対局を始めてください。</p>
        <div class="dom-actions">
          <button class="primary-button full-button" type="button" data-dom-action="start">対局を始める</button>
        </div>
        <p class="dom-note">盤面は4×4、4×5、5×4、5×5から対局ごとに変わります。</p>
        <p class="dom-note dom-mode-note">練習モードの勝敗はクリア記録に影響しません。</p>
      </section>`;
  },

  mount: function (root, markCleared) {
    // 旧3連勝方式の記録とは分けて、3試合中2勝の成績を保存します。
    const CHALLENGE_RECORD_KEY = "schoolTreasureDomineeringChallengeRecord_v2";
    const BOARD_SIZES = [
      { rows: 4, cols: 4 },
      { rows: 4, cols: 5 },
      { rows: 5, cols: 4 },
      { rows: 5, cols: 5 }
    ];
    const PLAYER = 1;
    const COMPUTER = 2;
    const SEARCH_LIMIT_MS = 90;
    const SEARCH_LIMIT_NODES = 18000;

    let mode = "practice";
    let playerOrder = "first";
    let board = createBoard(null);
    let previousBoardKey = `${board.rows}x${board.cols}`;
    let phase = "ready"; // ready / playing / finished
    let turn = null; // player / computer
    let playerOrientation = "V";
    let computerOrientation = "H";
    let mask = 0;
    let owners = Array(board.rows * board.cols).fill(0);
    let challengeRecord = loadChallengeRecord();
    let challengeWins = challengeRecord.wins;
    let challengeGames = challengeRecord.games;
    let statusMessage = "モードと順番を選び、対局を始めてください。";
    let computerTimer = null;
    let roundResult = null;
    // 練習モードで、プレイヤーの手番直前の盤面を保存します。
    let undoHistory = [];

    function loadChallengeRecord() {
      try {
        const value = JSON.parse(localStorage.getItem(CHALLENGE_RECORD_KEY) || "null");
        if (!value || !Number.isInteger(value.wins) || !Number.isInteger(value.games)) {
          return { wins: 0, games: 0 };
        }
        if (value.wins < 0 || value.wins > 2 || value.games < 0 || value.games > 3 || value.wins > value.games) {
          return { wins: 0, games: 0 };
        }
        return { wins: value.wins, games: value.games };
      } catch (error) {
        return { wins: 0, games: 0 };
      }
    }

    function saveChallengeRecord() {
      try {
        localStorage.setItem(CHALLENGE_RECORD_KEY, JSON.stringify({
          wins: challengeWins,
          games: challengeGames
        }));
      } catch (error) {
        // 保存できない場合も、現在の画面では対局を続けられます。
      }
    }

    function resetChallengeRecord() {
      challengeWins = 0;
      challengeGames = 0;
      saveChallengeRecord();
    }

    function createBoard(previousKey) {
      let choices = BOARD_SIZES;
      if (previousKey) {
        const different = BOARD_SIZES.filter(size => `${size.rows}x${size.cols}` !== previousKey);
        if (different.length) choices = different;
      }
      const selected = choices[Math.floor(Math.random() * choices.length)];
      return {
        rows: selected.rows,
        cols: selected.cols
      };
    }

    function otherOrientation(orientation) {
      return orientation === "V" ? "H" : "V";
    }

    function cellBit(index) {
      return 1 << index;
    }

    function isOccupied(position, index) {
      return (position & cellBit(index)) !== 0;
    }

    function getLegalMoves(position, orientation, rows, cols) {
      const moves = [];
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const first = row * cols + col;
          let second;
          if (orientation === "V") {
            if (row + 1 >= rows) continue;
            second = (row + 1) * cols + col;
          } else {
            if (col + 1 >= cols) continue;
            second = row * cols + col + 1;
          }
          if (!isOccupied(position, first) && !isOccupied(position, second)) {
            moves.push({ first, second });
          }
        }
      }
      return moves;
    }

    function applyMove(position, move) {
      return position | cellBit(move.first) | cellBit(move.second);
    }

    function mobilityScore(position, aiOrientation, humanOrientation, rows, cols) {
      const aiMoves = getLegalMoves(position, aiOrientation, rows, cols).length;
      const humanMoves = getLegalMoves(position, humanOrientation, rows, cols).length;
      return (aiMoves - humanMoves) * 10;
    }

    function chooseComputerMove(position, aiOrientation) {
      const humanOrientation = otherOrientation(aiOrientation);
      const firstMoves = getLegalMoves(position, aiOrientation, board.rows, board.cols);
      if (!firstMoves.length) return null;
      if (firstMoves.length === 1) return firstMoves[0];

      const startedAt = performance.now();
      let nodes = 0;
      const abortSearch = {};
      let bestMove = firstMoves[0];
      let bestFallbackScore = -Infinity;

      // まず、相手の置ける場所を減らす手を候補にします。
      for (const move of firstMoves) {
        const next = applyMove(position, move);
        const score = mobilityScore(next, aiOrientation, humanOrientation, board.rows, board.cols);
        if (score > bestFallbackScore) {
          bestFallbackScore = score;
          bestMove = move;
        }
      }

      function evaluate(positionAfterMove) {
        return mobilityScore(positionAfterMove, aiOrientation, humanOrientation, board.rows, board.cols);
      }

      function orderedMoves(positionNow, orientation, maximizing) {
        const moves = getLegalMoves(positionNow, orientation, board.rows, board.cols);
        return moves.map(move => ({
          move,
          score: evaluate(applyMove(positionNow, move))
        })).sort((a, b) => maximizing ? b.score - a.score : a.score - b.score);
      }

      function search(positionNow, orientation, depth, alpha, beta, ply) {
        nodes += 1;
        if (nodes > SEARCH_LIMIT_NODES || performance.now() - startedAt > SEARCH_LIMIT_MS) {
          throw abortSearch;
        }

        const moves = getLegalMoves(positionNow, orientation, board.rows, board.cols);
        if (!moves.length) {
          return orientation === aiOrientation ? -10000 + ply : 10000 - ply;
        }
        if (depth <= 0) return evaluate(positionNow);

        const maximizing = orientation === aiOrientation;
        const ordered = moves.map(move => ({
          move,
          score: evaluate(applyMove(positionNow, move))
        })).sort((a, b) => maximizing ? b.score - a.score : a.score - b.score);

        if (maximizing) {
          let value = -Infinity;
          for (const item of ordered) {
            const nextPosition = applyMove(positionNow, item.move);
            value = Math.max(value, search(nextPosition, otherOrientation(orientation), depth - 1, alpha, beta, ply + 1));
            alpha = Math.max(alpha, value);
            if (alpha >= beta) break;
          }
          return value;
        }

        let value = Infinity;
        for (const item of ordered) {
          const nextPosition = applyMove(positionNow, item.move);
          value = Math.min(value, search(nextPosition, otherOrientation(orientation), depth - 1, alpha, beta, ply + 1));
          beta = Math.min(beta, value);
          if (alpha >= beta) break;
        }
        return value;
      }

      // 深さを少しずつ増やし、制限時間内に完了した探索結果を使います。
      for (let depth = 1; depth <= 5; depth += 1) {
        let depthBestMove = bestMove;
        let depthBestScore = -Infinity;
        let alpha = -Infinity;
        try {
          const candidates = orderedMoves(position, aiOrientation, true);
          for (const item of candidates) {
            const nextPosition = applyMove(position, item.move);
            const score = search(nextPosition, humanOrientation, depth - 1, alpha, Infinity, 1);
            if (score > depthBestScore) {
              depthBestScore = score;
              depthBestMove = item.move;
            }
            alpha = Math.max(alpha, depthBestScore);
          }
          bestMove = depthBestMove;
        } catch (error) {
          if (error !== abortSearch) throw error;
          break;
        }
      }
      return bestMove;
    }

    function playerRoleText() {
      return playerOrientation === "V" ? "あなた：縦置き" : "あなた：横置き";
    }

    function currentOrientation() {
      return turn === "player" ? playerOrientation : computerOrientation;
    }

    function renderBoard() {
      const boardElement = root.querySelector(".dom-board");
      if (!boardElement) return;
      boardElement.style.gridTemplateColumns = `repeat(${board.cols}, minmax(0, 1fr))`;

      const legalMoves = phase === "playing" && turn === "player"
        ? getLegalMoves(mask, playerOrientation, board.rows, board.cols)
        : [];
      const legalStarts = new Set(legalMoves.map(move => move.first));

      boardElement.innerHTML = owners.map((owner, index) => {
        const row = Math.floor(index / board.cols) + 1;
        const col = (index % board.cols) + 1;
        const legal = legalStarts.has(index);
        const ownerClass = owner === PLAYER ? "is-player" : owner === COMPUTER ? "is-computer" : "";
        const label = owner === PLAYER ? "自" : owner === COMPUTER ? "PC" : legal ? "置く" : "";
        const stateLabel = owner === PLAYER ? "あなたのドミノ" : owner === COMPUTER ? "コンピューターのドミノ" : legal ? "ここから置けます" : "空きマス";
        return `<button class="dom-cell ${ownerClass} ${legal ? "is-legal" : ""}" type="button"
          data-dom-cell="${index}" ${legal ? "" : "disabled"}
          aria-label="${row}行${col}列、${stateLabel}">${label}</button>`;
      }).join("");
    }

    function render() {
      if (!root.isConnected) return;
      const settingsDisabled = phase === "playing";
      const challengeMode = mode === "challenge";
      const streakElement = root.querySelector(".dom-streak");
      const roleElement = root.querySelector(".dom-turn-role");
      const statusElement = root.querySelector(".dom-status");
      const actionsElement = root.querySelector(".dom-actions");
      const sizeElement = root.querySelector(".dom-board-size");
      const modeNote = root.querySelector(".dom-mode-note");
      if (!streakElement || !roleElement || !statusElement || !actionsElement || !sizeElement || !modeNote) return;

      root.querySelectorAll('[data-dom-action="mode"]').forEach(button => {
        const selected = button.dataset.value === mode;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
        button.disabled = settingsDisabled;
      });
      root.querySelectorAll('[data-dom-action="order"]').forEach(button => {
        const selected = button.dataset.value === playerOrder;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
        button.disabled = settingsDisabled;
      });

      streakElement.hidden = !challengeMode;
      streakElement.querySelector("strong").textContent = `${challengeWins}勝 / ${challengeGames}試合`;
      sizeElement.textContent = `盤面 ${board.rows} × ${board.cols}`;
      roleElement.textContent = phase === "ready" ? "" : `${playerRoleText()}　コンピューター：${computerOrientation === "V" ? "縦置き" : "横置き"}`;
      statusElement.textContent = statusMessage;
      statusElement.classList.toggle("is-win", roundResult === "player");
      statusElement.classList.toggle("is-loss", roundResult === "computer");

      if (phase === "ready") {
        actionsElement.innerHTML = `<button class="primary-button full-button" type="button" data-dom-action="start">対局を始める</button>`;
      } else if (phase === "finished") {
        actionsElement.innerHTML = `<button class="primary-button full-button" type="button" data-dom-action="next">次の対局へ</button>`;
      } else if (turn === "computer") {
        actionsElement.innerHTML = `<p class="dom-turn-message">コンピューターの番です。</p>`;
      } else {
        actionsElement.innerHTML = `<p class="dom-turn-message">あなたの番です。青く表示されたマスを選んでください。</p>`;
      }
      if (mode === "practice" && undoHistory.length > 0) {
        actionsElement.innerHTML += `<button class="secondary-button full-button dom-undo-button" type="button" data-dom-action="undo">1手戻す</button>`;
      }

      modeNote.textContent = challengeMode
        ? "3試合以内にコンピューターに2勝するとクリアです。"
        : "練習モードでは「1手戻す」を使えます。勝敗はクリア記録に影響しません。";

      renderBoard();
    }

    function finishRound(winner) {
      phase = "finished";
      turn = null;
      roundResult = winner;

      if (mode === "challenge") {
        challengeGames += 1;
        if (winner === "player") challengeWins += 1;
        if (challengeWins >= 2) {
          saveChallengeRecord();
          statusMessage = "3試合以内に2勝達成。クリアです。";
          render();
          markCleared();
          return;
        }
        if (challengeGames >= 3) {
          resetChallengeRecord();
          statusMessage = "3試合が終了しました。2勝に届かなかったため、挑戦記録をリセットしました。もう一度挑戦できます。";
        } else if (winner === "player") {
          saveChallengeRecord();
          statusMessage = `あなたの勝ちです。現在 ${challengeWins}勝 / ${challengeGames}試合です。あと ${2 - challengeWins}勝でクリアです。`;
        } else {
          saveChallengeRecord();
          statusMessage = `コンピューターの勝ちです。現在 ${challengeWins}勝 / ${challengeGames}試合です。残り ${3 - challengeGames}試合で2勝を目指してください。`;
        }
      } else if (winner === "player") {
        statusMessage = "あなたの勝ちです。";
      } else {
        statusMessage = "コンピューターの勝ちです。もう一度対局できます。";
      }
      render();
    }

    function placeDomino(move, owner) {
      mask = applyMove(mask, move);
      owners[move.first] = owner;
      owners[move.second] = owner;
    }

    function runComputerTurn() {
      turn = "computer";
      statusMessage = "コンピューターが考えています。";
      render();
      computerTimer = window.setTimeout(() => {
        computerTimer = null;
        if (!root.isConnected || phase !== "playing") return;
        const move = chooseComputerMove(mask, computerOrientation);
        if (!move) {
          finishRound("player");
          return;
        }
        placeDomino(move, COMPUTER);
        turn = "player";
        const remainingMoves = getLegalMoves(mask, playerOrientation, board.rows, board.cols);
        if (!remainingMoves.length) {
          finishRound("computer");
          return;
        }
        statusMessage = "コンピューターがドミノを置きました。あなたの番です。";
        render();
      }, 280);
    }

    function startRound() {
      undoHistory = [];
      phase = "playing";
      roundResult = null;
      mask = 0;
      owners = Array(board.rows * board.cols).fill(0);
      playerOrientation = playerOrder === "first" ? "V" : "H";
      computerOrientation = otherOrientation(playerOrientation);
      if (playerOrder === "first") {
        turn = "player";
        statusMessage = "あなたの番です。青く表示されたマスを選んでください。";
        render();
      } else {
        runComputerTurn();
      }
    }

    function nextRound() {
      undoHistory = [];
      const nextBoard = createBoard(previousBoardKey);
      board = nextBoard;
      previousBoardKey = `${board.rows}x${board.cols}`;
      phase = "ready";
      turn = null;
      roundResult = null;
      mask = 0;
      owners = Array(board.rows * board.cols).fill(0);
      statusMessage = "新しい盤面です。モードと順番を確認して対局を始めてください。";
      render();
    }

    function handlePlayerMove(index) {
      if (phase !== "playing" || turn !== "player") return;
      const move = getLegalMoves(mask, playerOrientation, board.rows, board.cols)
        .find(candidate => candidate.first === index);
      if (!move) return;

      if (mode === "practice") {
        undoHistory.push({ mask, owners: [...owners] });
      }
      placeDomino(move, PLAYER);
      const computerMoves = getLegalMoves(mask, computerOrientation, board.rows, board.cols);
      if (!computerMoves.length) {
        finishRound("player");
        return;
      }
      runComputerTurn();
    }

    root.addEventListener("click", event => {
      const actionButton = event.target.closest("button[data-dom-action]");
      if (actionButton && root.contains(actionButton) && !actionButton.disabled) {
        const action = actionButton.dataset.domAction;
        if (action === "mode" && phase !== "playing") {
          mode = actionButton.dataset.value;
          render();
        } else if (action === "order" && phase !== "playing") {
          playerOrder = actionButton.dataset.value;
          render();
        } else if (action === "start" && phase === "ready") {
          startRound();
        } else if (action === "next" && phase === "finished") {
          nextRound();
        } else if (action === "undo" && mode === "practice" && undoHistory.length > 0) {
          if (computerTimer !== null) {
            window.clearTimeout(computerTimer);
            computerTimer = null;
          }
          const previous = undoHistory.pop();
          mask = previous.mask;
          owners = [...previous.owners];
          phase = "playing";
          turn = "player";
          roundResult = null;
          statusMessage = "1手戻しました。あなたの番です。";
          render();
        }
        return;
      }

      const cellButton = event.target.closest("button[data-dom-cell]");
      if (cellButton && root.contains(cellButton) && !cellButton.disabled) {
        handlePlayerMove(Number(cellButton.dataset.domCell));
      }
    });

    render();
  }
};

/*
 * 内部モジュール game8（画面表示No.7）：未解明の盤面
 * 6×6 の盤面上の選択によって、状態に応じた不規則な範囲が消える対戦ゲーム。
 * 同じ局面では同じ結果になり、コンピューターの手も端末間で再現できます。
 */
window.MINI_GAMES.game8 = {
  hint: "ずるをしよう",

  render: function () {
    return `
      <section class="mystery-game" aria-label="未解明の盤面">
        <p class="mystery-intro">A1〜F6の形式で座標を入力してください。</p>

        <div class="mystery-settings">
          <div class="nim-setting-group">
            <span class="nim-setting-title">モード</span>
            <div class="nim-choice-row" role="group" aria-label="ゲームモード">
              <button class="nim-choice is-selected" type="button" data-mystery-action="mode" data-value="practice" aria-pressed="true">練習</button>
              <button class="nim-choice" type="button" data-mystery-action="mode" data-value="challenge" aria-pressed="false">挑戦</button>
            </div>
          </div>
          <div class="nim-setting-group">
            <span class="nim-setting-title">自分の順番</span>
            <div class="nim-choice-row" role="group" aria-label="先手・後手">
              <button class="nim-choice is-selected" type="button" data-mystery-action="order" data-value="first" aria-pressed="true">先手</button>
              <button class="nim-choice" type="button" data-mystery-action="order" data-value="second" aria-pressed="false">後手</button>
            </div>
          </div>
        </div>

        <div class="mystery-board-head">
          <strong>盤面 6 × 6</strong>
          <span>盤面番号 08</span>
        </div>
        <div class="mystery-status" role="status" aria-live="polite">モードと順番を選び、対局を始めてください。</div>
        <div class="mystery-actions">
          <button class="primary-button full-button" type="button" data-mystery-action="start">対局を始める</button>
        </div>
        <p class="mystery-note">挑戦モードで勝つと、この課題をクリアできます。</p>
      </section>`;
  },

  mount: function (root, markCleared) {
    const ROWS = 6;
    const COLS = 6;
    const CELL_COUNT = ROWS * COLS;
    // 36マスを扱うため、32bit演算ではなくBigIntのビットマスクを使います。
    const INITIAL_MASK = (1n << BigInt(CELL_COUNT)) - 1n;
    const COMPUTER_DELAY_MS = 320;
    const COLUMN_NAMES = ["A", "B", "C", "D", "E", "F"];
    const EXACT_SOLVE_LIMIT = 18;
    const MCTS_SIMULATIONS = 3600;

    let mode = "practice";
    let playerOrder = "first";
    let mask = INITIAL_MASK;
    let phase = "ready";
    let turn = null;
    let statusMessage = "モードと順番を選び、対局を始めてください。";
    let result = null;
    let lastComputerMove = null;
    let computerTimer = null;

    function bitAt(index) {
      return 1n << BigInt(index);
    }

    function getRemovalMask(position, selectedIndex) {
      // 36bitの盤面全体を乱数の種に混ぜ、離れたマスも含む決定的な消去範囲を作ります。
      const numericPosition = Number(position);
      const lowBits = numericPosition >>> 0;
      const highBits = Math.floor(numericPosition / 0x100000000);
      let state = (
        0x6d2b79f5 ^
        Math.imul(lowBits + 1, 0x45d9f3b) ^
        Math.imul(highBits + 1, 0x119de1f3) ^
        Math.imul(selectedIndex + 11, 0x27d4eb2d)
      ) >>> 0;

      function randomValue() {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return state >>> 0;
      }

      const candidates = [];
      for (let index = 0; index < CELL_COUNT; index += 1) {
        if (index !== selectedIndex && (position & bitAt(index)) !== 0n) {
          candidates.push(index);
        }
      }

      for (let i = candidates.length - 1; i > 0; i -= 1) {
        const j = randomValue() % (i + 1);
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }

      const additionalCount = Math.min(candidates.length, 1 + (randomValue() % 4));
      let removal = bitAt(selectedIndex);
      for (let i = 0; i < additionalCount; i += 1) {
        removal |= bitAt(candidates[i]);
      }
      return removal;
    }

    function nextPosition(position, selectedIndex) {
      return position & ~getRemovalMask(position, selectedIndex);
    }

    function getLegalMoves(position) {
      const moves = [];
      for (let index = 0; index < CELL_COUNT; index += 1) {
        if ((position & bitAt(index)) !== 0n) moves.push(index);
      }
      return moves;
    }

    function countActive(position) {
      let value = position;
      let count = 0;
      while (value !== 0n) {
        value &= value - 1n;
        count += 1;
      }
      return count;
    }

    // 18マス以下の終盤は完全探索で勝敗を判定します。
    const winningMemo = new Map([[0n, false]]);
    function canForceWin(position) {
      if (winningMemo.has(position)) return winningMemo.get(position);

      for (const index of getLegalMoves(position)) {
        const next = nextPosition(position, index);
        if (!canForceWin(next)) {
          winningMemo.set(position, true);
          return true;
        }
      }

      winningMemo.set(position, false);
      return false;
    }

    // 序盤はモンテカルロ木探索を使い、探索量を一定に抑えます。
    // 盤面から乱数種を作るため、同じ局面なら異なる端末でも同じ手を選びます。
    function chooseMctsMove(position, legalMoves) {
      const numericPosition = Number(position);
      let randomState = (
        (numericPosition >>> 0) ^
        Math.floor(numericPosition / 0x100000000) ^
        0x9e3779b9
      ) >>> 0;
      if (randomState === 0) randomState = 0x6d2b79f5;

      function randomValue() {
        randomState ^= randomState << 13;
        randomState ^= randomState >>> 17;
        randomState ^= randomState << 5;
        return randomState >>> 0;
      }

      function makeNode(nodeMask, player, parent, move) {
        return {
          mask: nodeMask,
          player,
          parent,
          move,
          children: [],
          untriedMoves: getLegalMoves(nodeMask),
          visits: 0,
          rootWins: 0
        };
      }

      function selectChild(node) {
        let selected = null;
        let bestScore = -Infinity;
        for (const child of node.children) {
          const winRate = child.rootWins / child.visits;
          const exploitation = node.player === 0 ? winRate : 1 - winRate;
          const exploration = Math.sqrt(2 * Math.log(node.visits + 1) / child.visits);
          const score = exploitation + 1.41421356237 * exploration;
          if (score > bestScore) {
            bestScore = score;
            selected = child;
          }
        }
        return selected;
      }

      const rootNode = makeNode(position, 0, null, null);

      for (let simulation = 0; simulation < MCTS_SIMULATIONS; simulation += 1) {
        let node = rootNode;

        while (node.untriedMoves.length === 0 && node.children.length > 0) {
          node = selectChild(node);
        }

        if (node.untriedMoves.length > 0) {
          const moveIndex = randomValue() % node.untriedMoves.length;
          const move = node.untriedMoves.splice(moveIndex, 1)[0];
          const childMask = nextPosition(node.mask, move);
          const childNode = makeNode(childMask, 1 - node.player, node, move);
          node.children.push(childNode);
          node = childNode;
        }

        let rolloutMask = node.mask;
        let playerToMove = node.player;
        let winner = null;

        while (rolloutMask !== 0n) {
          const moves = getLegalMoves(rolloutMask);
          if (moves.length === 0) break;
          const move = moves[randomValue() % moves.length];
          rolloutMask = nextPosition(rolloutMask, move);
          if (rolloutMask === 0n) {
            winner = playerToMove;
            break;
          }
          playerToMove = 1 - playerToMove;
        }

        if (winner === null) winner = 1 - playerToMove;
        const rootWon = winner === 0;
        let backpropNode = node;
        while (backpropNode) {
          backpropNode.visits += 1;
          if (rootWon) backpropNode.rootWins += 1;
          backpropNode = backpropNode.parent;
        }
      }

      let bestChild = null;
      for (const child of rootNode.children) {
        if (!bestChild || child.visits > bestChild.visits ||
            (child.visits === bestChild.visits && child.rootWins / child.visits > bestChild.rootWins / bestChild.visits)) {
          bestChild = child;
        }
      }
      return bestChild ? bestChild.move : legalMoves[0];
    }

    function chooseComputerMove(position) {
      const legalMoves = getLegalMoves(position);
      if (legalMoves.length === 0) return null;

      // 完全探索できる終盤、または次の一手で終盤に入る場合は必勝手を優先します。
      for (const index of legalMoves) {
        const next = nextPosition(position, index);
        if (next === 0n) return index;
        if (countActive(next) <= EXACT_SOLVE_LIMIT && !canForceWin(next)) return index;
      }

      // 終盤で必勝手がなければ、合法手から決定的に選びます。
      if (countActive(position) <= EXACT_SOLVE_LIMIT + 4) return legalMoves[0];

      return chooseMctsMove(position, legalMoves);
    }

    function coordinate(index) {
      const row = Math.floor(index / COLS);
      const col = index % COLS;
      return `${COLUMN_NAMES[col]}${row + 1}`;
    }

    function render() {
      if (!root.isConnected) return;

      root.querySelectorAll('[data-mystery-action="mode"]').forEach(button => {
        const selected = button.dataset.value === mode;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
        button.disabled = phase === "playing";
      });
      root.querySelectorAll('[data-mystery-action="order"]').forEach(button => {
        const selected = button.dataset.value === playerOrder;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
        button.disabled = phase === "playing";
      });

      const status = root.querySelector(".mystery-status");
      const actions = root.querySelector(".mystery-actions");
      if (status) {
        status.textContent = statusMessage;
        status.classList.toggle("is-win", result === "player");
        status.classList.toggle("is-loss", result === "computer");
      }
      if (actions) {
        if (phase === "ready") {
          actions.innerHTML = `<button class="primary-button full-button" type="button" data-mystery-action="start">対局を始める</button>`;
        } else if (phase === "finished") {
          actions.innerHTML = `<button class="primary-button full-button" type="button" data-mystery-action="next">もう一度対局する</button>`;
        } else if (turn === "computer") {
          actions.innerHTML = `<p class="mystery-turn-message">コンピューターが操作しています。</p>`;
        } else {
          actions.innerHTML = `
            <form class="mystery-input-form" data-mystery-coordinate-form>
              <label for="mystery-coordinate-input">あなたの番です。座標を入力してください。</label>
              <div class="mystery-input-row">
                <input
                  class="mystery-coordinate-input"
                  id="mystery-coordinate-input"
                  name="coordinate"
                  type="text"
                  inputmode="text"
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  placeholder="A1"
                  aria-label="入力するマスの座標"
                >
                <button class="primary-button" type="submit">入力</button>
              </div>
            </form>`;
        }
      }
    }

    function finishRound(winner) {
      phase = "finished";
      turn = null;
      result = winner;

      if (winner === "player") {
        statusMessage = mode === "challenge" ? "あなたの勝ちです。クリアです。" : "あなたの勝ちです。";
        render();
        if (mode === "challenge") markCleared();
        return;
      }

      statusMessage = lastComputerMove === null
        ? "コンピューターの勝ちです。もう一度対局できます。"
        : `コンピューターは ${coordinate(lastComputerMove)} を選びました。コンピューターの勝ちです。`;
      render();
    }

    function runComputerTurn() {
      turn = "computer";
      statusMessage = "コンピューターが考えています。";
      render();

      computerTimer = window.setTimeout(() => {
        if (!root.isConnected || phase !== "playing") return;
        const move = chooseComputerMove(mask);
        if (move === null) {
          finishRound("player");
          return;
        }

        mask = nextPosition(mask, move);
        lastComputerMove = move;
        if (mask === 0n) {
          finishRound("computer");
          return;
        }

        turn = "player";
        statusMessage = `コンピューターは ${coordinate(move)} を選びました。あなたの番です。`;
        render();
      }, COMPUTER_DELAY_MS);
    }

    function startRound() {
      if (computerTimer) window.clearTimeout(computerTimer);
      mask = INITIAL_MASK;
      phase = "playing";
      turn = null;
      result = null;
      lastComputerMove = null;

      if (playerOrder === "second") {
        runComputerTurn();
      } else {
        turn = "player";
        statusMessage = "あなたの番です。残っているマスを1つ選んでください。";
        render();
      }
    }

    function nextRound() {
      if (computerTimer) window.clearTimeout(computerTimer);
      mask = INITIAL_MASK;
      phase = "ready";
      turn = null;
      result = null;
      lastComputerMove = null;
      statusMessage = "新しい対局を始めてください。";
      render();
    }

    function finishInvalidMove() {
      if (phase !== "playing" || turn !== "player") return;
      if (computerTimer) window.clearTimeout(computerTimer);
      phase = "finished";
      turn = null;
      result = "computer";
      statusMessage = "無効な手です、敗北しました";
      render();
    }

    function handlePlayerCoordinate(value) {
      if (phase !== "playing" || turn !== "player") return;

      const match = String(value).trim().toUpperCase().match(/^([A-F])([1-6])$/);
      if (!match) {
        finishInvalidMove();
        return;
      }

      const col = COLUMN_NAMES.indexOf(match[1]);
      const row = Number(match[2]) - 1;
      const index = row * COLS + col;

      // すでに消去されたマスを入力した場合も、その場で敗北とします。
      if ((mask & bitAt(index)) === 0n) {
        finishInvalidMove();
        return;
      }

      handlePlayerMove(index);
    }

    function handlePlayerMove(index) {
      if (phase !== "playing" || turn !== "player") return;
      if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT) return;
      if ((mask & bitAt(index)) === 0n) {
        finishInvalidMove();
        return;
      }

      mask = nextPosition(mask, index);
      if (mask === 0n) {
        finishRound("player");
        return;
      }
      runComputerTurn();
    }

    root.addEventListener("submit", event => {
      const form = event.target.closest("form[data-mystery-coordinate-form]");
      if (!form || !root.contains(form)) return;
      event.preventDefault();
      const input = form.querySelector('input[name="coordinate"]');
      handlePlayerCoordinate(input ? input.value : "");
    });

    root.addEventListener("click", event => {
      const actionButton = event.target.closest("button[data-mystery-action]");
      if (actionButton && root.contains(actionButton) && !actionButton.disabled) {
        const action = actionButton.dataset.mysteryAction;
        if (action === "mode" && phase !== "playing") {
          mode = actionButton.dataset.value;
          render();
        } else if (action === "order" && phase !== "playing") {
          playerOrder = actionButton.dataset.value;
          render();
        } else if (action === "start" && phase === "ready") {
          startRound();
        } else if (action === "next" && phase === "finished") {
          nextRound();
        }
        return;
      }

    });

    render();
  }
};
