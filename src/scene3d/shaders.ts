// The small programs of the graphics card. Everything is printed in flat colours, without lights: the tone only
// depends on the side of the item. Lines and patterns are computed for each pixel, so they stay sharp at any zoom.
//
// The comments are out here and not inside the programs, which are sent as they are to every visitor.

/** Out of the picture: where to send what must not be drawn. */
const NOWHERE = 'const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);';

/**
 * Items: one cube, repeated. `uComing`: 0 draws what is already packed, 1 the step on its way.
 *
 * vPlace, vFace: where the point is on its face, and the size of that face.
 * vTone: 0 for the top, 1 for the front and the back, 2 for the sides.
 * vSides: thickness of the line on each side of the face. An edge shared by two visible faces is drawn half by each,
 * an outline fully by one: 1 or 2.
 */
export const ITEM_VERTEX = /* glsl */ `
attribute vec3 iCorner;
attribute vec3 iSize;
attribute float iPattern;
attribute float iStep;
uniform float uStep;
uniform float uLift;
uniform float uComing;
uniform vec3 uToCamera;
varying vec2 vPlace;
flat varying vec2 vFace;
flat varying vec4 vSides;
flat varying int vPattern;
flat varying int vTone;
${NOWHERE}
void main() {
  bool shown = uComing > 0.5 ? abs(iStep - uStep) < 0.5 : iStep < uStep - 0.5;
  if (!shown) { gl_Position = NOWHERE; return; }
  vec3 local = position * iSize;
  vec3 seen = step(0.001, uToCamera), hidden = step(0.001, -uToCamera);
  if (abs(normal.y) > 0.5) { vPlace = local.xz; vFace = iSize.xz; vTone = 0; vSides = vec4(hidden.x, seen.x, hidden.z, seen.z); }
  else if (abs(normal.z) > 0.5) { vPlace = local.xy; vFace = iSize.xy; vTone = 1; vSides = vec4(hidden.x, seen.x, hidden.y, seen.y); }
  else { vPlace = local.zy; vFace = iSize.zy; vTone = 2; vSides = vec4(hidden.z, seen.z, hidden.y, seen.y); }
  vSides = 2.0 - vSides;
  vPattern = int(iPattern + 0.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(iCorner + local + vec3(0.0, uComing * uLift, 0.0), 1.0);
}`;

/**
 * Marks are printed in rows, one unit apart, centred on the face. This gives the distance to the middle of the nearest
 * row. Only whole marks are printed, none is cut by the rim; a face too narrow for two rows keeps one.
 */
const ROWS = /* glsl */ `
float toRow(float at, float room, float halfMark) {
  float shift = room < 0.5 + halfMark ? 0.5 : 0.0;
  float row = floor(at + shift) + 0.5 - shift;
  return shift == 0.0 && abs(row) + halfMark > room ? 1.0 : at - row;
}`;

/** Share of ink, softened over one pixel, and an even tint when the marks are too fine for the screen. */
const MARKS = /* glsl */ `
float bars(float at, float room, float share) {
  float width = max(fwidth(at), 1e-5);
  float ink = clamp((share * 0.5 - abs(toRow(at, room, share * 0.5))) / width + 0.5, 0.0, 1.0);
  return mix(ink, share, smoothstep(0.45, 0.9, width));
}
float dots(vec2 at, vec2 room, float radius) {
  vec2 c = vec2(toRow(at.x, room.x, radius), toRow(at.y, room.y, radius)), gx = dFdx(at), gy = dFdy(at);
  float r = max(length(c), 1e-4), width = max(length(vec2(dot(c, gx), dot(c, gy))) / r, 1e-5);
  float coarse = max(length(vec2(gx.x, gy.x)), length(vec2(gx.y, gy.y)));
  return mix(clamp((radius - r) / width + 0.5, 0.0, 1.0), 3.1416 * radius * radius, smoothstep(0.45, 0.9, coarse));
}`;

/**
 * pixel: size of a pixel on the face, along each of its sides.
 * room: from the middle of the face to its rim. The rim is left bare, so that neighbours printed alike can be counted.
 * away: distance to the four sides of the face, in pixels.
 */
