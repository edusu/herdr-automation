// The list as a tree of groups and the moves a drag makes in it, without Herdr, so tests can import it.
import { groupPath } from "../store.js";

const join = (group) => groupPath(group).join("/");
const parent = (group) => group.split("/").slice(0, -1).join("/");
const under = (group, of) => group === of || group.startsWith(`${of}/`);

/** Every group of `doc`, sorted: the ones its `groups` list and the ones its Automations name, with the groups those are in. */
export function groupsOf({ automations = [], groups = [] }) {
  const all = new Set();
  for (const g of [...groups, ...automations.map((a) => a?.group)]) {
    const names = groupPath(g);
    names.forEach((_, i) => all.add(names.slice(0, i + 1).join("/")));
  }
  return [...all].sort((x, y) => x.localeCompare(y));
}

/**
 * The list's rows, top to bottom: at each level the groups by name, then the Automations in
 * file order. A group row is `{group, name, depth, open, automations}`, where `group` is its
 * whole path and `automations` everything under it; an Automation row is `{automation, parent, depth}`, `parent` being its group ("" at the top level).
 * The rows under a group in `collapsed` (`{path: true}`) are left out.
 */
export function treeRows(doc, collapsed = {}) {
  const groups = groupsOf(doc), rows = [];
  const walk = (at, depth) => {
    for (const group of groups.filter((g) => parent(g) === at && g !== "")) {
      const open = !collapsed[group];
      rows.push({ group, name: group.split("/").at(-1), depth, open, automations: doc.automations.filter((a) => under(join(a.group), group)) });
      if (open) walk(group, depth + 1);
    }
    for (const automation of doc.automations.filter((a) => join(a.group) === at)) rows.push({ automation, parent: at, depth });
  };
  walk("", 0);
  return rows;
}

/** Whether dragged `item` (`{id, from}` for an Automation in group `from`, `{group}` for a group) can land in group `into` ("" is the top level). */
export const canMove = (item, into) => (item.group ? parent(item.group) !== into && !under(into, item.group) : item.from !== into);

// The moves list every group first, so one that a move leaves empty stays in the list.
const withGroup = (a, group) => { const { group: _old, ...rest } = a; return group ? { ...rest, group } : rest; };

/** `doc` with Automation `id` in group `into`. */
export const moveAutomation = (doc, id, into) => ({ ...doc, groups: groupsOf(doc), automations: doc.automations.map((a) => (a?.id === id ? withGroup(a, into) : a)) });

/** `doc` with group `from`, and everything under it, inside group `into`. */
export function moveGroup(doc, from, into) {
  const to = [into, from.split("/").at(-1)].filter(Boolean).join("/");
  const moved = (g) => (under(g, from) ? to + g.slice(from.length) : g);
  return {
    ...doc,
    groups: [...new Set(groupsOf(doc).map(moved))],
    automations: doc.automations.map((a) => (groupPath(a?.group).length && under(join(a.group), from) ? withGroup(a, moved(join(a.group))) : a)),
  };
}

/** `doc` with group `path`, empty until something is moved into it. */
export const addGroup = (doc, path) => ({ ...doc, groups: groupsOf({ ...doc, groups: [...(doc.groups ?? []), path] }) });

/** `doc` without group `path` and the groups under it; its Automations, if any, go up to the group it was in. */
export function removeGroup(doc, path) {
  const up = parent(path);
  return {
    ...doc,
    groups: groupsOf(doc).filter((g) => !under(g, path)),
    automations: doc.automations.map((a) => (groupPath(a?.group).length && under(join(a.group), path) ? withGroup(a, up) : a)),
  };
}
