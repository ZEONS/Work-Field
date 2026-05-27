/**
 * SmartSite - 실시간 소음 & 진동 모니터링 대시보드 로직
 * HTML, CSS, JS (Vanilla) 구현
 */

// ==========================================================================
// 1. 센서 데이터 및 상태 정의
// ==========================================================================
const SENSORS_CONFIG = [
  {
    id: "NS-01",
    name: "북측 펜스 (주거단지 인접)",
    type: "noise",
    unit: "dB(A)",
    baseVal: 58,
    warnLimit: 65,
    dangerLimit: 75,
    triggerLimit: 80, // 전체 화면 경고 트리거 수치
    history: []
  },
  {
    id: "NS-02",
    name: "동측 펜스 (태평로 도로인접)",
    type: "noise",
    unit: "dB(A)",
    baseVal: 62,
    warnLimit: 65,
    dangerLimit: 75,
    triggerLimit: 80,
    history: []
  },
  {
    id: "NS-03",
    name: "서측 펜스 (버퍼 녹지대)",
    type: "noise",
    unit: "dB(A)",
    baseVal: 54,
    warnLimit: 65,
    dangerLimit: 75,
    triggerLimit: 80,
    history: []
  },
  {
    id: "NS-04",
    name: "남측 펜스 (상업지구 인접)",
    type: "noise",
    unit: "dB(A)",
    baseVal: 56,
    warnLimit: 65,
    dangerLimit: 75,
    triggerLimit: 80,
    history: []
  },
  {
    id: "VS-01",
    name: "서측 터파기 구역 (굴착기 E-05)",
    type: "vibration",
    unit: "cm/s",
    baseVal: 0.15,
    warnLimit: 0.3,
    dangerLimit: 0.5,
    triggerLimit: 0.5,
    history: []
  },
  {
    id: "VS-02",
    name: "동측 파일 공사 (천공기 D-02)",
    type: "vibration",
    unit: "cm/s",
    baseVal: 0.22,
    warnLimit: 0.3,
    dangerLimit: 0.5,
    triggerLimit: 0.5,
    history: []
  },
  {
    id: "VS-03",
    name: "크레인 베이스 (타워크레인 A)",
    type: "vibration",
    unit: "cm/s",
    baseVal: 0.08,
    warnLimit: 0.3,
    dangerLimit: 0.5,
    triggerLimit: 0.5,
    history: []
  },
  {
    id: "VS-04",
    name: "GATE 1 출입구 (덤프트럭 이동로)",
    type: "vibration",
    unit: "cm/s",
    baseVal: 0.18,
    warnLimit: 0.3,
    dangerLimit: 0.5,
    triggerLimit: 0.5,
    history: []
  }
];

// 글로벌 상태 객체
const state = {
  sensors: JSON.parse(JSON.stringify(SENSORS_CONFIG)),
  selectedSensorId: "NS-01",
  activeFilter: "all", // 'all' | 'noise' | 'vibration'
  isPlaying: true,
  soundEnabled: true,
  alertLogs: [],
  virtualTime: new Date("2026-05-27T11:57:00"), // 시뮬레이션용 시간 흐름 (점심시간 연출용)
  peakTarget: null, // 강제 피크 유도 타겟 센서
  peakDuration: 0,  // 강제 피크 잔여 주기 회수
  chartInstance: null
};

// ==========================================================================
// 2. 초기화 설정
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
  // SVG 맵 및 센서 리스트 연동 초기화
  initSensorsHistory();
  renderSensorList();
  bindEvents();
  initChart();
  
  // 첫 번째 센서 선택 표시
  selectSensor(state.selectedSensorId);
  
  // Lucide 아이콘 렌더링
  lucide.createIcons();

  // 2초 실시간 루프 시작
  setInterval(tick, 2000);
});

