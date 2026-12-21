// The header and the list of Automations.
import { div } from "gpui-kit";
import { h_flex, v_flex, Input } from "gpui-base";
import { describe, when } from "../cron.js";
import { TEXT, flat, button, toggle, note, dot, span } from "./ui.js";
import { treeRows, canMove } from "./tree.js";

const INDENT = 14;

/** The header: the title, pause everything, a new group and +. */
export function header(m, t) {
  const paused = m.doc.paused;
  return h_flex().flex_none().px(10).py(6).gap(6).items_center().border_b(1).border_color(t.border)
    .child(div().flex_1().min_w(0).font_semibold().truncate().child(m.screen.name === "list" ? "Automations" : ""))
    .when(m.screen.name !== "list", (el) => el.child(flat(t, "back", "‹ All", (cx) => { m.closeForm(cx); m.show({ name: "list" }, cx); })))
    .child(div().text_size(TEXT.note).text_color(paused ? t.blocked : t.muted).child(paused ? "Paused" : "Active"))
    .child(toggle(t, "pause-all", !paused, (cx) => m.togglePaused(cx), paused ? "Resume every Automation" : "Pause every Automation"))
    .when(m.screen.name === "list", (el) => el.child(flat(t, "new-group", "+ Group", (cx) => m.openNewGroup(cx), "New group")))
    .child(flat(t, "new", "+", (cx) => m.openForm(null, cx), "New Automation"))
    .when(Boolean(m.overlay), (el) => el.child(flat(t, "close-dialog", "✕", () => m.closeDialog())));
}

/**
 * The tree of groups, and one row per Automation: Trigger, next time, last Run, the Run going on,
 * switch, Run now, Go to tab. A row dragged onto a group, or onto a row inside it, moves there.
 */
export function list(m, t) {
  const now = Date.now(), d = m.drag?.active ? m.drag : null;
  // A row takes a press as the start of a drag, and says where a drag over it would land.
  const draggable = (el, item, into) => el
    .on_mouse_down("left", (e) => m.beginDrag(item, e))
    .on_mouse_move((e, cx) => m.dragOver(into, e, cx));
  const lands = (into) => d && d.target?.group === into && canMove(d, into);
  const rows = treeRows(m.doc, m.state.collapsed).map((r) => {
    if (!r.automation) {
      // A folded group still shows that a Run goes on inside it.
      const inside = r.open ? null : r.automations.map((a) => m.going(a.id)).find(Boolean);
      return draggable(h_flex().id(`group-${r.group}`).pl(6 + r.depth * INDENT).pr(6).py(4).gap(8).items_center().rounded(6).cursor_pointer()
        .hover((s) => s.bg(t.hover)), { group: r.group, label: r.name }, r.group)
        .when(lands(r.group), (el) => el.bg(t.hover))
        .when(d?.group === r.group, (el) => el.opacity(0.35))
        .on_click((_e, cx) => { if (!m.afterDrag()) m.toggleGroup(r.group, cx); })
        .child(div().w(8).flex_none().text_color(t.dim).child(r.open ? "▾" : "▸"))
        .child(div().flex_1().min_w(0).truncate().font_semibold().child(r.name))
        .when(Boolean(inside), (el) => el.child(dot(t, inside?.status)))
        .child(div().text_size(TEXT.label).text_color(t.dim).child(String(r.automations.length)))
        .when(!r.automations.length, (el) => el.child(flat(t, `remove-${r.group}`, "✕", (cx) => m.removeGroup(r.group, cx), "Remove this empty group")));
    }
    const a = r.automation;
    const going = m.going(a.id), last = m.state.last[a.id], tab = m.state.tabs[a.id];
    const next = a.enabled === false || m.doc.paused ? null : m.next(a);
    const status = going?.status ?? last?.status;
    const parts = [describe(a.trigger), next ? `next ${when(next, now)}` : a.enabled === false ? "off" : null].filter(Boolean);
    return draggable(h_flex().id(`row-${a.id}`).pl(6 + r.depth * INDENT).pr(6).py(6).gap(8).items_center().rounded(6).cursor_pointer().hover((s) => s.bg(t.hover)),
      { id: a.id, from: r.parent, label: a.name }, r.parent)
      .when(d?.id === a.id, (el) => el.opacity(0.35))
      .on_click((_e, cx) => { if (!m.afterDrag()) m.show({ name: "detail", id: a.id }, cx); })
      .child(status ? dot(t, status) : div().size(8).flex_none())
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(div().truncate().text_color(a.enabled === false ? t.muted : t.foreground).child(a.name))
        .child(div().truncate().text_size(TEXT.note).text_color(t.muted).child(parts.join(" · ")))
        .child(div().truncate().text_size(TEXT.label).text_color(t.dim).child(going
          ? `${going.status} for ${span(now - going.started)}`
          : last ? `${last.status} ${when(last.ended ?? last.started, now)}` : "No Run yet")))
      .when(m.tabOpen(tab), (el) => el.child(flat(t, `go-${a.id}`, "Go to tab", () => m.goTo(tab))))
      .child(flat(t, `run-${a.id}`, "Run now", (cx) => m.runNow(a, cx)))
      .child(toggle(t, `on-${a.id}`, a.enabled !== false, (cx) => m.toggleEnabled(a, cx), a.enabled === false ? "Turn on" : "Turn off"));
  });
  return v_flex().id("list").px(4).py(4).gap(1)
    // Window events, since a drag goes on after the pointer leaves the row it started on.
    .on_window_mouse_move((e, cx) => m.dragMove(e, cx))
    .on_window_mouse_up("left", (_e, cx) => m.drop(cx))
    .when(Boolean(m.newGroup), (el) => el.child(h_flex().px(6).py(4).gap(6).items_center()
      .child(div().flex_1().min_w(0).child(Input.new(m.newGroup).h(28).px(8).rounded(6).border_1().border_color(t.input).bg(t.background).text_color(t.foreground)))
      .child(button(t, "group-cancel", "Cancel", (cx) => m.closeNewGroup(cx)))
      .child(button(t, "group-add", "Add group", (cx) => m.addGroup(cx), true))))
    .when(!rows.length && !m.newGroup, (el) => el.child(div().p(10).child(note(t, "No Automations yet. Press + to make one."))))
    .children(rows)
    // Below the rows, so that showing it does not move the row under the pointer.
    .when(Boolean(d), (el) => el.child(h_flex().id("drop-top").px(6).py(6).rounded(6).border_1().border_dashed().border_color(lands("") ? t.accent : t.border)
      .on_mouse_move((e, cx) => m.dragOver("", e, cx))
      .child(note(t, `Moving ${d?.label}: drop it on a group, or here for the top level`))));
}
