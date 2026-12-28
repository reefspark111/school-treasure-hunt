(() => {
  "use strict";

  const config = window.SITE_CONFIG;
  const root = document.getElementById("site-app");

  if (!config || !root) {
    if (root) root.textContent = "サイト設定を読み込めませんでした。";
    return;
  }

  const escapeText = (value) => String(value ?? "");
  const createImageArea = (src, alt, placeholder) => {
    const area = document.createElement("div");
    area.className = "image-area";
    const fallback = document.createElement("div");
    fallback.className = "image-placeholder";
    fallback.textContent = placeholder;
    area.appendChild(fallback);

    if (src) {
      const image = document.createElement("img");
      image.alt = alt || "";
      image.onload = () => fallback.remove();
      image.onerror = () => image.remove();
      image.src = src;
      area.appendChild(image);
    }
    return area;
  };

  const questionView = document.getElementById("question-view");
  const successView = document.getElementById("success-view");
  const questionTitle = document.getElementById("question-title");
  const questionText = document.getElementById("question-text");
  const questionImage = document.getElementById("question-image");
  const successTitle = document.getElementById("success-title");
  const successImage = document.getElementById("success-image");
  const successMessage = document.getElementById("success-message");
  const form = document.getElementById("answer-form");
  const input = document.getElementById("answer");
  const submit = document.getElementById("submit-answer");
  const status = document.getElementById("status");

  document.title = config.siteTitle || "宝探し";
  document.getElementById("header-title").textContent = config.siteTitle || "宝探し";
  questionTitle.textContent = config.questionHeading || "問題";
  questionText.textContent = escapeText(config.questionText || "ここに問題文を入力してください。");
  questionImage.appendChild(createImageArea(
    config.questionImage || "images/question.webp",
    config.questionImageAlt || "問題画像",
    "問題画像をここに追加してください。"
  ));

  successTitle.textContent = config.successHeading || "正解";
  successImage.appendChild(createImageArea(
    config.successImage || "images/success.webp",
    config.successImageAlt || "正解後の画像",
    "正解後の画像をここに追加してください。"
  ));
  successMessage.textContent = escapeText(
    config.successMessage || "正解！ここにメッセージを入力してください。"
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";
    status.classList.remove("success");

    const answer = input.value.trim();
    if (!answer) {
      status.textContent = "答えを入力してください。";
      input.focus();
      return;
    }

    const endpoint = config.answerApiUrl;
    if (!endpoint || !/^https:\/\//i.test(endpoint) || endpoint.includes("YOUR-WORKER-NAME")) {
      status.textContent = "正解判定サーバーの接続先がまだ設定されていません。";
      return;
    }

    submit.disabled = true;
    submit.textContent = "確認中…";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        mode: "cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteId: config.siteId, answer })
      });

      if (!response.ok) {
        if (response.status === 503) {
          throw new Error("このサイトの正解がサーバーにまだ登録されていません。");
        }
        throw new Error("正解判定サーバーに接続できませんでした。");
      }

      const result = await response.json();
      if (!result || typeof result.correct !== "boolean") {
        throw new Error("正解判定サーバーから正しい応答がありませんでした。");
      }

      if (result.correct) {
        if (window.siteTreasureAnalytics && typeof window.siteTreasureAnalytics.recordCorrectOnce === "function") {
          window.siteTreasureAnalytics.recordCorrectOnce();
        }
        questionView.hidden = true;
        successView.hidden = false;
        window.scrollTo({ top: 0, behavior: "instant" });
      } else {
        status.textContent = config.incorrectMessage || "答えが違うようです。もう一度考えてみよう。";
        input.select();
      }
    } catch (error) {
      status.textContent = error.message || "正解判定中にエラーが発生しました。";
    } finally {
      submit.disabled = false;
      submit.textContent = "答えを送信";
    }
  });
})();
