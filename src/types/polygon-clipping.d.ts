declare module 'polygon-clipping' {
  export type Pair = [number, number];
  export type Ring = Pair[];
  export type Polygon = Ring[];
  export type MultiPolygon = Polygon[];
  export type Geom = Polygon | MultiPolygon;

  export function union(geom: Geom, ...geoms: Geom[]): MultiPolygon;
  export function difference(subject: Geom, ...clips: Geom[]): MultiPolygon;
  export function intersection(geom: Geom, ...geoms: Geom[]): MultiPolygon;
  export function xor(geom: Geom, ...geoms: Geom[]): MultiPolygon;

  const polygonClipping: {
    union: typeof union;
    difference: typeof difference;
    intersection: typeof intersection;
    xor: typeof xor;
  };
  export default polygonClipping;
}
