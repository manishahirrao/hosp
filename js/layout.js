/**
 * layout.js — Hospital Layout Canvas Visualization
 * Draws departments as nodes, edges as lines, Dijkstra shortest path
 */
'use strict';

// ---- Data ----
let departments = [];
let edges = [];
let selectedNodes = [];
let shortestPath = [];
let hoveredNode = null;

const TYPE_COLORS = {
    'EMERGENCY': '#ef4444',
    'ICU': '#f59e0b',
    'GENERAL': '#22c55e',
    'OPD': '#3b82f6',
    'RADIOLOGY': '#a855f7',
    'LAB': '#06b6d4',
    'OT': '#ec4899'
};

function loadData() {
    const d = localStorage.getItem('hl_departments');
    const e = localStorage.getItem('hl_edges');
    if (d) departments = JSON.parse(d);
    if (e) edges = JSON.parse(e);
    if (departments.length === 0) {
        departments = [
            { id: 1, name: 'Emergency', type: 'EMERGENCY', floor: 0, x: 100, y: 300, capacity: 20 },
            { id: 2, name: 'ICU', type: 'ICU', floor: 1, x: 250, y: 100, capacity: 10 },
            { id: 3, name: 'General Ward', type: 'GENERAL', floor: 1, x: 450, y: 200, capacity: 30 },
            { id: 4, name: 'OPD', type: 'OPD', floor: 0, x: 600, y: 350, capacity: 15 },
            { id: 5, name: 'Radiology', type: 'RADIOLOGY', floor: 0, x: 250, y: 400, capacity: 5 },
            { id: 6, name: 'Laboratory', type: 'LAB', floor: 0, x: 100, y: 450, capacity: 5 },
            { id: 7, name: 'Operation Theatre', type: 'OT', floor: 1, x: 400, y: 50, capacity: 6 }
        ];
        edges = [
            { from: 1, to: 2, distance: 50 }, { from: 1, to: 5, distance: 30 },
            { from: 1, to: 6, distance: 40 }, { from: 2, to: 3, distance: 25 },
            { from: 2, to: 7, distance: 35 }, { from: 3, to: 4, distance: 30 },
            { from: 4, to: 5, distance: 45 }, { from: 5, to: 6, distance: 20 },
            { from: 3, to: 7, distance: 20 }
        ];
        saveData();
    }
}

function saveData() {
    localStorage.setItem('hl_departments', JSON.stringify(departments));
    localStorage.setItem('hl_edges', JSON.stringify(edges));
}

// ---- Dijkstra ----
function dijkstra(startId, endId) {
    const dist = {};
    const prev = {};
    const visited = new Set();
    const queue = [];

    departments.forEach(d => {
        dist[d.id] = Infinity;
        prev[d.id] = null;
    });
    dist[startId] = 0;
    queue.push({ id: startId, dist: 0 });

    while (queue.length > 0) {
        queue.sort((a, b) => a.dist - b.dist);
        const current = queue.shift();
        if (visited.has(current.id)) continue;
        visited.add(current.id);

        if (current.id === endId) break;

        // Get neighbors
        const neighbors = edges
            .filter(e => e.from === current.id || e.to === current.id)
            .map(e => ({
                id: e.from === current.id ? e.to : e.from,
                distance: e.distance
            }));

        for (const neighbor of neighbors) {
            if (visited.has(neighbor.id)) continue;
            const newDist = dist[current.id] + neighbor.distance;
            if (newDist < dist[neighbor.id]) {
                dist[neighbor.id] = newDist;
                prev[neighbor.id] = current.id;
                queue.push({ id: neighbor.id, dist: newDist });
            }
        }
    }

    // Reconstruct path
    const path = [];
    let current = endId;
    while (current !== null) {
        path.unshift(current);
        current = prev[current];
    }

    if (path[0] !== startId) return { path: [], distance: Infinity };
    return { path, distance: dist[endId] };
}

