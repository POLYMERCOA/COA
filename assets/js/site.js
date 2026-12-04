(() => {
  "use strict";

  const root = document.documentElement.dataset.root || "";
  const normalize = (value) => String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  /* ----------------------------- COA table search ---------------------------- */
  const table = document.querySelector("[data-coa-table]");
  if (table) {
    const form = document.querySelector("[data-coa-search]");
    const input = form ? form.querySelector("input[type='search']") : null;
    const chips = Array.from(document.querySelectorAll("[data-filter-category]"));
    const countEl = document.querySelector("[data-result-count]");
    const emptyEl = document.querySelector("[data-empty]");
    const rows = Array.from(table.querySelectorAll("tbody tr[data-row]"));
    const params = new URLSearchParams(window.location.search);
    let category = "all";

    if (input && params.get("q")) input.value = params.get("q");
    if (params.get("category")) {
      const wanted = params.get("category").toLowerCase();
      const match = chips.find((chip) => (chip.dataset.filterCategory || "").toLowerCase() === wanted);
      if (match) category = match.dataset.filterCategory;
    }
    chips.forEach((chip) => {
      chip.setAttribute("aria-pressed", chip.dataset.filterCategory === category ? "true" : "false");
    });

    const apply = () => {
      const query = normalize(input ? input.value : "");
      let visible = 0;
      rows.forEach((row) => {
        const haystack = normalize(row.dataset.search || row.textContent);
        const rowCategory = row.dataset.category || "";
        const matchesText = !query || haystack.includes(query);
        const matchesCategory = category === "all" || rowCategory === category;
        const show = matchesText && matchesCategory;
        row.hidden = !show;
        if (show) visible += 1;
      });
      if (countEl) {
        countEl.innerHTML = `Showing <strong>${visible}</strong> of ${rows.length} documents`;
      }
      if (emptyEl) emptyEl.style.display = visible === 0 ? "block" : "none";
      if (table.dataset.updateUrl === "true") {
        const next = new URL(window.location.href);
        if (query) next.searchParams.set("q", input.value.trim());
        else next.searchParams.delete("q");
        if (category !== "all") next.searchParams.set("category", category);
        else next.searchParams.delete("category");
        window.history.replaceState({}, "", next);
      }
    };

    if (input) {
      input.addEventListener("input", apply);
      input.addEventListener("search", apply);
    }
    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        apply();
        if (input) input.focus();
      });
    }
    chips.forEach((chip) => {
      chip.addEventListener("click", () => {
        category = chip.dataset.filterCategory || "all";
        chips.forEach((item) => item.setAttribute("aria-pressed", item === chip ? "true" : "false"));
        apply();
      });
    });
    apply();
  }

  /* ------------------------------- PDF viewer -------------------------------- */
  const dialog = document.getElementById("coa-viewer");
  if (dialog) {
    const frame = dialog.querySelector("iframe");
    const openers = document.querySelectorAll("[data-open-viewer]");
    const loadFrame = () => {
      if (frame && !frame.getAttribute("src")) {
        frame.setAttribute("src", frame.dataset.src || "");
      }
    };
    openers.forEach((button) => {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        loadFrame();
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else if (frame) {
          window.open(frame.dataset.src, "_blank", "noopener");
        }
      });
    });
    dialog.querySelectorAll("[data-close-viewer]").forEach((button) => {
      button.addEventListener("click", () => dialog.close());
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  /* -------------------------------- Copy text -------------------------------- */
  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const target = document.getElementById(button.dataset.copy);
      if (!target) return;
      const text = target.innerText.trim();
      try {
        await navigator.clipboard.writeText(text);
      } catch (error) {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      const oldLabel = button.getAttribute("aria-label") || "Copy";
      button.classList.add("is-copied");
      button.setAttribute("aria-label", "Copied");
      button.title = "Copied";
      window.setTimeout(() => {
        button.classList.remove("is-copied");
        button.setAttribute("aria-label", oldLabel);
        button.title = "";
      }, 1800);
    });
  });

  /* ------------------------------ Batch verifier ----------------------------- */
  const verifyForm = document.querySelector("[data-verify-form]");
  if (verifyForm) {
    const input = verifyForm.querySelector("input[name='query']");
    const result = document.querySelector("[data-verify-result]");
    let records = null;
    let loading = false;

    const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[char]));

    const loadRecords = async () => {
      if (records || loading) return records;
      loading = true;
      try {
        const response = await fetch(`${root}data/coas.json`, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error("Unable to load the COA index.");
        records = await response.json();
      } catch (error) {
        records = [];
        if (result) {
          result.classList.add("is-visible");
          result.innerHTML = `<div class="verify-result-card"><h3>Lookup unavailable</h3><p>The COA index could not be loaded. You can still <a href="${root}coa/">browse the full library</a> or contact <a href="mailto:info@vivalr.com">info@vivalr.com</a>.</p></div>`;
        }
      } finally {
        loading = false;
      }
      return records;
    };

    const showNotFound = (query) => {
      if (!result) return;
      result.classList.add("is-visible");
      result.innerHTML = `<div class="verify-result-card">
        <div class="result-top"><h3>No match in the public library</h3><span class="pill pill-rep">Not found</span></div>
        <p class="mt-16">No public certificate matched <strong>${escapeHtml(query)}</strong>. Check the batch number and document number, or <a href="${root}coa/">browse all 16 documents</a>.</p>
        <div class="result-actions mt-16"><a class="btn btn-primary btn-sm" href="mailto:info@vivalr.com?subject=COA%20verification%20request">Ask the quality team</a></div>
      </div>`;
    };

    const showRecord = (record) => {
      if (!result) return;
      const pageUrl = `${root}coa/${record.slug}/`;
      const pdfUrl = `${root}pdf/${record.slug}-coa.pdf`;
      result.classList.add("is-visible");
      result.innerHTML = `<div class="verify-result-card">
        <div class="result-top">
          <div><span class="eyebrow">Document match</span><h3 class="mt-0">${escapeHtml(record.product_name)}</h3></div>
          <span class="pill pill-pass">${escapeHtml(record.status_summary)}</span>
        </div>
        <div class="result-meta">
          <div><span>Batch / Lot</span><strong>${escapeHtml(record.batch)}</strong></div>
          <div><span>Document</span><strong>${escapeHtml(record.document_no)}</strong></div>
          <div><span>Purity</span><strong>${escapeHtml(record.purity)}</strong></div>
        </div>
        <p class="subtle">${escapeHtml(record.release_status)} · Analysed ${escapeHtml(record.analysis_date)} · ${escapeHtml(record.purity_method)}</p>
        <div class="result-actions">
          <a class="btn btn-primary btn-sm" href="${pageUrl}">Open certificate page</a>
          <a class="btn btn-ghost btn-sm" href="${pdfUrl}" target="_blank" rel="noopener">Open PDF</a>
        </div>
      </div>`;
    };

    const verify = async () => {
      const query = (input ? input.value : "").trim();
      if (!query) {
        if (input) input.focus();
        return;
      }
      const data = await loadRecords();
      if (!Array.isArray(data) || data.length === 0) return;
      const needle = normalize(query);
      const record = data.find((item) => {
        const aliases = Array.isArray(item.aliases) ? item.aliases.join(" ") : "";
        return normalize([
          item.short, item.product_name, item.cas, item.batch, item.document_no,
          item.formula, aliases,
        ].join(" ")).includes(needle);
      });
      if (record) showRecord(record);
      else showNotFound(query);
    };

    verifyForm.addEventListener("submit", (event) => {
      event.preventDefault();
      verify();
    });

    const params = new URLSearchParams(window.location.search);
    const prefill = params.get("batch") || params.get("q") || params.get("doc");
    if (prefill && input) {
      input.value = prefill;
      verify();
    }
  }

  /* ------------------------- Close mobile menu on click ---------------------- */
  document.querySelectorAll(".nav-mobile a").forEach((link) => {
    link.addEventListener("click", () => {
      const details = link.closest("details");
      if (details) details.open = false;
    });
  });
})();
