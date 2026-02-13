/**
 * analysis.js — Logistics Analysis
 * Distance matrix, transport times, layout comparison
 */
'use strict';

let departments = [];
let edges = [];

function loadData() {
    const d = localStorage.getItem('hl_departments');
    const e = localStorage.getItem('hl_edges');
    if (d) departments = JSON.parse(d);
    if (e) edges = JSON.parse(e);
}

// ---- Dijkstra ----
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

        // FIX: use for...of loop instead of forEach so `continue` works correctly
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

    // Reconstruct path
    const path = [];
    let cur = endId;
    while (cur !== null) { path.unshift(cur); cur = prev[cur]; }
    if (path[0] !== startId) return { distance: Infinity, path: [] };
    return { distance: dist[endId], path };
}

// All-pairs shortest paths
function allPairsDistances(deptList, edgeList) {
    const oldDepts = departments;
    const oldEdges = edges;
    departments = deptList;
    edges = edgeList;

    const matrix = {};
    deptList.forEach(a => {
        matrix[a.id] = {};
        deptList.forEach(b => {
            if (a.id === b.id) {
                matrix[a.id][b.id] = { distance: 0, path: [a.id] };
            } else {
                matrix[a.id][b.id] = dijkstra(a.id, b.id);
            }
        });
    });

    departments = oldDepts;
    edges = oldEdges;
    return matrix;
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

// ---- Distance Matrix ----
function renderDistanceMatrix() {
    if (departments.length === 0) return;

    const matrix = allPairsDistances(departments, edges);
    const table = document.getElementById('distance-matrix-table');

    let html = '<thead><tr><th></th>';
    departments.forEach(d => { html += `<th style="font-size:10px;">${d.name.substring(0, 6)}</th>`; });
    html += '</tr></thead><tbody>';

    departments.forEach(a => {
        html += `<tr><td><strong style="font-size:12px;">${a.name.substring(0, 8)}</strong></td>`;
        departments.forEach(b => {
            const dist = matrix[a.id][b.id].distance;
            const val = dist === Infinity ? '∞' : dist === 0 ? '—' : dist + 'm';
            const bg = dist === 0 ? '' : dist === Infinity ? 'color:var(--danger)' :
                dist < 30 ? 'color:var(--success)' : dist < 60 ? 'color:var(--warning)' : 'color:var(--danger)';
            html += `<td style="text-align:center; font-size:13px; ${bg}">${val}</td>`;
        });
        html += '</tr>';
    });

    html += '</tbody>';
    table.innerHTML = html;

    renderLongestRoutes(matrix);
}

function renderLongestRoutes(matrix) {
    const routes = [];
    departments.forEach(a => {
        departments.forEach(b => {
            if (a.id < b.id && matrix[a.id][b.id].distance < Infinity) {
                const r = matrix[a.id][b.id];
                routes.push({
                    from: a.name,
                    to: b.name,
                    distance: r.distance,
                    path: r.path.map(id => departments.find(d => d.id === id)?.name.substring(0, 5) || id).join(' → ')
                });
            }
        });
    });

    routes.sort((a, b) => b.distance - a.distance);
    const tbody = document.getElementById('longest-routes-table');
    tbody.innerHTML = routes.slice(0, 8).map((r, i) => `
        <tr>
            <td><strong>#${i + 1}</strong></td>
            <td>${r.from}</td>
            <td>${r.to}</td>
            <td><strong>${r.distance}m</strong></td>
            <td style="font-size:12px;">${r.path}</td>
            <td><span class="badge ${r.distance > 80 ? 'badge-danger' : r.distance > 50 ? 'badge-warning' : 'badge-success'}">
                ${r.distance > 80 ? 'Critical' : r.distance > 50 ? 'Review' : 'OK'}
            </span></td>
        </tr>
    `).join('');
}

// ---- Transport Times ----
document.getElementById('btn-calc-times').addEventListener('click', () => {
    const walkSpeed = parseFloat(document.getElementById('walking-speed').value);
    const bedSpeed = parseFloat(document.getElementById('bed-speed').value);

    if (walkSpeed <= 0 || bedSpeed <= 0) return;

    const matrix = allPairsDistances(departments, edges);

    const allDists = [];
    departments.forEach(a => {
        departments.forEach(b => {
            if (a.id !== b.id && matrix[a.id][b.id].distance < Infinity) {
                allDists.push(matrix[a.id][b.id].distance);
            }
        });
    });

    if (allDists.length === 0) return;

    const avgDist = allDists.reduce((s, d) => s + d, 0) / allDists.length;
    const maxDist = Math.max(...allDists);

    document.getElementById('avg-walk-time').textContent = (avgDist / walkSpeed).toFixed(1) + ' min';
    document.getElementById('avg-bed-time').textContent = (avgDist / bedSpeed).toFixed(1) + ' min';
    document.getElementById('max-walk-time').textContent = (maxDist / walkSpeed).toFixed(1) + ' min';
    document.getElementById('max-bed-time').textContent = (maxDist / bedSpeed).toFixed(1) + ' min';

    // Chart
    const labels = [];
    const walkData = [];
    const bedData = [];
    departments.forEach(a => {
        departments.forEach(b => {
            if (a.id < b.id && matrix[a.id][b.id].distance < Infinity) {
                labels.push(a.name.substring(0, 4) + '→' + b.name.substring(0, 4));
                walkData.push(matrix[a.id][b.id].distance / walkSpeed);
                bedData.push(matrix[a.id][b.id].distance / bedSpeed);
            }
        });
    });

    if (labels.length > 0) {
        drawGroupedBarChart('transport-chart', labels, walkData, bedData);
    }
});

function drawGroupedBarChart(canvasId, labels, data1, data2) {
    const canvas = document.getElementById(canvasId);
    // Make sure canvas fills its parent container
    canvas.style.width = '100%';
    canvas.style.height = '300px';
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    // Read width from the parent container (canvas.offsetWidth may be tiny on first render)
    const w = canvas.parentElement.clientWidth || 400;
    const h = 300;
    // Set high-DPI buffer
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const pad = { top: 20, right: 20, bottom: 80, left: 50 };
    const chartW = w - pad.left - pad.right;
    const chartH = h - pad.top - pad.bottom;
    const groupW = chartW / labels.length;
    const barW = groupW * 0.3;
    const allData = [...data1, ...data2];
    const maxVal = Math.max(...allData) * 1.2 || 1;

    ctx.clearRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = '#1e2d40';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 4; i++) {
        const y = pad.top + (chartH / 4) * i;
        ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke();
        ctx.fillStyle = '#475569'; ctx.font = '11px Inter, sans-serif'; ctx.textAlign = 'right';
        ctx.fillText(((maxVal - (maxVal / 4) * i)).toFixed(1), pad.left - 8, y + 4);
    }

    labels.forEach((label, i) => {
        const gx = pad.left + i * groupW + groupW * 0.1;

        // Walk bar
        const h1 = (data1[i] / maxVal) * chartH;
        ctx.fillStyle = '#3b82f6';
        const r = Math.min(3, h1 / 2);
        ctx.beginPath();
        if (h1 > 0) {
            ctx.moveTo(gx + r, pad.top + chartH - h1);
            ctx.lineTo(gx + barW - r, pad.top + chartH - h1);
            ctx.quadraticCurveTo(gx + barW, pad.top + chartH - h1, gx + barW, pad.top + chartH - h1 + r);
            ctx.lineTo(gx + barW, pad.top + chartH);
            ctx.lineTo(gx, pad.top + chartH);
            ctx.lineTo(gx, pad.top + chartH - h1 + r);
            ctx.quadraticCurveTo(gx, pad.top + chartH - h1, gx + r, pad.top + chartH - h1);
        }
        ctx.fill();

        // Bed bar
        const h2 = (data2[i] / maxVal) * chartH;
        ctx.fillStyle = '#f59e0b';
        const r2 = Math.min(3, h2 / 2);
        ctx.beginPath();
        if (h2 > 0) {
            const bx = gx + barW + 2;
            ctx.moveTo(bx + r2, pad.top + chartH - h2);
            ctx.lineTo(bx + barW - r2, pad.top + chartH - h2);
            ctx.quadraticCurveTo(bx + barW, pad.top + chartH - h2, bx + barW, pad.top + chartH - h2 + r2);
            ctx.lineTo(bx + barW, pad.top + chartH);
            ctx.lineTo(bx, pad.top + chartH);
            ctx.lineTo(bx, pad.top + chartH - h2 + r2);
            ctx.quadraticCurveTo(bx, pad.top + chartH - h2, bx + r2, pad.top + chartH - h2);
        }
        ctx.fill();

        // Label
        ctx.fillStyle = '#64748b'; ctx.font = '9px Inter, sans-serif';
        ctx.save();
        ctx.translate(gx + barW, pad.top + chartH + 10);
        ctx.rotate(Math.PI / 4);
        ctx.textAlign = 'left';
        ctx.fillText(label, 0, 0);
        ctx.restore();
    });

    // Legend
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(pad.left, h - 15, 12, 12);
    ctx.fillStyle = '#64748b'; ctx.font = '11px Inter, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('Walking', pad.left + 16, h - 5);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(pad.left + 80, h - 15, 12, 12);
    ctx.fillStyle = '#64748b';
    ctx.fillText('Bed Transport', pad.left + 96, h - 5);
}

