class BERTmapViewer {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d', { alpha: true });
        this.tooltip = document.getElementById('tooltip');
        
        // World state
        this.worldSize = { width: 10000, height: 10000 };
        this.viewportX = 5000;
        this.viewportY = 5000;
        this.zoom = 1.0;
        
        // Rendering
        this.pointSize = 5;
        this.fontSize = 12;
        this.words = [];
        this.lastFrameTime = Date.now();
        this.frameCount = 0;
        this.fps = 0;
        
        // Interaction
        this.isDragging = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.isSearching = false;
        
        // Get all word data for search
        this.allWords = {};
        
        this.init();
    }
    
    init() {
        this.resizeCanvas();
        this.setupEventListeners();
        this.loadStats();
        this.loadAllWords();
        this.startAnimation();
    }
    
    resizeCanvas() {
        const container = this.canvas.parentElement;
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;
    }
    
    setupEventListeners() {
        // Zoom
        document.getElementById('zoom-slider').addEventListener('input', (e) => {
            this.zoom = parseFloat(e.target.value);
            document.getElementById('zoom-level').textContent = (this.zoom * 100).toFixed(0) + '%';
        });
        
        // Point and font size
        document.getElementById('point-size').addEventListener('input', (e) => {
            this.pointSize = parseFloat(e.target.value);
        });
        
        document.getElementById('font-size').addEventListener('input', (e) => {
            this.fontSize = parseFloat(e.target.value);
        });
        
        // Reset button
        document.getElementById('reset-button').addEventListener('click', () => {
            this.viewportX = 5000;
            this.viewportY = 5000;
            this.zoom = 1.0;
            document.getElementById('zoom-slider').value = 1.0;
            document.getElementById('zoom-level').textContent = '100%';
        });
        
        // Mouse controls
        this.canvas.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        });
        
        document.addEventListener('mousemove', (e) => {
            if (this.isDragging) {
                const dx = (this.lastMouseX - e.clientX) / this.zoom;
                const dy = (this.lastMouseY - e.clientY) / this.zoom;
                this.viewportX += dx;
                this.viewportY += dy;
                this.lastMouseX = e.clientX;
                this.lastMouseY = e.clientY;
            }
            
            // Update tooltip
            this.updateTooltip(e);
        });
        
        document.addEventListener('mouseup', () => {
            this.isDragging = false;
        });
        
        // Zoom with mouse wheel
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const zoomSpeed = 0.1;
            const oldZoom = this.zoom;
            this.zoom += (e.deltaY > 0 ? -1 : 1) * zoomSpeed;
            this.zoom = Math.max(0.5, Math.min(10, this.zoom));
            document.getElementById('zoom-slider').value = this.zoom;
            document.getElementById('zoom-level').textContent = (this.zoom * 100).toFixed(0) + '%';
        });
        
        // Search functionality
        const searchInput = document.getElementById('search-input');
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.trim().toLowerCase();
            const resultsDiv = document.getElementById('search-results');
            
            if (query.length === 0) {
                resultsDiv.classList.remove('active');
                return;
            }
            
            const matches = Object.keys(this.allWords)
                .filter(word => word.toLowerCase().includes(query))
                .slice(0, 10);
            
            if (matches.length === 0) {
                resultsDiv.classList.remove('active');
                return;
            }
            
            resultsDiv.innerHTML = matches.map(word => `
                <div class="search-result-item" data-word="${word}">${word}</div>
            `).join('');
            
            resultsDiv.classList.add('active');
            
            document.querySelectorAll('.search-result-item').forEach(item => {
                item.addEventListener('click', () => {
                    const word = item.getAttribute('data-word');
                    const coords = this.allWords[word];
                    this.viewportX = coords.x;
                    this.viewportY = coords.y;
                    this.zoom = 3;
                    document.getElementById('zoom-slider').value = 3;
                    document.getElementById('zoom-level').textContent = '300%';
                    searchInput.value = '';
                    resultsDiv.classList.remove('active');
                });
            });
        });
        
        // Window resize
        window.addEventListener('resize', () => this.resizeCanvas());
    }
    
    loadStats() {
        fetch('/api/stats')
            .then(res => res.json())
            .then(data => {
                document.getElementById('word-count').textContent = `Total: ${data.total_words.toLocaleString()} words`;
            });
    }
    
    loadAllWords() {
        // This would be impractical to load all at once
        // Instead, we load them as needed, but for search we need a simpler API
        // For now, we'll load them in chunks
        fetch('/api/words?x=5000&y=5000&zoom=0.5&width=10000&height=10000')
            .then(res => res.json())
            .then(data => {
                data.words.forEach(word => {
                    this.allWords[word.word] = { x: word.x, y: word.y };
                });
            });
    }
    
    updateTooltip(e) {
        if (!this.words.length) return;
        
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        // Check if any word is near the mouse
        const threshold = 20 / this.zoom;
        let closest = null;
        let closestDist = threshold;
        
        this.words.forEach(word => {
            const screenX = (word.x - this.viewportX) * this.zoom + this.canvas.width / 2;
            const screenY = (word.y - this.viewportY) * this.zoom + this.canvas.height / 2;
            
            const dist = Math.hypot(screenX - mouseX, screenY - mouseY);
            if (dist < closestDist) {
                closest = word;
                closestDist = dist;
            }
        });
        
        if (closest) {
            this.tooltip.classList.add('active');
            this.tooltip.textContent = closest.word;
            this.tooltip.style.left = (e.clientX + 10) + 'px';
            this.tooltip.style.top = (e.clientY + 10) + 'px';
        } else {
            this.tooltip.classList.remove('active');
        }
    }
    
    startAnimation() {
        const animate = () => {
            this.update();
            this.render();
            requestAnimationFrame(animate);
        };
        animate();
    }
    
    update() {
        // Clamp viewport
        this.viewportX = Math.max(0, Math.min(this.worldSize.width, this.viewportX));
        this.viewportY = Math.max(0, Math.min(this.worldSize.height, this.viewportY));
        
        // Fetch words for current viewport
        this.fetchWords();
        
        // Update FPS
        this.frameCount++;
        const now = Date.now();
        if (now - this.lastFrameTime >= 1000) {
            this.fps = this.frameCount;
            document.getElementById('fps-counter').textContent = `FPS: ${this.fps}`;
            this.frameCount = 0;
            this.lastFrameTime = now;
        }
    }
    
    fetchWords() {
        const visibleWidth = this.canvas.width / this.zoom;
        const visibleHeight = this.canvas.height / this.zoom;
        
        fetch(`/api/words?x=${this.viewportX}&y=${this.viewportY}&zoom=${this.zoom}&width=${this.canvas.width}&height=${this.canvas.height}`)
            .then(res => res.json())
            .then(data => {
                this.words = data.words;
            })
            .catch(err => console.error('Error fetching words:', err));
    }
    
    render() {
        // Clear canvas
        this.ctx.fillStyle = '#0f0f0f';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw grid (optional, helpful for orientation)
        this.drawGrid();
        
        // Draw words
        this.drawWords();
    }
    
    drawGrid() {
        const gridSize = 500;
        const gridAlpha = 0.05;
        
        this.ctx.strokeStyle = `rgba(102, 126, 234, ${gridAlpha})`;
        this.ctx.lineWidth = 1;
        
        const startX = Math.floor(this.viewportX / gridSize) * gridSize;
        const startY = Math.floor(this.viewportY / gridSize) * gridSize;
        
        const endX = startX + Math.ceil(this.canvas.width / this.zoom / gridSize) * gridSize;
        const endY = startY + Math.ceil(this.canvas.height / this.zoom / gridSize) * gridSize;
        
        // Vertical lines
        for (let x = startX; x <= endX; x += gridSize) {
            const screenX = (x - this.viewportX) * this.zoom + this.canvas.width / 2;
            this.ctx.beginPath();
            this.ctx.moveTo(screenX, 0);
            this.ctx.lineTo(screenX, this.canvas.height);
            this.ctx.stroke();
        }
        
        // Horizontal lines
        for (let y = startY; y <= endY; y += gridSize) {
            const screenY = (y - this.viewportY) * this.zoom + this.canvas.height / 2;
            this.ctx.beginPath();
            this.ctx.moveTo(0, screenY);
            this.ctx.lineTo(this.canvas.width, screenY);
            this.ctx.stroke();
        }
    }
    
    drawWords() {
        this.words.forEach(word => {
            const screenX = (word.x - this.viewportX) * this.zoom + this.canvas.width / 2;
            const screenY = (word.y - this.viewportY) * this.zoom + this.canvas.height / 2;
            
            // Draw point
            this.ctx.fillStyle = '#667eea';
            this.ctx.beginPath();
            this.ctx.arc(screenX, screenY, this.pointSize / 2, 0, Math.PI * 2);
            this.ctx.fill();
            
            // Draw word (only if zoomed in enough)
            if (this.zoom > 1.5) {
                this.ctx.fillStyle = '#e0e0e0';
                this.ctx.font = `${this.fontSize}px sans-serif`;
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.fillText(word.word, screenX, screenY + this.fontSize + 5);
            }
        });
    }
}

// Initialize the viewer when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new BERTmapViewer();
});
