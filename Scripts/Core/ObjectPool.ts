/**
 * Zero-allocation generic object pool for projectiles, VFX tracers, sparks, and pooled entities.
 */
export class ObjectPool<T> {
  private readonly items: T[] = [];
  private readonly activeFlags: boolean[] = [];
  private activeCountValue = 0;
  private peakActiveValue = 0;
  private readonly onReset: (item: T) => void;

  constructor(capacity: number, factory: (index: number) => T, onReset: (item: T) => void) {
    this.onReset = onReset;
    for (let i = 0; i < capacity; i++) {
      this.items.push(factory(i));
      this.activeFlags.push(false);
    }
  }

  get capacity(): number {
    return this.items.length;
  }

  get activeCount(): number {
    return this.activeCountValue;
  }

  get peakActive(): number {
    return this.peakActiveValue;
  }

  acquire(): { item: T; index: number } | null {
    for (let i = 0; i < this.items.length; i++) {
      if (!this.activeFlags[i]) {
        this.activeFlags[i] = true;
        this.activeCountValue++;
        if (this.activeCountValue > this.peakActiveValue) {
          this.peakActiveValue = this.activeCountValue;
        }
        return { item: this.items[i], index: i };
      }
    }
    return null;
  }

  release(index: number): void {
    if (index < 0 || index >= this.items.length || !this.activeFlags[index]) return;
    this.activeFlags[index] = false;
    this.activeCountValue--;
    this.onReset(this.items[index]);
  }

  releaseAll(): void {
    for (let i = 0; i < this.items.length; i++) {
      if (this.activeFlags[i]) {
        this.activeFlags[i] = false;
        this.onReset(this.items[i]);
      }
    }
    this.activeCountValue = 0;
  }

  forEachActive(callback: (item: T, index: number) => void): void {
    for (let i = 0; i < this.items.length; i++) {
      if (this.activeFlags[i]) {
        callback(this.items[i], i);
      }
    }
  }
}
