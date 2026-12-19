// Real Game of Life patterns, one per project. RLE is the standard notation:
// b = dead, o = alive, $ = next row, a number repeats what follows.
// `node site.mjs test` checks that every period below is true.
export const PATTERNS = {
  gun:            { name: 'Gosper glider gun', period: 30, gun: true, pad: [1, 1, 1, 14], rle: '24bo$22bobo$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o$2o8bo3bob2o4bobo$10bo5bo7bo$11bo3bo$12b2o!' },
  pulsar:         { name: 'Pulsar', period: 3, rle: '2b3o3b3o2$o4bobo4bo$o4bobo4bo$o4bobo4bo$2b3o3b3o2$2b3o3b3o$o4bobo4bo$o4bobo4bo$o4bobo4bo2$2b3o3b3o!' },
  galaxy:         { name: 'Kok’s galaxy', period: 8, rle: '2ob6o$2ob6o$2o$2o5b2o$2o5b2o$2o5b2o$7b2o$6ob2o$6ob2o!' },
  pentadecathlon: { name: 'Pentadecathlon', period: 15, rle: '2bo4bo$2ob4ob2o$2bo4bo!' },
  figureeight:    { name: 'Figure eight', period: 8, rle: '3o$3o$3o$3b3o$3b3o$3b3o!' },
  octagon:        { name: 'Octagon', period: 5, rle: '3b2o$2bo2bo$bo4bo$o6bo$o6bo$bo4bo$2bo2bo$3b2o!' },
  tumbler:        { name: 'Tumbler', period: 14, rle: 'bo5bo$obo3bobo$o2bobo2bo$2bo3bo$2b2ob2o!' },
  queenbee:       { name: 'Queen bee shuttle', period: 30, rle: '9bo$7bobo$6bobo$2o3bo2bo11b2o$2o4bobo11b2o$7bobo$9bo!' },
  cross:          { name: 'Cross', period: 3, rle: '2b4o$2bo2bo$3o2b3o$o6bo$o6bo$3o2b3o$2bo2bo$2b4o!' },
  pinwheel:       { name: 'Pinwheel', period: 4, rle: '6b2o$6b2o2$4b4o$2obo4bo$2obo2bobo$3bo3b2ob2o$3bobo2bob2o$4b4o2$4b2o$4b2o!' },
  blocker:        { name: 'Blocker', period: 8, rle: '6bobo$5bo$2o2bo4bo$2obo2bob2o$4b2o!' },
  mold:           { name: 'Mold', period: 4, rle: '3b2o$2bo2bo$o2bobo$4bo$ob2o$bo!' },
  unix:           { name: 'Unix', period: 6, rle: 'b2o$b2o2$bo$obo$o2bo2b2o$4bob2o$2b2o!' },
  mazing:         { name: 'Mazing', period: 4, rle: '3b2o$bobo$o5bo$bo3b2o2$3bobo$4bo!' },
  trafficlight:   { name: 'Traffic light', period: 2, rle: '3b3o2$o7bo$o7bo$o7bo2$3b3o!' },
  hwss:           { name: 'Heavyweight spaceship', period: 4, ship: [-2, 0], pad: [9, 4], rle: '3b2o$bo4bo$o$o5bo$6o!' },
  copperhead:     { name: 'Copperhead', period: 10, ship: [0, -1], pad: [4, 7], rle: 'b2o2b2o$3b2o$3b2o$obo2bobo$o6bo2$o6bo$b2o2b2o$2b4o2$3b2o$3b2o!' },
  beacon:         { name: 'Beacon', period: 2, rle: '2o$2o$2b2o$2b2o!' },
  toad:           { name: 'Toad', period: 2, rle: 'b3o$3o!' }
};

export function parse(rle) {
  const cells = []; let x = 0, y = 0, w = 0, n = '';
  for (const c of rle) {
    if (c >= '0' && c <= '9') { n += c; continue; }
    const k = +n || 1; n = '';
    if (c === '$') { y += k; x = 0; }
    else if (c === 'b') x += k;
    else if (c === 'o') { for (let i = 0; i < k; i++) cells.push([x++, y]); w = Math.max(w, x); }
  }
  return { cells, w, h: y + 1 };
}
