"""Capture every screenshot in shots.py against the mock backend.

    python scripts/manual/capture.py              # all shots
    python scripts/manual/capture.py v_ a_cmd     # only ids starting with these prefixes

Writes User_Manual_Screenshots_Unannotated/<id>.png and scripts/manual/meta/<id>.json
(callout boxes + DOM layout used for annotation and wireframes). Exits non-zero
if any shot or callout could not be produced.
"""
from __future__ import annotations

import json
import sys
import time
import traceback

from playwright.sync_api import sync_playwright

from common import DIR_RAW, META_DIR
from session import Session
from shots import SESSIONS, SHOTS

JS_COLLECT = r"""() => {
  const vw = window.innerWidth, vh = window.innerHeight;
  const out = [];
  const push = (type, r, extra) => {
    if (!r || r.width < 2 || r.height < 2) return;
    if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) return;
    out.push(Object.assign({type, x: Math.round(r.left), y: Math.round(r.top),
                            w: Math.round(r.width), h: Math.round(r.height)}, extra || {}));
  };
  const visible = el => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity || '1') < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const skipInside = el => el.closest('.leaflet-container, .recharts-wrapper, canvas');
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const tag = el.tagName.toLowerCase();
    const r = el.getBoundingClientRect();
    const cls = (el.getAttribute('class') || '') + '';
    if (el.classList && el.classList.contains('leaflet-container')) { push('map', r); continue; }
    if (cls.includes('recharts-wrapper') || tag === 'canvas') { push('chart', r); continue; }
    if (skipInside(el)) continue;
    if (tag === 'img') { push(r.width < 64 && Math.abs(r.width - r.height) < 6 ? 'avatar' : 'image', r); continue; }
    if (tag === 'svg') { if (r.width <= 48 && r.height <= 48) push('icon', r); continue; }
    if (el.closest('svg')) continue;
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      const t = (el.getAttribute('type') || '').toLowerCase();
      if (t === 'checkbox' || t === 'radio' || t === 'range') push('toggle', r); else push('input', r);
      continue;
    }
    if (tag === 'button' || el.getAttribute('role') === 'button' || el.getAttribute('role') === 'tab') {
      push('button', r); continue;
    }
    const s = getComputedStyle(el);
    const bg = s.backgroundColor, hasBg = bg && bg !== 'transparent' && !/rgba\(\d+, \d+, \d+, 0\)/.test(bg);
    const hasBorder = parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' && r.height > 20;
    const hasShadow = s.boxShadow && s.boxShadow !== 'none';
    const hasImg = s.backgroundImage && s.backgroundImage !== 'none' && r.width * r.height > 2000;
    if ((hasBg || hasBorder || hasShadow || hasImg) && r.width * r.height > 300 && r.width * r.height < vw * vh * 0.95) {
      const round = parseFloat(s.borderTopLeftRadius) || 0;
      push(tag === 'nav' || tag === 'aside' || tag === 'header' ? 'nav' : 'container', r, {radius: Math.round(round)});
    }
  }
  // text runs (one bar per rendered line)
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || !visible(el) || skipInside(el) || el.closest('svg, button, [role=button], select, option, script, style')) continue;
    const s = getComputedStyle(el);
    const size = parseFloat(s.fontSize), weight = parseInt(s.fontWeight) || 400;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      push(size >= 17 || (weight >= 600 && size >= 14) ? 'heading' : 'text', r, {size: Math.round(size)});
    }
  }
  return {vw, vh, els: out};
}"""


def resolve(page, sel):
    if callable(sel):
        return sel(page)
    return page.locator(sel).first


def run_action(sess: Session, act):
    page = sess.page
    kind = act[0]
    if kind == "goto":
        sess.goto(act[1], wait_ms=act[2] if len(act) > 2 else 1800)
    elif kind == "reload":
        sess.goto(act[1], reload=True)
    elif kind == "click":
        loc = resolve(page, act[1])
        loc.scroll_into_view_if_needed(timeout=6000)
        loc.click(timeout=6000, **(act[2] if len(act) > 2 else {}))
        page.wait_for_timeout(700)
    elif kind == "dblclick":
        resolve(page, act[1]).dblclick(timeout=6000)
        page.wait_for_timeout(700)
    elif kind == "fill":
        resolve(page, act[1]).fill(act[2], timeout=6000)
    elif kind == "type":
        loc = resolve(page, act[1])
        loc.click(timeout=6000)
        page.keyboard.type(act[2], delay=15)
    elif kind == "select":
        resolve(page, act[1]).select_option(act[2], timeout=6000)
        page.wait_for_timeout(500)
    elif kind == "check":
        resolve(page, act[1]).check(timeout=6000)
    elif kind == "press":
        page.keyboard.press(act[1])
    elif kind == "wait":
        page.wait_for_timeout(act[1])
    elif kind == "waitfor":
        resolve(page, act[1]).wait_for(state="visible", timeout=act[2] if len(act) > 2 else 10000)
    elif kind == "scroll":
        # scroll an element into view, aligning its top just under the header
        target = act[1]
        offset = act[2] if len(act) > 2 else 70
        if isinstance(target, (int, float)):
            page.evaluate("""y => { const s = [...document.querySelectorAll('*')].filter(e => {
                const c = getComputedStyle(e); return /(auto|scroll)/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 20; });
                const el = s.sort((a,b) => b.clientHeight*b.clientWidth - a.clientHeight*a.clientWidth)[0];
                if (el) el.scrollTop = y; window.scrollTo(0, y); }""", target)
        else:
            resolve(page, target).wait_for(state="attached", timeout=6000)
            resolve(page, target).evaluate("""(el, off) => {
                let p = el.parentElement;
                while (p && !(/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 5)) p = p.parentElement;
                if (p) { p.scrollTop += el.getBoundingClientRect().top - p.getBoundingClientRect().top - off; }
                else { window.scrollBy(0, el.getBoundingClientRect().top - off); }
            }""", offset)
        page.wait_for_timeout(600)
    elif kind == "hold":
        loc = resolve(page, act[1])
        loc.scroll_into_view_if_needed(timeout=6000)
        box = loc.bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        page.mouse.down()
        page.wait_for_timeout(act[2])
        if len(act) < 4 or act[3]:
            page.mouse.up()
            page.wait_for_timeout(600)
    elif kind == "release":
        page.mouse.up()
    elif kind == "offline":
        sess.ctx.set_offline(act[1])
        page.wait_for_timeout(1200)
    elif kind == "eval":
        page.evaluate(act[1])
        page.wait_for_timeout(400)
    elif kind == "mock":
        act[1](sess)
        page.wait_for_timeout(400)
    elif kind == "hover":
        resolve(page, act[1]).hover(timeout=6000)
        page.wait_for_timeout(400)
    elif kind == "theme":
        page.evaluate("""t => { for (const k of ['survAIve-victim-theme','survAIve-resp-theme','survAIve-admin-theme',
            'survAIve-agency-theme']) localStorage.setItem(k, t); }""", act[1])
    else:
        raise ValueError(f"unknown action {act!r}")


