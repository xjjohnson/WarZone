import { describe, expect, it } from 'vitest';
import { OsmReader, classify } from './osm.ts';

const inside = (): number => 0;
const way = (id: string, props: Record<string, string>, coords: number[][]) => ({ id, properties: props, geometry: { type: 'LineString', coordinates: coords } });

describe('osm mapping', () => {
  it('classifies roads and flags bridges and tunnels', () => {
    expect(classify({ highway: 'motorway', ref: 'I 70' })).toEqual({ cls: 0, flags: 0, name: 'I-70' });
    expect(classify({ highway: 'primary', ref: 'US 160;CO 17', bridge: 'yes' })).toEqual({ cls: 1, flags: 1, name: 'US 160' });
    expect(classify({ highway: 'secondary', tunnel: 'yes' })?.flags).toBe(2);
    expect(classify({ highway: 'residential' })).toBeNull();
  });
  it('reads ways, places, airports and passes once each', () => {
    const r = new OsmReader(inside);
    r.add(way('w1', { highway: 'trunk', ref: 'US 285' }, [[-105, 39], [-105.1, 39.1]]));
    r.add(way('w1', { highway: 'trunk', ref: 'US 285' }, [[-105, 39], [-105.1, 39.1]])); // second state extract
    r.add({ id: 'n1', properties: { place: 'town', name: 'Fairplay', population: '1,000' }, geometry: { type: 'Point', coordinates: [-105.9, 39.2] } });
    r.add({ id: 'n2', properties: { place: 'town', name: 'Salida', population: '5,800', capital: '4' }, geometry: { type: 'Point', coordinates: [-106, 38.5] } });
    r.add({ id: 'n3', properties: { mountain_pass: 'yes', name: 'Hoosier Pass' }, geometry: { type: 'Point', coordinates: [-106.06, 39.36] } });
    r.add({ id: 'w9', properties: { aeroway: 'aerodrome', name: 'Denver Intl', iata: 'DEN' }, geometry: { type: 'Polygon', coordinates: [[[-104.7, 39.8], [-104.6, 39.8], [-104.6, 39.9], [-104.7, 39.9], [-104.7, 39.8]]] } });
    r.add({ id: 'w10', properties: { landuse: 'military', name: 'Fort Carson' }, geometry: { type: 'Polygon', coordinates: [[[-104.8, 38.7], [-104.7, 38.7], [-104.7, 38.8], [-104.8, 38.7]]] } });
    r.add({ id: 'w11', properties: { landuse: 'military', name: 'National Guard Armory' }, geometry: { type: 'Polygon', coordinates: [[[-104.8, 39.7], [-104.79, 39.7], [-104.79, 39.71], [-104.8, 39.7]]] } });
    expect(r.data.lines).toHaveLength(1);
    expect(r.data.sites.find((s) => s.name === 'Fort Carson')?.kind).toBe(6); // a base; the armoury is not
    expect(r.data.sites.map((s) => s.name).sort()).toEqual(['Denver Intl', 'Fort Carson', 'Salida']); // Fairplay is too small to be a town
    expect(r.data.passes[0]?.name).toBe('Hoosier Pass');
  });
  it('cuts roads where they leave the region', () => {
    const r = new OsmReader((lon) => (lon < -100 ? 0 : 255));
    r.add(way('w2', { highway: 'primary' }, [[-101, 35], [-100.5, 35], [-99, 35], [-98, 35]]));
    expect(r.data.lines).toHaveLength(1);
    expect(r.data.lines[0]?.pts).toHaveLength(2);
  });
});
