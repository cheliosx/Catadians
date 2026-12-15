import { RVOMath } from "./RVOMath";
import { Agent } from "./Agent";
import { KdTree } from "./KdTree";
import { Obstacle } from "./Obstacle";
import { Vec2 } from "../math/Vec2";


export class RVOSimulator {
    private agentIdLst: number[] = [];
    aid2agent: { [key: string]: Agent } = Object.create(null);
    // ++++++++++++++ 新增：障碍物唯一ID管理 ++++++++++++++
    public nextObstacleId = 1; // 自增唯一ID，永远不重复
    public obstacleIdToSegments = new Map<number, Obstacle[]>(); // 映射：ID → 所有线段
    // +++++++++++++++++++++++++++++++++++++++++++++++++++
    obstacles: Obstacle[] = [];
    kdTree: KdTree = new KdTree(this);


    defaultAgent: Agent; // Agent
    time: number = 0.0;

    getAgent(idx: number) {
        return this.aid2agent[this.agentIdLst[idx]];
    }

    getAgentByAid(aid: number) {
        return this.aid2agent[aid];
    }

    getGlobalTime() {
        return this.time;
    };

    getNumAgents() {
        return this.agentIdLst.length;
    };


    setAgentPrefVelocity(aid: number, velocity: Vec2) {
        this.aid2agent[aid].prefVelocity_.copy(velocity);
    }

    getAgentPosition(aid: number) {
        return this.aid2agent[aid].position_;
    }

    getAgentPrefVelocity(aid: number) {
        return this.aid2agent[aid].prefVelocity_;
    }

    getAgentVelocity(aid: number) {
        return this.aid2agent[aid].velocity_;
    }

    getAgentRadius(aid: number) {
        return this.aid2agent[aid].radius_;
    }

    getAgentOrcaLines(aid: number) {
        return this.aid2agent[aid].orcaLines_;
    }
    public addAgent(agent: Agent) {
        this.aid2agent[agent.id] = agent;
        this.agentIdLst.push(agent.id);
    }

    removeAgent(aid: number) {
        if (this.hasAgent(aid)) {
            delete this.aid2agent[aid];
            let idx = this.agentIdLst.indexOf(aid);
            this.agentIdLst[idx] = this.agentIdLst[this.agentIdLst.length - 1];
            this.agentIdLst.length--;
        }
    }

    hasAgent(aid: number) {
        return !!this.aid2agent[aid];
    }

    setAgentMass(agentNo: number, mass: number) {
        this.aid2agent[agentNo].mass = mass;
    }

    getAgentMass(agentNo: number) {
        return this.aid2agent[agentNo].mass;
    }

    setAgentRadius(agentNo: number, radius: number) {
        this.aid2agent[agentNo].radius_ = radius;
    }

    run(dt: number = 1) {
        this.kdTree.buildAgentTree(this.getNumAgents());
        let agentNum = this.agentIdLst.length;
        for (let i = 0; i < agentNum; i++) {
            this.aid2agent[this.agentIdLst[i]].computeNeighbors(this);
            this.aid2agent[this.agentIdLst[i]].computeNewVelocity(dt);
        }
        for (let i = 0; i < agentNum; i++) {
            this.aid2agent[this.agentIdLst[i]].update(dt);
        }

        this.time += dt;
    }


    addObstacle(vertices: Vec2[]) {
        if (vertices.length < 2) {
            return -1;
        }

        let obstacleNo = this.obstacles.length;
        // 生成永久唯一ID（不会变！）
        const obstacleUid = this.nextObstacleId++;
        const segments: Obstacle[] = [];
        for (let i = 0; i < vertices.length; ++i) {
            let obstacle = new Obstacle();
            obstacle.point = vertices[i];
            if (i != 0) {
                obstacle.previous = this.obstacles[this.obstacles.length - 1];
                obstacle.previous.next = obstacle;
            }
            if (i == vertices.length - 1) {
                obstacle.next = this.obstacles[obstacleNo];
                obstacle.next.previous = obstacle;
            }
            obstacle.direction = RVOMath.normalize(vertices[(i == vertices.length - 1 ? 0 : i + 1)].minus(vertices[i]));

            if (vertices.length == 2) {
                obstacle.convex = true;
            }
            else {
                obstacle.convex = (RVOMath.leftOf(vertices[(i == 0 ? vertices.length - 1 : i - 1)], vertices[i], vertices[(i == vertices.length - 1 ? 0 : i + 1)]) >= 0);
            }

            obstacle.id = this.obstacles.length;

            this.obstacles.push(obstacle);
            segments.push(obstacle);
        }
        // 保存：唯一ID → 障碍物所有线段
        this.obstacleIdToSegments.set(obstacleUid, segments);
        return obstacleUid;
    }
    /**
     * 删除一个多边形
     * @param obstacleUid 
     * @returns 
     */
    removeObstacle(obstacleUid: number) {
        // 1. 获取这个障碍物的所有线段（根据永久ID）
        const segments = this.obstacleIdToSegments.get(obstacleUid);
        if (!segments) return;
        // 2. 从全局障碍物数组中删除所有线段
        for (const seg of segments) {
            const idx = this.obstacles.indexOf(seg);
            if (idx !== -1) this.obstacles.splice(idx, 1);
        }
        // 3. 删除映射关系
        this.obstacleIdToSegments.delete(obstacleUid);
    }

    processObstacles() {
        this.kdTree.buildObstacleTree();
    };

    queryVisibility(point1: Vec2, point2: Vec2, radius: number) {
        return this.kdTree.queryVisibility(point1, point2, radius);
    };

    getObstacles() {
        return this.obstacles;
    }

    clear() {
        this.agentIdLst.length = 0;
        this.aid2agent = Object.create(null);
        this.defaultAgent = null;
        this.kdTree = new KdTree(this);
        this.obstacles.length = 0;
    }
    clearObstacles() {
        this.kdTree = new KdTree(this);
        this.obstacles.length = 0;
    }
}