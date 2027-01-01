import { isPlowableAt } from './worldLayout';

export const SNOW_GRID_SIZE = 128;
export const SNOW_WORLD_SPAN = 124; // covers -62..+62 meters
export const SNOW_HALF_SPAN = SNOW_WORLD_SPAN * 0.5;
export const SNOW_CELL_SIZE = SNOW_WORLD_SPAN / SNOW_GRID_SIZE;

export interface SnowClearResult {
  clearedAmount: number;
  cashEarned: number;
  changedIndices: number[];
}

export class SnowGrid {
  readonly size = SNOW_GRID_SIZE;
  readonly span = SNOW_WORLD_SPAN;
  readonly halfSpan = SNOW_HALF_SPAN;
  readonly cellSize = SNOW_CELL_SIZE;
  /** 0 = bare asphalt, 1 = deep untouched snow */
  readonly snow: Float32Array;
  /** Mask of road/plaza cells counted toward shift clear % */
  readonly plowable: Uint8Array;
  /** Tire track darkness (0..1) stamped on plowed roads */
  readonly tracks: Float32Array;
  readonly totalPlowableWeight: number;
  clearedWeight = 0;

  constructor() {
    const count = this.size * this.size;
    this.snow = new Float32Array(count);
    this.plowable = new Uint8Array(count);
    this.tracks = new Float32Array(count);

    let total = 0;
    for (let iz = 0; iz < this.size; iz++) {
      const z = this.indexToWorld(iz);
      for (let ix = 0; ix < this.size; ix++) {
        const x = this.indexToWorld(ix);
        const idx = iz * this.size + ix;
        if (isPlowableAt(x, z)) {
          this.plowable[idx] = 1;
          this.snow[idx] = 1.0;
          total += 1;
        } else {
          this.snow[idx] = 1.0;
        }
      }
    }
    this.totalPlowableWeight = Math.max(1, total);
  }

  indexToWorld(i: number): number {
    return (i + 0.5) * this.cellSize - this.halfSpan;
  }

  worldToIndex(v: number): number {
    return Math.floor((v + this.halfSpan) / this.cellSize);
  }

  resetStorm(depthMultiplier = 1.0): void {
    const count = this.size * this.size;
    const clampedDepth = Math.min(1.0, Math.max(0.6, depthMultiplier));
    for (let i = 0; i < count; i++) {
      this.snow[i] = this.plowable[i] ? clampedDepth : 1.0;
      this.tracks[i] = 0;
    }
    this.clearedWeight = this.totalPlowableWeight * (1 - clampedDepth);
  }

  sampleSnowAt(x: number, z: number): number {
    const ix = this.worldToIndex(x);
    const iz = this.worldToIndex(z);
    if (ix < 0 || ix >= this.size || iz < 0 || iz >= this.size) return 0.5;
    return this.snow[iz * this.size + ix];
  }

  getClearedPercentage(): number {
    return Math.min(100, (this.clearedWeight / this.totalPlowableWeight) * 100);
  }

  /**
   * Sweeps the front snowplow blade segment across the snow grid.
   * Returns amount of snow cleared and cell indices modified so the renderer
   * updates only dirty texels on the CanvasTexture.
   */
  plowAt(
    plowCenterX: number,
    plowCenterZ: number,
    yaw: number,
    bladeWidth: number,
    stormLevel: number,
    isDrifting: boolean
  ): SnowClearResult {
    const halfW = bladeWidth * 0.5;
    // Perpendicular vector along blade width
    const px = -Math.sin(yaw);
    const pz = Math.cos(yaw);
    const fx = Math.cos(yaw);
    const fz = Math.sin(yaw);

    const minX = plowCenterX - halfW - 1.1;
    const maxX = plowCenterX + halfW + 1.1;
    const minZ = plowCenterZ - halfW - 1.1;
    const maxZ = plowCenterZ + halfW + 1.1;

    const ix0 = Math.max(0, this.worldToIndex(minX));
    const ix1 = Math.min(this.size - 1, this.worldToIndex(maxX));
    const iz0 = Math.max(0, this.worldToIndex(minZ));
    const iz1 = Math.min(this.size - 1, this.worldToIndex(maxZ));

    let clearedAmount = 0;
    const changedIndices: number[] = [];

    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = this.indexToWorld(iz);
      for (let ix = ix0; ix <= ix1; ix++) {
        const idx = iz * this.size + ix;
        if (!this.plowable[idx]) continue;
        const current = this.snow[idx];
        if (current <= 0.04) continue;

        const wx = this.indexToWorld(ix);
        const dx = wx - plowCenterX;
        const dz = wz - plowCenterZ;
        const across = Math.abs(dx * px + dz * pz);
        const along = dx * fx + dz * fz;

        if (across <= halfW + 0.35 && along >= -1.25 && along <= 0.95) {
          const edgeFactor = across <= halfW ? 1.0 : 0.65;
          const next = current * (1 - 0.96 * edgeFactor);
          const finalVal = next < 0.06 ? 0 : next;
          const delta = current - finalVal;
          if (delta > 0.01) {
            this.snow[idx] = finalVal;
            this.clearedWeight += delta;
            clearedAmount += delta;
            changedIndices.push(idx);
          }
        }
      }
    }

    const driftBonus = isDrifting ? 1.35 : 1.0;
    const stormBonus = 1 + (stormLevel - 1) * 0.25;
    const cashEarned = clearedAmount * 1.65 * driftBonus * stormBonus;

    return { clearedAmount, cashEarned, changedIndices };
  }

  /**
   * Stamps realistic rear-wheel drift tracks onto the snow/asphalt map.
   */
  stampTireTrack(x: number, z: number, intensity: number): number {
    const ix = this.worldToIndex(x);
    const iz = this.worldToIndex(z);
    if (ix < 0 || ix >= this.size || iz < 0 || iz >= this.size) return -1;
    const idx = iz * this.size + ix;
    const next = Math.min(1.0, Math.max(this.tracks[idx], intensity));
    if (next !== this.tracks[idx]) {
      this.tracks[idx] = next;
      // Slight tire snow compression when drifting on unplowed road
      if (this.plowable[idx] && this.snow[idx] > 0.15) {
        const shave = Math.min(this.snow[idx] - 0.12, 0.18 * intensity);
        if (shave > 0) {
          this.snow[idx] -= shave;
          this.clearedWeight += shave;
        }
      }
      return idx;
    }
    return -1;
  }
}
