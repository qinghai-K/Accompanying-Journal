export type Vec3 = [number, number, number]

export interface GardenAssetOption {
  id: string
  label: string
  category: string
  src: string
  preview: string
  defaultScale: number
}

export interface GardenLayoutItem {
  id: string
  assetId: string
  label: string
  src: string
  position: Vec3
  rotation: Vec3
  scale: number
}

export const GARDEN_ASSETS = {
  bench: '/assets/kenny/holiday-kit/Models/GLB format/bench.glb',
  benchShort: '/assets/kenny/holiday-kit/Models/GLB format/bench-short.glb',
  floorStone: '/assets/kenny/holiday-kit/Models/GLB format/floor-stone.glb',
  floorWood: '/assets/kenny/holiday-kit/Models/GLB format/floor-wood.glb',
  cabinFence: '/assets/kenny/holiday-kit/Models/GLB format/cabin-fence.glb',
  fence: '/assets/kenny/fantasy-town/Models/GLB format/fence.glb',
  fenceGate: '/assets/kenny/fantasy-town/Models/GLB format/fence-gate.glb',
  fountain: '/assets/kenny/fantasy-town/Models/GLB format/fountain-round.glb',
  hedge: '/assets/kenny/fantasy-town/Models/GLB format/hedge-large.glb',
  lantern: '/assets/kenny/fantasy-town/Models/GLB format/lantern.glb',
  holidayLantern: '/assets/kenny/holiday-kit/Models/GLB format/lantern.glb',
  hangingLantern: '/assets/kenny/holiday-kit/Models/GLB format/lantern-hanging.glb',
  rockSmall: '/assets/kenny/fantasy-town/Models/GLB format/rock-small.glb',
  rockWide: '/assets/kenny/fantasy-town/Models/GLB format/rock-wide.glb',
  treeRound: '/assets/kenny/fantasy-town/Models/GLB format/tree-high-round.glb',
  treeCrooked: '/assets/kenny/fantasy-town/Models/GLB format/tree-crooked.glb',
  holidayTree: '/assets/kenny/holiday-kit/Models/GLB format/tree.glb',
  lights: '/assets/kenny/holiday-kit/Models/GLB format/lights-colored.glb',
  wreath: '/assets/kenny/holiday-kit/Models/GLB format/wreath-decorated.glb',
  presentCube: '/assets/kenny/holiday-kit/Models/GLB format/present-a-cube.glb',
  presentRect: '/assets/kenny/holiday-kit/Models/GLB format/present-b-rectangle.glb',
}

