// One Automation: its actions and the history of its Runs.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { describe, when } from "../cron.js";
import { latestRuns } from "../store.js";
import { TEXT, button, card, label, note, dot, span } from "./ui.js";

export function detail(m, t) {
  const a = m.doc.automations.find((x) => x.id === m.screen.id);
  if (!a) return v_flex().p(14).child(note(t, "This Automation is gone."));
  const now = Date.now(), going = m.going(a.id);
  const runs = latestRuns(m.history).filter((e) => e.automation === a.id);
  const next = m.next(a);
  return v_flex().gap(6).p(10)
    .child(div().font_semibold().child(a.name))
    .child(note(t, [a.kind === "agent" ? `Agent ${a.agent || m.settings.agent}` : "Script", a.folder].join(" · ")))
    .child(note(t, [describe(a.trigger), next && a.enabled !== false && !m.doc.paused ? `next ${when(next, now)}` : null].filter(Boolean).join(" · ")))
    .child(h_flex().flex_wrap().gap(6)
      .child(button(t, "detail-run", "Run now", (cx) => m.runNow(a, cx), true))
      .when(Boolean(going), (el) => el.child(button(t, "detail-stop", "Stop", (cx) => m.stop(going.id, cx))))
      .child(button(t, "detail-edit", "Edit", (cx) => m.openForm(a, cx)))
      .child(button(t, "detail-delete", "Delete", () => { m.ask = { id: a.id, name: a.name }; })))
    .when(m.ask?.id === a.id, (el) => el.child(card(t, "ask", `Delete "${a.name}"?`, () => { m.ask = null; })
      .child(note(t, "Its history stays in the data folder."))
      .child(h_flex().gap(6).justify_end()
        .child(button(t, "ask-cancel", "Cancel", () => { m.ask = null; }))
        .child(button(t, "ask-delete", "Delete", (cx) => m.remove(a, cx), true)))))
    .when(Boolean(m.output), (el) => el.child(output(m, t, m.output)))
    .child(label(t, "History"))
    .children(runs.length ? runs.map((e) => h_flex().id(`h-${e.run}`).px(6).py(4).gap(8).items_center().rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_click((_e, cx) => { m.openRun(e, cx); cx.notify(); })
      .child(dot(t, e.status))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().child(`${e.status}${e.count > 1 ? ` ×${e.count}` : ""} · ${e.trigger ?? ""}${m.state.worktrees[e.run]?.review ? " · needs review" : ""}`))
        .child(div().truncate().text_size(TEXT.label).text_color(t.dim).child([
          when(e.started ?? e.at, now),
          e.ended && e.status !== "skipped" && e.status !== "missed" ? span(e.ended - e.started) : e.status === "running" || e.status === "blocked" ? span(now - e.started) : null,
          e.reason,
        ].filter(Boolean).join(" · ")))))
      : [note(t, "No Runs yet.")]);
}

// An ended Run: the folder it worked in, its reason, saved outputs and branch, and what can be
// done with it: resume its conversation, open a tab in its worktree or remove it.
function output(m, t, o) {
  const wt = o.worktree;
  const mono = (el) => el.when(Boolean(m.mono), (x) => x.font_family(m.mono));
  // The conversation is resumed in the folder it ran in, which a removed worktree takes along.
  const resumable = Boolean(o.session) && (!o.path || Boolean(wt?.exists));
  return card(t, "output", `Run ${o.run}`, () => { m.output = null; })
    .when(Boolean(o.folder), (el) => el.child(h_flex().gap(6).items_center()
      .child(div().min_w(0).child(note(t, `${o.path ? "Worktree" : "Folder"} ${o.folder}${o.path ? (wt?.exists ? (wt.dirty ? " (uncommitted changes)" : "") : " (removed)") : ""}`)))
      .child(button(t, "run-copy", o.copied ? "Copied" : "Copy", (cx) => m.copyFolder(o, cx)))))
    .child(note(t, o.reason))
    .child(mono(v_flex().id("output-body").max_h(320).overflow_y_scrollbar().gap(6).text_size(TEXT.label).text_color(t.foreground))
      .children(o.sections.length ? o.sections.map(([title, text]) => v_flex().gap(2).child(label(t, title)).child(div().child(text.trimEnd())))
        : [note(t, "No saved output.")]))
    .when(Boolean(o.branch), (el) => el.child(note(t, `Branch ${o.branch}`)))
    .when(o.kind === "agent" && o.opened && !resumable, (el) => el.child(note(t, o.session
      ? "Its worktree is gone, so its conversation cannot be resumed."
      : "Its conversation cannot be resumed: only Claude Code Runs keep their session, from this version on.")))
    .when(resumable || Boolean(wt?.exists), (el) => el.child(h_flex().gap(6).justify_end()
      .when(resumable, (x) => x.child(button(t, "run-resume", "Resume conversation", (cx) => m.resume(o, cx), true)))
      .when(Boolean(wt?.exists), (x) => x
        .child(button(t, "wt-open", "Open a tab here", (cx) => m.openHere(o, cx)))
        .child(button(t, "wt-remove", "Remove worktree", (cx) => m.removeWorktree(o, false, cx))))))
    .when(m.ask?.worktree === o.run, (el) => el.child(v_flex().gap(6)
      .child(note(t, "This worktree has uncommitted changes. Remove it and lose them?", t.blocked))
      .child(h_flex().gap(6).justify_end()
        .child(button(t, "wt-cancel", "Cancel", () => { m.ask = null; }))
        .child(button(t, "wt-confirm", "Remove", (cx) => m.removeWorktree(o, true, cx), true)))));
}
