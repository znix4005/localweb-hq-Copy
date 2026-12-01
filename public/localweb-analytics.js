(function () {
  "use strict";
  var script = document.currentScript;
  if (!script) return;
  var trackingId = script.getAttribute("data-site-id");
  if (!trackingId) return;
  var endpoint;
  try { endpoint = new URL("/api/analytics/collect", script.src).toString(); }
  catch { return; }
  var payload = JSON.stringify({
    trackingId: trackingId,
    path: window.location.pathname.slice(0, 500),
    referrer: document.referrer || ""
  });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(endpoint, new Blob([payload], { type: "text/plain" }));
    } else {
      fetch(endpoint, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "text/plain" }, body: payload }).catch(function () {});
    }
  } catch {}
})();
