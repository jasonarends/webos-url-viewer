"use strict";
var Viewer = (function () {
  var MAX_CLOSE_AFTER = 86400;
  var APP_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
  var ORIGIN = /^https?:\/\/[A-Za-z0-9.-]+(:[0-9]+)?$/;
  var WHOLE_SECONDS = /^[0-9]+$/;
  var ERROR_CLOSE_AFTER_MS = 60000;
  var PROMPT_CLOSE_AFTER_MS = 60000;
  var BLOCKED_BY_CSP = -30;
  var FRAMING_REFUSED = -27;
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

  function isBlank(value) {
    return value === undefined || value === null || value === "";
  }

  function parseReturnApp(value) {
    if (isBlank(value)) return { value: null };
    if (typeof value !== "string" || !APP_ID.test(value)) {
      return { error: "return_app must be a webOS app ID, like com.webos.app.livetv." };
    }
    return { value: value };
  }

  function parseCloseAfter(value) {
    if (isBlank(value)) return { value: null };
    var text = typeof value === "number" || typeof value === "string" ? String(value).trim() : "";
    var seconds = WHOLE_SECONDS.test(text) ? Number(text) : NaN;
    if (!(seconds >= 1 && seconds <= MAX_CLOSE_AFTER)) {
      return { error: "close_after must be a whole number of seconds from 1 to " + MAX_CLOSE_AFTER + "." };
    }
    return { value: seconds };
  }

  function parseUrl(value) {
    if (typeof value !== "string" || value.trim() === "") {
      return { error: 'No url was given. Launch this app with params like {"url": "http://example.lan/"}.' };
    }
    var url;
    try {
      url = new URL(value.trim());
    } catch (e) {
      return { error: "That isn't a valid web address." };
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { error: "Only http and https addresses can be shown, not " + url.protocol };
    }
    if (!ORIGIN.test(url.origin)) {
      return { error: url.host + " can't be approved on this TV. Use a host name without underscores, or an IPv4 " +
        "address." };
    }
    return { value: url.href };
  }

  /**
   * Parses launch params into the page to show.
   *
   * @param {*} raw The launch params, as an object or a JSON string.
   * @return {{url: string, closeAfter: ?number, returnApp: ?string, error: (string|undefined)}}
   *     The page, seconds to show it, and app to return to. On a problem, error says what is wrong; returnApp
   *     is still set when it was valid, so the error screen can return to it.
   */
  function parseParams(raw) {
    var p = decode(raw);
    if (!p || typeof p !== "object") return { error: "The launch params aren't valid JSON.", returnApp: null };
    var returnApp = parseReturnApp(p.return_app);
    var url = parseUrl(p.url);
    var closeAfter = parseCloseAfter(p.close_after);
    var error = url.error || closeAfter.error || returnApp.error;
    var result = { url: url.value, closeAfter: closeAfter.value, returnApp: returnApp.value };
    if (error) return { error: error, returnApp: result.returnApp };
    return result;
  }

  /**
   * Returns true if the app was opened without a url, as from the launcher; false otherwise.
   *
   * @param {*} raw The launch params, as an object or a JSON string.
   * @return {boolean} Whether to show the approved-sites screen.
   */
  function isSettingsLaunch(raw) {
    var p = decode(raw);
    return !!p && typeof p === "object" && p.url === undefined;
  }

  function hostOf(url) {
    try {
      return new URL(url).host || "the site";
    } catch (e) {
      return "the site";
    }
  }

  /**
   * Returns the message for a page that failed to load.
   *
   * @param {number} code The webOS load error code, or an HTTP status of 400 or more.
   * @param {string} url The page's address. Only its host is shown.
   * @return {string} A message that names the host, never the path or query.
   */
  function loadErrorMessage(code, url) {
    var host = hostOf(url);
    if (code === FRAMING_REFUSED) {
      return host + " doesn't let other apps show its pages. Its X-Frame-Options or Content-Security-Policy " +
        "setting has to allow framing.";
    }
    if (code === BLOCKED_BY_CSP) {
      return "The page tried to open another site, and that site isn't approved on this TV.";
    }
    if (CONNECT_ERRORS.indexOf(code) !== -1) {
      return "The TV couldn't connect to " + host + " (error " + code + ").";
    }
    if (code >= 400) return host + " returned HTTP error " + code + ".";
    return "The page from " + host + " didn't load (error " + code + ").";
  }

  function launchParams(win) {
    var system = win.webOSSystem || win.PalmSystem;
    return system ? system.launchParams : undefined;
  }

  /**
   * Returns the origin of an http or https address, like http://example.lan:8123.
   *
   * @param {string} url An address that parseParams accepted.
   * @return {string} The scheme, host and port.
   */
  function originOf(url) {
    return new URL(url).origin;
  }

  /**
   * Reads the approved origins from storage.
   *
   * @param {?string} raw The stored JSON, or null when nothing is stored.
   * @return {!Array<string>} The distinct, well-formed origins; anything else is dropped.
   */
  function parseApproved(raw) {
    var list;
    try {
      list = JSON.parse(raw);
    } catch (e) {
      return [];
    }
    if (!Array.isArray(list)) return [];
    return list.filter(function (origin, i) {
      return typeof origin === "string" && ORIGIN.test(origin) && list.indexOf(origin) === i;
    });
  }

  /**
   * Returns the Content-Security-Policy that lets frames load only the approved origins.
   *
   * @param {!Array<string>} origins Origins from parseApproved.
   * @return {string} A frame-src policy; with no origins, it blocks every frame.
   */
  function frameSrcPolicy(origins) {
    return "frame-src " + (origins.length ? origins.join(" ") : "'none'");
  }

  return {
    parseParams: parseParams,
    isSettingsLaunch: isSettingsLaunch,
    loadErrorMessage: loadErrorMessage,
    launchParams: launchParams,
    originOf: originOf,
    parseApproved: parseApproved,
    frameSrcPolicy: frameSrcPolicy,
    ERROR_CLOSE_AFTER_MS: ERROR_CLOSE_AFTER_MS,
    PROMPT_CLOSE_AFTER_MS: PROMPT_CLOSE_AFTER_MS
  };
})();

if (typeof module !== "undefined") module.exports = Viewer;