// 센서 초기 이력 (10개씩) 정상 범위 내로 채워넣기
function initSensorsHistory() {
  state.sensors.forEach(sensor => {
    for (let i = 0; i < 10; i++) {
      let val = sensor.baseVal + (Math.random() - 0.5) * (sensor.type === 'noise' ? 4 : 0.05);
      val = Math.max(sensor.type === 'noise' ? 30 : 0.01, val);
      sensor.history.push({
        time: getFormattedTimeOffset(18 - i * 2), // 과거 시점 표현
        value: parseFloat(val.toFixed(sensor.type === 'noise' ? 1 : 2))
      });
    }
  });
}

// 과거 시간 포맷 생성기
function getFormattedTimeOffset(secondsAgo) {
  const d = new Date(state.virtualTime.getTime() - secondsAgo * 1000);
  return d.toTimeString().split(' ')[0];
}

// ==========================================================================
// 3. UI 렌더링 및 돔 조작
// ==========================================================================

// 좌측 센서 카드 리스트 렌더링
function renderSensorList() {
  const wrapper = document.getElementById("sensor-list-wrapper");
  wrapper.innerHTML = "";

  const filteredSensors = state.sensors.filter(sensor => {
    if (state.activeFilter === "all") return true;
    return sensor.type === state.activeFilter;
  });

  filteredSensors.forEach(sensor => {
    const latest = sensor.history[sensor.history.length - 1];
    const isSelected = sensor.id === state.selectedSensorId;
    
    // 상태 및 색상 추출
    const statusInfo = getStatusInfo(sensor, latest.value);
    
    // 퍼센트 게이지 계산
    let percent = 0;
    if (sensor.type === "noise") {
      percent = Math.min(100, Math.max(0, ((latest.value - 30) / (90 - 30)) * 100));
    } else {
      percent = Math.min(100, Math.max(0, (latest.value / 0.8) * 100));
    }

    const card = document.createElement("div");
    card.className = `sensor-card ${isSelected ? 'selected' : ''}`;
    card.setAttribute("data-id", sensor.id);
    card.onclick = () => selectSensor(sensor.id);

    card.innerHTML = `
      <div class="sensor-card-top">
        <div class="sensor-id-type">
          <span class="sensor-badge">${sensor.id}</span>
          <span class="type-indicator ${sensor.type === 'noise' ? 'type-noise' : 'type-vibration'}">
            ${sensor.type === 'noise' ? '소음' : '진동'}
          </span>
        </div>
        <div class="sensor-loc">${sensor.name}</div>
      </div>
      <div class="sensor-card-top">
        <div class="sensor-reading">
          <span class="reading-val ${statusInfo.class}">${latest.value}</span>
          <span class="reading-unit">${sensor.unit}</span>
        </div>
        <span class="status-indicator ${statusInfo.class}">${statusInfo.text}</span>
      </div>
      <div class="sensor-gauge-wrap">
        <div class="sensor-gauge-bar ${statusInfo.bgClass}" style="width: ${percent}%"></div>
      </div>
    `;
    wrapper.appendChild(card);
  });
}

// 상태 분류 도우미
function getStatusInfo(sensor, value) {
  if (value > sensor.dangerLimit) {
    return { text: "위험", class: "status-red", bgClass: "bg-red" };
  } else if (value > sensor.warnLimit) {
    return { text: "경고", class: "status-yellow", bgClass: "bg-yellow" };
  } else {
    return { text: "정상", class: "status-green", bgClass: "bg-green" };
  }
}

// 특정 센서 선택 액션
function selectSensor(id) {
  state.selectedSensorId = id;
  
  // 1. 좌측 카드 하이라이트 클래스 교체
  document.querySelectorAll(".sensor-card").forEach(card => {
    if (card.getAttribute("data-id") === id) {
      card.classList.add("selected");
    } else {
      card.classList.remove("selected");
    }
  });

  // 2. SVG 맵 노드 선택 효과 적용
  document.querySelectorAll(".sensor-node").forEach(node => {
    node.classList.remove("selected-node");
  });
  const mapNode = document.getElementById(`node-${id}`);
  if (mapNode) {
    mapNode.classList.add("selected-node");
    drawSelectionRingOnMap(mapNode, id);
  }

  // 3. 우측 트렌드 패널 텍스트 갱신
  const sensor = state.sensors.find(s => s.id === id);
  const latest = sensor.history[sensor.history.length - 1];
  const statusInfo = getStatusInfo(sensor, latest.value);

  document.getElementById("selected-sensor-id").innerText = sensor.id;
  document.getElementById("selected-sensor-name").innerText = sensor.name;
  
  const typeBadge = document.getElementById("selected-sensor-type-badge");
  typeBadge.innerText = sensor.type.toUpperCase();
  typeBadge.className = `sensor-mini-badge ${sensor.type === 'noise' ? 'type-noise' : 'type-vibration'}`;

  updateSelectedValUI(latest.value, sensor.unit, statusInfo);

  // 4. 통계치 계산 및 반영
  updateStats(sensor);

  // 5. 차트 업데이트
  updateChartData(sensor);
}

