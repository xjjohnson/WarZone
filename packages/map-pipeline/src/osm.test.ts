import { describe, expect, it } from 'vitest';
import { OsmReader, classify, isBase } from './osm.ts';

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
  it('keeps whole installations, drops ranges, gates and offices, and merges the parts of one base', () => {
    const r = new OsmReader(inside), pt = (id: string, tags: Record<string, string>, c: [number, number]) => ({ id, properties: tags, geometry: { type: 'Point', coordinates: c } });
    const sq = (id: string, tags: Record<string, string>, x: number, y: number) => ({ id, properties: tags, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + 0.05, y], [x + 0.05, y + 0.05], [x, y]]] } });
    r.add(pt('n1', { military: 'base', name: 'North Fort Cavazos Gate' }, [-97.75, 31.2]));
    r.add(sq('r1', { boundary: 'military', name: 'Fort Cavazos' }, -97.8, 31.15));
    r.add(sq('w2', { landuse: 'military', name: 'Range 7' }, -97.7, 31.2));
    r.add(pt('n3', { landuse: 'military', name: 'Army Career Center' }, [-104.8, 39.7]));
    r.add(sq('w4', { landuse: 'military', name: 'Aurora Police Shooting Range' }, -104.7, 39.7));
    r.add(sq('w5', { military: 'base', name: 'Peterson Space Force Base' }, -104.7, 38.82));
    r.add(sq('w6', { landuse: 'military', name: 'Fort Carson' }, -104.8, 38.7));
    expect(r.data.sites.map((s) => s.name).sort()).toEqual(['Fort Carson', 'Fort Cavazos', 'Peterson Space Force Base']);
    expect(isBase('Camp Navajo', false)).toBe(true); expect(isBase('Pistol Range', true)).toBe(false);
  });
  it('makes one base of a big installation and absorbs its airfields', () => {
    const r = new OsmReader(inside), pt = (id: string, tags: Record<string, string>, c: [number, number]) => ({ id, properties: tags, geometry: { type: 'Point', coordinates: c } });
    r.add(pt('a', { military: 'base', name: 'Fort Hood' }, [-97.78, 31.13]));
    r.add(pt('b', { military: 'base', name: 'Fort Hood Main' }, [-97.9, 31.2])); // 12 km away, same installation
    r.add(pt('c', { aeroway: 'aerodrome', military: 'airfield', name: 'Robert Gray Army Airfield' }, [-97.83, 31.07]));
    r.add(pt('d', { aeroway: 'aerodrome', iata: 'ILE', name: 'Skylark Field Fort Hood' }, [-97.69, 31.08]));
    r.add(pt('e', { aeroway: 'aerodrome', iata: 'AUS', name: 'Austin Bergstrom' }, [-97.67, 30.19]));
    r.finish();
    expect(r.data.sites.map((s) => s.name).sort()).toEqual(['Austin Bergstrom', 'Fort Hood']);
  });
  it('folds every named part of Fort Hood into one base', () => {
    const r = new OsmReader(inside), pt = (id: string, name: string, c: [number, number]) => ({ id, properties: { military: 'base', name }, geometry: { type: 'Point', coordinates: c } });
    r.add(pt('a', 'Fort Hood', [-97.7, 31.2])); r.add(pt('b', 'Fort Hood Main', [-97.85, 31.15])); r.add(pt('c', 'North Fort Cavazos Shoothouse', [-97.72, 31.38])); r.add(pt('d', 'Fort Hood Ammunition Storage Area', [-97.9, 31.05]));
    r.finish();
    expect(r.data.sites).toHaveLength(1);
  });
  it('cuts roads where they leave the region', () => {
    const r = new OsmReader((lon) => (lon < -100 ? 0 : 255));
    r.add(way('w2', { highway: 'primary' }, [[-101, 35], [-100.5, 35], [-99, 35], [-98, 35]]));
    expect(r.data.lines).toHaveLength(1);
    expect(r.data.lines[0]?.pts).toHaveLength(2);
  });
});
