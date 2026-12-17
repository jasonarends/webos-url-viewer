"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Viewer = require("../lib.js");

test("parseParams accepts an object with an http url", () => {
  assert.deepEqual(Viewer.parseParams({ url: "http://example.lan/page" }),
    { url: "http://example.lan/page", closeAfter: null });
});

test("parseParams accepts a JSON string, as PalmSystem.launchParams gives it", () => {
  assert.deepEqual(Viewer.parseParams('{"url":"https://example.com","close_after":90}'),
    { url: "https://example.com/", closeAfter: 90 });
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
