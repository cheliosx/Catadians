/**
 * 网格节点类
 */
class GridNode {
    public row: number;
    public column: number;
    public isBarrier: boolean = false;
    public parent?: GridNode;
    public f: number = 0;
    public g: number = 0;
    public h: number = 0;
    /** O(1) 替换 closedList.includes() */
    public closed: boolean = false;
    /** O(1) 替换 isInOpenList() 的堆扫描 */
    public inOpen: boolean = false;

    constructor(row: number, column: number) {
        this.row = row;
        this.column = column;
    }
}

/**
 * 最小堆优先队列
 */
class PriorityQueue {
    public heap: GridNode[];

    /** 预分配容量避免运行时扩容 */
    constructor(capacity: number = 256) {
        this.heap = new Array<GridNode>(capacity);
        this.heap.length = 0;
    }

    enqueue(node: GridNode) {
        this.heap.push(node);
        this.bubbleUp(this.heap.length - 1);
    }

    dequeue(): GridNode | undefined {
        if (this.heap.length === 0) return undefined;
        const min = this.heap[0];
        const end = this.heap.pop()!;
        if (this.heap.length > 0) {
            this.heap[0] = end;
            this.bubbleDown(0);
        }
        return min;
    }

    isEmpty(): boolean {
        return this.heap.length === 0;
    }

    clear() {
        this.heap.length = 0;
    }

    private bubbleUp(index: number) {
        const heap = this.heap;
        while (index > 0) {
            const parentIndex = (index - 1) >> 1;
            if (heap[index].f >= heap[parentIndex].f) break;
            const tmp = heap[index];
            heap[index] = heap[parentIndex];
            heap[parentIndex] = tmp;
            index = parentIndex;
        }
    }

    private bubbleDown(index: number) {
        const heap = this.heap;
        const length = heap.length;
        while (true) {
            const left = (index << 1) + 1;
            const right = left + 1;
            let smallest = index;
            if (left < length && heap[left].f < heap[smallest].f) smallest = left;
            if (right < length && heap[right].f < heap[smallest].f) smallest = right;
            if (smallest === index) break;
            const tmp = heap[index];
            heap[index] = heap[smallest];
            heap[smallest] = tmp;
            index = smallest;
        }
    }
}

/**
 * A* 寻路（优化版）
 * 
 * 优化要点：
 * 1. closed / inOpen 布尔标记代替 O(n) 数组搜索
 * 2. visitedNodes 只重置被修改过的节点，不再遍历全网格
 * 3. buildPath 用 push+reverse 代替 O(n²) 的 unshift
 * 4. 重复入队 + closed 跳过 处理更优路径发现（无需 decrease-key）
 */
export class AStarPathfinder {
    private grid: GridNode[][] = [];
    private openList: PriorityQueue = new PriorityQueue();
    /** 只记录本次寻路中修改过的节点，重置时只遍历这些 */
    private visitedNodes: GridNode[] = [];
    private rowSize: number;
    private columnSize: number;
    private readonly maxMoveDistance: number = 2;
    private readonly distanceTable: Float64Array;
    /** 邻居数组复用，避免每次 getNeighbors 分配新数组 */
    private readonly neighborsCache: GridNode[] = [];

    constructor(gridData: number[][]) {
        this.rowSize = gridData.length;
        this.columnSize = this.rowSize > 0 ? gridData[0].length : 0;
        this.distanceTable = new Float64Array(this.rowSize * this.columnSize);
        this.initGrid(gridData);
    }

    private initGrid(gridData: number[][]): void {
        const colSize = this.columnSize;
        for (let i = 0; i < this.rowSize; i++) {
            this.grid[i] = [];
            const row = this.grid[i];
            const dataRow = gridData[i];
            for (let j = 0; j < colSize; j++) {
                this.distanceTable[i * colSize + j] = AStarPathfinder.canonicalHypot(i, j);
                const node = new GridNode(i, j);
                node.isBarrier = dataRow[j] !== 0;
                row[j] = node;
            }
        }
    }

