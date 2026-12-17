"use strict";
(function () {
  var page = document.getElementById("page");
  var error = document.getElementById("error");
  var message = document.getElementById("message");
  var focusTarget = document.getElementById("focus");
  var returnApp = null;
  var closeTimer = null;
  var loadTimer = null;
  var shownUrl = "";

  function close() {
    if (!returnApp || typeof PalmServiceBridge === "undefined") {
      window.close();
      return;
    }
    var bridge = new PalmServiceBridge();
    bridge.onservicecallback = function () {
      window.close();
    };
    bridge.call("luna://com.webos.applicationManager/launch", JSON.stringify({ id: returnApp }));
  }

  function holdFocus() {
    focusTarget.focus();
  }

  function clearTimers() {
    clearTimeout(closeTimer);
    clearTimeout(loadTimer);
  }

  function showError(text) {
    clearTimers();
    page.hidden = true;
    page.removeAttribute("src");
    message.textContent = text;
    error.hidden = false;
    closeTimer = setTimeout(close, Viewer.ERROR_CLOSE_AFTER_MS);
    holdFocus();
  }

  function show(raw) {
    clearTimers();
    var params = Viewer.parseParams(raw);
    returnApp = params.returnApp || null;
    if (params.error) {
      showError(params.error);
      return;
    }
    error.hidden = true;
    page.classList.remove("loaded");
    page.hidden = false;
    shownUrl = params.url;
    page.src = params.url;
    loadTimer = setTimeout(function () {
      showError("The page didn't load within " + Viewer.LOAD_TIMEOUT_MS / 1000 + " seconds: " + params.url);
    }, Viewer.LOAD_TIMEOUT_MS);
    if (params.closeAfter) closeTimer = setTimeout(close, params.closeAfter * 1000);
    holdFocus();
  }

  page.addEventListener("load", function () {
    clearTimeout(loadTimer);
    page.classList.add("loaded");
    holdFocus();
  });
  window.addEventListener("blur", function () {
    setTimeout(holdFocus, 0);
  });
  document.addEventListener("keydown", function (e) {
    e.preventDefault();
    close();
  }, true);
  document.addEventListener("click", close, true);
  document.addEventListener("webOSLoadError", function (e) {
    showError(Viewer.loadErrorMessage(e.detail && e.detail.errorCode, shownUrl));
  });
  document.addEventListener("webOSRelaunch", function (e) {
    show(e.detail !== undefined ? e.detail : Viewer.launchParams(window));
  });

  var system = window.webOSSystem || window.PalmSystem;
  if (system && system.setLoadErrorPolicy) system.setLoadErrorPolicy("event");
  show(Viewer.launchParams(window));
})();
