export class GridRenderer {
    constructor(canvas, onToggle) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d', { alpha: false }); // Optimize
        this.onToggle = onToggle;
        
        // 1000x1000 = 1,000,000 checkboxes
        this.COLS = 1000;
        this.ROWS = 1000;
        
        // Rendering constants
        this.CELL_SIZE = 16;
        this.PADDING = 4;
        this.TOTAL_CELL = this.CELL_SIZE + this.PADDING;
        
        // Logical grid dimensions
        this.GRID_WIDTH = this.COLS * this.TOTAL_CELL;
        this.GRID_HEIGHT = this.ROWS * this.TOTAL_CELL;
        
        // State buffer: 1 million bits = 125,000 bytes
        this.stateBuffer = new Uint8Array(125000);
        
        // Viewport state
        this.scale = 1;
        this.offsetX = 0;
        this.offsetY = 0;
        
        // Input state
        this.isDragging = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.hoverIndex = -1;
        
        // Colors
        this.colors = {
            bg: '#000000',
            off: '#334155',
            on: '#3b82f6',
            hoverOff: '#475569',
            hoverOn: '#60a5fa'
        };

        this.initEvents();
        this.resize();
        window.addEventListener('resize', () => this.resize());
        
        // Start render loop
        this.render();
    }

    setState(buffer) {
        this.stateBuffer = new Uint8Array(buffer);
    }

    updateState(index, value) {
        const byteIndex = Math.floor(index / 8);
        const bitOffset = 7 - (index % 8);
        
        if (value) {
            this.stateBuffer[byteIndex] |= (1 << bitOffset);
        } else {
            this.stateBuffer[byteIndex] &= ~(1 << bitOffset);
        }
    }

    getState(index) {
        const byteIndex = Math.floor(index / 8);
        const bitOffset = 7 - (index % 8);
        return (this.stateBuffer[byteIndex] >> bitOffset) & 1;
    }

    resize() {
        this.canvas.width = this.canvas.clientWidth * window.devicePixelRatio;
        this.canvas.height = this.canvas.clientHeight * window.devicePixelRatio;
        
        // Center the grid initially if at scale 1
        if (this.offsetX === 0 && this.offsetY === 0) {
            this.resetView();
        }
    }

    resetView() {
        // Fit grid to screen or center it
        const scaleX = this.canvas.width / window.devicePixelRatio / this.GRID_WIDTH;
        const scaleY = this.canvas.height / window.devicePixelRatio / this.GRID_HEIGHT;
        this.scale = Math.max(0.1, Math.min(1, Math.min(scaleX, scaleY) * 0.9)); // 90% of screen
        
        this.offsetX = (this.canvas.width / window.devicePixelRatio - this.GRID_WIDTH * this.scale) / 2;
        this.offsetY = (this.canvas.height / window.devicePixelRatio - this.GRID_HEIGHT * this.scale) / 2;
    }

    zoom(delta, mouseX, mouseY) {
        // Find logical coordinate of mouse before zoom
        const logicalX = (mouseX - this.offsetX) / this.scale;
        const logicalY = (mouseY - this.offsetY) / this.scale;
        
        this.scale *= delta;
        this.scale = Math.max(0.05, Math.min(this.scale, 5)); // Clamp scale between 0.05x and 5x
        
        // Adjust offset to keep mouse over the same logical coordinate
        this.offsetX = mouseX - logicalX * this.scale;
        this.offsetY = mouseY - logicalY * this.scale;
    }

    initEvents() {
        this.canvas.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        });

        window.addEventListener('mouseup', (e) => {
            if (this.isDragging) {
                // Check if it was a click (minimal movement)
                const dist = Math.hypot(e.clientX - this.lastMouseX, e.clientY - this.lastMouseY);
                if (dist < 5) {
                    this.handleClick(e.clientX, e.clientY);
                }
            }
            this.isDragging = false;
        });

        window.addEventListener('mousemove', (e) => {
            if (this.isDragging) {
                this.offsetX += e.clientX - this.lastMouseX;
                this.offsetY += e.clientY - this.lastMouseY;
                this.lastMouseX = e.clientX;
                this.lastMouseY = e.clientY;
            } else {
                this.updateHover(e.clientX, e.clientY);
            }
        });

        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
            this.zoom(zoomFactor, e.clientX, e.clientY);
        }, { passive: false });
    }

    getLogicalCoords(screenX, screenY) {
        const rect = this.canvas.getBoundingClientRect();
        const x = screenX - rect.left;
        const y = screenY - rect.top;
        
        const logicalX = (x - this.offsetX) / this.scale;
        const logicalY = (y - this.offsetY) / this.scale;
        
        return { logicalX, logicalY };
    }

    updateHover(screenX, screenY) {
        const { logicalX, logicalY } = this.getLogicalCoords(screenX, screenY);
        
        const col = Math.floor(logicalX / this.TOTAL_CELL);
        const row = Math.floor(logicalY / this.TOTAL_CELL);
        
        if (col >= 0 && col < this.COLS && row >= 0 && row < this.ROWS) {
            // Check if within the cell size (excluding padding)
            const cellOffsetX = logicalX % this.TOTAL_CELL;
            const cellOffsetY = logicalY % this.TOTAL_CELL;
            
            if (cellOffsetX <= this.CELL_SIZE && cellOffsetY <= this.CELL_SIZE) {
                this.hoverIndex = row * this.COLS + col;
                return;
            }
        }
        this.hoverIndex = -1;
    }

    handleClick(screenX, screenY) {
        this.updateHover(screenX, screenY);
        if (this.hoverIndex !== -1) {
            const currentState = this.getState(this.hoverIndex);
            const newState = currentState === 1 ? 0 : 1;
            
            // Optimistic update
            this.updateState(this.hoverIndex, newState);
            
            // Notify callback
            if (this.onToggle) {
                this.onToggle(this.hoverIndex, newState);
            }
        }
    }

    render() {
        requestAnimationFrame(() => this.render());
        
        const ctx = this.ctx;
        const dpr = window.devicePixelRatio;
        
        ctx.save();
        ctx.scale(dpr, dpr);
        
        // Clear background
        ctx.fillStyle = this.colors.bg;
        ctx.fillRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
        
        // Apply transform
        ctx.translate(this.offsetX, this.offsetY);
        ctx.scale(this.scale, this.scale);
        
        // Optimization: Only render visible checkboxes
        const visibleLeft = -this.offsetX / this.scale;
        const visibleTop = -this.offsetY / this.scale;
        const visibleRight = visibleLeft + this.canvas.clientWidth / this.scale;
        const visibleBottom = visibleTop + this.canvas.clientHeight / this.scale;
        
        const startCol = Math.max(0, Math.floor(visibleLeft / this.TOTAL_CELL));
        const endCol = Math.min(this.COLS - 1, Math.floor(visibleRight / this.TOTAL_CELL));
        const startRow = Math.max(0, Math.floor(visibleTop / this.TOTAL_CELL));
        const endRow = Math.min(this.ROWS - 1, Math.floor(visibleBottom / this.TOTAL_CELL));
        
        // Render cells
        // Optimization path: batch rendering by color
        ctx.beginPath();
        
        // Fast path for when zoomed way out
        if (this.scale < 0.1) {
            ctx.fillStyle = this.colors.off;
            ctx.fillRect(0, 0, this.GRID_WIDTH, this.GRID_HEIGHT);
            
            ctx.fillStyle = this.colors.on;
            for (let r = startRow; r <= endRow; r++) {
                for (let c = startCol; c <= endCol; c++) {
                    const idx = r * this.COLS + c;
                    if (this.getState(idx) === 1) {
                        ctx.fillRect(c * this.TOTAL_CELL, r * this.TOTAL_CELL, this.CELL_SIZE, this.CELL_SIZE);
                    }
                }
            }
        } else {
            for (let r = startRow; r <= endRow; r++) {
                for (let c = startCol; c <= endCol; c++) {
                    const idx = r * this.COLS + c;
                    const state = this.getState(idx);
                    const isHovered = idx === this.hoverIndex;
                    
                    if (state === 1) {
                        ctx.fillStyle = isHovered ? this.colors.hoverOn : this.colors.on;
                    } else {
                        ctx.fillStyle = isHovered ? this.colors.hoverOff : this.colors.off;
                    }
                    
                    // Draw cell with slightly rounded appearance
                    const x = c * this.TOTAL_CELL;
                    const y = r * this.TOTAL_CELL;
                    ctx.fillRect(x, y, this.CELL_SIZE, this.CELL_SIZE);
                    
                    // Optional: Draw checkmark if zoomed in
                    if (state === 1 && this.scale > 0.8) {
                        ctx.strokeStyle = '#fff';
                        ctx.lineWidth = 2 / this.scale; // Maintain line width
                        ctx.beginPath();
                        ctx.moveTo(x + 4, y + 8);
                        ctx.lineTo(x + 7, y + 12);
                        ctx.lineTo(x + 13, y + 4);
                        ctx.stroke();
                    }
                }
            }
        }
        
        ctx.restore();
    }
}
