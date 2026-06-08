// Gauge configuration helper
function createGauge(ctx, value, min, max, color) {
    return new Chart(ctx, {
        type: 'doughnut',
        data: {
            datasets: [{
                data: [value, max - value],
                backgroundColor: [color, '#1F2937'],
                borderWidth: 0,
                cutout: '80%'
            }]
        },
        options: {
            circumference: 180,
            rotation: -90,
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                tooltip: { enabled: false },
                legend: { display: false }
            },
            animation: {
                animateRotate: true,
                animateScale: false
            }
        }
    });
}

function updateGauge(chart, value, max, color) {
    chart.data.datasets[0].data = [value, Math.max(0, max - value)];
    chart.data.datasets[0].backgroundColor[0] = color;
    chart.update('none');
}

// Trend chart configuration helper
function createTrendChart(ctx, label, data, color) {
    return new Chart(ctx, {
        type: 'line',
        data: {
            labels: Array.from({ length: data.length }, (_, i) => i),
            datasets: [{
                label: label,
                data: data,
                borderColor: color,
                backgroundColor: function (context) {
                    const chart = context.chart;
                    const { ctx, chartArea } = chart;
                    if (!chartArea) return null;
                    const gradient = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
                    gradient.addColorStop(0, color + '00'); // transparent
                    gradient.addColorStop(1, color + '80'); // 50% opacity
                    return gradient;
                },
                borderWidth: 2,
                fill: true,
                tension: 0.1,
                pointRadius: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                title: { display: true, text: label, color: '#2979FF', font: { size: 10 } }
            },
            scales: {
                x: { display: false },
                y: {
                    display: true,
                    ticks: { color: '#9CA3AF', font: { size: 8 } },
                    grid: { color: '#1F2937' }
                }
            }
        }
    });
}

function updateTrendChart(chart, dataArray) {
    chart.data.datasets[0].data = dataArray;
    chart.update('none');
}

// State
const state = {
    activeMachine: 'CNC001',
    machines: {
        'CNC001': { name: 'CNC Milling', temp: [], vib: [], health: [], press: [], spin: [] },
        'CNC002': { name: 'Robotic Arm', temp: [], vib: [], health: [], press: [], spin: [] },
        'CNC003': { name: 'Conveyor Belt', temp: [], vib: [], health: [], press: [], spin: [] }
    }
};

const MAX_DATA_POINTS = 20;

// Initialize data arrays with zeros
for (const m in state.machines) {
    state.machines[m].temp = Array(MAX_DATA_POINTS).fill(0);
    state.machines[m].vib = Array(MAX_DATA_POINTS).fill(0);
    state.machines[m].health = Array(MAX_DATA_POINTS).fill(100);
    state.machines[m].press = Array(MAX_DATA_POINTS).fill(0);
    state.machines[m].spin = Array(MAX_DATA_POINTS).fill(0);
}

document.addEventListener('DOMContentLoaded', () => {
    // Colors based on CSS variables
    const colors = {
        normal: '#00E676',
        warning: '#FFB000',
        caution: '#FF9100',
        critical: '#FF1744',
        blue: '#2979FF'
    };

    // 1. Gauges
    const gaugeTemp = createGauge(document.getElementById('gaugeTemp').getContext('2d'), 0, 0, 120, colors.normal);
    const gaugeVib = createGauge(document.getElementById('gaugeVib').getContext('2d'), 0, 0, 15, colors.normal);
    const gaugePres = createGauge(document.getElementById('gaugePres').getContext('2d'), 0, 0, 10, colors.normal);
    const gaugeSpin = createGauge(document.getElementById('gaugeSpin').getContext('2d'), 0, 0, 50, colors.normal);

    // 2. Trend Charts
    const chartTemp = createTrendChart(document.getElementById('chartTemp').getContext('2d'), 'Temperature (°C)', state.machines['CNC001'].temp, '#00E5FF');
    const chartVib = createTrendChart(document.getElementById('chartVib').getContext('2d'), 'Vibration (mm/s)', state.machines['CNC001'].vib, colors.normal);
    const chartHealth = createTrendChart(document.getElementById('chartHealth').getContext('2d'), 'Health Score', state.machines['CNC001'].health, colors.blue);

    // Elements
    const elements = {
        machineName: document.querySelector('.machine-info .highlight'),
        machineId: document.querySelectorAll('.machine-info .highlight')[1],
        tempVal: document.querySelector('#gaugeTemp').nextElementSibling.querySelector('.val'),
        vibVal: document.querySelector('#gaugeVib').nextElementSibling.querySelector('.val'),
        pressVal: document.querySelector('#gaugePres').nextElementSibling.querySelector('.val'),
        spinVal: document.querySelector('#gaugeSpin').nextElementSibling.querySelector('.val'),
        healthScore: document.querySelector('.health-score-value'),
        healthProgress: document.querySelector('.health-progress .progress-bar'),
        healthStatus: document.querySelector('.health-status'),
        mqttStatus: document.querySelector('.mqtt-offline'),
        mqttDetails: document.querySelector('.mqtt-details .connecting'),
        eventLog: document.getElementById('eventLog')
    };

    function addLog(msg, type = 'normal') {
        const time = new Date().toLocaleTimeString('en-US', { hour12: false });
        const div = document.createElement('div');
        div.innerHTML = `[${time}] <span class="${type}-text">${msg}</span>`;
        elements.eventLog.appendChild(div);
        elements.eventLog.scrollTop = elements.eventLog.scrollHeight;
    }

    // Tabs logic
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            tabs.forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');

            const text = e.target.textContent;
            const id = text.split(' ')[0];
            state.activeMachine = id;

            elements.machineName.textContent = state.machines[id].name;
            elements.machineId.textContent = id;

            updateUI();
        });
    });

    function getColorForTemp(val) {
        if (val > 100) return colors.critical;
        if (val > 80) return colors.warning;
        return colors.normal;
    }

    function getColorForVib(val) {
        if (val > 5) return colors.critical;
        if (val > 3) return colors.warning;
        return colors.normal;
    }

    function getColorForHealth(val) {
        if (val > 70) return colors.normal;
        if (val > 50) return colors.warning;
        return colors.critical;
    }

    function updateUI() {
        const mState = state.machines[state.activeMachine];
        const lastTemp = mState.temp[mState.temp.length - 1];
        const lastVib = mState.vib[mState.vib.length - 1];
        const lastPress = mState.press[mState.press.length - 1];
        const lastSpin = mState.spin[mState.spin.length - 1];
        const lastHealth = mState.health[mState.health.length - 1];

        // Update Gauge Charts
        updateGauge(gaugeTemp, lastTemp, 120, getColorForTemp(lastTemp));
        updateGauge(gaugeVib, lastVib, 15, getColorForVib(lastVib));
        updateGauge(gaugePres, lastPress, 10, colors.caution);
        updateGauge(gaugeSpin, lastSpin, 50, colors.blue);

        // Update Text Values
        elements.tempVal.textContent = lastTemp.toFixed(1);
        elements.tempVal.style.color = getColorForTemp(lastTemp);

        elements.vibVal.textContent = lastVib.toFixed(2);
        elements.vibVal.style.color = getColorForVib(lastVib);

        elements.pressVal.textContent = lastPress.toFixed(1);
        elements.spinVal.textContent = lastSpin.toFixed(1);

        // Update Health
        elements.healthScore.textContent = Math.round(lastHealth);
        elements.healthScore.style.color = getColorForHealth(lastHealth);
        elements.healthProgress.style.width = `${lastHealth}%`;
        elements.healthProgress.style.backgroundColor = getColorForHealth(lastHealth);

        if (lastHealth > 70) {
            elements.healthStatus.innerHTML = `• NORMAL — OPERATING WELL`;
            elements.healthStatus.className = 'health-status normal-text';
        } else if (lastHealth > 50) {
            elements.healthStatus.innerHTML = `• WARNING — CHECK MACHINE`;
            elements.healthStatus.className = 'health-status warning-text';
        } else {
            elements.healthStatus.innerHTML = `• CRITICAL — SHUTDOWN NOW`;
            elements.healthStatus.className = 'health-status critical-text';
        }

        // Update Trends
        updateTrendChart(chartTemp, mState.temp);
        updateTrendChart(chartVib, mState.vib);
        updateTrendChart(chartHealth, mState.health);
    }

    // --- Simulation & Interactivity ---
    let simulationInterval = null;
    let isRunning = false;

    // Set initial faults to false
    for (const m in state.machines) {
        state.machines[m].fault = false;
    }

    function calculateHealth(temp, vib, wear = 0.3) {
        let health = 100;
        if (temp > 80) health -= (temp - 80) * 2.5;
        if (vib > 3) health -= (vib - 3) * 12;
        if (wear > 0.8) health -= (wear - 0.8) * 80;
        return Math.max(0, Math.min(100, health));
    }

    function simulateTick() {
        for (const mId in state.machines) {
            const mState = state.machines[mId];
            let temp, vib;

            if (mState.fault) {
                temp = 90 + Math.random() * 20; // 90 to 110
                vib = 6 + Math.random() * 6;   // 6 to 12
            } else {
                temp = 65 + Math.random() * 15; // 65 to 80
                vib = 1 + Math.random() * 2;    // 1 to 3
            }

            const health = calculateHealth(temp, vib);
            const press = mState.fault ? (8.0 + Math.random()) : (4.0 + Math.random());
            const spin = mState.fault ? (45.0 + Math.random() * 5) : (28.0 + Math.random() * 2);

            mState.temp.push(temp);
            mState.temp.shift();
            mState.vib.push(vib);
            mState.vib.shift();
            mState.health.push(health);
            mState.health.shift();
            mState.press.push(press);
            mState.press.shift();
            mState.spin.push(spin);
            mState.spin.shift();

            if (mState.fault && Math.random() > 0.8) {
                addLog(`[${mId}] CRITICAL ALARM: High Temperature and Vibration detected!`, 'critical');
            }
        }
        updateUI();
    }

    // Button Events
    document.getElementById('btn-start').addEventListener('click', () => {
        if (!isRunning) {
            isRunning = true;
            simulationInterval = setInterval(simulateTick, 2000);
            addLog('[SYSTEM] Simulation started. Sensors active.', 'normal');
            elements.mqttStatus.textContent = 'MQTT: ONLINE (Simulated)';
            elements.mqttStatus.style.color = colors.normal;
            elements.mqttDetails.innerHTML = `<span class="dot normal"></span> Simulated data stream active`;
        }
    });

    document.getElementById('btn-stop').addEventListener('click', () => {
        if (isRunning) {
            isRunning = false;
            clearInterval(simulationInterval);
            addLog('[SYSTEM] Simulation stopped.', 'warning');
            elements.mqttStatus.textContent = 'MQTT: OFFLINE';
            elements.mqttStatus.style.color = colors.warning;
            elements.mqttDetails.innerHTML = `<span class="dot warning"></span> Disconnected`;
        }
    });

    document.getElementById('btn-fault').addEventListener('click', () => {
        const mId = state.activeMachine;
        state.machines[mId].fault = true;
        addLog(`[${mId}] ⚠ FAULT INJECTED - Thermal overload + High vibration!`, 'critical');
    });

    document.getElementById('btn-clear').addEventListener('click', () => {
        const mId = state.activeMachine;
        state.machines[mId].fault = false;
        addLog(`[${mId}] ✓ Fault cleared. Parameters normalizing...`, 'normal');
    });

    document.getElementById('btn-reset').addEventListener('click', () => {
        for (const m in state.machines) {
            state.machines[m].fault = false;
            state.machines[m].temp = Array(MAX_DATA_POINTS).fill(0);
            state.machines[m].vib = Array(MAX_DATA_POINTS).fill(0);
            state.machines[m].health = Array(MAX_DATA_POINTS).fill(100);
            state.machines[m].press = Array(MAX_DATA_POINTS).fill(0);
            state.machines[m].spin = Array(MAX_DATA_POINTS).fill(0);
        }
        updateUI();
        addLog('[SYSTEM] Dashboard reset to initial state.', 'normal');
    });

    // Update current time loop
    setInterval(() => {
        const now = new Date();
        const dtStr = now.getFullYear() + '-' +
            String(now.getMonth() + 1).padStart(2, '0') + '-' +
            String(now.getDate()).padStart(2, '0') + ' ' +
            String(now.getHours()).padStart(2, '0') + ':' +
            String(now.getMinutes()).padStart(2, '0') + ':' +
            String(now.getSeconds()).padStart(2, '0');
        document.getElementById('current-time').textContent = dtStr;
    }, 1000);
});
