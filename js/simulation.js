/**
 * simulation.js — Two Discrete Event Simulation Models
 * Model 1: Patient Flow (arrivals → service → discharge)
 * Model 2: Bed Transport (transport requests using layout distances)
 */
'use strict';

// ---- Data ----
let departments = [];
let edges = [];

function loadData() {
    const d = localStorage.getItem('hl_departments');
    const e = localStorage.getItem('hl_edges');
    if (d) departments = JSON.parse(d);
    if (e) edges = JSON.parse(e);
}

// ---- Dijkstra (for Model 2) ----
function dijkstra(startId, endId) {
    const dist = {};
    const prev = {};
    const visited = new Set();
    const queue = [];

    departments.forEach(d => { dist[d.id] = Infinity; prev[d.id] = null; });
    dist[startId] = 0;
    queue.push({ id: startId, dist: 0 });

    while (queue.length > 0) {
        queue.sort((a, b) => a.dist - b.dist);
        const current = queue.shift();
        if (visited.has(current.id)) continue;
        visited.add(current.id);
        if (current.id === endId) break;

        // FIX: use for...of loop instead of .forEach to allow `continue`
        const neighbors = edges.filter(e => e.from === current.id || e.to === current.id);
        for (const e of neighbors) {
            const nId = e.from === current.id ? e.to : e.from;
            if (visited.has(nId)) continue;
            const newDist = dist[current.id] + e.distance;
            if (newDist < dist[nId]) {
                dist[nId] = newDist;
                prev[nId] = current.id;
                queue.push({ id: nId, dist: newDist });
            }
        }
    }

    return dist[endId] === Infinity ? null : dist[endId];
}

// ---- Exponential Random ----
function exponential(rate) {
    if (rate <= 0) return 0;
    return -Math.log(1 - Math.random()) / rate;
}

// ---- MODEL 1: Patient Flow Simulation ----
function runPatientFlowSim(arrivalRate, serviceRate, capacity, durationHours) {
    if (departments.length === 0) {
        return {
            model: 'Patient Flow', avgWaitTime: 0, avgServiceTime: 0,
            utilization: 0, totalPatients: 0, patientsRejected: 0,
            departmentLoads: {}, duration: durationHours,
            params: { arrivalRate, serviceRate, capacity }
        };
    }

    const durationMin = durationHours * 60;
    const events = [];
    let clock = 0;
    let bedsOccupied = 0;
    let totalWaitTime = 0;
    let totalServiceTime = 0;
    let patientsServed = 0;
    let patientsRejected = 0;
    const waitQueue = [];
    const deptLoads = {};

    departments.forEach(d => { deptLoads[d.name] = 0; });

    function addEvent(time, type, data) {
        events.push({ time, type, data });
        events.sort((a, b) => a.time - b.time);
    }

    addEvent(exponential(arrivalRate / 60), 'ARRIVAL', {});

    while (events.length > 0) {
        const event = events.shift();
        clock = event.time;
        if (clock > durationMin) break;

        if (event.type === 'ARRIVAL') {
            addEvent(clock + exponential(arrivalRate / 60), 'ARRIVAL', {});

            const dept = departments[Math.floor(Math.random() * departments.length)];
            deptLoads[dept.name] = (deptLoads[dept.name] || 0) + 1;

            if (bedsOccupied < capacity) {
                bedsOccupied++;
                const serviceTime = exponential(serviceRate / 60);
                totalServiceTime += serviceTime;
                addEvent(clock + serviceTime, 'SERVICE_COMPLETE', { arrivalTime: clock });
            } else {
                waitQueue.push(clock);
                patientsRejected++;
            }
        } else if (event.type === 'SERVICE_COMPLETE') {
            bedsOccupied--;
            patientsServed++;

            if (waitQueue.length > 0) {
                const waitStart = waitQueue.shift();
                totalWaitTime += (clock - waitStart);
                bedsOccupied++;
                const serviceTime = exponential(serviceRate / 60);
                totalServiceTime += serviceTime;
                addEvent(clock + serviceTime, 'SERVICE_COMPLETE', { arrivalTime: waitStart });
            }
        }
    }

    const totalPatients = patientsServed + patientsRejected;
    const avgWaitTime = totalPatients > 0 ? totalWaitTime / totalPatients : 0;
    const avgServiceTime = patientsServed > 0 ? totalServiceTime / patientsServed : 0;
    // FIX: guard against division by zero when patientsServed = 0
    const utilization = patientsServed > 0
        ? (totalServiceTime / (durationMin * capacity)) * 100
        : 0;

    return {
        model: 'Patient Flow',
        avgWaitTime,
        avgServiceTime,
        utilization: Math.min(100, utilization),
        totalPatients: patientsServed,
        patientsRejected,
        departmentLoads: deptLoads,
        duration: durationHours,
        params: { arrivalRate, serviceRate, capacity }
    };
}