    /** 固定运算顺序，跨平台一致的 hypot 实现 */
    private static canonicalHypot(x: number, y: number): number {
        const ax = Math.abs(x);
        const ay = Math.abs(y);
        const max = Math.max(ax, ay);
        if (max === 0) return 0;
        const nx = ax / max;
        const ny = ay / max;
        return Math.sqrt(nx * nx + ny * ny) * max;
    }

    private getDistance(rowDelta: number, columnDelta: number): number {
        return this.distanceTable[Math.abs(rowDelta) * this.columnSize + Math.abs(columnDelta)];
    }

    /** 
     * O(k) 重置，k = 本次寻路访问过的节点数
     * 原来 O(row×col) 每次遍历全部网格
     */
    private resetSearchState(): void {
        for (let i = 0, len = this.visitedNodes.length; i < len; i++) {
            const n = this.visitedNodes[i];
            n.parent = undefined;
            n.f = 0;
            n.g = 0;
            n.h = 0;
            n.closed = false;
            n.inOpen = false;
        }
        this.visitedNodes.length = 0;
        this.openList.clear();
    }

    public updateObstacle(row: number, col: number, isBarrier: boolean = true): boolean {
        if (row < 0 || row >= this.rowSize || col < 0 || col >= this.columnSize) return false;
        this.grid[row][col].isBarrier = isBarrier;
        return true;
    }

    public gridBarrier(start: [number, number]): boolean {
        return this.grid[start[0]][start[1]].isBarrier;
    }

    // ==============================================
    // 寻路主方法
    // ==============================================
    public findPath(start: [number, number], end: [number, number]): [number, number][] | null {
        return this.findPathSync(start, end);
    }

    private findPathSync(start: [number, number], end: [number, number]): [number, number][] | null {
        if (start[0] === end[0] && start[1] === end[1]) return null;

        let startNode = this.grid[start[0]][start[1]];
        let endNode = this.grid[end[0]][end[1]];

        if (startNode.isBarrier && !this.getNeighbor1(startNode)) return null;
        if (endNode.isBarrier) endNode = this.getNeighbor(endNode, startNode);
        if (endNode.isBarrier) return null;

        this.resetSearchState();

        startNode.inOpen = true;
        this.visitedNodes.push(startNode);
        this.openList.enqueue(startNode);

        while (!this.openList.isEmpty()) {
            const currentNode = this.openList.dequeue()!;

            // 跳过重复入队的旧条目（f 值已过时，closed 已被更优条目标记）
            if (currentNode.closed) continue;

            if (currentNode === endNode) {
                return this.buildPath(currentNode);
            }

            currentNode.closed = true;
            this.visitedNodes.push(currentNode);

            const neighbors = this.getNeighbors(currentNode);
            for (let i = 0, len = neighbors.length; i < len; i++) {
                const neighbor = neighbors[i];

                // O(1) 代替原来的 closedList.includes() 和 isBarrier
                if (neighbor.closed) continue;
                if (neighbor.isBarrier) continue;

                const newG = currentNode.g + this.calculateDistance(currentNode, neighbor);

                // O(1) inOpen 代替原来的 isInOpenList() 堆扫描
                if (neighbor.inOpen && newG >= neighbor.g) continue;

                neighbor.parent = currentNode;
                neighbor.g = newG;
                neighbor.h = this.calculateHeuristic(neighbor, endNode);
                neighbor.f = neighbor.g + neighbor.h;

                if (!neighbor.inOpen) {
                    neighbor.inOpen = true;
                    this.visitedNodes.push(neighbor);
                }
                // 始终入队；更优路径时堆中会有重复条目，dequeue 时通过 closed 跳过旧条目
                this.openList.enqueue(neighbor);
            }
        }

        return null;
    }