// 실시간 수치 UI 갱신 (단순 리렌더링 최적화용)
function updateSelectedValUI(value, unit, statusInfo) {
  const valEl = document.getElementById("selected-sensor-val");
  const unitEl = document.getElementById("selected-sensor-unit");
  const statEl = document.getElementById("selected-sensor-status");

  valEl.innerText = value;
  valEl.className = `large-val ${statusInfo.class}`;
  unitEl.innerText = unit;

  statEl.innerText = statusInfo.text;
  statEl.className = `status-indicator ${statusInfo.class}`;
}

// 세션 통계량(Min, Max, Avg) 계산
function updateStats(sensor) {
  const vals = sensor.history.map(h => h.value);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const sum = vals.reduce((a, b) => a + b, 0);
  const avg = sum / vals.length;

  const prec = sensor.type === "noise" ? 1 : 2;

  document.getElementById("selected-stat-max").innerText = max.toFixed(prec);
  document.getElementById("selected-stat-min").innerText = min.toFixed(prec);
  document.getElementById("selected-stat-avg").innerText = avg.toFixed(prec);
}

// SVG 맵의 선택 센서 주변에 회전 점선 링 데코레이션 그리기
function drawSelectionRingOnMap(mapNode, sensorId) {
  // 기존 선택 링 제거
  const oldRing = document.getElementById("active-selection-ring");
  if (oldRing) oldRing.remove();

  // 새로운 링 삽입
  const sensor = state.sensors.find(s => s.id === sensorId);
  const isVib = sensor.type === "vibration";
  const radius = isVib ? 36 : 30; // 진동 노드가 약간 더 큼

  const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  ring.setAttribute("id", "active-selection-ring");
  ring.setAttribute("class", "selection-ring");
  ring.setAttribute("cx", "0");
  ring.setAttribute("cy", "0");
  ring.setAttribute("r", radius);

  // SVG 노드 자식의 맨 첫 순서로 삽입하여 점 노드 뒤에 그려지도록 유도
  mapNode.insertBefore(ring, mapNode.firstChild);
}

// SVG 맵 전체 노드들의 색상 및 애니메이션 갱신
function updateSvgMapNodes() {
  state.sensors.forEach(sensor => {
    const node = document.getElementById(`node-${sensor.id}`);
    if (!node) return;

    const latest = sensor.history[sensor.history.length - 1].value;
    
    // 정상/경고/위험 상태 파악
    let status = "normal";
    if (latest > sensor.dangerLimit) {
      status = "danger";
    } else if (latest > sensor.warnLimit) {
      status = "warning";
    }

    // 1. 센서 중앙 Dot 클래스 교체
    const dot = node.querySelector(".sensor-dot");
    dot.className.baseVal = `sensor-dot ${status}`;

    // 2. Ripple Glow 및 Ripple Wave 클래스 교체
    const glow = node.querySelector(".ripple-glow");
    glow.className.baseVal = `ripple-glow ${status}`;

    const wave = node.querySelector(".ripple-wave");
    wave.className.baseVal = `ripple-wave animate-ripple ${status}`;

    // 위험 상황 시 펄스 가속화 효과 적용
    if (status === "danger") {
      wave.className.baseVal = `ripple-wave animate-ripple-fast ${status}`;
    }

    // 진동 센서의 경우, 수치 크기에 비례해 파동의 굵기(opacity/scale) 느낌을 다르게 처리
    if (sensor.type === "vibration") {
      const scaleMultiplier = Math.min(2.5, Math.max(1.0, latest * 4));
      // JS에서 애니메이션 키프레임의 크기를 inline style로 보조
      wave.style.transform = `scale(${scaleMultiplier})`;
    }
  });
}