// ---- MODEL 2: Bed Transport Simulation ----
function runBedTransportSim(requestRate, speed, staffCount, durationHours) {
    if (departments.length < 2) {
        return {
            model: 'Bed Transport', avgWaitTime: 0, avgTransportTime: 0,
            utilization: 0, totalTransports: 0, pendingRequests: 0,
            routeStats: {}, duration: durationHours,
            params: { requestRate, speed, staffCount }
        };
    }

    const durationMin = durationHours * 60;
    const events = [];
    let clock = 0;
    let staffBusy = 0;
    let totalTransportTime = 0;
    let totalWaitTime = 0;
    let transportsCompleted = 0;
    const waitQueue = [];
    const routeStats = {};

    function addEvent(time, type, data) {
        events.push({ time, type, data });
        events.sort((a, b) => a.time - b.time);
    }

    addEvent(exponential(requestRate / 60), 'REQUEST', {});

    while (events.length > 0) {
        const event = events.shift();
        clock = event.time;
        if (clock > durationMin) break;

        if (event.type === 'REQUEST') {
            addEvent(clock + exponential(requestRate / 60), 'REQUEST', {});

            const fromDept = departments[Math.floor(Math.random() * departments.length)];
            let toDept = departments[Math.floor(Math.random() * departments.length)];
            let attempts = 0;
            while (toDept.id === fromDept.id && departments.length > 1 && attempts < 20) {
                toDept = departments[Math.floor(Math.random() * departments.length)];
                attempts++;
            }
            if (toDept.id === fromDept.id) continue;

            const distance = dijkstra(fromDept.id, toDept.id);
            if (distance === null) continue;

            const transportTime = distance / speed;
            const routeKey = fromDept.name + ' → ' + toDept.name;

            if (staffBusy < staffCount) {
                staffBusy++;
                totalTransportTime += transportTime;
                if (!routeStats[routeKey]) routeStats[routeKey] = { count: 0, totalTime: 0 };
                routeStats[routeKey].count++;
                routeStats[routeKey].totalTime += transportTime;
                addEvent(clock + transportTime, 'TRANSPORT_DONE', { requestTime: clock });
            } else {
                waitQueue.push({ time: clock, transportTime, routeKey });
            }
        } else if (event.type === 'TRANSPORT_DONE') {
            staffBusy--;
            transportsCompleted++;

            if (waitQueue.length > 0) {
                const waiting = waitQueue.shift();
                totalWaitTime += (clock - waiting.time);
                staffBusy++;
                totalTransportTime += waiting.transportTime;
                if (!routeStats[waiting.routeKey]) routeStats[waiting.routeKey] = { count: 0, totalTime: 0 };
                routeStats[waiting.routeKey].count++;
                routeStats[waiting.routeKey].totalTime += waiting.transportTime;
                addEvent(clock + waiting.transportTime, 'TRANSPORT_DONE', { requestTime: waiting.time });
            }
        }
    }

    const totalRequests = transportsCompleted + waitQueue.length;
    const avgWaitTime = totalRequests > 0 ? totalWaitTime / totalRequests : 0;
    const avgTransportTime = transportsCompleted > 0 ? totalTransportTime / transportsCompleted : 0;
    const utilization = transportsCompleted > 0 ? (totalTransportTime / (durationMin * staffCount)) * 100 : 0;

    return {
        model: 'Bed Transport',
        avgWaitTime,
        avgTransportTime,
        utilization: Math.min(100, utilization),
        totalTransports: transportsCompleted,
        pendingRequests: waitQueue.length,
        routeStats,
        duration: durationHours,
        params: { requestRate, speed, staffCount }
    };
}