// ---- Canvas Drawing ----
const canvas = document.getElementById('layoutCanvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
    const container = canvas.parentElement;
    canvas.width = container.offsetWidth - 32;
    canvas.height = 500;
    draw();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw edges
    edges.forEach(edge => {
        const from = departments.find(d => d.id === edge.from);
        const to = departments.find(d => d.id === edge.to);
        if (!from || !to) return;

        const isOnPath = shortestPath.length > 1 &&
            shortestPath.some((id, i) =>
                i < shortestPath.length - 1 &&
                ((id === edge.from && shortestPath[i + 1] === edge.to) ||
                    (id === edge.to && shortestPath[i + 1] === edge.from))
            );

        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.strokeStyle = isOnPath ? '#0ea5e9' : '#1e2d40';
        ctx.lineWidth = isOnPath ? 3 : 1.5;
        ctx.stroke();

        // Distance label
        const mx = (from.x + to.x) / 2;
        const my = (from.y + to.y) / 2;
        ctx.fillStyle = isOnPath ? '#0ea5e9' : '#475569';
        ctx.font = '11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(edge.distance + 'm', mx, my - 8);
    });

    // Draw nodes
    departments.forEach(dept => {
        const isSelected = selectedNodes.includes(dept.id);
        const isOnPath = shortestPath.includes(dept.id);
        const isHovered = hoveredNode === dept.id;
        const radius = isSelected || isHovered ? 28 : 24;
        const color = TYPE_COLORS[dept.type] || '#64748b';

        // Glow for selected/path
        if (isSelected || isOnPath) {
            ctx.beginPath();
            ctx.arc(dept.x, dept.y, radius + 8, 0, Math.PI * 2);
            ctx.fillStyle = (isSelected ? color : '#0ea5e9') + '20';
            ctx.fill();
        }

        // Node circle
        ctx.beginPath();
        ctx.arc(dept.x, dept.y, radius, 0, Math.PI * 2);
        const grad = ctx.createRadialGradient(dept.x - 5, dept.y - 5, 2, dept.x, dept.y, radius);
        grad.addColorStop(0, color);
        grad.addColorStop(1, color + 'AA');
        ctx.fillStyle = grad;
        ctx.fill();

        if (isSelected) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.stroke();
        } else if (isOnPath) {
            ctx.strokeStyle = '#0ea5e9';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // Label
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(dept.name.substring(0, 5), dept.x, dept.y);

        // Floor label
        ctx.fillStyle = '#ffffffAA';
        ctx.font = '9px Inter, sans-serif';
        ctx.fillText('F' + dept.floor, dept.x, dept.y + 14);
    });
}

// ---- Click Handler ----
canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const clicked = departments.find(d => {
        const dx = d.x - mx;
        const dy = d.y - my;
        return Math.sqrt(dx * dx + dy * dy) < 28;
    });

    if (!clicked) return;

    if (selectedNodes.includes(clicked.id)) {
        selectedNodes = selectedNodes.filter(id => id !== clicked.id);
        shortestPath = [];
    } else {
        selectedNodes.push(clicked.id);
        if (selectedNodes.length > 2) {
            selectedNodes = [clicked.id];
            shortestPath = [];
        }
    }

    // Selection logic only - no delete button here anymore
    // Delete is handled via the Departments table action buttons

    if (selectedNodes.length === 2) {
        const result = dijkstra(selectedNodes[0], selectedNodes[1]);
        shortestPath = result.path;
        showPathResult(result);
    } else {
        shortestPath = [];
        document.getElementById('path-result').innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="40" height="40" style="opacity:0.4"><path d="M17 3a2.85 2.85 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
                </div>
                <p>Select two departments on the map to find the shortest path</p>
            </div>`;
    }

    draw();
});

// ---- Delete Selected from Graph ----
// (Legacy delete button listener removed)

// Mouse hover
canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const hovered = departments.find(d => {
        const dx = d.x - mx;
        const dy = d.y - my;
        return Math.sqrt(dx * dx + dy * dy) < 28;
    });

    const newHover = hovered ? hovered.id : null;
    if (newHover !== hoveredNode) {
        hoveredNode = newHover;
        canvas.style.cursor = hoveredNode ? 'pointer' : 'crosshair';
        draw();
    }
});

// Show path result
function showPathResult(result) {
    if (result.path.length === 0) {
        document.getElementById('path-result').innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">❌</div>
                <p>No path found between these departments</p>
            </div>`;
        return;
    }

    const pathNames = result.path.map(id => departments.find(d => d.id === id)?.name || id);
    const walkingTime = (result.distance / 80).toFixed(1);
    const bedTime = (result.distance / 40).toFixed(1);

    document.getElementById('path-result').innerHTML = `
        <div class="path-info">
            <h4>Path Found</h4>
            <div class="path-detail">
                <span>Route</span>
                <span>${pathNames.join(' → ')}</span>
            </div>
            <div class="path-detail">
                <span>Walking Distance</span>
                <span>${result.distance}m</span>
            </div>
            <div class="path-detail">
                <span>Walking Time (80m/min)</span>
                <span>${walkingTime} min</span>
            </div>
            <div class="path-detail">
                <span>Bed Transport Time (40m/min)</span>
                <span>${bedTime} min</span>
            </div>
            <div class="path-detail">
                <span>Hops</span>
                <span>${result.path.length - 1}</span>
            </div>
        </div>`;
}

