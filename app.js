"use strict";
(function () {
  var page = document.getElementById("page");
  var error = document.getElementById("error");
  var message = document.getElementById("message");
  var focusTarget = document.getElementById("focus");
  var closeTimer = null;
  var loadTimer = null;

  function close() {
    window.close();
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
    holdFocus();
  }

  function show(raw) {
    clearTimers();
    var params = Viewer.parseParams(raw);
    if (params.error) {
      showError(params.error);
      return;
    }
    error.hidden = true;
    page.hidden = false;
    page.src = params.url;
    loadTimer = setTimeout(function () {
      showError("The page didn't load within " + Viewer.LOAD_TIMEOUT_MS / 1000 + " seconds: " + params.url);
    }, Viewer.LOAD_TIMEOUT_MS);
    if (params.closeAfter) closeTimer = setTimeout(close, params.closeAfter * 1000);
    holdFocus();
  }

  page.addEventListener("load", function () {
    clearTimeout(loadTimer);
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
  document.addEventListener("webOSRelaunch", function (e) {
    show(e.detail !== undefined ? e.detail : Viewer.launchParams(window));
  });

  show(Viewer.launchParams(window));
})();