export const ITEM_FRAGMENT = /* glsl */ `
uniform vec3 uPaper[PATTERN_COUNT * 3];
uniform float uShare[PATTERN_COUNT * 3];
uniform int uKind[PATTERN_COUNT];
uniform vec3 uEdge[PATTERN_COUNT];
uniform vec3 uInk;
uniform float uPitch;
uniform float uRim;
uniform float uHalfEdge;
varying vec2 vPlace;
flat varying vec2 vFace;
flat varying vec4 vSides;
flat varying int vPattern;
flat varying int vTone;
${ROWS}
${MARKS}
void main() {
  int k = vPattern * 3 + vTone, kind = uKind[vPattern];
  vec2 pixel = max(vec2(length(vec2(dFdx(vPlace.x), dFdy(vPlace.x))), length(vec2(dFdx(vPlace.y), dFdy(vPlace.y)))), vec2(1e-6));
  vec2 middle = vPlace - 0.5 * vFace, room = 0.5 * vFace - min(uRim, 0.3 * min(vFace.x, vFace.y));
  vec2 at = middle / uPitch, most = room / uPitch;
  float ink = 0.0;
  if (kind == STRIPES) {
    vec2 across = vTone == 0 ? vec2(0.966, -0.257) : vec2(0.7071);
    ink = bars(dot(at, across), dot(most, abs(across)), uShare[k]);
  } else if (kind == DOTS) ink = dots(at, most, uShare[k]);
  else if (kind == GRID) ink = max(bars(at.x * 0.8, most.x * 0.8, uShare[k]), bars(at.y * 0.8, most.y * 0.8, uShare[k]));
  vec2 inside = clamp((room - abs(middle)) / pixel + 0.5, 0.0, 1.0);
  vec3 color = mix(uPaper[k], uInk, ink * min(inside.x, inside.y));
  vec4 away = vec4(vPlace.x / pixel.x, (vFace.x - vPlace.x) / pixel.x, vPlace.y / pixel.y, (vFace.y - vPlace.y) / pixel.y);
  vec4 line = 1.0 - smoothstep(vSides * uHalfEdge - 0.5, vSides * uHalfEdge + 0.5, away);
  gl_FragColor = vec4(mix(color, uEdge[vPattern], max(max(line.x, line.y), max(line.z, line.w))), 1.0);
}`;

/**
 * Numbers of the products: white discs with a rim of ink. They are round on the screen at any angle, and yet each one
 * lies on its face, thanks to at.z: what stands in front of the face hides it too.
 */
export const NUMBER_VERTEX = /* glsl */ `
attribute vec3 iCenter;
attribute vec3 iNormal;
attribute float iRadius;
attribute vec2 iCell;
attribute float iComing;
uniform vec2 uScreen;
uniform float uLift;
uniform float uComing;
uniform float uNearer;
uniform float uCells;
varying vec2 vFromCenter;
varying vec2 vDigits;
flat varying float vRadius;
${NOWHERE}
void main() {
  if (abs(iComing - uComing) > 0.5) { gl_Position = NOWHERE; return; }
  vRadius = iRadius;
  vFromCenter = position.xy * (iRadius + 1.0);
  vDigits = (iCell + 0.5 + 0.5 * vFromCenter / iRadius) / uCells;
  vec4 at = viewMatrix * vec4(iCenter + vec3(0.0, uComing * uLift, 0.0), 1.0);
  vec3 normal = mat3(viewMatrix) * iNormal;
  vec2 reach = vFromCenter / (0.5 * uScreen * vec2(projectionMatrix[0][0], projectionMatrix[1][1]));
  at.xy += reach;
  at.z -= dot(reach, normal.xy) / normal.z;
  gl_Position = projectionMatrix * at;
  gl_Position.z -= uNearer;
}`;

export const NUMBER_FRAGMENT = /* glsl */ `
uniform sampler2D uDigits;
uniform vec3 uInk;
uniform float uHalfEdge;
varying vec2 vFromCenter;
varying vec2 vDigits;
flat varying float vRadius;
void main() {
  float inside = vRadius - length(vFromCenter);
  float disc = clamp(inside + 0.5, 0.0, 1.0);
  if (disc < 0.004) discard;
  float rim = clamp(2.0 * uHalfEdge - inside + 0.5, 0.0, 1.0);
  float digits = texture2D(uDigits, vDigits).a;
  gl_FragColor = vec4(mix(vec3(1.0), uInk, max(rim, digits)), disc);
}`;

/**
 * Thick lines with round ends: of a step, by default; of a flap, fading with it (FLAP); or of the box (BOX).
 *
 * A wall of the box that faces the camera is see-through: its edges are in front of the items (`uFront`: 1), and
 * thin, the others are behind them. iWalls: the way the two walls of an edge look. iPart: 0 post, 1 base, 2 rim.
 */
