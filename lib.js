"use strict";
var Viewer = (function () {
  var MAX_CLOSE_AFTER = 86400;
  var LOAD_TIMEOUT_MS = 30000;
  var APP_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
  var ERROR_CLOSE_AFTER_MS = 60000;
  var CONNECT_ERRORS = [-7, -100, -101, -102, -104, -105, -106, -109, -118, -137, -312];

  function decode(raw) {
    if (raw === undefined || raw === null || raw === "") return {};
    if (typeof raw !== "string") return raw;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function parseReturnApp(p) {
    if (p.return_app === undefined || p.return_app === null || p.return_app === "") return { value: null };
    if (typeof p.return_app !== "string" || !APP_ID.test(p.return_app)) {
      return { error: "return_app must be a webOS app ID, like com.webos.app.livetv." };
    }
    return { value: p.return_app };
  }

  function parseParams(raw) {
    var p = decode(raw);
    if (!p || typeof p !== "object") return { error: "The launch params aren't valid JSON.", returnApp: null };
    var returnApp = parseReturnApp(p);
    var result = parseUrlAndTimer(p);
    result.returnApp = returnApp.value || null;
    if (returnApp.error && !result.error) result.error = returnApp.error;
    return result;
  }

  function parseUrlAndTimer(p) {
    if (typeof p.url !== "string" || p.url.trim() === "") {
      return { error: 'No url was given. Launch this app with params like {"url": "http://example.lan/"}.' };
    }
    var url;
    try {
      url = new URL(p.url.trim());
    } catch (e) {
      return { error: "This isn't a valid web address: " + p.url };
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { error: "Only http and https addresses can be shown, not " + url.protocol };
    }
    var closeAfter = null;
    if (p.close_after !== undefined && p.close_after !== null && p.close_after !== "") {
      closeAfter = Number(p.close_after);
      if (!isFinite(closeAfter) || closeAfter <= 0 || closeAfter > MAX_CLOSE_AFTER) {
        return { error: "close_after must be a number of seconds from 1 to " + MAX_CLOSE_AFTER + "." };
      }
    }
    return { url: url.href, closeAfter: closeAfter };
  }

  function loadErrorMessage(code, url) {
    if (code === -27) {
      return "The site at " + url + " doesn't allow other apps to show it (X-Frame-Options or a " +
        "Content-Security-Policy frame-ancestors rule). Allow framing on that site to show it here.";
    }
    if (CONNECT_ERRORS.indexOf(code) !== -1) {
      return "The TV couldn't connect to " + url + " (error " + code + "). Check that the TV's network can reach it.";
    }
    if (code >= 400) return "The site returned HTTP " + code + " for " + url + ".";
    return "The page didn't load (error " + code + "): " + url;
  }

  function launchParams(win) {
    var system = win.webOSSystem || win.PalmSystem;
    return system ? system.launchParams : undefined;
  }

  return {
    parseParams: parseParams,
    loadErrorMessage: loadErrorMessage,
    launchParams: launchParams,
    LOAD_TIMEOUT_MS: LOAD_TIMEOUT_MS,
    ERROR_CLOSE_AFTER_MS: ERROR_CLOSE_AFTER_MS
  };
})();

if (typeof module !== "undefined") module.exports = Viewer;
