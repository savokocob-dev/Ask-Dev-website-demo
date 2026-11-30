/* DevPulse admin dashboard */
(() => {
  "use strict";
  const { LIKERT_LABELS, STATEMENTS, SCALE_WORDS, STEPS, signed } = window.DEVPULSE;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PAGE = 20;

  let all = [];
  let shown = PAGE;
  let search = "";
  let openId = null;

  const fmtTime = (iso) => new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  const signClass = (v) => (v > 0 ? "add" : v < 0 ? "del" : "");

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2800);
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, { credentials: "same-origin", ...opts });
    if (res.status === 401 && !path.endsWith("/login")) { showLogin(); throw new Error("unauthorized"); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `ผิดพลาด (${res.status})`);
    return data;
  }

  /* Auth */
  function showLogin() {
    $("#loginView").hidden = false;
    $("#dashView").hidden = true;
    $("#logoutBtn").hidden = true;
    $("#password").focus();
  }
  function showDash() {
    $("#loginView").hidden = true;
    $("#dashView").hidden = false;
    $("#logoutBtn").hidden = false;
  }

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.submitter;
    btn.disabled = true;
    $("#loginErr").textContent = "";
    try {
      await api("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: $("#password").value }),
      });
      $("#password").value = "";
      showDash();
      await load();
    } catch (err) {
      $("#loginErr").textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  $("#logoutBtn").addEventListener("click", async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    all = [];
    showLogin();
  });

  /* Data */
  async function load() {
    try {
      const { responses } = await api("/api/admin/responses");
      all = responses;
      fillRoleFilter();
      render();
    } catch (e) {
      if (e.message !== "unauthorized") toast(e.message);
    }
  }

  function fillRoleFilter() {
    const sel = $("#roleFilter");
    const current = sel.value;
    const roles = [...new Set(all.map((r) => r.role))].sort();
    sel.innerHTML = `<option value="">ทุกบทบาท</option>${roles.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("")}`;
    sel.value = roles.includes(current) ? current : "";
  }

  function filtered() {
    const role = $("#roleFilter").value;
    const period = $("#periodFilter").value;
    const since = period === "all" ? 0 : Date.now() - Number(period) * 86400_000;
    return all.filter((r) => (!role || r.role === role) && new Date(r.created_at).getTime() >= since);
  }

  function countBy(list, key) {
    const m = new Map();
    list.forEach((r) => {
      const v = r[key];
      (Array.isArray(v) ? v : [v]).filter(Boolean).forEach((x) => m.set(x, (m.get(x) || 0) + 1));
    });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }

  /* Render pieces */
  function statsHTML(list) {
    const n = list.length;
    const week = all.filter((r) => Date.now() - new Date(r.created_at).getTime() < 7 * 86400_000).length;
    const avg = n ? list.reduce((a, r) => a + r.overall, 0) / n : 0;
    const daily = list.filter((r) => r.freq === "ทุกวัน หลายครั้งต่อวัน" || r.freq === "เกือบทุกวัน").length;
    const worried = list.filter((r) => r.likert.s_replace >= 4).length;
    return `
      <div class="stat"><p class="stat-label">ผู้ตอบแบบสอบถาม</p><p class="stat-value">${n.toLocaleString("en-US")}</p>
        <p class="stat-sub">${n === all.length ? `+${week} ใน 7 วันล่าสุด` : `จากทั้งหมด ${all.length} คน`}</p></div>
      <div class="stat"><p class="stat-label">ผลกระทบโดยรวมเฉลี่ย</p><p class="stat-value ${signClass(avg)}">${n ? signed(avg, 1) : "—"}</p>
        <p class="stat-sub">สเกล −5 ถึง +5</p></div>
      <div class="stat"><p class="stat-label">ใช้ AI แทบทุกวัน</p><p class="stat-value">${pct(daily, n)}%</p>
        <p class="stat-sub">${daily} จาก ${n} คน</p></div>
      <div class="stat"><p class="stat-label">กังวลว่าจะถูกแทนที่</p><p class="stat-value">${pct(worried, n)}%</p>
        <p class="stat-sub">ตอบเห็นด้วยหรือเห็นด้วยอย่างยิ่ง</p></div>`;
  }

  // Main chart: diverging stacked Likert bars, centered on "neutral"
  function likertHTML(list) {
    const colors = ["var(--l1)", "var(--l2)", "var(--l3)", "var(--l4)", "var(--l5)"];
    const rows = STATEMENTS.map((s) => {
      const counts = [0, 0, 0, 0, 0];
      list.forEach((r) => { const v = r.likert[s.id]; if (v) counts[v - 1]++; });
      const n = counts.reduce((a, b) => a + b, 0) || 1;
      const p = counts.map((c) => (c / n) * 100);
      const net = Math.round(p[3] + p[4] - p[0] - p[1]);
      return { s, p, counts, net };
    }).sort((a, b) => b.net - a.net);

    const body = rows.map(({ s, p, counts, net }) => {
      let x = 50 - (p[0] + p[1] + p[2] / 2) * 0.5;
      const segs = p.map((v, i) => {
        const seg = v > 0 ? `<span class="dv-seg" style="left:${x}%;width:${v * 0.5}%;background:${colors[i]}" title="${LIKERT_LABELS[i]}: ${counts[i]} คน (${Math.round(v)}%)"></span>` : "";
        x += v * 0.5;
        return seg;
      }).join("");
      return `<div class="dv-row">
        <span class="dv-label">${esc(s.text)}</span>
        <span class="dv-track">${segs}</span>
        <span class="dv-net ${signClass(net)}">${signed(net)}</span></div>`;
    }).join("");

    return `
      <div class="panel-head">
        <div><h2>ความเห็นต่อข้อความ</h2><p class="panel-sub">เรียงตามคะแนนสุทธิ = % เห็นด้วย − % ไม่เห็นด้วย</p></div>
        <div class="legend">${LIKERT_LABELS.map((l, i) => `<span><i style="background:${colors[i]}"></i>${l}</span>`).join("")}</div>
      </div>
      <div class="dv">${body}</div>
      <div class="dv-axis"><span></span><div><span>100%</span><span>50%</span><span>0</span><span>50%</span><span>100%</span></div><span></span></div>`;
  }

  function histHTML(list) {
    const counts = Array.from({ length: 11 }, (_, i) => list.filter((r) => r.overall === i - 5).length);
    const max = Math.max(1, ...counts);
    return `
      <div class="panel-head"><div><h2>ผลกระทบโดยรวม</h2><p class="panel-sub">จำนวนคนในแต่ละคะแนน</p></div></div>
      <div class="hist">${counts.map((c, i) => {
        const v = i - 5;
        return `<div class="hist-col" title="${signed(v)} ${SCALE_WORDS[v]}: ${c} คน">
          <span class="hist-n">${c || ""}</span>
          <span class="hist-bar ${v > 0 ? "pos" : v < 0 ? "neg" : ""}" style="height:${(c / max) * 100}%"></span></div>`;
      }).join("")}</div>
      <div class="hist-x">${counts.map((_, i) => `<span>${signed(i - 5)}</span>`).join("")}</div>`;
  }

  function rankHTML(title, sub, entries, total, limit = 8) {
    const body = entries.length
      ? `<ol class="rank">${entries.slice(0, limit).map(([label, n]) => `
          <li title="${esc(label)}: ${n} คน">
            <div class="rank-top"><span>${esc(label)}</span><span class="num">${n} · ${pct(n, total)}%</span></div>
            <div class="rank-bar"><span style="width:${pct(n, total)}%"></span></div>
          </li>`).join("")}</ol>`
      : '<p class="empty-line">ยังไม่มีข้อมูล</p>';
    return `<div class="panel-head"><div><h2>${title}</h2><p class="panel-sub">${sub}</p></div></div>${body}`;
  }

  function quotesHTML(list) {
    const items = list.flatMap((r) => [
      r.worry && { t: r.worry, k: "ปัญหาที่เจอ", r },
      r.idea && { t: r.idea, k: "เครื่องมือที่อยากได้", r },
    ].filter(Boolean));
    const body = items.length
      ? `<div class="quotes">${items.slice(0, 24).map((q) => `
          <div class="quote"><p>${esc(q.t)}</p>
          <p class="quote-meta">${esc(q.k)} · ${esc(q.r.role)} · ${fmtTime(q.r.created_at)}</p></div>`).join("")}</div>`
      : '<p class="empty-line">ยังไม่มีใครเขียนความเห็น</p>';
    return `<div class="panel-head"><div><h2>ข้อความจากผู้ตอบ</h2><p class="panel-sub">${items.length} ข้อความ${items.length > 24 ? " แสดง 24 ล่าสุด" : ""}</p></div></div>${body}`;
  }

  function tableRows(list) {
    const q = search.trim().toLowerCase();
    const rows = q
      ? list.filter((r) => [r.role, r.org, r.exp, r.worry, r.idea, r.career, r.support, ...r.tools, ...r.solutions, ...r.problems, ...r.areas].join(" ").toLowerCase().includes(q))
      : list;
    return rows;
  }

  function tableHTML(list) {
    const rows = tableRows(list);
    const page = rows.slice(0, shown);
    return `
      <div class="panel-head">
        <div><h2>คำตอบทั้งหมด</h2><p class="panel-sub">กดที่แถวเพื่อดูคำตอบเต็ม</p></div>
        <div class="table-tools"><input class="field" type="search" id="search" placeholder="ค้นหา" value="${esc(search)}" aria-label="ค้นหาคำตอบ"></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>เวลา</th><th>บทบาท</th><th>ประสบการณ์</th><th>องค์กร</th><th>ใช้ AI</th><th class="num">ผลกระทบ</th><th>อยากได้อันดับแรก</th></tr></thead>
          <tbody>${page.map((r) => `
            <tr data-id="${esc(r.id)}" tabindex="0">
              <td class="mono">${fmtTime(r.created_at)}</td>
              <td>${esc(r.role)}</td>
              <td>${esc(r.exp)}</td>
              <td>${esc(r.org)}</td>
              <td>${esc(r.freq)}</td>
              <td class="num ${signClass(r.overall)}">${signed(r.overall)}</td>
              <td><span class="trunc">${esc(r.solutions[0] || "—")}</span></td>
            </tr>`).join("") || '<tr><td colspan="7" class="muted">ไม่พบคำตอบ</td></tr>'}
          </tbody>
        </table>
      </div>
      <div class="table-foot">
        <span>แสดง ${page.length} จาก ${rows.length} คำตอบ</span>
        ${rows.length > shown ? '<button class="btn btn-ghost btn-sm" id="moreBtn">แสดงเพิ่ม</button>' : ""}
      </div>`;
  }

  function render() {
    const list = filtered();
    const latest = all[0] ? fmtTime(all[0].created_at) : "—";
    $("#dashMeta").textContent = `${all.length} คำตอบในฐานข้อมูล · ล่าสุด ${latest}`;
    $("#stats").innerHTML = statsHTML(list);

    if (!all.length) {
      $("#dashGrid").innerHTML = `<div class="panel span-12"><div class="panel-head"><div><h2>ยังไม่มีคำตอบ</h2>
        <p class="panel-sub">ส่งลิงก์แบบสอบถามให้ผู้ตอบ เมื่อมีคนตอบ ผลจะแสดงที่นี่</p></div></div>
        <a class="btn btn-ghost btn-sm" href="/" target="_blank" rel="noopener">เปิดแบบสอบถาม</a></div>`;
      return;
    }

    const n = list.length;
    $("#dashGrid").innerHTML = `
      <div class="panel span-8">${likertHTML(list)}</div>
      <div class="span-4" style="display:flex;flex-direction:column;gap:12px">
        <div class="panel">${histHTML(list)}</div>
        <div class="panel">${rankHTML("อนาคตอาชีพใน 3 ปี", "สัดส่วนผู้ตอบ", countBy(list, "career"), n)}</div>
      </div>
      <div class="panel span-4">${rankHTML("สิ่งที่อยากให้มี", "% ของผู้ตอบที่เลือก", countBy(list, "solutions"), n, 11)}</div>
      <div class="panel span-4">${rankHTML("ปัญหาที่เจอจริง", "% ของผู้ตอบที่เลือก", countBy(list, "problems"), n, 10)}</div>
      <div class="panel span-4">${rankHTML("งานที่เปลี่ยนไปมากที่สุด", "% ของผู้ตอบที่เลือก", countBy(list, "areas"), n, 9)}</div>
      <div class="panel span-4">${rankHTML("บทบาท", "สัดส่วนผู้ตอบ", countBy(list, "role"), n, 13)}</div>
      <div class="panel span-4">${rankHTML("เครื่องมือ AI ที่ใช้", "% ของผู้ตอบ", countBy(list, "tools"), n, 9)}</div>
      <div class="panel span-4">${rankHTML("การสนับสนุนจากองค์กร", "สัดส่วนผู้ตอบ", countBy(list, "support"), n)}</div>
      <div class="panel span-4">${rankHTML("ประสบการณ์", "สัดส่วนผู้ตอบ", countBy(list, "exp"), n)}</div>
      <div class="panel span-4">${rankHTML("ประเภทองค์กร", "สัดส่วนผู้ตอบ", countBy(list, "org"), n)}</div>
      <div class="panel span-4">${rankHTML("ความถี่ในการใช้ AI", "สัดส่วนผู้ตอบ", countBy(list, "freq"), n)}</div>
      <div class="panel span-12">${quotesHTML(list)}</div>
      <div class="panel span-12" id="tablePanel">${tableHTML(list)}</div>`;
  }

  function renderTable() {
    const panel = $("#tablePanel");
    if (!panel) return;
    const hadFocus = document.activeElement?.id === "search";
    const caret = hadFocus ? document.activeElement.selectionStart : null;
    panel.innerHTML = tableHTML(filtered());
    if (hadFocus) { const s = $("#search"); s.focus(); s.setSelectionRange(caret, caret); }
  }

  /* Detail */
  function openDetail(id) {
    const r = all.find((x) => x.id === id);
    if (!r) return;
    openId = id;
    const list = (a) => (a.length ? esc(a.join(", ")) : '<span class="muted">—</span>');
    const text = (v) => (v ? esc(v) : '<span class="muted">—</span>');
    const lk = (v) => `<span class="lk" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= v ? "on" : ""}"></i>`).join("")}</span>${v} ${LIKERT_LABELS[v - 1]}`;
    const rows = [
      ["บทบาท", text(r.role)], ["ประสบการณ์", text(r.exp)], ["องค์กร", text(r.org)],
      ["เครื่องมือ AI", list(r.tools)], ["ความถี่ในการใช้", text(r.freq)],
      ...STATEMENTS.map((s) => [esc(s.text), lk(r.likert[s.id])]),
      ["ผลกระทบโดยรวม", `<span class="num ${signClass(r.overall)}">${signed(r.overall)}</span> ${SCALE_WORDS[r.overall]}`],
      ["งานที่เปลี่ยนมากที่สุด", list(r.areas)], ["ปัญหาที่เจอ", list(r.problems)],
      ["อนาคตอาชีพ", text(r.career)], ["เล่าปัญหา", text(r.worry)],
      ["สิ่งที่อยากได้", list(r.solutions)], ["การสนับสนุนจากองค์กร", text(r.support)],
      ["เครื่องมือที่อยากได้", text(r.idea)],
    ];
    $("#detailTitle").textContent = `${r.role}`;
    $("#detailMeta").textContent = `${fmtTime(r.created_at)} · ${r.id.slice(0, 8)}`;
    $("#detailBody").innerHTML = `<dl class="kv">${rows.map(([k, v]) => `<div class="kv-row"><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
    $("#detail").showModal();
  }

  $("#closeDetail").addEventListener("click", () => $("#detail").close());
  $("#detail").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $("#deleteBtn").addEventListener("click", async () => {
    if (!openId) return;
    if (!confirm("ลบคำตอบนี้ออกจากฐานข้อมูล? ย้อนกลับไม่ได้")) return;
    try {
      await api(`/api/admin/responses/${openId}`, { method: "DELETE" });
      all = all.filter((r) => r.id !== openId);
      $("#detail").close();
      fillRoleFilter();
      render();
      toast("ลบคำตอบแล้ว");
    } catch (e) { if (e.message !== "unauthorized") toast(e.message); }
  });

  /* Events */
  $("#roleFilter").addEventListener("change", () => { shown = PAGE; render(); });
  $("#periodFilter").addEventListener("change", () => { shown = PAGE; render(); });
  $("#refreshBtn").addEventListener("click", async () => { await load(); toast("อัปเดตข้อมูลแล้ว"); });
  document.addEventListener("input", (e) => { if (e.target.id === "search") { search = e.target.value; shown = PAGE; renderTable(); } });
  document.addEventListener("click", (e) => {
    if (e.target.id === "moreBtn") { shown += PAGE; renderTable(); return; }
    const tr = e.target.closest("tbody tr[data-id]");
    if (tr) openDetail(tr.dataset.id);
  });
  document.addEventListener("keydown", (e) => {
    const tr = e.target.closest?.("tbody tr[data-id]");
    if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDetail(tr.dataset.id); }
  });

  /* Init */
  (async () => {
    try {
      await api("/api/admin/me");
      showDash();
      await load();
    } catch { /* showLogin already called on 401 */ }
  })();
})();
