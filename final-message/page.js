(() => {
  "use strict";

  const messageElement = document.getElementById("page-message");
  const configuredMessage = window.FINAL_MESSAGE_CONFIG?.message;

  // 設定が読み込めない場合も、ページの構造を崩さず案内を表示します。
  messageElement.textContent =
    typeof configuredMessage === "string" && configuredMessage.trim()
      ? configuredMessage
      : "メッセージはまだ設定されていません。";
})();
