const METRICS = {
  tempHome: { title: "График температуры дома", axisName: "t, °C", unit: "°C", shortName: "t" },
  tempOutdoor: { title: "График температуры на улице", axisName: "t, °C", unit: "°C", shortName: "t" },
  humidityHome: { title: "График влажности дома", axisName: "h, %", unit: "%", shortName: "h" },
  humidityOutdoor: { title: "График влажности на улице", axisName: "h, %", unit: "%", shortName: "h" },
};

const PERIODS = {
  week: { label: "за неделю", buttonLabel: "За неделю" },
  month: { label: "за месяц", buttonLabel: "За месяц" },
  all: { label: "за всё время", buttonLabel: "За всё время" },
};

const DAY_NAMES = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
const DAY_SHORT_NAMES = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const MONTH_SHORT_NAMES = ["янв.", "фев.", "мар.", "апр.", "май", "июн.", "июл.", "авг.", "сен.", "окт.", "ноя.", "дек."];

const metricButtons = document.querySelectorAll(".metric-button");
const periodButtons = document.querySelectorAll(".period-button");
const dashboardElement = document.querySelector(".dashboard");
const showChartButton = document.querySelector(".show-chart-button");
const backButton = document.querySelector(".mobile-back-button");
const titleElement = document.querySelector("#chart-title");
const periodElement = document.querySelector("#chart-period");
const chartElement = document.querySelector("#chart");
const statusElement = document.querySelector("#chart-status");
const mobileQuery = window.matchMedia("(max-width: 768px)");

let selectedType = "tempHome";
let selectedPeriod = "all";
let chart = null;
let activeController = null;
let mobileValuesController = null;
let requestId = 0;

function getRange(period, now = Math.floor(Date.now() / 1000)) {
  if (period === "week") {
    const current = new Date();
    current.setHours(0, 0, 0, 0);
    const day = current.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const monday = new Date(current);
    monday.setDate(current.getDate() + mondayOffset);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 0);

    return {
      start: Math.floor(monday.getTime() / 1000),
      end: Math.floor(sunday.getTime() / 1000),
    };
  }
  if (period === "month") {
    const current = new Date();
    const first = new Date(current.getFullYear(), current.getMonth(), 1, 0, 0, 0, 0);
    const last = new Date(current.getFullYear(), current.getMonth() + 1, 0, 23, 59, 59, 0);

    return {
      start: Math.floor(first.getTime() / 1000),
      end: Math.floor(last.getTime() / 1000),
    };
  }
  return { start: 0, end: now };
}

async function fetchTelemetry(type, range, signal) {
  const params = new URLSearchParams({
    telemetry_type: type,
    start: String(range.start),
    end: String(range.end),
  });
  const response = await fetch(`/getTelemetry?${params.toString()}`, { signal });
  if (!response.ok) throw new Error(`Telemetry request failed: ${response.status}`);

  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("Telemetry response must be an array");
  return data.filter((item) =>
    item !== null &&
    Number.isFinite(item.t) &&
    Number.isFinite(item.value)
  );
}

function computeYBounds(data, type) {
  const isTemperature = type === "tempHome" || type === "tempOutdoor";
  const values = data.map((item) => item.value);
  const dataMin = values.length ? Math.min(...values) : 0;
  const dataMax = values.length ? Math.max(...values) : 0;

  if (isTemperature) {
    return {
      min: dataMin < -20 ? Math.floor(dataMin / 10) * 10 : -20,
      max: dataMax > 30 ? Math.ceil(dataMax / 10) * 10 : 30,
    };
  }

  return {
    min: dataMin < 0 ? Math.floor(dataMin / 10) * 10 : 0,
    max: dataMax > 100 ? Math.ceil(dataMax / 10) * 10 : 100,
  };
}

