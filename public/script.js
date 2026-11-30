/* DevPulse survey page */
(() => {
  "use strict";
  const { LIKERT_LABELS, STATEMENTS, SCALE_WORDS, STEPS, signed } = window.DEVPULSE;
  const DRAFT_KEY = "devpulse.draft.v2";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CHECK = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const draftStore = {
    get() { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch { return null; } },
    set(v) { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(v)); } catch { /* ignore */ } },
    clear() { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } },
  };

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2800);
  }

  /* Views */
  function show(view) {
    $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${view}`));
    window.scrollTo({ top: 0 });
  }
  document.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (!go) return;
    e.preventDefault();
    show(go.dataset.go);
  });

  /* Render */
  function renderOptions(q) {
    const type = q.type === "checkbox" ? "checkbox" : "radio";
    const opt = (id, value, text) => `
      <div class="opt">
        <input type="${type}" id="${id}" name="${q.id}" value="${esc(value)}">
        <label for="${id}"><span class="mark">${CHECK}</span><span>${esc(text)}</span></label>
      </div>`;
    const items = q.options.map((o, i) => opt(`${q.id}_${i}`, o, o)).join("");
    const other = q.other ? opt(`${q.id}_other`, "__other", "อื่น ๆ โปรดระบุ") : "";
    const otherInput = q.other ? `<input class="field other-in" type="text" name="${q.id}__other" maxlength="80" placeholder="ระบุ" aria-label="ระบุอื่น ๆ">` : "";
    return `<div class="options ${q.cols === 2 ? "cols-2" : ""}">${items}${other}</div>${otherInput}`;
  }

  function renderLikert() {
    const head = `<div class="likert-head" aria-hidden="true"><span>ข้อความ</span>${LIKERT_LABELS.map((l) => `<span>${l}</span>`).join("")}</div>`;
    const rows = STATEMENTS.map((s) => `
      <div class="likert-row" data-stmt="${s.id}" role="radiogroup" aria-label="${esc(s.text)}">
        <div class="stmt">${esc(s.text)}</div>
        ${LIKERT_LABELS.map((l, i) => `
          <div class="likert-cell">
            <input type="radio" id="${s.id}_${i + 1}" name="${s.id}" value="${i + 1}">
            <label for="${s.id}_${i + 1}" title="${l}">${i + 1}<span class="sr">${l}</span></label>
          </div>`).join("")}
      </div>`).join("");
    const key = `<div class="likert-key"><span>1 ${LIKERT_LABELS[0]}</span><span>5 ${LIKERT_LABELS[4]}</span></div>`;
    return `${key}<div class="likert">${head}${rows}</div>`;
  }

  function renderScale(q) {
    return `
      <div class="scale-val" data-scale-val>0</div>
      <div class="scale-word" data-scale-word>${SCALE_WORDS["0"]}</div>
      <input type="range" name="${q.id}" min="${q.min}" max="${q.max}" step="1" value="0" aria-label="${esc(q.label)}">
      <div class="scale-ends"><span>−5 แย่ลงมาก</span><span>0</span><span>+5 ดีขึ้นมาก</span></div>`;
  }

  function renderQuestion(q) {
    let body = "";
    if (q.type === "radio" || q.type === "checkbox") body = renderOptions(q);
    else if (q.type === "likert") body = renderLikert();
    else if (q.type === "scale") body = renderScale(q);
    else if (q.type === "textarea") body = `
      <textarea name="${q.id}" maxlength="${q.maxLength}" placeholder="${esc(q.placeholder || "")}" aria-label="${esc(q.label)}"></textarea>
      <div class="counter"><span data-count="${q.id}">0</span> / ${q.maxLength}</div>`;

    const err = q.type === "likert" ? "ยังตอบไม่ครบทุกข้อความ" : q.type === "scale" ? "เลื่อนแถบเพื่อเลือกระดับ เลือก 0 ได้ถ้าไม่เปลี่ยนแปลง" : "ข้อนี้ต้องตอบ";
    return `
      <div class="q" data-q="${q.id}">
        <span class="q-label">${esc(q.label)}${q.required ? "" : '<span class="req">ไม่บังคับ</span>'}</span>
        ${q.hint && q.required ? `<p class="q-hint">${esc(q.hint)}</p>` : ""}
        <div class="q-body">${body}</div>
        <p class="q-error">${err}</p>
      </div>`;
  }

  function renderSteps() {
    $("#steps").innerHTML = STEPS.map((s, i) => `
      <section class="step" data-step="${i}">
        <div class="step-head">
          <p class="step-kicker">ส่วนที่ ${i + 1} จาก ${STEPS.length}</p>
          <h2>${esc(s.title)}</h2>
          <p>${esc(s.desc)}</p>
        </div>
        ${s.key === "review" ? '<div class="review" id="reviewBox"></div>' : s.questions.map(renderQuestion).join("")}
      </section>`).join("");
    $("#stepList").innerHTML = STEPS.map((s, i) => `
      <li data-jump="${i}"><span class="n">${String(i + 1).padStart(2, "0")}</span><span class="txt">${esc(s.title)}</span></li>`).join("");
  }

  /* Read answers */
  const allQuestions = () => STEPS.flatMap((s) => s.questions);
  const form = () => $("#surveyForm");

  function readQuestion(q) {
    const f = form();
    const otherText = () => f.elements[`${q.id}__other`].value.trim() || "อื่น ๆ";
    if (q.type === "radio") {
      const v = f.querySelector(`input[name="${q.id}"]:checked`)?.value ?? "";
      return v === "__other" ? otherText() : v;
    }
    if (q.type === "checkbox") return $$(`input[name="${q.id}"]:checked`, f).map((el) => (el.value === "__other" ? otherText() : el.value));
    if (q.type === "likert") {
      const out = {};
      STATEMENTS.forEach((s) => {
        const v = f.querySelector(`input[name="${s.id}"]:checked`)?.value;
        out[s.id] = v ? Number(v) : null;
      });
      return out;
    }
    if (q.type === "scale") return Number(f.elements[q.id].value);
    if (q.type === "textarea") return f.elements[q.id].value.trim();
    return null;
  }
  const collect = () => Object.fromEntries(allQuestions().map((q) => [q.id, readQuestion(q)]));

  /* Draft */
  let scaleTouched = false;
  let current = 0;
  let maxReached = 0;

  function saveDraft() {
    const fields = {};
    $$("input, textarea", form()).forEach((el) => {
      if (el.type === "radio" || el.type === "checkbox") { if (el.checked) fields[el.id] = true; }
      else if (el.name) fields[`name:${el.name}`] = el.value;
    });
    draftStore.set({ step: current, maxReached, scaleTouched, fields });
  }

  function restoreDraft() {
    const d = draftStore.get();
    if (!d) return;
    Object.entries(d.fields || {}).forEach(([k, v]) => {
      if (k.startsWith("name:")) { const el = form().elements[k.slice(5)]; if (el) el.value = v; }
      else { const el = document.getElementById(k); if (el) el.checked = true; }
    });
    scaleTouched = !!d.scaleTouched;
    maxReached = d.maxReached || 0;
    current = d.step || 0;
  }

  /* Validation */
  function validateStep(i, scroll = true) {
    let firstBad = null;
    STEPS[i].questions.forEach((q) => {
      if (!q.required) return;
      const box = $(`.q[data-q="${q.id}"]`);
      const v = readQuestion(q);
      let valid = true;
      if (q.type === "radio") valid = !!v;
      else if (q.type === "checkbox") valid = v.length > 0;
      else if (q.type === "scale") valid = scaleTouched;
      else if (q.type === "likert") {
        STATEMENTS.forEach((s) => {
          const missing = v[s.id] == null;
          $(`.likert-row[data-stmt="${s.id}"]`).classList.toggle("invalid", missing);
          if (missing) valid = false;
        });
      }
      box.classList.toggle("invalid", !valid);
      if (!valid && !firstBad) firstBad = box;
    });
    if (firstBad && scroll) firstBad.scrollIntoView({ behavior: "smooth", block: "center" });
    return !firstBad;
  }

  /* Dynamic UI */
  function syncUI() {
    const f = form();
    allQuestions().forEach((q) => {
      if (q.other) f.elements[`${q.id}__other`].classList.toggle("show", !!$(`#${q.id}_other`).checked);
      if (q.type === "checkbox" && q.max) {
        const boxes = $$(`input[name="${q.id}"]`, f);
        const count = boxes.filter((b) => b.checked).length;
        boxes.forEach((b) => { b.disabled = !b.checked && count >= q.max; });
      }
      if (q.type === "textarea") $(`[data-count="${q.id}"]`).textContent = f.elements[q.id].value.length;
      if (q.type === "scale") {
        const v = Number(f.elements[q.id].value);
        const el = $("[data-scale-val]");
        el.textContent = signed(v);
        el.classList.toggle("pos", v > 0);
        el.classList.toggle("neg", v < 0);
        $("[data-scale-word]").textContent = SCALE_WORDS[v];
      }
    });
  }

  function onChange(e) {
    const el = e.target;
    const q = allQuestions().find((x) => x.id === el.name);
    if (q?.exclusive && el.type === "checkbox" && el.checked) {
      $$(`input[name="${q.id}"]`, form()).forEach((b) => {
        if (b !== el && (el.value === q.exclusive || b.value === q.exclusive)) b.checked = false;
      });
    }
    if (q?.type === "scale") scaleTouched = true;
    const box = el.closest(".q");
    if (box?.classList.contains("invalid")) {
      el.closest(".likert-row")?.classList.remove("invalid");
      if (!box.querySelector(".likert-row.invalid")) box.classList.remove("invalid");
    }
    syncUI();
    saveDraft();
  }

  /* Navigation */
  function goStep(i) {
    current = Math.max(0, Math.min(STEPS.length - 1, i));
    maxReached = Math.max(maxReached, current);
    $$(".step").forEach((s) => s.classList.toggle("is-active", Number(s.dataset.step) === current));
    $$("#stepList li").forEach((li, idx) => {
      li.classList.toggle("current", idx === current);
      li.classList.toggle("done", idx !== current && idx <= maxReached);
    });
    $("#progressBar").style.transform = `scaleX(${(current + 1) / STEPS.length})`;
    $("#stepCount").textContent = `${current + 1} / ${STEPS.length}`;
    $("#prevBtn").disabled = current === 0;
    const last = current === STEPS.length - 1;
    $("#nextBtn").textContent = last ? "ส่งคำตอบ" : current === STEPS.length - 2 ? "ตรวจทาน" : "ถัดไป";
    if (last) renderReview();
    saveDraft();
  }

  function renderReview() {
    const d = collect();
    const list = (a) => (a.length ? esc(a.join(", ")) : '<span class="muted">—</span>');
    const text = (v) => (v ? esc(v) : '<span class="muted">—</span>');
    const answered = Object.values(d.likert).filter((x) => x != null).length;
    const rows = [
      ["บทบาท", text(d.role)], ["ประสบการณ์", text(d.exp)], ["องค์กร", text(d.org)],
      ["เครื่องมือ AI", list(d.tools)], ["ความถี่ในการใช้", text(d.freq)],
      ["ความเห็นต่อข้อความ", `ตอบ ${answered} จาก ${STATEMENTS.length} ข้อ`],
      ["ผลกระทบโดยรวม", `<span class="num ${d.overall > 0 ? "add" : d.overall < 0 ? "del" : ""}">${signed(d.overall)}</span> ${SCALE_WORDS[d.overall]}`],
      ["งานที่เปลี่ยนมากที่สุด", list(d.areas)], ["ปัญหาที่เจอ", list(d.problems)],
      ["อนาคตอาชีพ", text(d.career)], ["เล่าปัญหา", text(d.worry)],
      ["สิ่งที่อยากได้", list(d.solutions)], ["การสนับสนุนจากองค์กร", text(d.support)],
      ["เครื่องมือที่อยากได้", text(d.idea)],
    ];
    $("#reviewBox").innerHTML = `<dl class="kv">${rows.map(([k, v]) => `<div class="kv-row"><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
  }

  async function next() {
    if (current < STEPS.length - 1) {
      if (!validateStep(current)) { toast("ยังตอบไม่ครบ ดูข้อที่ขึ้นสีแดง"); return; }
      goStep(current + 1);
      window.scrollTo({ top: 0 });
      return;
    }
    for (let i = 0; i < STEPS.length - 1; i++) {
      if (!validateStep(i, false)) { goStep(i); toast("ยังมีข้อที่ไม่ได้ตอบในส่วนนี้"); return; }
    }
    await submit();
  }

  async function submit() {
    const btn = $("#nextBtn");
    btn.disabled = true;
    btn.textContent = "กำลังส่ง";
    const data = collect();
    try {
      const res = await fetch("/api/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `ส่งไม่สำเร็จ (${res.status})`);
      }
      draftStore.clear();
      renderPersonal(data);
      show("thanks");
    } catch (e) {
      toast(e.message === "Failed to fetch" ? "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ คำตอบยังอยู่ ลองส่งใหม่อีกครั้ง" : e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "ส่งคำตอบ";
    }
  }

  function renderPersonal(d) {
    const top = STATEMENTS.map((s) => ({ ...s, v: d.likert[s.id] })).sort((a, b) => b.v - a.v)[0];
    $("#personalSummary").innerHTML = `
      <p>คุณเป็น <strong>${esc(d.role)}</strong> ประสบการณ์ ${esc(d.exp)}
      ให้คะแนนผลกระทบโดยรวม <strong class="num ${d.overall > 0 ? "add" : d.overall < 0 ? "del" : ""}">${signed(d.overall)}</strong>
      ข้อที่เห็นด้วยมากที่สุดคือ “${esc(top.text)}”
      และสิ่งแรกที่อยากได้คือ <strong>${esc(d.solutions[0] || "—")}</strong></p>`;
  }

  function resetForm() {
    form().reset();
    scaleTouched = false;
    maxReached = 0;
    $$(".invalid").forEach((x) => x.classList.remove("invalid"));
    draftStore.clear();
    syncUI();
    goStep(0);
  }

  /* Init */
  document.addEventListener("DOMContentLoaded", () => {
    renderSteps();
    const f = form();
    f.addEventListener("change", onChange);
    f.addEventListener("input", (e) => { if (e.target.matches("textarea, input[type=range], input[type=text]")) onChange(e); });
    f.addEventListener("submit", (e) => e.preventDefault());
    $("#nextBtn").addEventListener("click", next);
    $("#prevBtn").addEventListener("click", () => { goStep(current - 1); window.scrollTo({ top: 0 }); });
    $("#stepList").addEventListener("click", (e) => {
      const li = e.target.closest("li.done");
      if (li) { goStep(Number(li.dataset.jump)); window.scrollTo({ top: 0 }); }
    });
    $("#againBtn").addEventListener("click", () => { resetForm(); show("survey"); });

    restoreDraft();
    syncUI();
    goStep(current);
  });
})();
