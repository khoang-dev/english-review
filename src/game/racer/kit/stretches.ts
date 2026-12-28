import type { Object3D } from 'three'

/**
 * Hides what is far behind or ahead of the player. The road is 5 km long: build it in stretches
 * of 100 to 300 m and add each with the distances it covers.
 */
export class Stretches {
  private readonly items: { object: Object3D; from: number; to: number; ahead: number }[] = []

  /** `ahead` is from how far away it can be seen, in metres. */
  add(object: Object3D, from: number, to: number, ahead = 900) {
    this.items.push({ object, from, to, ahead })
  }

  update(s: number) {
    for (const { object, from, to, ahead } of this.items)
      object.visible = to > s - 45 && from < s + ahead
  }
}