def capture_shot(sess: Session, shot: dict) -> list[str]:
    problems = []
    page = sess.page
    for act in shot.get("actions", []):
        try:
            run_action(sess, act)
        except Exception as e:
            problems.append(f"action {act[0]} {act[1] if len(act) > 1 and not callable(act[1]) else ''}: "
                            f"{str(e).splitlines()[0][:160]}")
            if not shot.get("tolerant"):
                return problems
    page.wait_for_timeout(shot.get("settle", 900))
    callouts = []
    vp = page.viewport_size
    for i, c in enumerate(shot.get("callouts", []), start=1):
        sel, label = c[0], c[1]
        desc = c[2] if len(c) > 2 else ""
        try:
            loc = resolve(page, sel)
            box = loc.bounding_box(timeout=4000)
            if not box:
                raise RuntimeError("not visible")
            x0, y0 = max(0, box["x"]), max(0, box["y"])
            x1, y1 = min(vp["width"], box["x"] + box["width"]), min(vp["height"], box["y"] + box["height"])
            if x1 - x0 < 4 or y1 - y0 < 4:
                raise RuntimeError("outside viewport")
            callouts.append({"n": i, "label": label, "desc": desc,
                             "box": [round(x0, 1), round(y0, 1), round(x1 - x0, 1), round(y1 - y0, 1)]})
        except Exception as e:
            problems.append(f"callout {i} '{label}': {str(e).splitlines()[0][:120]}")
    DIR_RAW.mkdir(exist_ok=True)
    META_DIR.mkdir(exist_ok=True)
    page.screenshot(path=str(DIR_RAW / f"{shot['id']}.png"))
    layout = page.evaluate(JS_COLLECT)
    if shot.get("online_after"):
        sess.ctx.set_offline(False)
        page.wait_for_timeout(1500)
    meta = {"id": shot["id"], "title": shot["title"], "session": shot["session"],
            "route": shot.get("route_label") or shot.get("route", ""), "viewport": vp,
            "scale": sess.ctx_scale, "callouts": callouts, "layout": layout,
            "captured_at": time.strftime("%Y-%m-%d %H:%M")}
    (META_DIR / f"{shot['id']}.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    return problems


def main():
    prefixes = sys.argv[1:]
    todo = [s for s in SHOTS if not prefixes or any(s["id"].startswith(p) for p in prefixes)]
    failures = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        current_key, sess = None, None
        for shot in todo:
            key = shot["session"]
            fresh = shot.get("fresh")
            if key != current_key or fresh:
                if sess:
                    sess.close()
                cfg = SESSIONS[key]
                sess = Session(browser, cfg.get("role"), guest=cfg.get("guest", False), mobile=cfg["mobile"],
                               theme=cfg.get("theme", "light"), extra_storage=cfg.get("storage"))
                sess.ctx_scale = 2 if cfg["mobile"] else 1.5
                if cfg.get("setup"):
                    cfg["setup"](sess)
                current_key = key
            if shot.get("route") is not None:
                try:
                    sess.goto(shot["route"], wait_ms=shot.get("wait", 1800), reload=shot.get("reload", False))
                except Exception as e:
                    failures[shot["id"]] = [f"goto: {e}"]
                    continue
            try:
                probs = capture_shot(sess, shot)
            except Exception as e:
                probs = [f"crash: {e}"]
                traceback.print_exc()
            status = "ok" if not probs else "PROBLEM"
            print(f"[{status}] {shot['id']}: {shot['title']}")
            for pr in probs:
                print("      -", pr)
            if probs:
                failures[shot["id"]] = probs
        if sess:
            sess.close()
        browser.close()
    print(f"\n{len(todo) - len(failures)}/{len(todo)} shots clean")
    if failures:
        print("Shots with problems:", ", ".join(failures))
        sys.exit(1)


if __name__ == "__main__":
    main()