function formatXAxisLabel(value, data = []) {
  const date = new Date(value);
  if (selectedPeriod === "week") return DAY_SHORT_NAMES[date.getDay()];
  if (selectedPeriod === "month") {
    const week = Math.min(Math.ceil(date.getDate() / 7), 4);
    return `${week}-я нед.`;
  }

  if (data.length) {
    const timestamps = data.map((item) => item.t * 1000);
    const durationDays = (Math.max(...timestamps) - Math.min(...timestamps)) / 86400000;
    if (durationDays < 2) {
      const weekday = DAY_SHORT_NAMES[date.getDay()];
      const hours = String(date.getHours()).padStart(2, "0");
      const minutes = String(date.getMinutes()).padStart(2, "0");
      return `${weekday} ${hours}:${minutes}`;
    }
    if (durationDays <= 45) {
      return `${date.getDate()} ${MONTH_SHORT_NAMES[date.getMonth()]}`;
    }
  }

  return `${MONTH_SHORT_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

function formatTooltip(value, timestamp) {
  const metric = METRICS[selectedType];
  const date = new Date(timestamp);
  const formattedValue = Number(value).toFixed(1);
  const dateLabel = selectedPeriod === "week"
    ? `${DAY_NAMES[date.getDay()]}, ${new Intl.DateTimeFormat("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date)}`
    : `${date.getDate()} ${MONTH_SHORT_NAMES[date.getMonth()]}${selectedPeriod === "all" ? ` ${date.getFullYear()}` : ""}`;

  return `<div class="telemetry-tooltip">
    <div class="tooltip-number">${metric.shortName}: ${formattedValue}${metric.unit}</div>
    <div>${dateLabel}</div>
  </div>`;
}

function renderChart(data, type, period, range) {
  if (!window.echarts) {
    throw new Error("ECharts library is unavailable");
  }
  if (!chart) chart = window.echarts.init(chartElement);

  const isTemperature = type === "tempHome" || type === "tempOutdoor";
  const metric = METRICS[type];
  const bounds = computeYBounds(data, type);
  const colors = isTemperature
    ? ["#1E3A8A", "#2563EB", "#0EA5E9", "#EAB308", "#F97316", "#DC2626"]
    : ["#1E3A8A", "#2563EB", "#38BDF8"];

  chart.setOption({
    animation: false,
    grid: { top: 42, right: 42, bottom: 56, left: 60, containLabel: false },
    tooltip: {
      trigger: "axis",
      backgroundColor: "#FFFFFF",
      borderColor: "#D4D8DF",
      borderWidth: 1,
      borderRadius: 8,
      padding: [10, 12],
      textStyle: { color: "#1C2330", fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif' },
      extraCssText: "box-shadow:none;",
      ...(mobileQuery.matches
        ? { axisPointer: { type: "line", lineStyle: { color: "#8A8F98", width: 1 } } }
        : {}),
      formatter: (items) => {
        const point = Array.isArray(items) ? items[0] : items;
        if (!point || !Array.isArray(point.value)) return "";
        return formatTooltip(point.value[1], point.value[0]);
      },
    },
    visualMap: {
      type: "continuous",
      show: false,
      dimension: 1,
      min: isTemperature ? -20 : 0,
      max: isTemperature ? 30 : 100,
      inRange: { color: colors },
      outOfRange: { color: colors[0] },
    },
    xAxis: {
      type: "time",
      name: period === "week" ? "t, ч." : "время",
      nameLocation: "end",
      nameGap: 16,
      ...(period === "week" || period === "month"
        ? { min: range.start * 1000, max: range.end * 1000 }
        : {}),
      minInterval: period === "week"
        ? 86400000
        : period === "month"
          ? 7 * 86400000
          : undefined,
      axisLine: {
        show: true,
        onZero: false,
        symbol: ["none", "arrow"],
        symbolSize: [8, 12],
        lineStyle: { color: "#1C2330", width: 1.5 },
      },
      axisTick: { show: true, lineStyle: { color: "#1C2330" } },
      minorTick: period === "week" ? { show: true, splitNumber: 6 } : { show: false },
      axisLabel: {
        color: "#5B6472",
        hideOverlap: true,
        margin: 12,
        interval: period === "week" ? 86400000 : period === "month" ? 7 * 86400000 : "auto",
        formatter: (value) => formatXAxisLabel(value, data),
      },
      splitLine: { show: true, lineStyle: { color: "#E6E9EE", width: 1 } },
    },
    yAxis: {
      type: "value",
      min: bounds.min,
      max: bounds.max,
      interval: 10,
      name: metric.axisName,
      nameLocation: "end",
      nameGap: 14,
      axisLine: {
        show: true,
        symbol: ["none", "arrow"],
        symbolSize: [8, 12],
        lineStyle: { color: "#1C2330", width: 1.5 },
      },
      axisTick: { show: true, lineStyle: { color: "#1C2330" } },
      minorTick: { show: true, splitNumber: 10 },
      axisLabel: {
        color: "#5B6472",
        margin: 12,
        formatter: (value) => `${value}${isTemperature ? "°" : "%"}`,
      },
      splitLine: { show: true, lineStyle: { color: "#E6E9EE", width: 1 } },
    },
    series: [{
      type: "line",
      data: data.map((item) => [item.t * 1000, item.value]),
      showSymbol: false,
      lineStyle: { width: 3 },
      emphasis: { focus: "series", scale: true },
    }],
  }, true);
}

function updateHeader() {
  titleElement.textContent = METRICS[selectedType].title;
  periodElement.textContent = PERIODS[selectedPeriod].label;
}

function setStatus(message) {
  statusElement.textContent = message;
  statusElement.hidden = message === "";
}

function updateMobileValue(type, data, unavailable = false) {
  const valueElement = document.querySelector(`[data-type="${type}"] .metric-current-value`);
  if (!valueElement) return;

  if (unavailable) {
    valueElement.textContent = "Недоступно";
    return;
  }

  if (!data.length) {
    valueElement.textContent = "—";
    return;
  }

  const latest = data.reduce((current, item) => item.t > current.t ? item : current);
  valueElement.textContent = `${Number(latest.value).toFixed(1)}${METRICS[type].unit}`;
}

async function loadTelemetry() {
  if (activeController) activeController.abort();
  if (mobileValuesController) mobileValuesController.abort();
  const controller = new AbortController();
  activeController = controller;
  const currentRequestId = ++requestId;

  updateHeader();
  setStatus("Загрузка...");
  if (chart) chart.clear();

  try {
    const range = getRange(selectedPeriod);
    const data = await fetchTelemetry(selectedType, range, controller.signal);
    if (controller.signal.aborted || currentRequestId !== requestId) return;
    if (mobileQuery.matches) {
      updateMobileValue(selectedType, data);
      loadOtherMobileValues(range, selectedType, currentRequestId);
    }
    if (!data.length) {
      setStatus("Нет данных за выбранный период");
      return;
    }

    renderChart(data, selectedType, selectedPeriod, range);
    setStatus("");
  } catch (error) {
    if (controller.signal.aborted || currentRequestId !== requestId) return;
    if (error.message === "ECharts library is unavailable") {
      setStatus("График недоступен: локальная библиотека ECharts не загружена.");
    } else {
      setStatus("Не удалось загрузить данные. Попробуйте позже.");
    }
  }
}

function loadOtherMobileValues(range, excludedType, currentRequestId) {
  const controller = new AbortController();
  mobileValuesController = controller;
  const otherTypes = Object.keys(METRICS).filter((type) => type !== excludedType);

  otherTypes.forEach(async (type) => {
    try {
      const data = await fetchTelemetry(type, range, controller.signal);
      if (controller.signal.aborted || currentRequestId !== requestId) return;
      if (data.length) {
        updateMobileValue(type, data);
      } else {
        updateMobileValue(type, [], true);
      }
    } catch (error) {
      if (controller.signal.aborted || currentRequestId !== requestId) return;
      updateMobileValue(type, [], true);
    }
  });
}

function showMobileChart() {
  if (!mobileQuery.matches) return;
  dashboardElement.classList.add("is-chart-view");
  requestAnimationFrame(() => {
    if (chart) chart.resize();
  });
}

function showMobileControls() {
  if (!mobileQuery.matches) return;
  dashboardElement.classList.remove("is-chart-view");
}

metricButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedType = button.dataset.type;
    metricButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    loadTelemetry();
  });
});

periodButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedPeriod = button.dataset.period;
    periodButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    loadTelemetry();
  });
});

showChartButton.addEventListener("click", showMobileChart);
backButton.addEventListener("click", showMobileControls);

chartElement.addEventListener("touchstart", showTouchPoint, { passive: true });
chartElement.addEventListener("touchmove", showTouchPoint, { passive: true });

function showTouchPoint(event) {
  if (!mobileQuery.matches || !chart || !event.touches.length) return;

  const bounds = chartElement.getBoundingClientRect();
  const x = event.touches[0].clientX - bounds.left;
  const coordinate = chart.convertFromPixel({ xAxisIndex: 0 }, [x, 0]);
  if (!Array.isArray(coordinate) || !Number.isFinite(coordinate[0])) return;

  const points = chart.getOption().series[0].data;
  if (!points.length) return;

  let nearestIndex = 0;
  let nearestDistance = Math.abs(points[0][0] - coordinate[0]);
  for (let index = 1; index < points.length; index += 1) {
    const distance = Math.abs(points[index][0] - coordinate[0]);
    if (distance < nearestDistance) {
      nearestIndex = index;
      nearestDistance = distance;
    }
  }

  chart.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: nearestIndex });
}

window.addEventListener("resize", () => {
  if (chart) chart.resize();
});

loadTelemetry();