function renderDeptTable() {
    const tbody = document.getElementById('layout-dept-table');
    tbody.innerHTML = departments.map(d => `
        <tr>
            <td><strong>${d.name}</strong></td>
            <td><span class="badge badge-info">${d.type}</span></td>
            <td>Floor ${d.floor}</td>
            <td>(${d.x}, ${d.y})</td>
            <td><button class="btn btn-sm btn-danger" onclick="removeDept(${d.id})">Delete</button></td>
        </tr>
    `).join('');
}

// ---- Remove Department ----
window.removeDept = function (id) {
    const dept = departments.find(d => d.id === id);
    if (!dept) return;
    if (!confirm('Delete "' + dept.name + '"? This will also remove all its connections.')) return;
    departments = departments.filter(d => d.id !== id);
    edges = edges.filter(e => e.from !== id && e.to !== id);
    selectedNodes = selectedNodes.filter(n => n !== id);
    shortestPath = [];
    saveData();
    renderDeptTable();
    renderEdgeTable();
    populateEdgeDropdowns();
    draw();
};

// ---- Edge Table ----
function renderEdgeTable() {
    const tbody = document.getElementById('edge-table');
    tbody.innerHTML = edges.map((e, i) => {
        const from = departments.find(d => d.id === e.from)?.name || e.from;
        const to = departments.find(d => d.id === e.to)?.name || e.to;
        return `<tr>
            <td>${from}</td>
            <td>${to}</td>
            <td>${e.distance}m</td>
            <td><button class="btn btn-sm btn-danger" onclick="removeEdge(${i})">Remove</button></td>
        </tr>`;
    }).join('');
}

// Populate edge dropdowns
function populateEdgeDropdowns() {
    const fromSel = document.getElementById('edge-from');
    const toSel = document.getElementById('edge-to');
    const options = departments.map(d => `<option value="${d.id}">${d.name}</option>`).join('');
    fromSel.innerHTML = options;
    toSel.innerHTML = options;
}

// ---- Add Edge ----
document.getElementById('add-edge-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const from = parseInt(document.getElementById('edge-from').value);
    const to = parseInt(document.getElementById('edge-to').value);
    const distance = parseInt(document.getElementById('edge-distance').value);

    if (from === to) return alert('Cannot connect a department to itself');
    if (edges.some(e => (e.from === from && e.to === to) || (e.from === to && e.to === from))) {
        return alert('This connection already exists');
    }

    edges.push({ from, to, distance });
    saveData();
    renderEdgeTable();
    draw();
    document.getElementById('edge-distance').value = '';
});

// Remove edge
window.removeEdge = function (index) {
    edges.splice(index, 1);
    saveData();
    renderEdgeTable();
    shortestPath = [];
    draw();
};

// ---- Add Department Modal ----
document.getElementById('btn-add-dept').addEventListener('click', () => {
    document.getElementById('add-dept-modal').style.display = 'flex';
});

document.getElementById('btn-close-modal').addEventListener('click', () => {
    document.getElementById('add-dept-modal').style.display = 'none';
});

document.getElementById('add-dept-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const newId = departments.length > 0 ? Math.max(...departments.map(d => d.id)) + 1 : 1;
    const dept = {
        id: newId,
        name: document.getElementById('dept-name').value,
        type: document.getElementById('dept-type').value,
        floor: parseInt(document.getElementById('dept-floor').value),
        x: parseInt(document.getElementById('dept-x').value),
        y: parseInt(document.getElementById('dept-y').value),
        capacity: parseInt(document.getElementById('dept-capacity').value)
    };
    departments.push(dept);
    saveData();
    renderDeptTable();
    renderEdgeTable();
    populateEdgeDropdowns();
    draw();
    document.getElementById('add-dept-modal').style.display = 'none';
    document.getElementById('add-dept-form').reset();
});

// ---- Reset ----
document.getElementById('btn-reset').addEventListener('click', () => {
    selectedNodes = [];
    shortestPath = [];
    document.getElementById('path-result').innerHTML = `
        <div class="empty-state">
            <div class="empty-icon">🛤️</div>
            <p>Select two departments on the map to find the shortest path</p>
        </div>`;
    draw();
});

// ---- Init ----
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    resizeCanvas();
    renderDeptTable();
    renderEdgeTable();
    populateEdgeDropdowns();
    window.addEventListener('resize', resizeCanvas);
});