// ---- Layout Comparison ----
let layoutB = [];

const TYPE_COLORS = {
    'EMERGENCY': '#ef4444', 'ICU': '#f59e0b', 'GENERAL': '#22c55e',
    'OPD': '#3b82f6', 'RADIOLOGY': '#a855f7', 'LAB': '#06b6d4', 'OT': '#ec4899'
};

function drawMiniGraph(canvasId, deptList, edgeList) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || deptList.length === 0) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    const w = canvas.offsetWidth || canvas.parentElement.offsetWidth || 350;
    const h = 300;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    // Scale positions
    const xs = deptList.map(d => d.x);
    const ys = deptList.map(d => d.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const pad = 40;
    const scaleX = maxX > minX ? (w - 2 * pad) / (maxX - minX) : 1;
    const scaleY = maxY > minY ? (h - 2 * pad) / (maxY - minY) : 1;
    const scale = Math.min(scaleX, scaleY);

    function sx(x) { return pad + (x - minX) * scale; }
    function sy(y) { return pad + (y - minY) * scale; }

    ctx.clearRect(0, 0, w, h);

    // Edges
    edgeList.forEach(e => {
        const from = deptList.find(d => d.id === e.from);
        const to = deptList.find(d => d.id === e.to);
        if (!from || !to) return;
        ctx.beginPath();
        ctx.moveTo(sx(from.x), sy(from.y));
        ctx.lineTo(sx(to.x), sy(to.y));
        ctx.strokeStyle = '#1e2d40';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.font = '9px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(e.distance + 'm', (sx(from.x) + sx(to.x)) / 2, (sy(from.y) + sy(to.y)) / 2 - 6);
    });

    // Nodes
    deptList.forEach(d => {
        const x = sx(d.x), y = sy(d.y);
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.fillStyle = TYPE_COLORS[d.type] || '#64748b';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 8px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(d.name.substring(0, 4), x, y);
    });
}

