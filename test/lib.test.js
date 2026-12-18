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
  for (const close_after of [0, -5, 86401, "soon", Infinity, 0.5, "1.5", true, [30], {}]) {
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
  assert.match(Viewer.loadErrorMessage(-27, "https://github.com/"), /github.com doesn't let other apps show/);
});

test("loadErrorMessage explains a navigation to a site that isn't approved", () => {
  assert.match(Viewer.loadErrorMessage(-30, "http://a.lan/"), /isn't approved on this TV/);
});

test("loadErrorMessage explains connection failures, HTTP errors and other codes", () => {
  assert.match(Viewer.loadErrorMessage(-102, "http://a.lan/"), /couldn't connect to a.lan \(error -102\)/);
  assert.match(Viewer.loadErrorMessage(-105, "http://a.lan/"), /couldn't connect/);
  assert.match(Viewer.loadErrorMessage(404, "http://a.lan/"), /a.lan returned HTTP error 404/);
  assert.match(Viewer.loadErrorMessage(-3, "http://a.lan/"), /didn't load \(error -3\)/);
  assert.match(Viewer.loadErrorMessage(undefined, "http://a.lan/"), /didn't load/);
});

test("loadErrorMessage shows only the host, never the path or query that may hold a token", () => {
  const url = "http://user:pw@ha.lan:8123/dash/secret-path?auth=TOKEN#frag";
  for (const code of [-27, -102, 404, -3]) {
    const text = Viewer.loadErrorMessage(code, url);
    assert.match(text, /ha\.lan:8123/, String(code));
    for (const leak of ["TOKEN", "secret-path", "pw", "frag"]) assert.ok(!text.includes(leak), code + " leaks " + leak);
  }
  assert.match(Viewer.loadErrorMessage(-102, "not a url"), /the site/);
});

test("parseParams error for a bad address doesn't echo the address", () => {
  assert.ok(!Viewer.parseParams({ url: "http//x?auth=TOKEN" }).error.includes("TOKEN"));
});

test("isSettingsLaunch is true only when the params have no url key", () => {
  for (const raw of [undefined, null, "", "{}", {}, { displayAffinity: 0 }]) {
    assert.equal(Viewer.isSettingsLaunch(raw), true, JSON.stringify(raw));
  }
  for (const raw of [{ url: "" }, { url: "http://a.lan" }, "{url", "42"]) {
    assert.equal(Viewer.isSettingsLaunch(raw), false, JSON.stringify(raw));
  }
});

test("originOf keeps scheme, host and port and drops the rest", () => {
  assert.equal(Viewer.originOf("http://user:pw@a.lan:8001/x?y#z"), "http://a.lan:8001");
  assert.equal(Viewer.originOf("https://a.lan:443/"), "https://a.lan");
});

test("parseApproved keeps distinct well-formed origins and drops anything else", () => {
  const stored = JSON.stringify(["http://a.lan:8001", "http://a.lan:8001", "https://b.lan", "http://c.lan/path",
    "javascript:alert(1)", "http://d.lan 'unsafe-inline'", "http://e.lan;script-src *", 5, null]);
  assert.deepEqual(Viewer.parseApproved(stored), ["http://a.lan:8001", "https://b.lan"]);
  for (const raw of [null, "", "{", "{}", "5"]) assert.deepEqual(Viewer.parseApproved(raw), [], String(raw));
});

test("frameSrcPolicy allows only the given origins, and nothing when there are none", () => {
  assert.equal(Viewer.frameSrcPolicy(["http://a.lan:8001", "https://b.lan"]), "frame-src http://a.lan:8001 https://b.lan");
  assert.equal(Viewer.frameSrcPolicy([]), "frame-src 'none'");
});

test("parseParams rejects hosts a frame-src policy can't name, instead of prompting forever", () => {
  for (const url of ["http://my_host.lan:8123/", "http://[::1]:8080/"]) {
    assert.match(Viewer.parseParams({ url }).error, /can't be approved on this TV/, url);
  }
});

test("every origin parseParams accepts survives parseApproved, so approving it sticks", () => {
  for (const url of ["http://a.lan/", "https://b.example.com:8443/x", "http://10.0.0.5:8001/?q", "http://LOCALHOST/"]) {
    const origin = Viewer.originOf(Viewer.parseParams({ url }).url);
    assert.deepEqual(Viewer.parseApproved(JSON.stringify([origin])), [origin], url);
  }
});
