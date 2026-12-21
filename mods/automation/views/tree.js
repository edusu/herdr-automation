// The list as a tree of groups, without Herdr, so tests can import it.
import { groupPath } from "../store.js";

/**
 * The list's rows, top to bottom: at each level the groups by name, then the Automations in
 * file order. A group row is `{group, name, depth, open, automations}`, where `group` is its
 * whole path and `automations` everything under it; an Automation row is `{automation, depth}`.
 * The rows under a group in `collapsed` (`{path: true}`) are left out.
 */
export function treeRows(automations, collapsed = {}) {
  const node = () => ({ groups: new Map(), items: [], all: [] });
  const root = node();
  for (const a of automations) {
    let at = root;
    for (const name of groupPath(a.group)) {
      if (!at.groups.has(name)) at.groups.set(name, node());
      at = at.groups.get(name);
      at.all.push(a);
    }
    at.items.push(a);
  }
  const rows = [];
  const walk = (at, prefix, depth) => {
    for (const name of [...at.groups.keys()].sort((x, y) => x.localeCompare(y))) {
      const group = prefix ? `${prefix}/${name}` : name, child = at.groups.get(name), open = !collapsed[group];
      rows.push({ group, name, depth, open, automations: child.all });
      if (open) walk(child, group, depth + 1);
    }
    for (const automation of at.items) rows.push({ automation, depth });
  };
  walk(root, "", 0);
  return rows;
}