// Canvas B dragging for layout modification
let dragNode = null;
const canvasB = document.getElementById('compareCanvasB');

if (canvasB) {
    canvasB.addEventListener('mousedown', (e) => {
        if (layoutB.length === 0) return;
        const rect = canvasB.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        const xs = layoutB.map(d => d.x);
        const ys = layoutB.map(d => d.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        const w = canvasB.offsetWidth || 350;
        const h = 300;
        const pad = 40;
        const scaleX = maxX > minX ? (w - 2 * pad) / (maxX - minX) : 1;
        const scaleY = maxY > minY ? (h - 2 * pad) / (maxY - minY) : 1;
        const scale = Math.min(scaleX, scaleY);

        dragNode = layoutB.find(d => {
            const sx = pad + (d.x - minX) * scale;
            const sy = pad + (d.y - minY) * scale;
            return Math.sqrt((mx - sx) ** 2 + (my - sy) ** 2) < 20;
        });
    });

    canvasB.addEventListener('mousemove', (e) => {
        if (!dragNode || layoutB.length === 0) return;
        const rect = canvasB.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        const xs = layoutB.map(d => d.x);
        const ys = layoutB.map(d => d.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        const w = canvasB.offsetWidth || 350;
        const h = 300;
        const pad = 40;
        const scaleX = maxX > minX ? (w - 2 * pad) / (maxX - minX) : 1;
        const scaleY = maxY > minY ? (h - 2 * pad) / (maxY - minY) : 1;
        const scale = Math.min(scaleX, scaleY);

        dragNode.x = Math.round(minX + (mx - pad) / scale);
        dragNode.y = Math.round(minY + (my - pad) / scale);
        drawMiniGraph('compareCanvasB', layoutB, edges);
    });

    canvasB.addEventListener('mouseup', () => { dragNode = null; });
    canvasB.addEventListener('mouseleave', () => { dragNode = null; });
}

// Compare button
document.getElementById('btn-compare')?.addEventListener('click', () => {
    if (departments.length === 0) return;

    const matrixA = allPairsDistances(departments, edges);

    // Recalculate edge distances for layout B based on new positions
    const edgesB = edges.map(e => {
        const from = layoutB.find(d => d.id === e.from);
        const to = layoutB.find(d => d.id === e.to);
        if (!from || !to) return e;
        const dist = Math.round(Math.sqrt((from.x - to.x) ** 2 + (from.y - to.y) ** 2) * 0.5);
        return { ...e, distance: Math.max(1, dist) }; // FIX: ensure distance >= 1
    });
    const matrixB2 = allPairsDistances(layoutB, edgesB);

    function calcMetrics(matrix, deptList) {
        let totalDist = 0, count = 0, maxDist = 0;
        deptList.forEach(a => {
            deptList.forEach(b => {
                if (a.id !== b.id && matrix[a.id][b.id].distance < Infinity) {
                    totalDist += matrix[a.id][b.id].distance;
                    maxDist = Math.max(maxDist, matrix[a.id][b.id].distance);
                    count++;
                }
            });
        });
        const avgDist = count > 0 ? totalDist / count : 0;
        const score = Math.max(0, Math.min(100, Math.round(100 - avgDist * 0.8)));
        return { totalDist, avgDist, maxDist, score };
    }

    const metricsA = calcMetrics(matrixA, departments);
    const metricsB = calcMetrics(matrixB2, layoutB);

    document.getElementById('layoutA-total-dist').textContent = metricsA.totalDist + 'm';
    document.getElementById('layoutA-avg-dist').textContent = metricsA.avgDist.toFixed(1) + 'm';
    document.getElementById('layoutA-max-dist').textContent = metricsA.maxDist + 'm';
    document.getElementById('layoutA-score').textContent = metricsA.score + '%';

    document.getElementById('layoutB-total-dist').textContent = metricsB.totalDist + 'm';
    document.getElementById('layoutB-avg-dist').textContent = metricsB.avgDist.toFixed(1) + 'm';
    document.getElementById('layoutB-max-dist').textContent = metricsB.maxDist + 'm';
    document.getElementById('layoutB-score').textContent = metricsB.score + '%';

    const better = metricsB.score > metricsA.score ? 'Layout B' : metricsA.score > metricsB.score ? 'Layout A' : 'Neither';
    const diff = Math.abs(metricsA.score - metricsB.score);
    document.getElementById('comparison-result').innerHTML = `
        <div style="text-align:center; padding:20px;">
            <h3 style="color:var(--accent); margin-bottom:8px;">
                ${better === 'Neither' ? 'Both layouts are equal' : better + ' is more efficient'}
            </h3>
            <p style="color:var(--text-secondary);">
                ${better !== 'Neither' ? `${better} has a ${diff}% higher efficiency score with ${better === 'Layout B' ? 'shorter' : 'longer'} average distances.` : 'Both layouts have identical efficiency scores.'}
            </p>
            <p style="color:var(--text-muted); font-size:13px; margin-top:8px;">
                Avg distance: Layout A (${metricsA.avgDist.toFixed(1)}m) vs Layout B (${metricsB.avgDist.toFixed(1)}m)
            </p>
        </div>`;
});

// Reset Layout B
document.getElementById('btn-reset-b')?.addEventListener('click', () => {
    layoutB = JSON.parse(JSON.stringify(departments));
    drawMiniGraph('compareCanvasB', layoutB, edges);
});

document.getElementById('btn-reset-b-header')?.addEventListener('click', () => {
    layoutB = JSON.parse(JSON.stringify(departments));
    drawMiniGraph('compareCanvasB', layoutB, edges);
});

// ---- Init ----
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    renderDistanceMatrix();

    // Draw comparison canvases
    drawMiniGraph('compareCanvasA', departments, edges);
    layoutB = JSON.parse(JSON.stringify(departments));
    drawMiniGraph('compareCanvasB', layoutB, edges);
});
