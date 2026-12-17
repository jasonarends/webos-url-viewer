"use strict";
var Viewer = (function () {
  var MAX_CLOSE_AFTER = 86400;
  var LOAD_TIMEOUT_MS = 30000;

  function decode(raw) {
    if (raw === undefined || raw === null || raw === "") return {};
    if (typeof raw !== "string") return raw;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function parseParams(raw) {
    var p = decode(raw);
    if (!p || typeof p !== "object") return { error: "The launch params aren't valid JSON." };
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

  function launchParams(win) {
    var system = win.webOSSystem || win.PalmSystem;
    return system ? system.launchParams : undefined;
  }

  return { parseParams: parseParams, launchParams: launchParams, LOAD_TIMEOUT_MS: LOAD_TIMEOUT_MS };
})();

if (typeof module !== "undefined") module.exports = Viewer;
