(() => {
  const error = document.getElementById("data-error");
  const dataScript = window.TRANSACTION_DATA_GZIP;
  if (!dataScript) {
    error.textContent = "Could not load transaction-data.js. Keep it beside resale.html.";
    error.style.display = "block";
    return;
  }

  const HDB_FIELDS = [
    { name: "month", label: "Month", kind: "month", index: 0 },
    { name: "town", label: "Town", kind: "select", index: 1, values: "town" },
    { name: "flat_type", label: "Flat type", kind: "select", index: 2, values: "flat_type" },
    { name: "block", label: "Block", kind: "text", index: 3, values: "block" },
    { name: "street_name", label: "Street name", kind: "text", index: 4, values: "street_name" },
    { name: "storey_range", label: "Storey range", kind: "select", index: 5, values: "storey_range" },
    { name: "floor_area_sqm", label: "Floor area (sqm)", kind: "range", index: 6, scale: 100, step: 0.01 },
    { name: "flat_model", label: "Flat model", kind: "select", index: 7, values: "flat_model" },
    { name: "lease_commence_date", label: "Lease commence year", kind: "range", index: 8, scale: 1, step: 1 },
    { name: "remaining_lease", label: "Remaining lease (months)", kind: "range", index: 9, scale: 1, step: 1 },
    { name: "resale_price", label: "Resale price ($)", kind: "range", index: 10, scale: 100, step: 1 }
  ];
  const EC_FIELDS = [
    { name: "project_name", label: "Project Name", kind: "select", index: 1, values: "Project Name" },
    { name: "transacted_price", label: "Transacted Price ($)", kind: "range", index: 2, scale: 100, step: 1 },
    { name: "area_sqft", label: "Area (SQFT)", kind: "select-number", index: 3, scale: 100 },
    { name: "unit_price_psf", label: "Unit Price ($ PSF)", kind: "range", index: 4, scale: 1, step: 1 },
    { name: "sale_date", label: "Sale Date", kind: "month", index: 0 },
    { name: "street_name", label: "Street Name", kind: "select", index: 5, values: "Street Name" },
    { name: "type_of_sale", label: "Type of Sale", kind: "select", index: 6, values: "Type of Sale" },
    { name: "type_of_area", label: "Type of Area", kind: "select", index: 7, values: "Type of Area" },
    { name: "area_sqm", label: "Area (SQM)", kind: "range", index: 8, scale: 100, step: 0.01 },
    { name: "unit_price_psm", label: "Unit Price ($ PSM)", kind: "range", index: 9, scale: 1, step: 1 },
    { name: "nett_price", label: "Nett Price ($)", kind: "select", index: 10, values: "Nett Price($)" },
    { name: "property_type", label: "Property Type", kind: "select", index: 11, values: "Property Type" },
    { name: "number_of_units", label: "Number of Units", kind: "range", index: 12, scale: 1, step: 1 },
    { name: "tenure", label: "Tenure", kind: "select", index: 13, values: "Tenure" },
    { name: "postal_district", label: "Postal District", kind: "select", index: 14, values: "Postal District" },
    { name: "market_segment", label: "Market Segment", kind: "select", index: 15, values: "Market Segment" },
    { name: "floor_level", label: "Floor Level", kind: "select", index: 16, values: "Floor Level" }
  ];

  const marketFilter = document.getElementById("market-filter");
  const periodFilter = document.getElementById("period-filter");
  const advancedFilters = document.getElementById("advanced-filter-controls");
  const number = (value) => new Intl.NumberFormat("en-SG", { maximumFractionDigits: 0 }).format(value);
  const money = (value) => new Intl.NumberFormat("en-SG", {
    style: "currency", currency: "SGD", maximumFractionDigits: 0
  }).format(value);
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const monthLabel = (month) => new Date(`${month}-01T00:00:00`)
    .toLocaleDateString("en-SG", { month: "short", year: "numeric" });

  function median(values) {
    if (!values.length) return null;
    values.sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
  }

  function getDataset(market, data) {
    return market === "HDB"
      ? { name: "HDB", rows: data.hdb.rows, months: data.hdb.months, values: data.hdb.values, fields: HDB_FIELDS }
      : { name: "EC", rows: data.ec.rows, months: data.ec.months, values: data.ec.values, fields: EC_FIELDS };
  }

  function renderFilters(dataset) {
    const groups = [
      { title: dataset.name === "HDB" ? "HDB resale source fields" : "URA Executive Condominium source fields", fields: dataset.fields }
    ];
    advancedFilters.innerHTML = groups.map((group) => `
      <h3 class="filter-group-title">${group.title}</h3>
      <div class="filter-grid">${group.fields.map((field) => renderField(dataset, field)).join("")}</div>
    `).join("");
    document.getElementById("filter-summary").textContent = `All ${dataset.fields.length} source fields for ${dataset.name === "HDB" ? "HDB resale" : "Executive Condominium"} transactions`;
    advancedFilters.querySelectorAll("select, input").forEach((control) => {
      control.addEventListener("change", render);
      control.addEventListener("input", scheduleRender);
    });
  }

  function renderField(dataset, field) {
    const id = `${dataset.name}-${field.name}`;
    if (field.kind === "select" || field.kind === "select-number") {
      const options = field.kind === "select-number"
        ? [...new Set(dataset.rows.map((row) => row[field.index]))]
          .sort((a, b) => a - b)
          .map((value) => ({ value, label: (value / field.scale).toFixed(2) }))
        : dataset.values[field.values].map((label, value) => ({ value, label }));
      return `<label class="field-filter" for="${id}">${field.label}
        <select id="${id}" data-field="${field.name}" aria-label="${field.label}">
          <option value="">All</option>
          ${options.map((option) => `<option value="${option.value}">${escapeHtml(option.label)}</option>`).join("")}
        </select>
      </label>`;
    }
    if (field.kind === "text") {
      return `<label class="field-filter" for="${id}">${field.label}
        <input id="${id}" type="search" data-field="${field.name}" placeholder="Enter all or part of the value" autocomplete="off">
      </label>`;
    }
    if (field.kind === "month") {
      return `<label class="field-filter">${field.label}
        <span class="range-inputs">
          <input type="month" data-field="${field.name}" data-bound="min" aria-label="${field.label} from">
          <input type="month" data-field="${field.name}" data-bound="max" aria-label="${field.label} to">
        </span>
      </label>`;
    }
    return `<label class="field-filter">${field.label}
      <span class="range-inputs">
        <input type="number" step="${field.step}" data-field="${field.name}" data-bound="min" placeholder="Min" aria-label="${field.label} minimum">
        <input type="number" step="${field.step}" data-field="${field.name}" data-bound="max" placeholder="Max" aria-label="${field.label} maximum">
      </span>
    </label>`;
  }

  function periodStart(dataset) {
    const latestMonth = dataset.months[dataset.months.length - 1];
    if (periodFilter.value === "all") return dataset.months[0];
    const [year, month] = latestMonth.split("-").map(Number);
    const startIndex = year * 12 + month - 1 - (Number(periodFilter.value) * 12 - 1);
    return `${Math.floor(startIndex / 12)}-${String(startIndex % 12 + 1).padStart(2, "0")}`;
  }

  function fieldMatches(row, dataset, field, controls) {
    if (field.kind === "select" || field.kind === "select-number") {
      const selected = controls[0].value;
      return selected === "" || row[field.index] === Number(selected);
    }
    if (field.kind === "text") {
      const query = controls[0].value.trim().toLocaleLowerCase();
      if (!query) return true;
      const value = dataset.values[field.values][row[field.index]].toLocaleLowerCase();
      return value.includes(query);
    }
    if (field.kind === "month") {
      const month = dataset.months[row[field.index]];
      const start = controls[0].value;
      const end = controls[1].value;
      return (!start || month >= start) && (!end || month <= end);
    }
    const value = row[field.index];
    const min = controls[0].value === "" ? null : Number(controls[0].value) * field.scale;
    const max = controls[1].value === "" ? null : Number(controls[1].value) * field.scale;
    return (min === null || value >= min) && (max === null || value <= max);
  }

  function getFilteredRows(dataset) {
    const earliest = periodStart(dataset);
    const latest = dataset.months[dataset.months.length - 1];
    const controlsByField = new Map();
    for (const field of dataset.fields) {
      controlsByField.set(field.name, [...advancedFilters.querySelectorAll(`[data-field="${field.name}"]`)]);
    }
    const matched = [];
    for (const row of dataset.rows) {
      const month = dataset.months[row[0]];
      if (month < earliest || month > latest) continue;
      let matches = true;
      for (const field of dataset.fields) {
        if (!fieldMatches(row, dataset, field, controlsByField.get(field.name))) {
          matches = false;
          break;
        }
      }
      if (matches) matched.push(row);
    }
    return matched;
  }

  function summarizeRows(dataset, rows) {
    const months = new Map();
    const areas = new Map();
    for (const row of rows) {
      const month = dataset.months[row[0]];
      if (!months.has(month)) months.set(month, { prices: [], psfs: [], count: 0 });
      const summary = months.get(month);
      summary.count++;
      if (dataset.name === "HDB") {
        summary.prices.push(row[10] / 100);
        summary.psfs.push((row[10] / row[6]) / 10.7639);
        const area = dataset.values.town[row[1]];
        areas.set(area, (areas.get(area) || 0) + 1);
      } else {
        summary.prices.push(row[2] / 100);
        summary.psfs.push(row[4]);
        const area = dataset.values["Project Name"][row[1]];
        areas.set(area, (areas.get(area) || 0) + 1);
      }
    }
    const monthly = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, values]) => ({
      month,
      count: values.count,
      medianPrice: median(values.prices),
      medianPsf: median(values.psfs)
    }));
    const ranked = [...areas.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    return { monthly, ranked };
  }

  function drawPriceChart(rows, isEc) {
    const svg = document.getElementById("price-chart");
    const valid = rows.filter((row) => row.count > 0 && Number.isFinite(row.medianPrice));
    if (!valid.length) {
      svg.innerHTML = '<text class="axis" x="380" y="135" text-anchor="middle">No transactions for these filters.</text>';
      return;
    }
    const values = valid.map((row) => row.medianPrice);
    const low = Math.floor(Math.min(...values) / 50000) * 50000;
    const high = Math.ceil(Math.max(...values) / 50000) * 50000 || low + 50000;
    const range = Math.max(high - low, 50000);
    const left = 62, right = 748, top = 17, bottom = 225;
    const x = (index) => valid.length < 2 ? (left + right) / 2 : left + index * (right - left) / (valid.length - 1);
    const y = (value) => bottom - ((value - low) / range) * (bottom - top);
    const parts = [];
    for (let i = 0; i <= 4; i++) {
      const value = low + range * i / 4;
      const yy = y(value);
      parts.push(`<line class="gridline" x1="${left}" y1="${yy}" x2="${right}" y2="${yy}"/>`);
      parts.push(`<text class="axis" x="0" y="${yy + 3}">${money(value)}</text>`);
    }
    const labelStep = Math.max(1, Math.ceil(valid.length / 9));
    valid.forEach((row, index) => {
      if (index % labelStep === 0 || index === valid.length - 1) {
        parts.push(`<text class="axis" text-anchor="middle" x="${x(index)}" y="248">${escapeHtml(monthLabel(row.month))}</text>`);
      }
    });
    const points = valid.map((row, index) => `${x(index)},${y(row.medianPrice)}`).join(" ");
    parts.push(`<polyline class="trend ${isEc ? "ec" : ""}" points="${points}"/>`);
    valid.forEach((row, index) => parts.push(`<circle class="trend-dot ${isEc ? "ec" : ""}" cx="${x(index)}" cy="${y(row.medianPrice)}" r="2.8"><title>${escapeHtml(monthLabel(row.month))}: ${money(row.medianPrice)} median · ${number(row.count)} sales</title></circle>`));
    svg.innerHTML = parts.join("");
  }

  function drawAreaBars(ranked) {
    const max = Math.max(1, ...ranked.map(([, count]) => count));
    document.getElementById("town-bars").innerHTML = ranked.length
      ? ranked.map(([area, count]) => `<div class="bar-row">
          <span class="bar-name" title="${escapeHtml(area)}">${escapeHtml(area)}</span><span class="bar-value">${number(count)}</span>
          <div class="track"><div class="fill" style="width:${count / max * 100}%"></div></div>
        </div>`).join("")
      : '<div class="empty">No transactions for these filters.</div>';
  }

  function drawTable(rows) {
    const latest = [...rows].sort((a, b) => b.month.localeCompare(a.month)).slice(0, 12);
    document.getElementById("monthly-rows").innerHTML = latest.length
      ? latest.map((row) => `<tr>
          <td><strong>${escapeHtml(monthLabel(row.month))}</strong></td>
          <td>${number(row.count)}</td>
          <td>${money(row.medianPrice)}</td>
          <td>$${number(row.medianPsf)}</td>
        </tr>`).join("")
      : '<tr><td class="empty" colspan="4">No transactions for these filters.</td></tr>';
  }

  let renderTimer;
  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 180);
  }

  function render() {
    const dataset = getDataset(marketFilter.value, window.TRANSACTION_DATA);
    const selectedRows = getFilteredRows(dataset);
    const { monthly, ranked } = summarizeRows(dataset, selectedRows);
    const total = selectedRows.length;
    const latest = monthly[monthly.length - 1];
    const isEc = dataset.name === "EC";
    document.getElementById("total-count").textContent = number(total);
    document.getElementById("transaction-count").textContent = `${number(total)} transactions`;
    document.getElementById("total-count-foot").textContent = isEc
      ? "Executive Condominium records in uploaded URA files"
      : "HDB resale records in uploaded CSV";
    document.getElementById("latest-median").textContent = latest ? money(latest.medianPrice) : "—";
    document.getElementById("latest-psf").textContent = latest ? `$${number(latest.medianPsf)}` : "—";
    document.getElementById("latest-month-label").textContent = latest ? monthLabel(latest.month) : "No transactions in range";
    document.getElementById("active-area-label").textContent = isEc ? "Most active project" : "Most active town";
    document.getElementById("active-town").textContent = ranked[0]?.[0] || "—";
    document.getElementById("active-town-count").textContent = ranked[0]
      ? `${number(ranked[0][1])} transactions in selected results`
      : "By transaction count in selected results";
    document.getElementById("trend-title").textContent = isEc
      ? "Median EC transaction price by month"
      : "Median HDB resale price by month";
    document.getElementById("trend-subtitle").textContent = isEc
      ? "Monthly median for all selected URA transaction fields"
      : "Monthly median for all selected HDB resale fields";
    document.getElementById("ranking-title").textContent = isEc ? "Most active EC projects" : "Most active HDB towns";
    document.getElementById("psf-footnote").textContent = isEc
      ? "EC price per sq ft uses the URA-reported unit price."
      : "HDB price per sq ft is calculated from transaction price and floor area.";
    drawPriceChart(monthly, isEc);
    drawAreaBars(ranked);
    drawTable(monthly);
  }

  function refreshFields() {
    const dataset = getDataset(marketFilter.value, window.TRANSACTION_DATA);
    renderFilters(dataset);
    render();
  }

  function resetFilters() {
    advancedFilters.querySelectorAll("select").forEach((control) => { control.value = ""; });
    advancedFilters.querySelectorAll("input").forEach((control) => { control.value = ""; });
    periodFilter.value = "all";
    render();
  }

  async function initialize() {
    try {
      if (!("DecompressionStream" in window)) throw new Error("This browser does not support compressed dashboard data. Please use a recent version of Chrome, Edge, Safari, or Firefox.");
      const bytes = Uint8Array.from(atob(dataScript), (character) => character.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      window.TRANSACTION_DATA = await new Response(stream).json();
      document.getElementById("source-note").textContent =
        `${number(window.TRANSACTION_DATA.hdb.rows.length)} HDB resale rows · ${number(window.TRANSACTION_DATA.ec.rows.length)} URA EC rows.`;
      renderFilters(getDataset(marketFilter.value, window.TRANSACTION_DATA));
      render();
      marketFilter.addEventListener("change", refreshFields);
      periodFilter.addEventListener("change", render);
      document.getElementById("reset-filters").addEventListener("click", resetFilters);
      document.getElementById("export-button").addEventListener("click", () => {
        const dataset = getDataset(marketFilter.value, window.TRANSACTION_DATA);
        const { monthly } = summarizeRows(dataset, getFilteredRows(dataset));
        const csv = [
          "month,transactions,median_price_sgd,median_price_per_sqft_sgd",
          ...monthly.map((row) => [row.month, row.count, row.medianPrice, row.medianPsf].join(","))
        ].join("\n");
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = dataset.name === "EC" ? "ec-monthly-summary.csv" : "hdb-resale-monthly-summary.csv";
        link.click();
        URL.revokeObjectURL(url);
      });
    } catch (exception) {
      error.textContent = exception instanceof Error ? exception.message : "Could not load the transaction data.";
      error.style.display = "block";
    }
  }

  initialize();
})();
