(() => {
  const error = document.getElementById("data-error");
  if (!window.HDB_RESALE_SUMMARY || !window.EC_TRANSACTIONS) {
    error.textContent = "Could not load the dashboard data. Keep hdb-resale-summary.js and ec-transactions.js beside resale.html.";
    error.style.display = "block";
    return;
  }

  const hdbRecords = window.HDB_RESALE_SUMMARY.records.map(([month, town, flatType, count, medianPrice, medianPsf]) => ({
    month, town, flatType, count, medianPrice, medianPsf
  }));
  const ecTransactions = window.EC_TRANSACTIONS.rows.map(([month, project, district, saleType, price, psf]) => ({
    month, project, district, saleType, price, psf
  }));
  const hdbMonths = [...new Set(hdbRecords
    .filter((row) => row.town === "*" && row.flatType === "*")
    .map((row) => row.month))].sort();
  const hdbTowns = [...new Set(hdbRecords
    .map((row) => row.town)
    .filter((value) => value !== "*"))].sort();
  const flatTypes = [...new Set(hdbRecords
    .map((row) => row.flatType)
    .filter((value) => value !== "*"))].sort();
  const ecProjects = [...new Set(ecTransactions.map((row) => row.project))].sort();
  const ecDistricts = [...new Set(ecTransactions.map((row) => row.district))]
    .sort((a, b) => Number(a) - Number(b));
  const ecMonths = [...new Set(ecTransactions.map((row) => row.month))].sort();

  const marketFilter = document.getElementById("market-filter");
  const areaFilter = document.getElementById("area-filter");
  const districtFilter = document.getElementById("district-filter");
  const flatFilter = document.getElementById("flat-filter");
  const saleTypeFilter = document.getElementById("sale-type-filter");
  const periodFilter = document.getElementById("period-filter");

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
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function setOptions(select, values, firstLabel) {
    select.replaceChildren(new Option(firstLabel, "*"));
    for (const value of values) select.add(new Option(value, value));
  }

  function currentMonths() {
    return marketFilter.value === "HDB" ? hdbMonths : ecMonths;
  }

  function periodBounds() {
    const months = currentMonths();
    const latestMonth = months[months.length - 1];
    if (periodFilter.value === "all" || !latestMonth) return { start: months[0], end: latestMonth };
    const [year, month] = latestMonth.split("-").map(Number);
    const startIndex = year * 12 + month - 1 - (Number(periodFilter.value) * 12 - 1);
    return {
      start: `${Math.floor(startIndex / 12)}-${String(startIndex % 12 + 1).padStart(2, "0")}`,
      end: latestMonth
    };
  }

  function configureMarket() {
    const isEc = marketFilter.value === "EC";
    setOptions(areaFilter, isEc ? ecProjects : hdbTowns, isEc ? "All EC projects" : "All HDB towns");
    setOptions(districtFilter, ecDistricts, "All postal districts");
    areaFilter.setAttribute("aria-label", isEc ? "EC project" : "HDB town");
    districtFilter.hidden = !isEc;
    saleTypeFilter.hidden = !isEc;
    flatFilter.hidden = isEc;
    document.getElementById("trend-title").textContent = isEc
      ? "Median EC transaction price by month"
      : "Median HDB resale price by month";
    document.getElementById("trend-subtitle").textContent = isEc
      ? "Monthly median for selected EC project, district and sale type"
      : "Monthly median for selected town and flat type";
    document.getElementById("ranking-title").textContent = isEc ? "Most active EC projects" : "Most active HDB towns";
    document.getElementById("active-area-label").textContent = isEc ? "Most active project" : "Most active town";
    document.getElementById("total-count-foot").textContent = isEc
      ? "URA EC transactions in the selected files"
      : "HDB resale records in the selected file";
    document.getElementById("psf-foot").textContent = isEc
      ? "As reported in the URA files"
      : "Calculated from recorded floor area";
  }

  function selectedHdbRows() {
    const { start, end } = periodBounds();
    return hdbRecords.filter((row) =>
      row.town === areaFilter.value
      && row.flatType === flatFilter.value
      && row.month >= start && row.month <= end
    );
  }

  function selectedEcTransactions() {
    const { start, end } = periodBounds();
    return ecTransactions.filter((row) =>
      (areaFilter.value === "*" || row.project === areaFilter.value)
      && (districtFilter.value === "*" || row.district === districtFilter.value)
      && (saleTypeFilter.value === "*" || row.saleType === saleTypeFilter.value)
      && row.month >= start && row.month <= end
    );
  }

  function summarizeEcByMonth(transactions) {
    const groups = new Map();
    for (const transaction of transactions) {
      if (!groups.has(transaction.month)) groups.set(transaction.month, []);
      groups.get(transaction.month).push(transaction);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, rows]) => ({
      month,
      count: rows.length,
      medianPrice: median(rows.map((row) => row.price)),
      medianPsf: median(rows.map((row) => row.psf))
    }));
  }

  function rankedAreas() {
    const { start, end } = periodBounds();
    const counts = new Map();
    if (marketFilter.value === "HDB") {
      for (const row of hdbRecords) {
        if (row.town !== "*" && row.flatType === flatFilter.value && row.month >= start && row.month <= end) {
          counts.set(row.town, (counts.get(row.town) || 0) + row.count);
        }
      }
    } else {
      for (const row of ecTransactions) {
        if ((districtFilter.value === "*" || row.district === districtFilter.value)
          && (saleTypeFilter.value === "*" || row.saleType === saleTypeFilter.value)
          && row.month >= start && row.month <= end) {
          counts.set(row.project, (counts.get(row.project) || 0) + 1);
        }
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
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

  function drawAreaBars() {
    const values = rankedAreas();
    const max = Math.max(1, ...values.map(([, count]) => count));
    document.getElementById("town-bars").innerHTML = values.length
      ? values.map(([area, count]) => `<div class="bar-row">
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

  function render() {
    const isEc = marketFilter.value === "EC";
    const rows = isEc ? summarizeEcByMonth(selectedEcTransactions()) : selectedHdbRows();
    const totalCount = rows.reduce((sum, row) => sum + row.count, 0);
    const latest = [...rows].filter((row) => row.count > 0).sort((a, b) => b.month.localeCompare(a.month))[0];
    const active = rankedAreas()[0];
    document.getElementById("total-count").textContent = number(totalCount);
    document.getElementById("transaction-count").textContent = `${number(totalCount)} transactions`;
    document.getElementById("latest-median").textContent = latest ? money(latest.medianPrice) : "—";
    document.getElementById("latest-psf").textContent = latest ? `$${number(latest.medianPsf)}` : "—";
    document.getElementById("latest-month-label").textContent = latest ? monthLabel(latest.month) : "No transactions in range";
    document.getElementById("active-town").textContent = active ? active[0] : "—";
    document.getElementById("active-town-count").textContent = active ? `${number(active[1])} transactions in range` : "By transaction count in range";
    drawPriceChart(rows, isEc);
    drawAreaBars();
    drawTable(rows);
  }

  setOptions(flatFilter, flatTypes, "All flat types");
  configureMarket();
  [areaFilter, districtFilter, flatFilter, saleTypeFilter, periodFilter].forEach((control) => control.addEventListener("change", render));
  marketFilter.addEventListener("change", () => {
    configureMarket();
    render();
  });
  document.getElementById("export-button").addEventListener("click", () => {
    const isEc = marketFilter.value === "EC";
    const rows = isEc ? summarizeEcByMonth(selectedEcTransactions()) : selectedHdbRows();
    const csv = [
      "month,transactions,median_price_sgd,median_price_per_sqft_sgd",
      ...rows.map((row) => [row.month, row.count, row.medianPrice, row.medianPsf].join(","))
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = isEc ? "ec-monthly-summary.csv" : "hdb-resale-monthly-summary.csv";
    link.click();
    URL.revokeObjectURL(url);
  });
  render();
})();
