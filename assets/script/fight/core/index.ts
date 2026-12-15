/**
 * 战斗逻辑层统一出口（纯 TS，零 Cocos 依赖）。
 * 显示层 / 玩法层 / 仿真脚本只从这里引入逻辑类型。
 */
export { FSimulator, SimEventType } from "./FSimulator";
export type { SimEvent, SimEventCallback, FSimulatorOptions } from "./FSimulator";

export { FUnit, UnitGroupId } from "./unit/FUnit";
export type { UnitKind, UnitGroup, UnitStats } from "./unit/FUnit";

export { FStateId } from "./ai/FStateId";
export type { FStateArgs } from "./ai/FStateArgs";
export { FAI } from "./ai/FAI";
export { State, StateMachine } from "./ai/StateMachine";

export { GridMap, GridMapElementType } from "./map/GridMap";
export type { GridMapData, GridMapElement, GridMapOptions } from "./map/GridMap";

export { Vec2 } from "./math/Vec2";
export { AStarPathfinder } from "./path/AStar";
export { RVOSimulator } from "./rvo/RVOSimulator";