export const LINE_VERTEX = /* glsl */ `
attribute vec3 iFrom;
attribute vec3 iTo;
attribute float iStep;
#ifdef BOX
attribute vec4 iWalls;
attribute float iPart;
uniform float uFront;
uniform vec3 uToCamera;
#endif
#ifdef FLAP
uniform float uFlaps[4];
varying float vShown;
#endif
uniform vec2 uScreen;
uniform float uWidth;
uniform float uLift;
uniform float uFollow;
uniform float uStep;
uniform float uNearer;
varying vec2 vAlong;
varying float vLength;
varying float vHalf;
${NOWHERE}
void main() {
  float width = uWidth;
#if defined(BOX)
  float one = step(0.001, dot(iWalls.xy, uToCamera.xz)), two = step(0.001, dot(iWalls.zw, uToCamera.xz));
  if (abs(max(one, two) - uFront) > 0.5) { gl_Position = NOWHERE; return; }
  bool thin = iPart < 0.5 ? one * two > 0.5 : iPart > 1.5 && one > 0.5;
  if (thin) width *= 0.66;
#elif defined(FLAP)
  vShown = uFlaps[int(iStep + 0.5)];
  if (vShown < 0.01) { gl_Position = NOWHERE; return; }
#else
  if (abs(iStep - uStep) > 0.5) { gl_Position = NOWHERE; return; }
#endif
  vec3 lift = vec3(0.0, uFollow * uLift, 0.0);
  vec4 a = projectionMatrix * viewMatrix * vec4(iFrom + lift, 1.0), b = projectionMatrix * viewMatrix * vec4(iTo + lift, 1.0);
  vec2 pa = a.xy * 0.5 * uScreen, pb = b.xy * 0.5 * uScreen, d = pb - pa;
  vLength = length(d);
  d = vLength > 0.001 ? d / vLength : vec2(1.0, 0.0);
  vec2 n = vec2(-d.y, d.x);
  vHalf = width * 0.5;
  float reach = vHalf + 1.0;
  vec2 p = mix(pa, pb, position.x) + d * reach * (position.x * 2.0 - 1.0) + n * reach * position.y;
  vAlong = vec2(dot(p - pa, d), dot(p - pa, n));
  gl_Position = vec4(p / (0.5 * uScreen), mix(a.z, b.z, position.x) - uNearer, 1.0);
}`;

/** uDash: length of a dash and of the gap after it. A line has a whole number of them, with a dash on each corner. */
export const LINE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform vec2 uDash;
varying vec2 vAlong;
varying float vLength;
varying float vHalf;
#ifdef FLAP
varying float vShown;
#endif
void main() {
  float along = clamp(vAlong.x, 0.0, vLength);
  float alpha = 1.0 - smoothstep(vHalf - 0.5, vHalf + 0.5, length(vec2(vAlong.x - along, vAlong.y)));
  if (uDash.x > 0.0) {
    float period = vLength / max(1.0, floor(vLength / (uDash.x + uDash.y) + 0.5));
    float s = abs(fract(along / period + 0.5) - 0.5) * period;
    alpha *= 1.0 - smoothstep(uDash.x * 0.5 - 0.5, uDash.x * 0.5 + 0.5, s);
  }
  alpha *= uOpacity;
#ifdef FLAP
  alpha *= vShown;
#endif
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uColor, alpha);
}`;

/** Arrow from the waiting items down to their place. Drawn in pixels, it shrinks as the items come down. */
export const ARROW_VERTEX = /* glsl */ `
attribute vec3 iFoot;
attribute float iStep;
attribute vec2 offset;
attribute float end;
attribute vec3 tint;
uniform vec2 uScreen;
uniform float uStep;
uniform float uLift;
uniform float uUnit;
varying vec3 vTint;
${NOWHERE}
void main() {
  if (abs(iStep - uStep) > 0.5) { gl_Position = NOWHERE; return; }
  vec4 top = projectionMatrix * viewMatrix * vec4(iFoot + vec3(0.0, uLift, 0.0), 1.0), foot = projectionMatrix * viewMatrix * vec4(iFoot, 1.0);
  vec2 a = top.xy * 0.5 * uScreen, b = foot.xy * 0.5 * uScreen, d = b - a;
  float l = length(d), size = uUnit * clamp((l - 14.0 * uUnit) / (46.0 * uUnit), 0.0, 1.0);
  d = l > 0.5 ? d / l : vec2(0.0, -1.0);
  vec2 p = mix(a, b, end) + (vec2(-d.y, d.x) * offset.x + d * offset.y) * size;
  vTint = tint;
  gl_Position = vec4(p / (0.5 * uScreen), 0.0, 1.0);
}`;

export const ARROW_FRAGMENT = /* glsl */ `
varying vec3 vTint;
void main() { gl_FragColor = vec4(vTint, 1.0); }`;

/** Cardboard: flat colours. A flap (FLAP) fades out when it comes between the camera and the items. */
export const PANEL_VERTEX = /* glsl */ `
attribute vec3 tint;
#ifdef FLAP
attribute float flap;
uniform float uFlaps[4];
#endif
varying vec4 vTint;
void main() {
  vTint = vec4(tint, 1.0);
#ifdef FLAP
  vTint.a = uFlaps[int(flap + 0.5)];
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

export const PANEL_FRAGMENT = /* glsl */ `
varying vec4 vTint;
void main() { if (vTint.a < 0.004) discard; gl_FragColor = vTint; }`;

/** Word written on the ground, in front of the box or behind it. */
export const WORD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const WORD_FRAGMENT = /* glsl */ `
uniform sampler2D uWord;
uniform vec3 uInk;
uniform float uOpacity;
varying vec2 vUv;
void main() { gl_FragColor = vec4(uInk, texture2D(uWord, vUv).a * uOpacity); }`;
