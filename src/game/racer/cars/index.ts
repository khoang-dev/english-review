import type { CarSpec } from '../types'
import { camper } from './camper'
import { convertible } from './convertible'
import { formula } from './formula'
import { muscle } from './muscle'
import { offroader } from './offroader'
import { supercar } from './supercar'

/** Every car of the garage, in the order you browse them. */
export const CARS: readonly CarSpec[] = [supercar, muscle, convertible, offroader, formula, camper]
