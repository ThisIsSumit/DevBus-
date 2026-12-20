import { customType, timestamp } from 'drizzle-orm/pg-core';

export type Position = { lng: number; lat: number };

/** Reads the hex EWKB that PostGIS returns for a point. */
export function parsePoint(hex: string): Position {
  const bytes = Buffer.from(hex, 'hex');
  const littleEndian = bytes[0] === 1;
  const type = littleEndian ? bytes.readUInt32LE(1) : bytes.readUInt32BE(1);
  const start = type & 0x20000000 ? 9 : 5; // With or without an SRID.
  const read = (offset: number) =>
    littleEndian ? bytes.readDoubleLE(offset) : bytes.readDoubleBE(offset);

  return { lng: read(start), lat: read(start + 8) };
}

/** PostGIS point, SRID 4326. Drizzle's own geometry column drops the SRID. */
export const point = customType<{ data: Position; driverData: string }>({
  dataType: () => 'geometry(Point, 4326)',
  toDriver: ({ lng, lat }) => `SRID=4326;POINT(${lng} ${lat})`,
  fromDriver: parsePoint,
});

/** PostGIS line, SRID 4326. Write positions; read it through ST_AsGeoJSON. */
export const lineString = customType<{ data: Position[]; driverData: string }>({
  dataType: () => 'geometry(LineString, 4326)',
  toDriver: (positions) =>
    `SRID=4326;LINESTRING(${positions.map(({ lng, lat }) => `${lng} ${lat}`).join(',')})`,
});

export const time = (name: string) => timestamp(name, { withTimezone: true });
