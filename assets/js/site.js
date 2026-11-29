(function () {
  "use strict";

  const DATA = window.SITE_DATA || { products: [] };
  const I18N = window.SITE_I18N || {};
  const CONFIG = window.SITE_CONFIG || {};
  const BASE = window.SITE_BASE || "";
  const PRODUCTS = DATA.products || [];
  const BY_ID = new Map(PRODUCTS.map(function (product) { return [product.id, product]; }));
  const CATEGORY_KEY = {
    passenger: "catPassenger",
    suv: "catSuv",
    ev: "catEvShort",
    runflat: "catRunflat",
    commercial: "catCommercial",
    "long-haul": "catTbrLongHaul",
    regional: "catTbrRegional",
    "light-truck": "catTbrLightTruck",
    winter: "catTbrWinter",
    mining: "catTbrMining",
    bus: "catTbrBus"
  };
  const TAG_LABEL = { ev: "EV", runflat: "RUN FLAT", at: "A/T", mt: "M/T", taxi: "TAXI" };
  const LANG_META = { zh: "zh-CN", en: "en", ru: "ru" };
  const STORE_KEY = "sf-lang";

  let lang = "zh";
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved && ["zh", "en", "ru"].includes(saved)) lang = saved;
  } catch (error) {
    lang = "zh";
  }

  const state = { group: "all", filter: "all", q: "", size: { w: "", ar: "", r: "" } };
  const $ = function (selector, scope) { return (scope || document).querySelector(selector); };
  const $$ = function (selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); };

  function t(key) {
    const dictionary = I18N[lang] || I18N.zh || {};
    const value = dictionary[key] || (I18N.zh && I18N.zh[key]) || key;
    const counts = DATA.counts || {};
    if (typeof value !== "string") return value;
    return value
      .replace(/\{models\}/g, String(PRODUCTS.length))
      .replace(/\{specs\}/g, String(DATA.specCount || PRODUCTS.reduce(function (sum, product) {
        return sum + (product.specs || []).length;
      }, 0)))
      .replace(/\{passengerModels\}/g, String(counts.passengerGroup || 0))
      .replace(/\{tbrModels\}/g, String(counts.tbrGroup || 0));
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function categoryLabel(product) {
    if (((product.tags || []).includes("runflat")) && product.group !== "tbr") return t("catRunflat");
    if (((product.tags || []).includes("ev")) && product.group !== "tbr") return t("catEvShort");
    return t(CATEGORY_KEY[product.category] || "catPassenger");
  }

  function summary(product) {
    return (product.summary && (product.summary[lang] || product.summary.zh)) || "";
  }

  function parseSize(value) {
    const text = String(value || "").toUpperCase().replace(/\s+/g, "");
    const normalized = text.replace(/^(?:P|LT)/, "");
    let match = normalized.match(/^(\d{1,3}(?:\.\d{1,2})?)\/(\d{2})(?:RF|ZR|R)(\d{2}(?:\.\d)?)/);
    if (match) return { w: Number(match[1]), ar: Number(match[2]), r: Number(match[3]) };
    match = normalized.match(/^(\d{1,3}(?:\.\d{1,2})?)R(\d{2}(?:\.\d)?)/);
    if (match) return { w: Number(match[1]), ar: null, r: Number(match[2]) };
    return null;
  }

  function specSize(spec) {
    if (Array.isArray(spec)) return spec[0] || "";
    return spec && spec.size ? spec.size : "";
  }

  function applyI18n() {
    document.documentElement.lang = LANG_META[lang] || "zh-CN";
    $$("[data-i18n]").forEach(function (element) {
      const value = t(element.getAttribute("data-i18n"));
      if (value) element.textContent = value;
    });
    $$("[data-i18n-placeholder]").forEach(function (element) {
      element.setAttribute("placeholder", t(element.getAttribute("data-i18n-placeholder")));
    });
    $$("[data-i18n-aria-label]").forEach(function (element) {
      element.setAttribute("aria-label", t(element.getAttribute("data-i18n-aria-label")));
    });
    const titleKey = "title" + lang.charAt(0).toUpperCase() + lang.slice(1);
    if (document.body.dataset[titleKey]) document.title = document.body.dataset[titleKey];
  }

  function refreshPage() {
    renderFeatured();
    renderCatalog();
    renderRelated();
    localizeProductPage();
    fillSizeSelects();
    populateContactSelect();
    updateContactSizes();
    resetAssistantConversation();
  }

  function bindLanguage() {
    const select = $("#languageSwitch");
    if (!select) return;
    select.value = lang;
    select.addEventListener("change", function (event) {
      lang = event.target.value;
      try { localStorage.setItem(STORE_KEY, lang); } catch (error) { /* storage can be unavailable */ }
      applyI18n();
      refreshPage();
    });
  }

  function bindMenu() {
    const toggle = $("#menuToggle");
    const nav = $("#mainNav");
    if (!toggle || !nav) return;
    toggle.addEventListener("click", function () {
      const open = document.body.classList.toggle("nav-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) {
        document.body.classList.remove("nav-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        document.body.classList.remove("nav-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  function bindHeader() {
    const header = $("#siteHeader");
    if (!header) return;
    const update = function () { header.classList.toggle("is-scrolled", window.scrollY > 8); };
    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  function observeReveals() {
    const elements = $$("[data-reveal]");
    if (!elements.length) return;
    if (!("IntersectionObserver" in window)) {
      elements.forEach(function (element) { element.classList.add("is-visible"); });
      return;
    }
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -30px" });
    elements.forEach(function (element) { observer.observe(element); });
  }

  function cardHTML(product) {
    const href = BASE + "products/" + product.id + ".html";
    const badges = (product.tags || []).map(function (tag) {
      return '<span class="badge ' + (tag === "ev" ? "badge-accent" : "badge-tag") + '">' + TAG_LABEL[tag] + "</span>";
    }).join("");
    const sizes = (product.specs || []).slice(0, 2).map(function (row) {
      return '<span class="size-chip">' + escapeHtml(String(specSize(row)).replace(/XL$/, "")) + "</span>";
    }).join("");
    return '<article class="product-card ' + escapeHtml(product.kind || "passenger") + '-card">' +
      '<a class="card-media" href="' + href + '" aria-label="' + escapeHtml(product.model) + '">' +
        '<img src="' + BASE + escapeHtml(product.image) + '" alt="' + escapeHtml(product.model) + ' tire" width="620" height="431" loading="lazy">' +
        '<span class="card-badges">' + badges + "</span>" +
      "</a>" +
      '<div class="card-body">' +
        '<div class="card-meta"><span>' + escapeHtml(categoryLabel(product)) + "</span><span>" + (product.specs || []).length + " " + escapeHtml(t("unitSpecs")) + "</span></div>" +
        '<h3><a href="' + href + '">' + escapeHtml(product.model) + "</a></h3>" +
        '<p class="card-summary">' + escapeHtml(summary(product)) + "</p>" +
        '<div class="card-foot"><div class="card-sizes">' + sizes + '</div><a class="arrow-link" href="' + href + '">' + escapeHtml(t("cardView")) + " <span>→</span></a></div>" +
      "</div></article>";
  }

  function renderFeatured() {
    const grid = $("#featuredGrid");
    if (!grid) return;
    const ids = (grid.getAttribute("data-featured") || "").split(",").filter(Boolean);
    grid.innerHTML = ids.map(function (id) { return BY_ID.get(id); }).filter(Boolean).map(cardHTML).join("");
  }

  function bindCatalog() {
    const grid = $("#productGrid");
    if (!grid) return;
    const params = new URLSearchParams(window.location.search);
    state.group = params.get("group") || "all";
    state.filter = params.get("type") || "all";
    if (state.filter !== "all") {
      state.group = ["long-haul", "regional", "light-truck", "winter", "mining", "bus"].includes(state.filter)
        ? "tbr"
        : "passenger";
    }
    state.q = params.get("q") || "";
    state.size = { w: params.get("w") || "", ar: params.get("ar") || "", r: params.get("r") || "" };
    const sizeParam = params.get("size");
    if (sizeParam) {
      const parsed = parseSize(sizeParam);
      if (parsed) {
        state.size.w = String(parsed.w);
        state.size.ar = parsed.ar ? String(parsed.ar) : "";
        state.size.r = String(parsed.r);
      }
    }
    const search = $("#productSearch");
    if (search) search.value = state.q;
    const syncFilterVisibility = function () {
      $$("[data-group-filter]").forEach(function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-group-filter") === state.group);
      });
      $$("[data-filter]").forEach(function (button) {
        const categoryGroup = button.getAttribute("data-category-group") || "all";
        button.hidden = state.group !== "all" && categoryGroup !== "all" && categoryGroup !== state.group;
        button.classList.toggle("is-active", button.getAttribute("data-filter") === state.filter);
      });
    };
    $$("[data-group-filter]").forEach(function (button) {
      button.addEventListener("click", function () {
        state.group = button.getAttribute("data-group-filter") || "all";
        const filterGroup = $("[data-filter]" + (state.filter === "all" ? "" : '[data-filter="' + state.filter + '"]'));
        if (state.filter !== "all" && filterGroup && filterGroup.getAttribute("data-category-group") !== state.group) {
          state.filter = "all";
        }
        syncFilterVisibility();
        syncCatalogUrl();
        renderCatalog();
      });
    });
    $$("[data-filter]").forEach(function (button) {
      button.addEventListener("click", function () {
        state.filter = button.getAttribute("data-filter") || "all";
        const categoryGroup = button.getAttribute("data-category-group") || "all";
        if (state.filter !== "all" && categoryGroup !== "all") {
          state.group = categoryGroup;
        }
        syncFilterVisibility();
        $$("[data-filter]").forEach(function (item) { item.classList.toggle("is-active", item === button); });
        syncCatalogUrl();
        renderCatalog();
      });
    });
    if (search) {
      let timer;
      search.addEventListener("input", function () {
        state.q = search.value.trim();
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          syncCatalogUrl();
          renderCatalog();
        }, 120);
      });
    }
    const clear = function () {
      state.group = "all";
      state.filter = "all";
      state.q = "";
      state.size = { w: "", ar: "", r: "" };
      if (search) search.value = "";
      syncFilterVisibility();
      syncCatalogUrl();
      renderCatalog();
    };
    ["clearFilters", "emptyClear"].forEach(function (id) {
      const button = document.getElementById(id);
      if (button) button.addEventListener("click", clear);
    });
    syncFilterVisibility();
    renderCatalog();
  }

  function syncCatalogUrl() {
    if (!$("#productGrid")) return;
    const params = new URLSearchParams();
    if (state.group !== "all") params.set("group", state.group);
    if (state.filter !== "all") params.set("type", state.filter);
    if (state.q) params.set("q", state.q);
    if (state.size.w) params.set("w", state.size.w);
    if (state.size.ar) params.set("ar", state.size.ar);
    if (state.size.r) params.set("r", state.size.r);
    const query = params.toString();
    history.replaceState(null, "", window.location.pathname + (query ? "?" + query : ""));
  }

  function productMatches(product) {
    if (state.group !== "all" && product.group !== state.group) return false;
    if (state.filter !== "all") {
      if (state.filter === "ev" || state.filter === "runflat") {
        if (!(product.tags || []).includes(state.filter)) return false;
      } else if (product.category !== state.filter) {
        return false;
      }
    }
    if (state.q) {
      const haystack = [product.model, product.summary.zh, product.summary.en, product.summary.ru]
        .concat((product.specs || []).map(specSize))
        .join(" ").toLowerCase();
      if (!haystack.includes(state.q.toLowerCase())) return false;
    }
    if (state.size.w || state.size.ar || state.size.r) {
      const match = (product.specs || []).some(function (row) {
        const size = parseSize(specSize(row));
        if (!size) return false;
        if (state.size.w && String(size.w) !== state.size.w) return false;
        if (state.size.ar && String(size.ar || "") !== state.size.ar) return false;
        if (state.size.r && String(size.r) !== state.size.r) return false;
        return true;
      });
      if (!match) return false;
    }
    return true;
  }

  function renderCatalog() {
    const grid = $("#productGrid");
    if (!grid) return;
    const rows = PRODUCTS.filter(productMatches);
    grid.innerHTML = rows.map(cardHTML).join("");
    grid.hidden = rows.length === 0;
    const empty = $("#emptyState");
    if (empty) empty.hidden = rows.length !== 0;
    const count = $("#resultCount");
    if (count) count.textContent = String(rows.length);
    const sizeFilter = $("#sizeFilter");
    if (sizeFilter) {
      const parts = [state.size.w, state.size.ar, state.size.r].filter(Boolean);
      if (parts.length) {
        const label = state.size.w + (state.size.ar ? "/" + state.size.ar : "") + (state.size.r ? " R" + state.size.r : "");
        sizeFilter.textContent = t("sizeFilterPrefix") + " " + label;
        sizeFilter.hidden = false;
      } else {
        sizeFilter.hidden = true;
      }
    }
  }

  function fillSizeSelects() {
    const width = $("#sizeWidth");
    const ratio = $("#sizeRatio");
    const rim = $("#sizeRim");
    if (!width || !ratio || !rim) return;
    const sets = { width: new Set(), ratio: new Set(), rim: new Set() };
    PRODUCTS.forEach(function (product) {
      (product.specs || []).forEach(function (row) {
        const size = parseSize(specSize(row));
        if (!size) return;
        sets.width.add(size.w);
        if (size.ar) sets.ratio.add(size.ar);
        sets.rim.add(size.r);
      });
    });
    const fill = function (select, values, suffix) {
      const current = select.value;
      select.innerHTML = '<option value="">' + escapeHtml(t("any")) + "</option>" + Array.from(values).sort(function (a, b) { return a - b; }).map(function (value) {
        return '<option value="' + value + '">' + value + suffix + "</option>";
      }).join("");
      select.value = current;
    };
    fill(width, sets.width, "");
    fill(ratio, sets.ratio, "%");
    fill(rim, sets.rim, '"');
  }

  function bindSizeFinder() {
    const form = $("#sizeFinderForm");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const params = new URLSearchParams();
      [["sizeWidth", "w"], ["sizeRatio", "ar"], ["sizeRim", "r"]].forEach(function (pair) {
        const element = document.getElementById(pair[0]);
        if (element && element.value) params.set(pair[1], element.value);
      });
      const query = params.toString();
      window.location.href = BASE + "products.html" + (query ? "?" + query : "");
    });
  }

  function renderRelated() {
    const grid = $("#relatedGrid");
    if (!grid) return;
    const category = grid.getAttribute("data-related-category");
    const currentId = grid.getAttribute("data-current-id");
    let rows = PRODUCTS.filter(function (product) {
      return product.category === category && product.id !== currentId;
    });
    if (rows.length < 3) {
      const used = new Set(rows.map(function (product) { return product.id; }).concat(currentId));
      PRODUCTS.forEach(function (product) {
        if (rows.length < 3 && !used.has(product.id)) {
          rows.push(product);
          used.add(product.id);
        }
      });
    }
    grid.innerHTML = rows.slice(0, 3).map(cardHTML).join("");
  }

  function localizeProductPage() {
    const page = $("[data-product-page]");
    if (!page) return;
    const product = BY_ID.get(page.getAttribute("data-product-page"));
    if (!product) return;
    const summaryElement = $("#productSummary");
    if (summaryElement) summaryElement.textContent = summary(product);
    const categoryElement = $("#productCategory");
    if (categoryElement) categoryElement.textContent = categoryLabel(product);
    const contextElement = $("#productContext");
    if (contextElement && product.context) {
      const context = product.context[lang] || product.context.zh || {};
      const labels = (context.roads || []).concat([context.usage, context.position]).filter(Boolean);
      contextElement.innerHTML = labels.map(function (label) {
        return "<span>" + escapeHtml(label) + "</span>";
      }).join("");
    }
  }

  function bindSpecSearch() {
    const search = $("#specSearch");
    if (!search) return;
    const noMatch = $("#specNoMatch");
    const wrap = $(".table-wrap");
    search.addEventListener("input", function () {
      const query = search.value.trim().toLowerCase();
      const rows = $$("#specTableBody tr");
      let visible = 0;
      rows.forEach(function (row) {
        const show = !query || row.textContent.toLowerCase().includes(query);
        row.hidden = !show;
        if (show) visible += 1;
      });
      if (noMatch) noMatch.hidden = visible !== 0 || !rows.length;
      if (wrap) wrap.hidden = rows.length > 0 && visible === 0;
    });
  }

  let contactPrefilled = false;

  function applyContactPrefill() {
    if (contactPrefilled) return;
    const select = $("#formProduct");
    if (!select) return;
    const params = new URLSearchParams(window.location.search);
    const productId = params.get("product");
    const size = params.get("size");
    if (productId && BY_ID.has(productId)) {
      select.value = productId;
      updateContactSizes();
    }
    const sizeInput = $("#formSize");
    if (sizeInput && size) sizeInput.value = size;
    contactPrefilled = true;
  }

  function populateContactSelect() {
    const select = $("#formProduct");
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">' + escapeHtml(t("formSelectProduct")) + "</option>" + PRODUCTS.map(function (product) {
      return '<option value="' + escapeHtml(product.id) + '">' + escapeHtml(product.model) + "</option>";
    }).join("");
    select.value = BY_ID.has(current) ? current : "";
    applyContactPrefill();
  }

  function updateContactSizes() {
    const select = $("#formProduct");
    const list = $("#sizeOptions");
    if (!select || !list) return;
    const product = BY_ID.get(select.value);
    list.innerHTML = product ? (product.specs || []).map(function (row) {
      return '<option value="' + escapeHtml(specSize(row)) + '"></option>';
    }).join("") : "";
  }

  function bindContact() {
    const form = $("#inquiryForm");
    if (!form) return;
    const select = $("#formProduct");
    const status = $("#formStatus");
    const submitButton = form.querySelector('button[type="submit"]');

    function showStatus(message, isError) {
      if (!status) return;
      status.textContent = message;
      status.classList.toggle("is-error", Boolean(isError));
    }

    if (select) {
      select.addEventListener("change", updateContactSizes);
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get("sent") === "1") {
      showStatus(t("formSuccess"), false);
    }

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      const name = form.elements.name;
      const email = form.elements.email;
      const message = form.elements.message;
      const missing = [];
      [name, email, message].forEach(function (field) {
        if (!field || !field.value.trim()) {
          if (field) {
            field.classList.add("is-invalid");
            missing.push(field);
          }
        } else {
          field.classList.remove("is-invalid");
        }
      });
      if (!email.value.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
        email.classList.add("is-invalid");
        if (!missing.includes(email)) missing.push(email);
      }
      if (missing.length) {
        showStatus(t("formMissing"), true);
        missing[0].focus();
        return;
      }

      const product = BY_ID.get(select ? select.value : "");
      const values = {
        name: form.elements.name.value.trim(),
        company: form.elements.company.value.trim(),
        email: form.elements.email.value.trim(),
        country: form.elements.country.value.trim(),
        model: product ? product.model : "Catalog inquiry",
        size: form.elements.size.value.trim(),
        quantity: form.elements.quantity.value.trim(),
        destination: form.elements.destination.value.trim(),
        message: form.elements.message.value.trim()
      };
      const subject = "Tire inquiry - " + values.model + (values.size ? " / " + values.size : "");
      const endpoint = CONFIG.inquiryEndpoint || "";
      const fallbackEmail = CONFIG.fallbackEmail || "sales@shengfantire.com";

      if (endpoint) {
        if (submitButton) submitButton.disabled = true;
        showStatus(t("formSending"), false);
        try {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            body: JSON.stringify(Object.assign({}, values, {
              _subject: subject,
              _template: "table",
              _honey: form.elements._honey ? form.elements._honey.value : ""
            }))
          });
          const result = await response.json().catch(function () { return null; });
          if (!response.ok || !result || String(result.success).toLowerCase() !== "true") {
            throw new Error("Inquiry service rejected the submission");
          }
          showStatus(t("formSuccess"), false);
          form.reset();
          updateContactSizes();
        } catch (error) {
          showStatus(t("formFailed"), true);
        } finally {
          if (submitButton) submitButton.disabled = false;
        }
        return;
      }

      const body = [
        "Name: " + values.name,
        "Company: " + values.company,
        "Email: " + values.email,
        "Country / Region: " + values.country,
        "Product model: " + values.model,
        "Tire size: " + values.size,
        "Quantity: " + values.quantity,
        "Destination: " + values.destination,
        "",
        "Requirements:",
        values.message
      ].join("\n");
      window.location.href = "mailto:" + fallbackEmail + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      showStatus(t("formMailtoOpened"), false);
    });

    const copy = $("#copyEmail");
    if (copy) {
      copy.addEventListener("click", function () {
        const email = CONFIG.fallbackEmail || "sales@shengfantire.com";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(email).then(function () {
            showStatus(t("formEmailCopied"), false);
          }).catch(function () {
            showStatus(t("formCopyFailed"), true);
          });
        } else {
          showStatus(t("formCopyFailed"), true);
        }
      });
    }
    populateContactSelect();
    updateContactSizes();
  }

  function assistantAppendText(text, role) {
    const box = $("#assistantMessages");
    if (!box) return;
    const bubble = document.createElement("div");
    bubble.className = "assistant-message " + role;
    bubble.textContent = text;
    box.appendChild(bubble);
    box.scrollTop = box.scrollHeight;
  }

  function assistantAppendHtml(html, role) {
    const box = $("#assistantMessages");
    if (!box) return;
    const bubble = document.createElement("div");
    bubble.className = "assistant-message " + role;
    bubble.innerHTML = html;
    box.appendChild(bubble);
    box.scrollTop = box.scrollHeight;
  }

  function resetAssistantConversation() {
    const box = $("#assistantMessages");
    if (!box) return;
    box.innerHTML = "";
    assistantAppendText(t("chatGreeting"), "assistant");
  }

  function extractAssistantSize(text) {
    const value = String(text || "").toUpperCase();
    let match = value.match(/(?:P|LT)?\s*(\d{1,3}(?:\.\d{1,2})?)\s*\/\s*(\d{2})\s*(?:RF|ZR|R)\s*(\d{2}(?:\.\d)?)/);
    if (match) return { w: Number(match[1]), ar: Number(match[2]), r: Number(match[3]) };
    match = value.match(/(?:P|LT)?\s*(\d{1,3}(?:\.\d{1,2})?)\s*R\s*(\d{2}(?:\.\d)?)/);
    if (match) return { w: Number(match[1]), ar: null, r: Number(match[2]) };
    return null;
  }

  function assistantProductsBySize(size) {
    return PRODUCTS.filter(function (product) {
      return (product.specs || []).some(function (row) {
        const parsed = parseSize(specSize(row));
        return parsed && parsed.w === size.w && parsed.r === size.r && (size.ar == null || parsed.ar === size.ar);
      });
    });
  }

  function assistantProductsByCategory(category) {
    if (category === "ev") return PRODUCTS.filter(function (product) { return (product.tags || []).includes("ev"); });
    if (category === "runflat") return PRODUCTS.filter(function (product) { return (product.tags || []).includes("runflat"); });
    if (category === "tbr") return PRODUCTS.filter(function (product) { return product.group === "tbr"; });
    return PRODUCTS.filter(function (product) { return product.category === category; });
  }

  function assistantProductHtml(products, intro) {
    const unique = [];
    const seen = new Set();
    products.forEach(function (product) {
      if (!seen.has(product.id)) {
        seen.add(product.id);
        unique.push(product);
      }
    });
    const rows = unique.slice(0, 5).map(function (product) {
      const tags = (product.tags || []).map(function (tag) { return TAG_LABEL[tag] || tag; }).join(" · ");
      const meta = [categoryLabel(product), tags].filter(Boolean).join(" · ");
      return '<a class="assistant-result" href="' + escapeHtml(BASE + "products/" + product.id + ".html") + '">' +
        '<span><strong>' + escapeHtml(product.model) + '</strong><small>' + escapeHtml(meta) + '</small></span>' +
        '<em>' + escapeHtml(t("chatSpecs").replace("{count}", (product.specs || []).length)) + '</em>' +
        '<span aria-hidden="true">→</span></a>';
    }).join("");
    assistantAppendHtml('<p>' + escapeHtml(intro) + '</p><div class="assistant-results">' + rows + '</div>', "assistant");
  }

  function assistantContactHtml(prefix) {
    return '<p>' + escapeHtml(prefix || t("chatContactPrompt")) + '</p><div class="assistant-actions">' +
      '<a href="' + escapeHtml(BASE + "contact.html") + '">' + escapeHtml(t("chatInquiry")) + '</a>' +
      '<a href="https://wa.me/8613972252480" target="_blank" rel="noopener">' + escapeHtml(t("chatWhatsApp")) + '</a>' +
      '<a href="mailto:sales@shengfantire.com">' + escapeHtml(t("chatEmail")) + '</a></div>';
  }

  function assistantSalesResponse() {
    assistantAppendHtml('<p>' + escapeHtml(t("chatSalesAnswer")) + '</p>' + assistantContactHtml(t("chatContactPrompt")), "assistant");
  }

  function assistantHandleQuery(raw) {
    const query = String(raw || "").trim();
    if (!query) return;
    assistantAppendText(query, "user");
    const lower = query.toLowerCase();
    const size = extractAssistantSize(query);
    if (size) {
      const matches = assistantProductsBySize(size);
      if (matches.length) {
        assistantProductHtml(matches, t("chatResults").replace("{count}", matches.length));
      } else {
        assistantAppendHtml('<p>' + escapeHtml(t("chatNoMatch")) + '</p>' + assistantContactHtml(t("chatContactPrompt")), "assistant");
      }
      return;
    }
    const compact = query.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const modelMatches = PRODUCTS.filter(function (product) {
      const model = product.model.toUpperCase().replace(/[^A-Z0-9]/g, "");
      return model.length > 2 && compact.length > 2 && (compact.includes(model) || model.includes(compact));
    });
    if (modelMatches.length) {
      assistantProductHtml(modelMatches, t("chatResults").replace("{count}", modelMatches.length));
      return;
    }
    if (/suv|越野|crossover|внедорож|кроссовер/.test(lower)) {
      const matches = assistantProductsByCategory("suv");
      assistantProductHtml(matches, t("chatCategoryResults").replace("{category}", t("catSuv")));
      return;
    }
    if (/新能源|电动|electric|\bev\b|электр/.test(lower)) {
      const matches = assistantProductsByCategory("ev");
      assistantProductHtml(matches, t("chatCategoryResults").replace("{category}", t("catEvShort")));
      return;
    }
    if (/防爆|缺气保用|run.?flat/.test(lower)) {
      const matches = assistantProductsByCategory("runflat");
      assistantProductHtml(matches, t("chatCategoryResults").replace("{category}", t("catRunflat")));
      return;
    }
    const tbrPatterns = [
      ["long-haul", /长途|干线|long.?haul|магистраль|дальн/],
      ["regional", /中短途|区间|regional|регион/],
      ["light-truck", /轻卡|微卡|light.?truck|mini.?truck|лёгк.*груз|легк.*груз/],
      ["winter", /冬季|雪地|winter|зим/],
      ["mining", /矿山|矿区|工地|non.?road|off.?road|mining|карьер|бездорож/],
      ["bus", /公交|客车|大巴|coach|urban.?bus|автобус/]
    ];
    const tbrMatch = tbrPatterns.find(function (item) { return item[1].test(lower); });
    if (tbrMatch) {
      const matches = assistantProductsByCategory(tbrMatch[0]);
      const label = categoryLabel({ category: tbrMatch[0], kind: "tbr" });
      assistantProductHtml(matches, t("chatCategoryResults").replace("{category}", label));
      return;
    }
    if (/卡客车|卡车|重卡|货车|truck|bus|tbr|грузов|автобус/.test(lower)) {
      assistantProductHtml(assistantProductsByCategory("tbr"), t("chatCategoryResults").replace("{category}", t("groupTbr")));
      return;
    }
    if (/轻卡|轻型商用|commercial|van|light.?truck|фургон/.test(lower)) {
      const matches = assistantProductsByCategory("commercial");
      assistantProductHtml(matches, t("chatCategoryResults").replace("{category}", t("catCommercial")));
      return;
    }
    if (/轿车|sedan|passenger|легков/.test(lower)) {
      const matches = assistantProductsByCategory("passenger");
      assistantProductHtml(matches, t("chatCategoryResults").replace("{category}", t("catPassenger")));
      return;
    }
    if (/价格|报价|库存|现货|price|stock|availability|quote|наличие|цена/.test(lower)) {
      assistantSalesResponse();
      return;
    }
    if (/^\d{2,3}/.test(lower)) {
      assistantAppendText(t("chatSizePrompt"), "assistant");
      return;
    }
    if (/^(hi|hello|你好|您好|привет|здравствуйте)/.test(lower)) {
      assistantAppendText(t("chatGreeting"), "assistant");
      return;
    }
    assistantAppendHtml('<p>' + escapeHtml(t("chatFallback")) + '</p>' + assistantContactHtml(t("chatContactPrompt")), "assistant");
  }

  function setAssistantOpen(open) {
    const panel = $("#assistantPanel");
    const launcher = $("#assistantLauncher");
    if (!panel || !launcher) return;
    panel.classList.toggle("is-open", open);
    launcher.classList.toggle("is-active", open);
    panel.setAttribute("aria-hidden", open ? "false" : "true");
    launcher.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      const input = $("#assistantInput");
      if (input) window.setTimeout(function () { input.focus(); }, 120);
    } else {
      launcher.focus();
    }
  }

  function bindAssistant() {
    const launcher = $("#assistantLauncher");
    const close = $("#assistantClose");
    const form = $("#assistantForm");
    const input = $("#assistantInput");
    const quick = $("#assistantQuick");
    if (!launcher || !form || !input) return;
    launcher.addEventListener("click", function () { setAssistantOpen(true); });
    if (close) close.addEventListener("click", function () { setAssistantOpen(false); });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const value = input.value.trim();
      if (!value) return;
      input.value = "";
      assistantHandleQuery(value);
    });
    if (quick) {
      quick.addEventListener("click", function (event) {
        const button = event.target.closest("button[data-assistant-action]");
        if (!button) return;
        const action = button.getAttribute("data-assistant-action");
        if (action === "size") {
          assistantAppendText(t("chatSizePrompt"), "assistant");
          input.focus();
        } else if (action === "sales") {
          assistantAppendText(button.textContent.trim(), "user");
          assistantSalesResponse();
        } else {
          const category = action === "ev" ? "ev" : (action === "tbr" ? "tbr" : "suv");
          const introKey = category === "ev" ? "catEvShort" : (category === "tbr" ? "groupTbr" : "catSuv");
          assistantAppendText(button.textContent.trim(), "user");
          assistantProductHtml(assistantProductsByCategory(category), t("chatCategoryResults").replace("{category}", t(introKey)));
        }
      });
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && $("#assistantPanel") && $("#assistantPanel").classList.contains("is-open")) setAssistantOpen(false);
    });
  }

  function init() {
    bindLanguage();
    bindMenu();
    bindHeader();
    bindCatalog();
    bindSizeFinder();
    bindSpecSearch();
    bindContact();
    bindAssistant();
    applyI18n();
    refreshPage();
    observeReveals();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