// ---- Tab Switching ----
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(tc => tc.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    });
});

// ---- Bar Chart Helper ----
function drawBarChart(canvasId, labels, data, color) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || labels.length === 0) return;
    // Make sure canvas fills its parent container
    canvas.style.width = '100%';
    canvas.style.height = '300px';
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    // Read width from the parent container
    const w = canvas.parentElement.clientWidth || 400;
    const h = 300;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const pad = { top: 20, right: 20, bottom: 70, left: 50 };
    const chartW = w - pad.left - pad.right;
    const chartH = h - pad.top - pad.bottom;
    const barW = Math.min(40, (chartW / labels.length) * 0.6);
    const gap = (chartW - barW * labels.length) / (labels.length + 1);
    const maxVal = Math.max(...data) * 1.2 || 1;

    ctx.clearRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = '#1e2d40';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 4; i++) {
        const y = pad.top + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();
        ctx.fillStyle = '#475569';
        ctx.font = '11px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(Math.round(maxVal - (maxVal / 4) * i), pad.left - 8, y + 4);
    }

    // Bars
    labels.forEach((label, i) => {
        const x = pad.left + gap + i * (barW + gap);
        const barH = (data[i] / maxVal) * chartH;
        const y = pad.top + chartH - barH;

        const grad = ctx.createLinearGradient(x, y, x, y + barH);
        grad.addColorStop(0, color);
        grad.addColorStop(1, color + '60');
        ctx.fillStyle = grad;

        // Rounded top bar
        const r = Math.min(4, barH / 2);
        ctx.beginPath();
        if (barH > 0) {
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + barW - r, y);
            ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
            ctx.lineTo(x + barW, y + barH);
            ctx.lineTo(x, y + barH);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
        }
        ctx.fill();

        ctx.fillStyle = '#f0f4f8';
        ctx.font = '11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(data[i].toFixed(1), x + barW / 2, y - 6);

        ctx.fillStyle = '#64748b';
        ctx.font = '10px Inter, sans-serif';
        ctx.save();
        ctx.translate(x + barW / 2, pad.top + chartH + 10);
        ctx.rotate(Math.PI / 5);
        ctx.textAlign = 'left';
        ctx.fillText(label.substring(0, 12), 0, 0);
        ctx.restore();
    });
}

// ---- Display Results ----
function showSim1Results(result) {
    document.getElementById('sim1-results').innerHTML = `
        <div class="results-grid">
            <div class="result-item">
                <div class="result-value">${result.avgWaitTime.toFixed(1)}</div>
                <div class="result-label">Avg Wait (min)</div>
            </div>
            <div class="result-item">
                <div class="result-value">${result.avgServiceTime.toFixed(1)}</div>
                <div class="result-label">Avg Service (min)</div>
            </div>
            <div class="result-item">
                <div class="result-value">${result.utilization.toFixed(1)}%</div>
                <div class="result-label">Bed Utilization</div>
            </div>
            <div class="result-item">
                <div class="result-value">${result.totalPatients}</div>
                <div class="result-label">Patients Served</div>
            </div>
        </div>
        <p style="margin-top:12px; font-size:13px; color:var(--text-muted);">
            ${result.patientsRejected} patients waited due to full capacity during ${result.duration}h simulation.
        </p>`;

    // Chart
    document.getElementById('sim1-chart-card').hidden = false;
    const labels = Object.keys(result.departmentLoads);
    const data = Object.values(result.departmentLoads);
    if (labels.length > 0) {
        drawBarChart('sim1-chart', labels, data, '#0ea5e9');
    }

    // Save last sim
    localStorage.setItem('hl_last_sim', JSON.stringify({
        avgWaitTime: result.avgWaitTime,
        avgServiceTime: result.avgServiceTime,
        utilization: result.utilization,
        totalPatients: result.totalPatients
    }));

    saveSim(result);
}

