(() => {
  "use strict";

  const match = window.location.pathname.match(/\/extra-sites\/(site-[1-4])\//);
  if (!match) return;

  const siteId = match[1];
  const endpoint = "https://reefspark111.goatcounter.com/count";
  const paths = {
    "site-1": "/extra-sites/site-1/",
    "site-2": "/extra-sites/site-2/",
    "site-3": "/extra-sites/site-3/",
    "site-4": "/extra-sites/site-4/"
  };
  const labels = {
    "site-1": "宝探し1 正解",
    "site-2": "宝探し2 正解",
    "site-3": "宝探し3 正解",
    "site-4": "宝探し4 到達"
  };

  const pendingEvents = new Map();

  function wasRecorded(eventName) {
    try {
      return localStorage.getItem("extraTreasureAnalytics_" + eventName + "_v1") === "done";
    } catch (error) {
      return false;
    }
  }

  function markRecorded(eventName) {
    try {
      localStorage.setItem("extraTreasureAnalytics_" + eventName + "_v1", "done");
    } catch (error) {
      // 保存できない端末ではGoatCounterのセッション単位の集計に任せます。
    }
  }

  function flushEvents() {
    if (!window.goatcounter || typeof window.goatcounter.count !== "function") return;

    for (const [eventName, title] of pendingEvents) {
      if (wasRecorded(eventName)) {
        pendingEvents.delete(eventName);
        continue;
      }

      try {
        window.goatcounter.count({
          path: eventName,
          title,
          event: true
        });
        markRecorded(eventName);
        pendingEvents.delete(eventName);
      } catch (error) {
        console.warn("イベントを記録できませんでした。", error);
      }
    }
  }

  function recordOnce(eventName, title) {
    if (wasRecorded(eventName) || pendingEvents.has(eventName)) return;
    pendingEvents.set(eventName, title);
    flushEvents();
  }

  window.siteTreasureAnalytics = {
    recordCorrectOnce: function () {
      if (siteId === "site-1" || siteId === "site-2" || siteId === "site-3") {
        recordOnce(siteId + "-correct", labels[siteId]);
      }
    }
  };

  const tracker = document.createElement("script");
  tracker.async = true;
  tracker.src = "https://gc.zgo.at/count.js";
  tracker.setAttribute("data-goatcounter", endpoint);
  tracker.setAttribute("data-goatcounter-settings", JSON.stringify({
    path: paths[siteId]
  }));
  tracker.addEventListener("load", flushEvents);
  tracker.addEventListener("error", function () {
    console.warn("GoatCounterを読み込めませんでした。広告ブロッカー等で遮断されていないか確認してください。");
  });
  document.head.appendChild(tracker);

  // サイト4への到達は、同じブラウザからは初回だけイベントとして記録します。
  if (siteId === "site-4") {
    recordOnce("site-4-reached", labels[siteId]);
  }
})();