export const GARDEN_ASSET_LIBRARY: GardenAssetOption[] = [
  {
    id: 'bench',
    label: 'Bench',
    category: 'Facility',
    src: GARDEN_ASSETS.bench,
    preview: '/assets/kenny/holiday-kit/Previews/bench.png',
    defaultScale: 1.15,
  },
  {
    id: 'benchShort',
    label: 'Small Bench',
    category: 'Facility',
    src: GARDEN_ASSETS.benchShort,
    preview: '/assets/kenny/holiday-kit/Previews/bench-short.png',
    defaultScale: 0.95,
  },
  {
    id: 'floorStone',
    label: 'Stone Slab',
    category: 'Ground',
    src: GARDEN_ASSETS.floorStone,
    preview: '/assets/kenny/holiday-kit/Previews/floor-stone.png',
    defaultScale: 1.05,
  },
  {
    id: 'floorWood',
    label: 'Wood Floor',
    category: 'Ground',
    src: GARDEN_ASSETS.floorWood,
    preview: '/assets/kenny/holiday-kit/Previews/floor-wood.png',
    defaultScale: 1.2,
  },
  {
    id: 'fountain',
    label: 'Round Fountain',
    category: 'Facility',
    src: GARDEN_ASSETS.fountain,
    preview: '/assets/kenny/fantasy-town/Previews/fountain-round.png',
    defaultScale: 1.1,
  },
  {
    id: 'treeRound',
    label: 'Round Tree',
    category: 'Plant',
    src: GARDEN_ASSETS.treeRound,
    preview: '/assets/kenny/fantasy-town/Previews/tree-high-round.png',
    defaultScale: 1.08,
  },
  {
    id: 'treeCrooked',
    label: 'Crooked Tree',
    category: 'Plant',
    src: GARDEN_ASSETS.treeCrooked,
    preview: '/assets/kenny/fantasy-town/Previews/tree-crooked.png',
    defaultScale: 1.05,
  },
  {
    id: 'holidayTree',
    label: 'Round Pine',
    category: 'Plant',
    src: GARDEN_ASSETS.holidayTree,
    preview: '/assets/kenny/holiday-kit/Previews/tree.png',
    defaultScale: 1.05,
  },
  {
    id: 'hedge',
    label: 'Hedge',
    category: 'Plant',
    src: GARDEN_ASSETS.hedge,
    preview: '/assets/kenny/fantasy-town/Previews/hedge-large.png',
    defaultScale: 1,
  },
  {
    id: 'fence',
    label: 'Fence',
    category: 'Boundary',
    src: GARDEN_ASSETS.fence,
    preview: '/assets/kenny/fantasy-town/Previews/fence.png',
    defaultScale: 1,
  },
  {
    id: 'fenceGate',
    label: 'Fence Gate',
    category: 'Boundary',
    src: GARDEN_ASSETS.fenceGate,
    preview: '/assets/kenny/fantasy-town/Previews/fence-gate.png',
    defaultScale: 1,
  },
  {
    id: 'cabinFence',
    label: 'Wood Fence',
    category: 'Boundary',
    src: GARDEN_ASSETS.cabinFence,
    preview: '/assets/kenny/holiday-kit/Previews/cabin-fence.png',
    defaultScale: 1,
  },
  {
    id: 'lantern',
    label: 'Street Lamp',
    category: 'Lighting',
    src: GARDEN_ASSETS.lantern,
    preview: '/assets/kenny/fantasy-town/Previews/lantern.png',
    defaultScale: 0.9,
  },
  {
    id: 'holidayLantern',
    label: 'Warm Lamp',
    category: 'Lighting',
    src: GARDEN_ASSETS.holidayLantern,
    preview: '/assets/kenny/holiday-kit/Previews/lantern.png',
    defaultScale: 0.85,
  },
  {
    id: 'hangingLantern',
    label: 'Hanging Lamp',
    category: 'Lighting',
    src: GARDEN_ASSETS.hangingLantern,
    preview: '/assets/kenny/holiday-kit/Previews/lantern-hanging.png',
    defaultScale: 0.7,
  },
  {
    id: 'lights',
    label: 'Colored Lights',
    category: 'Decoration',
    src: GARDEN_ASSETS.lights,
    preview: '/assets/kenny/holiday-kit/Previews/lights-colored.png',
    defaultScale: 1,
  },
  {
    id: 'wreath',
    label: 'Wreath',
    category: 'Decoration',
    src: GARDEN_ASSETS.wreath,
    preview: '/assets/kenny/holiday-kit/Previews/wreath-decorated.png',
    defaultScale: 0.36,
  },
  {
    id: 'rockSmall',
    label: 'Small Rock',
    category: 'Decoration',
    src: GARDEN_ASSETS.rockSmall,
    preview: '/assets/kenny/fantasy-town/Previews/rock-small.png',
    defaultScale: 0.6,
  },
  {
    id: 'rockWide',
    label: 'Wide Rock',
    category: 'Decoration',
    src: GARDEN_ASSETS.rockWide,
    preview: '/assets/kenny/fantasy-town/Previews/rock-wide.png',
    defaultScale: 0.72,
  },
  {
    id: 'presentCube',
    label: 'Small Gift',
    category: 'Decoration',
    src: GARDEN_ASSETS.presentCube,
    preview: '/assets/kenny/holiday-kit/Previews/present-a-cube.png',
    defaultScale: 0.34,
  },
  {
    id: 'presentRect',
    label: 'Long Gift',
    category: 'Decoration',
    src: GARDEN_ASSETS.presentRect,
    preview: '/assets/kenny/holiday-kit/Previews/present-b-rectangle.png',
    defaultScale: 0.34,
  },
]

export const GARDEN_ASSET_PATHS = Object.values(GARDEN_ASSETS)

export function encodeAssetUrl(src: string) {
  return encodeURI(src)
}