function showSim2Results(result) {
    document.getElementById('sim2-results').innerHTML = `
        <div class="results-grid">
            <div class="result-item">
                <div class="result-value">${result.avgWaitTime.toFixed(1)}</div>
                <div class="result-label">Avg Wait (min)</div>
            </div>
            <div class="result-item">
                <div class="result-value">${result.avgTransportTime.toFixed(1)}</div>
                <div class="result-label">Avg Transport (min)</div>
            </div>
            <div class="result-item">
                <div class="result-value">${result.utilization.toFixed(1)}%</div>
                <div class="result-label">Staff Utilization</div>
            </div>
            <div class="result-item">
                <div class="result-value">${result.totalTransports}</div>
                <div class="result-label">Transports Done</div>
            </div>
        </div>
        <p style="margin-top:12px; font-size:13px; color:var(--text-muted);">
            ${result.pendingRequests} requests still pending at end of ${result.duration}h simulation.
        </p>`;

    // Chart
    const routes = Object.keys(result.routeStats);
    if (routes.length > 0) {
        document.getElementById('sim2-chart-card').hidden = false;
        const avgTimes = routes.map(r => result.routeStats[r].totalTime / result.routeStats[r].count);
        drawBarChart('sim2-chart', routes, avgTimes, '#f59e0b');
    }

    saveSim(result);
}

// ---- Format Params for Display ----
function formatParams(params) {
    if (typeof params === 'string') {
        try { params = JSON.parse(params); } catch (e) { return params; }
    }
    if (params.arrivalRate !== undefined) {
        return `Arrival: ${params.arrivalRate}/hr · Service: ${params.serviceRate}/hr · Cap: ${params.capacity}`;
    }
    if (params.requestRate !== undefined) {
        return `Requests: ${params.requestRate}/hr · Speed: ${params.speed}m/min · Staff: ${params.staffCount}`;
    }
    return Object.entries(params).map(([k, v]) => `${k}: ${v}`).join(' · ');
}

// ---- Save Simulation History ----
function saveSim(result) {
    const history = JSON.parse(localStorage.getItem('hl_sim_history') || '[]');
    history.unshift({
        model: result.model,
        params: result.params,
        avgWait: result.avgWaitTime.toFixed(1),
        utilization: result.utilization.toFixed(1) + '%',
        count: result.totalPatients || result.totalTransports,
        date: new Date().toLocaleString()
    });
    if (history.length > 20) history.pop();
    localStorage.setItem('hl_sim_history', JSON.stringify(history));
    renderHistory();
}

function renderHistory() {
    const history = JSON.parse(localStorage.getItem('hl_sim_history') || '[]');
    const tbody = document.getElementById('sim-history-table');
    if (history.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No simulations run yet</td></tr>';
        return;
    }
    tbody.innerHTML = history.map(h => `
        <tr>
            <td><span class="badge ${h.model === 'Patient Flow' ? 'badge-info' : 'badge-warning'}">${h.model}</span></td>
            <td style="font-size:12px;">${formatParams(h.params)}</td>
            <td>${h.avgWait} min</td>
            <td>${h.utilization}</td>
            <td>${h.count}</td>
            <td style="font-size:12px;">${h.date}</td>
        </tr>
    `).join('');
}

// ---- Form Handlers ----
document.getElementById('sim1-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const result = runPatientFlowSim(
        parseFloat(document.getElementById('sim1-arrival').value),
        parseFloat(document.getElementById('sim1-service').value),
        parseInt(document.getElementById('sim1-capacity').value),
        parseInt(document.getElementById('sim1-duration').value)
    );
    showSim1Results(result);
});

document.getElementById('sim2-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const result = runBedTransportSim(
        parseFloat(document.getElementById('sim2-requests').value),
        parseFloat(document.getElementById('sim2-speed').value),
        parseInt(document.getElementById('sim2-staff').value),
        parseInt(document.getElementById('sim2-duration').value)
    );
    showSim2Results(result);
});

// ---- Init ----
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    renderHistory();
});