    // ==============================================
    // 路径简化（保留原有逻辑）
    // ==============================================
    public findSimplifyPath(start: [number, number], end: [number, number]): [number, number][] {
        const path = this.findPath(start, end);
        if (!path || path.length <= 2) return path ? [...path] : null;
        const simplified: [number, number][] = [path[0]];
        let currentIndex = 0;

        while (currentIndex < path.length - 1) {
            let nextIndex = currentIndex + 1;
            let farthest = currentIndex;
            while (nextIndex < path.length) {
                const a = this.grid[path[currentIndex][0]][path[currentIndex][1]];
                const b = this.grid[path[nextIndex][0]][path[nextIndex][1]];
                if (this.lineOfSight(a, b)) farthest = nextIndex;
                else break;
                nextIndex++;
            }
            simplified.push(path[farthest]);
            currentIndex = farthest;
        }
        return simplified;
    }

    // ==============================================
    // 邻居与辅助方法
    // ==============================================
    private getNeighbors(node: GridNode): GridNode[] {
        this.neighborsCache.length = 0;
        const maxD = this.maxMoveDistance;
        const grid = this.grid;
        const rowSize = this.rowSize;
        const colSize = this.columnSize;

        for (let dr = -maxD; dr <= maxD; dr++) {
            const r = node.row + dr;
            if (r < 0 || r >= rowSize) continue;
            for (let dc = -maxD; dc <= maxD; dc++) {
                if (dr === 0 && dc === 0) continue;
                const c = node.column + dc;
                if (c < 0 || c >= colSize) continue;
                const n = grid[r][c];
                if (this.lineOfSight(node, n)) {
                    this.neighborsCache.push(n);
                }
            }
        }
        return this.neighborsCache;
    }

    private getNeighbor1(node: GridNode): boolean {
        const grid = this.grid;
        const rowSize = this.rowSize;
        const colSize = this.columnSize;
        const r0 = node.row;
        const c0 = node.column;

        for (let dr = -1; dr <= 1; dr++) {
            const r = r0 + dr;
            if (r < 0 || r >= rowSize) continue;
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const c = c0 + dc;
                if (c < 0 || c >= colSize) continue;
                if (!grid[r][c].isBarrier) return true;
            }
        }
        return false;
    }

    private getNeighbor(node: GridNode, endNode: GridNode): GridNode {
        let nearest: GridNode = node;
        let minDist = Infinity;
        const grid = this.grid;
        const rowSize = this.rowSize;
        const colSize = this.columnSize;
        const eRow = endNode.row;
        const eCol = endNode.column;

        for (let dr = -1; dr <= 1; dr++) {
            const r = node.row + dr;
            if (r < 0 || r >= rowSize) continue;
            for (let dc = -1; dc <= 1; dc++) {
                const c = node.column + dc;
                if (dr === 0 && dc === 0) continue;
                if (c < 0 || c >= colSize) continue;
                const n = grid[r][c];
                if (n.isBarrier) continue;
                const d = this.getDistance(r - eRow, c - eCol);
                if (d < minDist) { minDist = d; nearest = n; }
            }
        }
        return nearest;
    }

    private lineOfSight(start: GridNode, end: GridNode): boolean {
        let x0 = start.column, y0 = start.row;
        const x1 = end.column, y1 = end.row;
        const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1;
        const sy = y0 < y1 ? 1 : -1;
        let err = dx - dy;

        const grid = this.grid;
        while (x0 !== x1 || y0 !== y1) {
            if ((x0 !== start.column || y0 !== start.row) && grid[y0][x0].isBarrier) return false;
            const e2 = err << 1;
            if (e2 > -dy) { err -= dy; x0 += sx; }
            if (e2 < dx) { err += dx; y0 += sy; }
        }
        return !end.isBarrier;
    }

    private calculateDistance(a: GridNode, b: GridNode): number {
        return 10 * this.getDistance(a.row - b.row, a.column - b.column);
    }

    private calculateHeuristic(node: GridNode, target: GridNode): number {
        return 10 * this.getDistance(node.row - target.row, node.column - target.column);
    }

    /** O(n) 建路径，原 unshift O(n²) */
    private buildPath(endNode: GridNode): [number, number][] {
        const path: [number, number][] = [];
        let cur: GridNode | undefined = endNode;
        while (cur) {
            path.push([cur.row, cur.column]);
            cur = cur.parent;
        }
        path.reverse();
        return path;
    }
}
