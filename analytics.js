/*
 * 匿名アクセス解析（GoatCounter）
 *
 * 有効化するには GOATCOUNTER_ENDPOINT に、GoatCounterで発行された
 * https://<site-code>.goatcounter.com/count を設定してください。
 * 空欄の間は外部通信を行わず、サイトの通常機能にも影響しません。
 */
(() => {
  const GOATCOUNTER_ENDPOINT = "https://reefspark111.goatcounter.com/count";
  const CLEAR_RECORDED_KEY = "schoolTreasureAnalyticsAllClear_v1";

  let clearEventPending = false;
  let clearEventSentThisPage = false;

  function wasClearEventRecorded() {
    try {
      return localStorage.getItem(CLEAR_RECORDED_KEY) === "done";
    } catch (error) {
      return false;
    }
  }

  function markClearEventRecorded() {
    try {
      localStorage.setItem(CLEAR_RECORDED_KEY, "done");
    } catch (error) {
      // localStorageが使えない場合も、このページ内での重複送信は防ぎます。
    }
  }

  function sendPendingClearEvent() {
    if (!clearEventPending || clearEventSentThisPage) return;

    const counter = window.goatcounter;
    if (!counter || typeof counter.count !== "function") return;

    if (wasClearEventRecorded()) {
      clearEventPending = false;
      return;
    }

    try {
      counter.count({
        path: "all-clear",
        title: "全7課題クリア",
        event: true
      });
      clearEventPending = false;
      clearEventSentThisPage = true;
      markClearEventRecorded();
    } catch (error) {
      console.warn("クリア数を記録できませんでした。", error);
    }
  }

  // script.jsから呼び出すための関数。計測スクリプトの読み込み前でも待機します。
  window.schoolTreasureAnalytics = {
    recordAllClear: function () {
      if (clearEventSentThisPage || wasClearEventRecorded()) return;
      clearEventPending = true;
      sendPendingClearEvent();
    }
  };

  // サイト専用URLが未設定の場合は、解析スクリプトを読み込みません。
  if (!GOATCOUNTER_ENDPOINT) return;

  const tracker = document.createElement("script");
  tracker.async = true;
  tracker.src = "https://gc.zgo.at/count.js";
  tracker.setAttribute("data-goatcounter", GOATCOUNTER_ENDPOINT);
  // このサイトは1ページ構成なので、問題番号やURLのヒント文字列は送らず "/" に統一します。
  tracker.setAttribute("data-goatcounter-settings", '{"path":"/"}');
  tracker.addEventListener("load", sendPendingClearEvent);
  tracker.addEventListener("error", () => {
    console.warn("アクセス解析スクリプトを読み込めませんでした。");
  });
  document.head.appendChild(tracker);
})();
