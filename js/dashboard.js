/**
 * dashboard.js — Dashboard logic with mock data
 * Loads KPIs, department table, charts, and last simulation results
 */
'use strict';

// Department data (shared via localStorage across pages)
let departments = [
    { id: 1, name: 'Emergency', type: 'EMERGENCY', floor: 0, x: 100, y: 300, capacity: 20 },
    { id: 2, name: 'ICU', type: 'ICU', floor: 1, x: 250, y: 100, capacity: 10 },
    { id: 3, name: 'General Ward', type: 'GENERAL', floor: 1, x: 450, y: 200, capacity: 30 },
    { id: 4, name: 'OPD', type: 'OPD', floor: 0, x: 600, y: 350, capacity: 15 },
    { id: 5, name: 'Radiology', type: 'RADIOLOGY', floor: 0, x: 250, y: 400, capacity: 5 },
    { id: 6, name: 'Laboratory', type: 'LAB', floor: 0, x: 100, y: 450, capacity: 5 },
    { id: 7, name: 'Operation Theatre', type: 'OT', floor: 1, x: 400, y: 50, capacity: 6 }
];

let edges = [
    { from: 1, to: 2, distance: 50 },
    { from: 1, to: 5, distance: 30 },
    { from: 1, to: 6, distance: 40 },
    { from: 2, to: 3, distance: 25 },
    { from: 2, to: 7, distance: 35 },
    { from: 3, to: 4, distance: 30 },
    { from: 4, to: 5, distance: 45 },
    { from: 5, to: 6, distance: 20 },
    { from: 3, to: 7, distance: 20 }
];

// Save to localStorage for sharing across pages
function saveData() {
    localStorage.setItem('hl_departments', JSON.stringify(departments));
    localStorage.setItem('hl_edges', JSON.stringify(edges));
}

function loadData() {
    const d = localStorage.getItem('hl_departments');
    const e = localStorage.getItem('hl_edges');
    if (d) departments = JSON.parse(d);
    if (e) edges = JSON.parse(e);
}

// Calculate avg distance
function getAvgDistance() {
    if (edges.length === 0) return 0;
    const sum = edges.reduce((a, e) => a + e.distance, 0);
    return (sum / edges.length).toFixed(1);
}

// Count connections per department
function getConnections(deptId) {
    return edges.filter(e => e.from === deptId || e.to === deptId).length;
}

// Avg distance for a specific department
function getDeptAvgDistance(deptId) {
    const deptEdges = edges.filter(e => e.from === deptId || e.to === deptId);
    if (deptEdges.length === 0) return '—';
    const sum = deptEdges.reduce((a, e) => a + e.distance, 0);
    return (sum / deptEdges.length).toFixed(1) + 'm';
}

// Render KPIs
function renderKPIs() {
    document.getElementById('kpi-departments').textContent = departments.length;
    document.getElementById('kpi-avg-distance').textContent = getAvgDistance() + 'm';

    const avgDist = parseFloat(getAvgDistance()) || 0;
    const avgTransport = (avgDist / 40).toFixed(1);
    document.getElementById('kpi-avg-transport').textContent = avgTransport + ' min';

    // Simple efficiency score: lower avg distance = higher score
    const efficiency = Math.max(0, Math.min(100, Math.round(100 - avgDist * 0.8)));
    document.getElementById('kpi-efficiency').textContent = efficiency + '%';
}

// Render department table
function renderDeptTable() {
    const tbody = document.getElementById('dept-table-body');
    tbody.innerHTML = departments.map(d => `
        <tr>
            <td><strong>${d.name}</strong></td>
            <td><span class="badge badge-info">${d.type}</span></td>
            <td>Floor ${d.floor}</td>
            <td>${d.capacity}</td>
            <td>${getConnections(d.id)}</td>
            <td>${getDeptAvgDistance(d.id)}</td>
        </tr>
    `).join('');
}

