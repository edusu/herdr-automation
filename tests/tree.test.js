import { test } from "node:test";
import assert from "node:assert/strict";
import { treeRows, groupsOf, canMove, moveAutomation, moveGroup, addGroup, removeGroup } from "../mods/automation/views/tree.js";
import { store, automationError } from "../mods/automation/store.js";
import { io, tempRoot, removeRoot } from "./helpers.js";

const a = (id, group) => ({ id, name: id, kind: "script", folder: "/tmp", command: "true", trigger: { type: "manual" }, group });
const shape = (doc, collapsed) => treeRows(doc, collapsed).map((r) => (r.automation ? `${r.depth} ${r.automation.id}` : `${r.depth} [${r.group}] ${r.automations.length}`));
const doc = () => ({ automations: [a("top"), a("review", "Work/Reviews"), a("deploy", "Work"), a("lint", " Work / Reviews "), a("backup", "Home")], groups: ["Empty"] });
const where = (d) => Object.fromEntries(d.automations.map((x) => [x.id, x.group ?? ""]));

test("the list is a tree: groups by name, then Automations in file order", () => {
  assert.deepEqual(shape(doc()), ["0 [Empty] 0", "0 [Home] 1", "1 backup", "0 [Work] 3", "1 [Work/Reviews] 2", "2 review", "2 lint", "1 deploy", "0 top"]);
  // A folded group hides what is under it and still counts it.
  assert.deepEqual(shape(doc(), { Work: true, "Work/Reviews": true }), ["0 [Empty] 0", "0 [Home] 1", "1 backup", "0 [Work] 3", "0 top"]);
  assert.deepEqual(shape(doc(), { "Work/Reviews": true }).slice(3), ["0 [Work] 3", "1 [Work/Reviews] 2", "1 deploy", "0 top"]);
});

test("a group is names separated by /", () => {
  for (const group of [undefined, "Work", "Work/Reviews", "Work / Code reviews"]) assert.equal(automationError(a("x", group)), null);
  for (const group of ["", "/Work", "Work//Reviews", "Work/", 7]) assert.match(automationError(a("x", group)), /group must be names/);
});

test("a drag moves an Automation into a group or out of it, and the group it leaves stays", () => {
  const out = moveAutomation(doc(), "backup", "");
  assert.equal(where(out).backup, "");
  assert.equal("group" in out.automations.at(-1), false);
  assert.ok(groupsOf(out).includes("Home"));
  assert.equal(where(moveAutomation(doc(), "top", "Work/Reviews")).top, "Work/Reviews");
  assert.equal(canMove({ id: "top", from: "" }, ""), false);
  assert.equal(canMove({ id: "top", from: "" }, "Work"), true);
  // Every moved Automation is still one the mod accepts.
  for (const x of [...out.automations, ...moveGroup(doc(), "Work", "Home").automations]) assert.equal(automationError(x), null);
});

test("a drag moves a group with everything under it, but not into itself", () => {
  const moved = moveGroup(doc(), "Work", "Home");
  assert.deepEqual(where(moved), { top: "", review: "Home/Work/Reviews", deploy: "Home/Work", lint: "Home/Work/Reviews", backup: "Home" });
  assert.deepEqual(groupsOf(moved), ["Empty", "Home", "Home/Work", "Home/Work/Reviews"]);
  assert.equal(where(moveGroup(doc(), "Work/Reviews", "")).review, "Reviews");
  assert.equal(canMove({ group: "Work" }, "Work"), false);
  assert.equal(canMove({ group: "Work" }, "Work/Reviews"), false);
  assert.equal(canMove({ group: "Work/Reviews" }, "Work"), false);
  assert.equal(canMove({ group: "Work/Reviews" }, ""), true);
  assert.equal(canMove({ group: "Work" }, "Workshop"), true);
});

test("a new group is empty until something moves in, and removing one keeps its Automations", () => {
  const added = addGroup(doc(), "Work/Later");
  assert.deepEqual(shape(added).filter((r) => r.includes("Later")), ["1 [Work/Later] 0"]);
  assert.equal(groupsOf(removeGroup(added, "Work/Later")).includes("Work/Later"), false);
  assert.deepEqual(where(removeGroup(doc(), "Work/Reviews")), { ...where(doc()), review: "Work", lint: "Work" });
});

test("automations.json keeps its groups, and reports a list it cannot use", async (t) => {
  const root = await tempRoot();
  t.after(() => removeRoot(root));
  const s = store(root, io);
  await s.updateAutomations((d) => addGroup(d, "Work/Later"));
  assert.deepEqual((await s.readAutomations()).groups, ["Work", "Work/Later"]);
  await io.writeTextFile(s.files.automations, JSON.stringify({ groups: ["Ok", 7, "/"], automations: [] }), await io.readTextFile(s.files.automations));
  const r = await s.readAutomations();
  assert.deepEqual(r.groups, ["Ok"]);
  assert.match(r.problems[0], /groups must be a list/);
});
