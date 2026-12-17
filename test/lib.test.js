"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Viewer = require("../lib.js");

test("parseParams accepts an object with an http url", () => {
  assert.deepEqual(Viewer.parseParams({ url: "http://example.lan/page" }),
    { url: "http://example.lan/page", closeAfter: null, returnApp: null });
});

test("parseParams accepts a JSON string, as PalmSystem.launchParams gives it", () => {
  assert.deepEqual(Viewer.parseParams('{"url":"https://example.com","close_after":90}'),
    { url: "https://example.com/", closeAfter: 90, returnApp: null });
});

test("parseParams accepts close_after as a numeric string", () => {
  assert.equal(Viewer.parseParams({ url: "http://a.lan", close_after: "45" }).closeAfter, 45);
});

test("parseParams reports a missing url", () => {
  for (const raw of [undefined, null, "", "{}", {}, { url: "  " }, { url: 5 }]) {
    assert.match(Viewer.parseParams(raw).error, /No url was given/, JSON.stringify(raw));
  }
});

test("parseParams reports params that aren't JSON", () => {
  assert.match(Viewer.parseParams("{url").error, /aren't valid JSON/);
  assert.match(Viewer.parseParams("42").error, /aren't valid JSON/);
});

test("parseParams rejects addresses that aren't http or https", () => {
  assert.match(Viewer.parseParams({ url: "not a url" }).error, /isn't a valid web address/);
  assert.match(Viewer.parseParams({ url: "file:///etc/passwd" }).error, /Only http and https/);
  assert.match(Viewer.parseParams({ url: "javascript:alert(1)" }).error, /Only http and https/);
});

test("parseParams rejects close_after outside 1 to 86400 seconds", () => {
  for (const close_after of [0, -5, 86401, "soon", Infinity]) {
    assert.match(Viewer.parseParams({ url: "http://a.lan", close_after }).error, /close_after must be/,
      String(close_after));
  }
});

test("launchParams prefers webOSSystem and falls back to PalmSystem", () => {
  assert.equal(Viewer.launchParams({ webOSSystem: { launchParams: "a" }, PalmSystem: { launchParams: "b" } }), "a");
  assert.equal(Viewer.launchParams({ PalmSystem: { launchParams: "b" } }), "b");
  assert.equal(Viewer.launchParams({}), undefined);
});

test("parseParams keeps a valid return_app", () => {
  assert.equal(Viewer.parseParams({ url: "http://a.lan", return_app: "com.webos.app.livetv" }).returnApp,
    "com.webos.app.livetv");
});

test("parseParams rejects a return_app that isn't an app ID", () => {
  for (const return_app of ["com.app; rm -rf", "../x", 5, " com.x"]) {
    assert.match(Viewer.parseParams({ url: "http://a.lan", return_app }).error, /return_app must be/,
      String(return_app));
  }
});

test("parseParams keeps return_app when the url is bad, so the error screen can still return", () => {
  const r = Viewer.parseParams({ url: "ftp://x", return_app: "com.webos.app.livetv" });
  assert.match(r.error, /Only http and https/);
  assert.equal(r.returnApp, "com.webos.app.livetv");
});

test("loadErrorMessage explains a page that refuses to be framed", () => {
  assert.match(Viewer.loadErrorMessage(-27, "https://github.com/"), /doesn't allow other apps to show it/);
});

test("loadErrorMessage explains connection failures, HTTP errors and other codes", () => {
  assert.match(Viewer.loadErrorMessage(-102, "http://a.lan/"), /couldn't connect to http:\/\/a.lan\/ \(error -102\)/);
  assert.match(Viewer.loadErrorMessage(-105, "http://a.lan/"), /couldn't connect/);
  assert.match(Viewer.loadErrorMessage(404, "http://a.lan/"), /returned HTTP 404/);
  assert.match(Viewer.loadErrorMessage(-3, "http://a.lan/"), /didn't load \(error -3\)/);
  assert.match(Viewer.loadErrorMessage(undefined, "http://a.lan/"), /didn't load/);
});
