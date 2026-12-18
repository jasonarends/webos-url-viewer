"use strict";
(function () {
  var APPROVED_KEY = "approvedOrigins";
  var PENDING_PARAMS_KEY = "pendingParams";
  var REMOVED_SITE_KEY = "removedSite";
  var RETURN_FALLBACK_MS = 3000;
  var KEY = { ENTER: 13, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, BACK: 461 };

  function byId(id) {
    return document.getElementById(id);
  }

  var page = byId("page");
  var loading = byId("loading");
  var error = byId("error");
  var message = byId("message");
  var prompt = byId("prompt");
  var sites = byId("sites");
  var focusTarget = byId("focus");
  var system = window.webOSSystem || window.PalmSystem;
  var approved = Viewer.parseApproved(localStorage.getItem(APPROVED_KEY));
  var returnApp = null;
  var closeTimer = null;
  var screenTimeoutMs = 0;
  var shownUrl = "";
  var closing = false;
  var returnBridge = null;
  var buttons = [];
  var focused = 0;

  function lockFramesToApproved() {
    var policy = document.createElement("meta");
    policy.httpEquiv = "Content-Security-Policy";
    policy.content = Viewer.frameSrcPolicy(approved);
    document.head.appendChild(policy);
  }

  function close() {
    if (closing) return;
    closing = true;
    clearTimeout(closeTimer);
    if (!returnApp || typeof PalmServiceBridge === "undefined") {
      window.close();
      return;
    }
    returnBridge = new PalmServiceBridge();
    returnBridge.onservicecallback = function () {
      window.close();
    };
    returnBridge.call("luna://com.webos.applicationManager/launch", JSON.stringify({ id: returnApp }));
    setTimeout(function () {
      window.close();
    }, RETURN_FALLBACK_MS);
  }

  function holdFocus() {
    if (buttons.length) buttons[focused].focus();
    else focusTarget.focus();
  }

  function restartCloseTimer(ms) {
    clearTimeout(closeTimer);
    if (ms) closeTimer = setTimeout(close, ms);
  }

  function hideAll() {
    clearTimeout(closeTimer);
    page.hidden = true;
    page.removeAttribute("src");
    loading.hidden = true;
    error.hidden = true;
    prompt.hidden = true;
    sites.hidden = true;
    buttons = [];
    focused = 0;
    screenTimeoutMs = 0;
  }

  function showScreen(screen, screenButtons, timeoutMs) {
    hideAll();
    screen.hidden = false;
    buttons = screenButtons;
    screenTimeoutMs = timeoutMs;
    restartCloseTimer(timeoutMs);
    holdFocus();
  }

  function showError(text) {
    message.textContent = text;
    showScreen(error, [], Viewer.ERROR_CLOSE_AFTER_MS);
  }

  function saveApproved() {
    localStorage.setItem(APPROVED_KEY, JSON.stringify(approved));
  }

  function approveAndReload(origin, raw) {
    approved.push(origin);
    saveApproved();
    sessionStorage.setItem(PENDING_PARAMS_KEY, typeof raw === "string" ? raw : JSON.stringify(raw));
    location.reload();
  }

  function showPrompt(origin, raw) {
    byId("prompt-origin").textContent = origin;
    byId("prompt-http").hidden = origin.indexOf("https:") === 0;
    byId("allow").onclick = function () {
      approveAndReload(origin, raw);
    };
    byId("deny").onclick = close;
    showScreen(prompt, [byId("deny"), byId("allow")], Viewer.PROMPT_CLOSE_AFTER_MS);
  }

  function showSites(removed, index) {
    var list = byId("sites-list");
    list.textContent = "";
    byId("sites-intro").textContent = approved.length
      ? "Only these sites can show pages on this TV. To remove one, select it and press OK."
      : "No sites are approved yet. The first time a site is sent to this TV, you'll be asked whether to allow it.";
    var siteButtons = approved.map(function (origin) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = origin;
      button.onclick = function () {
        approved = approved.filter(function (o) {
          return o !== origin;
        });
        saveApproved();
        sessionStorage.setItem(REMOVED_SITE_KEY, JSON.stringify({ origin: origin, index: siteButtons.indexOf(button) }));
        sessionStorage.setItem(PENDING_PARAMS_KEY, "{}");
        location.reload();
      };
      list.appendChild(button);
      return button;
    });
    var notice = byId("sites-notice");
    notice.textContent = removed ? "Removed " + removed + ". It will ask again next time." : "";
    notice.hidden = !removed;
    showScreen(sites, siteButtons, Viewer.PROMPT_CLOSE_AFTER_MS);
    focused = Math.max(0, Math.min(index || 0, siteButtons.length - 1));
    holdFocus();
  }

  function showPage(params) {
    hideAll();
    shownUrl = params.url;
    page.classList.remove("loaded");
    loading.hidden = false;
    page.hidden = false;
    page.src = params.url;
    if (params.closeAfter) restartCloseTimer(params.closeAfter * 1000);
    holdFocus();
  }

  function show(raw) {
    if (Viewer.isSettingsLaunch(raw)) {
      var removed = JSON.parse(sessionStorage.getItem(REMOVED_SITE_KEY)) || {};
      sessionStorage.removeItem(REMOVED_SITE_KEY);
      showSites(removed.origin, removed.index);
      return;
    }
    var params = Viewer.parseParams(raw);
    if (params.returnApp) returnApp = params.returnApp;
    if (params.error) {
      showError(params.error);
      return;
    }
    var origin = Viewer.originOf(params.url);
    if (approved.indexOf(origin) === -1) showPrompt(origin, raw);
    else showPage(params);
  }

  function moveFocus(step) {
    focused = (focused + step + buttons.length) % buttons.length;
    holdFocus();
  }

  function onScreenKey(code) {
    if (code === KEY.BACK) close();
    else if (code === KEY.LEFT || code === KEY.UP) moveFocus(-1);
    else if (code === KEY.RIGHT || code === KEY.DOWN) moveFocus(1);
    else if (code === KEY.ENTER) buttons[focused].click();
    restartCloseTimer(screenTimeoutMs);
  }

  page.addEventListener("load", function () {
    page.classList.add("loaded");
    loading.hidden = true;
    holdFocus();
  });
  window.addEventListener("blur", function () {
    setTimeout(holdFocus, 0);
  });
  document.addEventListener("keydown", function (e) {
    e.preventDefault();
    if (buttons.length) onScreenKey(e.keyCode);
    else close();
  }, true);
  document.addEventListener("click", function (e) {
    if (buttons.indexOf(e.target) === -1) close();
  }, true);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) return;
    hideAll();
    if (!closing) {
      closing = true;
      window.close();
    }
  });
  document.addEventListener("webOSLoadError", function (e) {
    showError(Viewer.loadErrorMessage(e.detail && e.detail.errorCode, shownUrl));
  });
  document.addEventListener("webOSRelaunch", function (e) {
    if (system && system.activate) system.activate();
    show(e.detail !== undefined ? e.detail : Viewer.launchParams(window));
  });

  lockFramesToApproved();
  if (system && system.setLoadErrorPolicy) system.setLoadErrorPolicy("event");
  var pending = sessionStorage.getItem(PENDING_PARAMS_KEY);
  sessionStorage.removeItem(PENDING_PARAMS_KEY);
  show(pending !== null ? pending : Viewer.launchParams(window));
})();