// Simple bar chart using Canvas
function drawBarChart(canvasId, labels, data, color) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || labels.length === 0) return;
    // Make sure canvas fills its parent container
    canvas.style.width = '100%';
    canvas.style.height = '280px';
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    // Read width from the parent container
    const w = canvas.parentElement.clientWidth || 400;
    const h = 280;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const padding = { top: 20, right: 20, bottom: 60, left: 50 };
    const chartW = w - padding.left - padding.right;
    const chartH = h - padding.top - padding.bottom;
    const barWidth = (chartW / labels.length) * 0.6;
    const gap = (chartW / labels.length) * 0.4;
    const maxVal = Math.max(...data) * 1.2 || 1;

    ctx.clearRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = '#1e2d40';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(w - padding.right, y);
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.font = '11px Inter, sans-serif';
        ctx.textAlign = 'right';
        const val = Math.round(maxVal - (maxVal / 4) * i);
        ctx.fillText(val, padding.left - 8, y + 4);
    }

    // Bars
    labels.forEach((label, i) => {
        const x = padding.left + i * (barWidth + gap) + gap / 2;
        const barH = (data[i] / maxVal) * chartH;
        const y = padding.top + chartH - barH;

        // Bar gradient
        const grad = ctx.createLinearGradient(x, y, x, y + barH);
        grad.addColorStop(0, color);
        grad.addColorStop(1, color + '60');
        ctx.fillStyle = grad;

        // Rounded top bar
        const r = Math.min(4, barH / 2);
        ctx.beginPath();
        if (barH > 0) {
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + barWidth - r, y);
            ctx.quadraticCurveTo(x + barWidth, y, x + barWidth, y + r);
            ctx.lineTo(x + barWidth, y + barH);
            ctx.lineTo(x, y + barH);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
        }
        ctx.fill();

        // Value on top
        ctx.fillStyle = '#f0f4f8';
        ctx.font = '11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(data[i], x + barWidth / 2, y - 6);

        // Label
        ctx.fillStyle = '#64748b';
        ctx.font = '10px Inter, sans-serif';
        ctx.save();
        ctx.translate(x + barWidth / 2, padding.top + chartH + 10);
        ctx.rotate(Math.PI / 6);
        ctx.textAlign = 'left';
        ctx.fillText(label, 0, 0);
        ctx.restore();
    });
}

// Load last simulation results
function loadLastSim() {
    const lastSim = localStorage.getItem('hl_last_sim');
    if (lastSim) {
        try {
            const sim = JSON.parse(lastSim);
            document.getElementById('sim-wait').textContent = sim.avgWaitTime != null ? sim.avgWaitTime.toFixed(1) + ' min' : '—';
            document.getElementById('sim-service').textContent = sim.avgServiceTime != null ? sim.avgServiceTime.toFixed(1) + ' min' : '—';
            document.getElementById('sim-util').textContent = sim.utilization != null ? sim.utilization.toFixed(1) + '%' : '—';
            document.getElementById('sim-patients').textContent = sim.totalPatients || '—';
        } catch (e) {
            // Corrupted localStorage data — skip silently
        }
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    if (!localStorage.getItem('hl_departments')) saveData();

    renderKPIs();
    renderDeptTable();
    loadLastSim();

    // Distance chart
    const distLabels = [];
    const distData = [];
    edges.forEach(e => {
        const fromDept = departments.find(d => d.id === e.from);
        const toDept = departments.find(d => d.id === e.to);
        if (fromDept && toDept) {
            distLabels.push(fromDept.name.substring(0, 4) + '→' + toDept.name.substring(0, 4));
            distData.push(e.distance);
        }
    });
    drawBarChart('distanceChart', distLabels, distData, '#0ea5e9');

    // Capacity chart
    const capLabels = departments.map(d => d.name.substring(0, 8));
    const capData = departments.map(d => d.capacity);
    drawBarChart('capacityChart', capLabels, capData, '#06d6a0');
});
