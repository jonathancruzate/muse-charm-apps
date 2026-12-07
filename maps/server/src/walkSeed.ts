// Sample walking routes for the fictional seed trips below. Steps carry
// each leg's distance in meters and the maneuver point (end of leg) used
// for GPS auto-advance. Durations are computed in the client from distance
// at a generic sample walking pace (see WALK_MPH in the client), never
// from these rows. All streets, places, and coordinates here are fictional
// sample data for a generic city, not a real person's routes.

export interface WalkSeedStep { instruction: string; detail: string; kind: "walk"; distanceM: number; lat: number; lng: number }

export interface WalkSeed { distanceM: number; polyline: string; steps: WalkSeedStep[] }

export const WORK_WALK: WalkSeed = {"distanceM": 2110, "polyline": "szxqFbxdbPkM??{^wj@?_X??oFkC?", "steps": [{"instruction": "Head north on Maple St", "detail": "", "kind": "walk", "distanceM": 255, "lat": 39.784, "lng": -89.6501}, {"instruction": "Turn right onto Oak Ave", "detail": "", "kind": "walk", "distanceM": 445, "lat": 39.784, "lng": -89.645}, {"instruction": "Turn left onto Main St", "detail": "", "kind": "walk", "distanceM": 780, "lat": 39.791, "lng": -89.645}, {"instruction": "Continue onto Main St", "detail": "", "kind": "walk", "distanceM": 445, "lat": 39.795, "lng": -89.645}, {"instruction": "Turn right onto Elm St", "detail": "", "kind": "walk", "distanceM": 105, "lat": 39.795, "lng": -89.6438}, {"instruction": "Turn left", "detail": "Destination will be on the right", "kind": "walk", "distanceM": 80, "lat": 39.7957, "lng": -89.6438}]};

export const HOME_WALK: WalkSeed = {"distanceM": 2110, "polyline": "cr{qFvpcbPjC??nF~W?vj@??z^jM?", "steps": [{"instruction": "Head south on Elm St", "detail": "", "kind": "walk", "distanceM": 80, "lat": 39.795, "lng": -89.6438}, {"instruction": "Turn left onto Main St", "detail": "", "kind": "walk", "distanceM": 105, "lat": 39.795, "lng": -89.645}, {"instruction": "Continue onto Main St", "detail": "", "kind": "walk", "distanceM": 445, "lat": 39.791, "lng": -89.645}, {"instruction": "Turn right onto Oak Ave", "detail": "", "kind": "walk", "distanceM": 780, "lat": 39.784, "lng": -89.645}, {"instruction": "Turn left onto Maple St", "detail": "", "kind": "walk", "distanceM": 445, "lat": 39.784, "lng": -89.6501}, {"instruction": "Turn right", "detail": "Destination will be on the left", "kind": "walk", "distanceM": 255, "lat": 39.7817, "lng": -89.6501}]};
