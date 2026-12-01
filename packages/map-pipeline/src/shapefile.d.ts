declare module 'shapefile' {
  export function open(shp: string, dbf?: string, options?: { encoding?: string }): Promise<{ read(): Promise<{ done: boolean; value: unknown }> }>;
}