// ==========================================================================
// 4. CHART.JS 시계열 그래프 구성
// ==========================================================================
function initChart() {
  const ctx = document.getElementById("realtimeTrendChart").getContext("2d");
  
  // 차트 테마 설정 (다크모드용 글로벌 색상)
  Chart.defaults.color = '#94a3b8';
  Chart.defaults.borderColor = 'rgba(255, 255, 255, 0.05)';

  state.chartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: [],
      datasets: [
        {
          label: "측정값",
          data: [],
          borderColor: "#00d2ff",
          backgroundColor: "rgba(0, 210, 255, 0.05)",
          borderWidth: 2,
          fill: true,
          tension: 0.3,
          pointBackgroundColor: "#00d2ff",
          pointBorderColor: "#0f172a",
          pointRadius: 4,
          pointHoverRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false // 범례 숨김
        },
        tooltip: {
          backgroundColor: "rgba(15, 23, 42, 0.95)",
          titleColor: "#f1f5f9",
          bodyColor: "#f1f5f9",
          borderColor: "rgba(0, 210, 255, 0.3)",
          borderWidth: 1,
          padding: 8,
          bodyFont: { family: "Inter" },
          callbacks: {
            label: function(context) {
              const sensor = state.sensors.find(s => s.id === state.selectedSensorId);
              return ` 수치: ${context.parsed.y} ${sensor.unit}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            display: false
          },
          ticks: {
            font: {
              family: "Rajdhani",
              size: 11
            }
          }
        },
        y: {
          grid: {
            color: "rgba(255,255,255,0.03)"
          },
          ticks: {
            font: {
              family: "Rajdhani",
              size: 12
            }
          }
        }
      }
    }
  });
}

function updateChartData(sensor) {
  if (!state.chartInstance) return;

  const labels = sensor.history.map(h => h.time);
  const data = sensor.history.map(h => h.value);

  // 차트선 색상 지정 (소음: Neon Cyan, 진동: Purple)
  const color = sensor.type === "noise" ? "#00d2ff" : "#a78bfa";
  const glowColor = sensor.type === "noise" ? "rgba(0, 210, 255, 0.05)" : "rgba(167, 139, 250, 0.05)";

  state.chartInstance.data.labels = labels;
  state.chartInstance.data.datasets[0].data = data;
  state.chartInstance.data.datasets[0].borderColor = color;
  state.chartInstance.data.datasets[0].backgroundColor = glowColor;
  state.chartInstance.data.datasets[0].pointBackgroundColor = color;

  // 축 범위 최적화 설정
  if (sensor.type === "noise") {
    state.chartInstance.options.scales.y.suggestedMin = 40;
    state.chartInstance.options.scales.y.suggestedMax = 90;
  } else {
    state.chartInstance.options.scales.y.suggestedMin = 0.0;
    state.chartInstance.options.scales.y.suggestedMax = 0.8;
  }

  state.chartInstance.update("none"); // 부드러운 업데이트를 위해 애니메이션 스킵
}

// ==========================================================================
// 5. 시뮬레이션 데이터 업데이트 코어 루프 (tick)
// ==========================================================================
function tick() {
  if (!state.isPlaying) return;

  // 1. 가상 시간 흐름 업데이트 (2초마다 가상 시간 30초 전진)
  state.virtualTime = new Date(state.virtualTime.getTime() + 30 * 1000);
  document.getElementById("current-time").innerText = formatVirtualTime(state.virtualTime);

  // 기상 환경 요소를 조금씩 요동치게 시뮬레이션
  simulateWeather();

  // 2. 가상 시간 기준 점심 시간(12:00 ~ 13:00) 여부 확인
  const hours = state.virtualTime.getHours();
  const isLunchTime = hours === 12;

  // 3. 센서 수치 동적 업데이트
  let activeAlarmsCount = 0;
  let criticalAlertTriggered = false;
  let criticalAlertSensor = null;

  state.sensors.forEach(sensor => {
    let newVal = 0;

    // 강제 피크 시나리오 처리
    if (state.peakTarget === sensor.id && state.peakDuration > 0) {
      if (sensor.type === "noise") {
        newVal = 82.0 + Math.random() * 5.0; // 82 ~ 87 dB
      } else {
        newVal = 0.55 + Math.random() * 0.20; // 0.55 ~ 0.75 cm/s
      }
      state.peakDuration--;
      if (state.peakDuration === 0) {
        state.peakTarget = null;
      }
    } else {
      // 일반 난수 생성
      let noiseLevel = 1.0;
      
      // 점심시간에는 소음/진동 70% 감소
      if (isLunchTime) {
        noiseLevel = 0.3;
      }

      // 이전 값 기반의 Random Walk(가우시안 워크 모사)로 꺾은선 연속성 확보
      const prev = sensor.history[sensor.history.length - 1].value;
      const walk = (Math.random() - 0.5) * (sensor.type === "noise" ? 5 : 0.06);
      
      // 베이스 값으로 귀환하려는 힘(평균 회귀 모델 모사)
      const pull = (sensor.baseVal * noiseLevel - prev) * 0.15;

      newVal = prev + walk + pull;

      // 물리적 하한선 세팅
      const minBound = sensor.type === "noise" ? 35 : 0.02;
      newVal = Math.max(minBound, newVal);

      // 자연스러운 피크(돌발 소음/진동) 확률적 발생 (3% 확률로 일반 시간대에 순간 위험 수준 도달)
      if (!isLunchTime && Math.random() < 0.03) {
        if (sensor.type === "noise") {
          newVal = 76 + Math.random() * 6; // 76~82
        } else {
          newVal = 0.45 + Math.random() * 0.12; // 0.45~0.57
        }
      }
    }

    // 소음 소수점 1자리, 진동 소수점 2자리 반올림
    newVal = parseFloat(newVal.toFixed(sensor.type === "noise" ? 1 : 2));

    // 최근 데이터 이력 갱신 (15개까지 이력 유지)
    const timeStr = state.virtualTime.toTimeString().split(' ')[0];
    sensor.history.push({ time: timeStr, value: newVal });
    if (sensor.history.length > 15) {
      sensor.history.shift();
    }

    // 위기 상황 조건 충족 검증 (소음 80dB 초과 또는 진동 0.5cm/s 초과)
    if (newVal > sensor.triggerLimit) {
      criticalAlertTriggered = true;
      criticalAlertSensor = sensor;
    }

    // 경보(Warning) 카운트 누적 (기본 경고 한계치 초과 시 카운트)
    if (newVal > sensor.warnLimit) {
      activeAlarmsCount++;
    }
  });

  // 4. UI 및 SVG 맵 노드 업데이트
  renderSensorList();
  updateSvgMapNodes();

  // 현재 선택된 센서의 트렌드 박스 실시간 동기화
  const activeSensor = state.sensors.find(s => s.id === state.selectedSensorId);
  const activeLatest = activeSensor.history[activeSensor.history.length - 1];
  const activeStatus = getStatusInfo(activeSensor, activeLatest.value);
  
  updateSelectedValUI(activeLatest.value, activeSensor.unit, activeStatus);
  updateStats(activeSensor);
  updateChartData(activeSensor);

  // 5. 현장 글로벌 긴급 위험 경보 처리
  handleGlobalAlertState(criticalAlertTriggered, criticalAlertSensor, activeAlarmsCount);
}

// 날씨 환경값 모사
function simulateWeather() {
  const tempEl = document.getElementById("env-temp");
  const windEl = document.getElementById("env-wind");
  const dustEl = document.getElementById("env-dust");

  // 온도 소폭 변경 (-0.1 ~ +0.1)
  let temp = parseFloat(tempEl.innerText);
  temp += (Math.random() - 0.5) * 0.2;
  tempEl.innerText = temp.toFixed(1);

  // 풍속 변경
  let windSpeed = parseFloat(windEl.innerText.split(' ')[1]);
  windSpeed += (Math.random() - 0.5) * 0.4;
  windSpeed = Math.max(0.5, Math.min(10.0, windSpeed));
  const dirs = ["북풍", "북동풍", "동풍", "남동풍", "남풍", "남서풍", "서풍", "북서풍"];
  const randomDir = dirs[Math.floor(Math.random() * dirs.length)];
  windEl.innerText = `${randomDir} ${windSpeed.toFixed(1)} m/s`;

  // 미세먼지 수치 변화
  let dustVal = parseInt(dustEl.innerText.split(' ')[0]);
  dustVal += Math.floor((Math.random() - 0.5) * 3);
  dustVal = Math.max(10, Math.min(150, dustVal));
  let dustGrade = "보통";
  if (dustVal <= 30) dustGrade = "좋음";
  else if (dustVal > 80) dustGrade = "나쁨";
  dustEl.innerText = `${dustVal} ㎍/㎥ (${dustGrade})`;
}

// 6. 경보 핸들러 및 팝업/로그 시스템
function handleGlobalAlertState(isTriggered, targetSensor, alarmCount) {
  const alertBorder = document.getElementById("alarm-border");
  const globalStatusBadge = document.getElementById("global-status-badge");
  const globalStatusText = document.getElementById("global-status-text");
  const activeAlertCountEl = document.getElementById("active-alert-count");

  activeAlertCountEl.innerText = alarmCount;

  if (isTriggered && targetSensor) {
    // 위기 경보 발생
    alertBorder.classList.add("active-alarm");
    
    // 글로벌 뱃지 색상 변경
    globalStatusBadge.className = "summary-badge status-danger-global";
    globalStatusText.innerText = "현장 상태: 위험 경보";

    // 1. 경고 오디오 비프음 발생 (사운드 활성화 시)
    playWarningBeep();

    // 2. 우측 상단 긴급 알림 팝업 전송 (이미 떠있지 않은 경우에 중복 방지하여 등록)
    triggerAlertPopup(targetSensor);

    // 3. 하단 경보 로그 누적
    addAlertLog(targetSensor);

    // 4. 중앙 디지털 트윈 맵 쉐이킹(흔들림) 효과
    const mapViewport = document.getElementById("map-viewport-container");
    mapViewport.classList.add("shake-effect");
    setTimeout(() => {
      mapViewport.classList.remove("shake-effect");
    }, 500);

  } else {
    // 위험 경보 해제 (단, 경고 카운트가 존재하면 경고 모드로)
    alertBorder.classList.remove("active-alarm");

    if (alarmCount > 0) {
      globalStatusBadge.className = "summary-badge status-warning-global";
      globalStatusText.innerText = "현장 상태: 경고 감지";
    } else {
      globalStatusBadge.className = "summary-badge status-normal";
      globalStatusText.innerText = "현장 상태: 정상";
    }
  }
}

// 긴급 알림 팝업 추가
function triggerAlertPopup(sensor) {
  const container = document.getElementById("alert-popup-area");
  const val = sensor.history[sensor.history.length - 1].value;
  const time = state.virtualTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // 중복 팝업 제한 (동일 센서 경보가 10초 이내에 떴으면 스킵)
  const existingPopups = container.querySelectorAll(`[data-alert-id="${sensor.id}"]`);
  if (existingPopups.length > 0) return;

  const card = document.createElement("div");
  card.className = "alert-popup-card";
  card.setAttribute("data-alert-id", sensor.id);
  
  card.innerHTML = `
    <div class="popup-icon-wrap">
      <i data-lucide="bell-ring" style="width: 20px; height: 20px;"></i>
    </div>
    <div class="popup-content">
      <h4>[긴급] 기준치 임계값 초과</h4>
      <p><strong>${sensor.id} (${sensor.name})</strong></p>
      <p>측정치: <span class="text-red font-bold">${val} ${sensor.unit}</span> (기준: ${sensor.triggerLimit})</p>
      <span class="popup-sub">발생시각: ${time}</span>
    </div>
    <button class="popup-close-btn" onclick="this.parentElement.remove()">
      <i data-lucide="x" style="width: 14px; height: 14px;"></i>
    </button>
  `;

  container.appendChild(card);
  lucide.createIcons();

  // 6초 후 자동 페이드 아웃 및 소멸
  setTimeout(() => {
    card.classList.add("fade-out");
    setTimeout(() => card.remove(), 300);
  }, 6000);
}

// 하단 경보 테이블에 로그 추가
function addAlertLog(sensor) {
  const tableBody = document.getElementById("log-table-body");
  const emptyRow = document.getElementById("empty-log-row");
  
  if (emptyRow) emptyRow.remove();

  const val = sensor.history[sensor.history.length - 1].value;
  const timeStr = state.virtualTime.toTimeString().split(' ')[0];
  const dateStr = state.virtualTime.toISOString().split('T')[0];
  const fullTime = `${dateStr} ${timeStr}`;

  // 중복 로그 방지 (동일 시간대에 동일 센서 경보는 중복 기록 배제)
  if (state.alertLogs.length > 0) {
    const lastLog = state.alertLogs[0];
    if (lastLog.sensorId === sensor.id && lastLog.time === timeStr) {
      return; 
    }
  }

  // 조치 사항 가이드
  let solutionStr = "살수차 가동 및 중장비 속도 조절 권고";
  if (sensor.type === "noise") {
    solutionStr = "펜스 차음벽 추가 점검 및 북측 작업 일시감축";
  } else {
    solutionStr = "지반 다짐 장비 속도 제한 및 지반 계측기 모니터링 강화";
  }

  // 로그 배열 삽입 (최근 기록을 앞으로)
  const logObj = {
    time: timeStr,
    sensorId: sensor.id,
    loc: sensor.name,
    type: sensor.type === "noise" ? "소음" : "진동",
    value: `${val} ${sensor.unit}`,
    status: "임계값 초과"
  };
  state.alertLogs.unshift(logObj);
  document.getElementById("total-log-count").innerText = state.alertLogs.length;

  const row = document.createElement("tr");
  row.className = "log-row-alert";
  row.innerHTML = `
    <td class="log-time">${fullTime}</td>
    <td class="log-id">${sensor.id}</td>
    <td>${sensor.name}</td>
    <td><span class="type-indicator ${sensor.type === 'noise' ? 'type-noise' : 'type-vibration'}">${logObj.type}</span></td>
    <td class="text-red font-semibold">${logObj.value}</td>
    <td><span class="log-badge bg-red">위험</span></td>
    <td><span class="action-status-dot"></span>${solutionStr}</td>
  `;

  // 맨 위에 삽입
  tableBody.insertBefore(row, tableBody.firstChild);

  // 최대 50개 유지
  if (tableBody.children.length > 50) {
    tableBody.removeChild(tableBody.lastChild);
    state.alertLogs.pop();
  }
}

// Web Audio API를 활용한 경고 비프음(Beep) 신디사이저
let audioCtx = null;
function playWarningBeep() {
  if (!state.soundEnabled) return;

  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }

    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    // 고음역 경고 부저음 (800Hz)
    osc.type = "sine";
    osc.frequency.setValueAtTime(800, audioCtx.currentTime);

    // 볼륨 곡선 조절 (부드럽게 어택/디케이 설계)
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.2, audioCtx.currentTime + 0.05); // 어택
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25); // 릴리즈

    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.25);
  } catch (e) {
    console.warn("Web Audio API Beep 재생 오류:", e);
  }
}

// ==========================================================================
// 6. 이벤트 핸들러 및 바인딩
// ==========================================================================
function bindEvents() {
  // 1. 센서 타입 탭 필터링
  document.querySelectorAll(".filter-tab").forEach(tab => {
    tab.addEventListener("click", (e) => {
      document.querySelectorAll(".filter-tab").forEach(t => t.classList.remove("active"));
      e.target.classList.add("active");
      
      state.activeFilter = e.target.getAttribute("data-filter");
      renderSensorList();
    });
  });

  // 2. 시뮬레이션 일시정지 / 시작 토글
  const btnPause = document.getElementById("btn-pause-simulation");
  btnPause.addEventListener("click", () => {
    state.isPlaying = !state.isPlaying;
    const icon = btnPause.querySelector("#play-icon");
    const text = btnPause.querySelector("span");

    if (state.isPlaying) {
      icon.setAttribute("data-lucide", "pause");
      text.innerText = "작동중";
      btnPause.classList.remove("text-yellow");
    } else {
      icon.setAttribute("data-lucide", "play");
      text.innerText = "일시정지";
      btnPause.classList.add("text-yellow");
    }
    lucide.createIcons();
  });

  // 3. 사운드 토글
  const btnSound = document.getElementById("btn-sound-toggle");
  btnSound.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    const icon = btnSound.querySelector("#sound-icon");
    const text = btnSound.querySelector("span");

    if (state.soundEnabled) {
      icon.setAttribute("data-lucide", "volume-2");
      text.innerText = "소리 켬";
      btnSound.classList.remove("text-muted");
    } else {
      icon.setAttribute("data-lucide", "volume-x");
      text.innerText = "음소거";
      btnSound.classList.add("text-muted");
    }
    lucide.createIcons();
  });

  // 4. 강제 피크 유도 기능
  const btnPeak = document.getElementById("btn-trigger-peak");
  btnPeak.addEventListener("click", () => {
    // 소음 센서 NS-01 과 진동 센서 VS-02 중 랜덤 선택해 피크 발생
    const targetId = Math.random() > 0.5 ? "NS-01" : "VS-02";
    state.peakTarget = targetId;
    state.peakDuration = 3; // 3틱(6초) 동안 지속
    
    // 피크 대상 센서로 포커스 자동 전환
    selectSensor(targetId);

    // 임시 토스트 알림
    showSystemNotification(`${targetId} 센서에 강제 피크 부하가 예약되었습니다.`);
  });

  // 5. 로그 비우기
  document.getElementById("btn-clear-logs").addEventListener("click", () => {
    state.alertLogs = [];
    document.getElementById("total-log-count").innerText = "0";
    
    const tableBody = document.getElementById("log-table-body");
    tableBody.innerHTML = `
      <tr id="empty-log-row">
        <td colspan="7" class="text-center text-muted">현재 발생한 실시간 경보 로그가 없습니다. (수치 초과 시 즉시 자동 기록됨)</td>
      </tr>
    `;
  });
  
  // 6. SVG 맵 상의 노드 클릭 이벤트 바인딩
  document.querySelectorAll(".sensor-node").forEach(node => {
    node.addEventListener("click", () => {
      const sensorId = node.getAttribute("data-sensor-id");
      if (sensorId) {
        selectSensor(sensorId);
      }
    });
  });
}

// 하단 미니 알림 표시기
function showSystemNotification(msg) {
  const container = document.getElementById("alert-popup-area");
  const card = document.createElement("div");
  card.className = "alert-popup-card";
  card.style.borderLeft = "4px solid var(--color-cyan)";
  card.style.border = "1px solid rgba(0, 210, 255, 0.3)";
  card.style.background = "rgba(10, 18, 30, 0.9)";
  
  card.innerHTML = `
    <div class="popup-icon-wrap" style="color: var(--color-cyan)">
      <i data-lucide="info" style="width: 20px; height: 20px;"></i>
    </div>
    <div class="popup-content">
      <h4 style="color: var(--color-cyan)">[시뮬레이터 상태 변경]</h4>
      <p>${msg}</p>
    </div>
    <button class="popup-close-btn" onclick="this.parentElement.remove()">
      <i data-lucide="x" style="width: 14px; height: 14px;"></i>
    </button>
  `;

  container.appendChild(card);
  lucide.createIcons();

  setTimeout(() => {
    card.classList.add("fade-out");
    setTimeout(() => card.remove(), 300);
  }, 4000);
}

// 가상 시간 포맷터
function formatVirtualTime(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');

  return `${yyyy}.${mm}.${dd} ${hh}:${min}:${ss}`;
}
