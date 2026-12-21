import { test } from "node:test";
import assert from "node:assert/strict";
import { treeRows } from "../mods/automation/views/tree.js";
import { automationError } from "../mods/automation/store.js";

const a = (id, group) => ({ id, name: id, kind: "script", folder: "/tmp", command: "true", trigger: { type: "manual" }, group });
const shape = (rows) => rows.map((r) => (r.group ? `${r.depth} [${r.group}] ${r.automations.length}` : `${r.depth} ${r.automation.id}`));

test("the list is a tree: groups by name, then Automations in file order", () => {
  const all = [a("top"), a("review", "Work/Reviews"), a("deploy", "Work"), a("lint", " Work / Reviews "), a("backup", "Home")];
  assert.deepEqual(shape(treeRows(all)), ["0 [Home] 1", "1 backup", "0 [Work] 3", "1 [Work/Reviews] 2", "2 review", "2 lint", "1 deploy", "0 top"]);
  // A folded group hides what is under it and still counts it.
  assert.deepEqual(shape(treeRows(all, { Work: true, "Work/Reviews": true })), ["0 [Home] 1", "1 backup", "0 [Work] 3", "0 top"]);
  assert.deepEqual(shape(treeRows(all, { "Work/Reviews": true })).slice(2), ["0 [Work] 3", "1 [Work/Reviews] 2", "1 deploy", "0 top"]);
});

test("a group is names separated by /", () => {
  for (const group of [undefined, "Work", "Work/Reviews", "Work / Code reviews"]) assert.equal(automationError(a("x", group)), null);
  for (const group of ["", "/Work", "Work//Reviews", "Work/", 7]) assert.match(automationError(a("x", group)), /group must be names/);
});
