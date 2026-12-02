/**
 * Soap-bubble GLSL for the Bubbles WebGL field.
 * Raymarched sphere in a screen-space quad — Fresnel, thin-film iridescence,
 * specular, procedural env refraction, soft contact shadow.
 */

export const BUBBLES_GL_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
uniform vec2 u_resolution;
uniform vec2 u_center;
uniform float u_radius;
uniform float u_shadowPad;
out vec2 v_local;
out vec2 v_uv;
void main() {
  float pad = u_radius * u_shadowPad;
  vec2 halfSize = vec2(u_radius + pad);
  // a_pos in [-1,1]; map to pixel local space around center
  vec2 local = a_pos * halfSize;
  vec2 pixel = u_center + local;
  vec2 clip = (pixel / u_resolution) * 2.0 - 1.0;
  clip.y = -clip.y;
  gl_Position = vec4(clip, 0.0, 1.0);
  v_local = local;
  v_uv = a_pos * 0.5 + 0.5;
}
`;

export const BUBBLES_GL_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_local;
uniform vec2 u_resolution;
uniform vec2 u_center;
uniform float u_radius;
uniform float u_time;
uniform float u_wobble;
uniform vec3 u_tint;
uniform float u_matched;
uniform float u_dim;
out vec4 outColor;

vec3 filmHue(float t) {
  // Thin-film soap spectrum
  return 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + t));
}

vec3 envSample(vec3 rd) {
  // Procedural dark ambient environment
  float sky = pow(max(rd.y * 0.5 + 0.5, 0.0), 1.4);
  vec3 base = mix(vec3(0.02, 0.025, 0.04), vec3(0.08, 0.12, 0.16), sky);
  // Accent lights
  float a1 = pow(max(dot(rd, normalize(vec3(-0.4, 0.7, 0.5))), 0.0), 24.0);
  float a2 = pow(max(dot(rd, normalize(vec3(0.6, 0.3, 0.7))), 0.0), 18.0);
  base += u_tint * a1 * 0.55;
  base += vec3(0.85, 0.2, 0.65) * a2 * 0.35;
  base += vec3(0.9, 0.95, 1.0) * pow(max(dot(rd, normalize(vec3(0.2, 0.9, 0.1))), 0.0), 80.0) * 0.4;
  return base;
}

void main() {
  float wob = 1.0 + u_wobble * 0.045 * sin(u_time * 9.0 + u_center.x * 0.01);
  float R = u_radius * wob;
  vec2 p = v_local;

  // Soft contact shadow (ellipse under the sphere)
  vec2 shadowC = vec2(0.0, R * 0.92);
  vec2 shadowAxes = vec2(R * 1.15, R * 0.38);
  vec2 sp = (p - shadowC) / shadowAxes;
  float shadowD = length(sp);
  float shadow = exp(-shadowD * shadowD * 2.4) * 0.55 * (1.0 - u_dim * 0.5);

  // Outside sphere (except shadow region)
  float d = length(p);
  if (d > R) {
    float a = shadow * smoothstep(1.4, 0.2, shadowD);
    if (a < 0.004) discard;
    outColor = vec4(0.0, 0.0, 0.0, a * 0.65);
    return;
  }

  // Ray-sphere style normal from billboard disk
  float z = sqrt(max(R * R - d * d, 0.0));
  vec3 N = normalize(vec3(p / R, z / R));
  vec3 V = vec3(0.0, 0.0, 1.0);
  float NdotV = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - NdotV, 3.2);

  // Thin-film iridescence
  float thick = 0.55 + 0.35 * sin(u_time * 0.35 + u_center.x * 0.02 + N.x * 3.0);
  float phase = thick * (1.2 - NdotV) * 2.8 + u_time * 0.15;
  vec3 film = filmHue(phase);
  film = mix(film, filmHue(phase + 0.2), 0.35);

  // Specular
  vec3 L = normalize(vec3(-0.35, 0.55, 0.75));
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 96.0);
  float spec2 = pow(max(dot(N, normalize(vec3(0.6, 0.2, 0.7))), 0.0), 48.0);

  // Refraction / transmission of environment
  vec3 refrDir = refract(-V, N, 0.96);
  if (dot(refrDir, refrDir) < 0.001) refrDir = reflect(-V, N);
  vec3 transmitted = envSample(normalize(refrDir + N * 0.15));
  vec3 reflected = envSample(reflect(-V, N));

  vec3 col = transmitted * 0.55;
  col += reflected * fresnel * 0.85;
  col += film * fresnel * (0.55 + u_matched * 0.25);
  col += u_tint * (0.08 + 0.12 * (1.0 - fresnel));
  col += vec3(1.0) * spec * 0.95;
  col += u_tint * spec2 * 0.35;

  // Soft inner core darkening for volume
  col *= 0.72 + 0.28 * NdotV;

  float alpha = mix(0.22, 0.82, fresnel) + spec * 0.25;
  alpha = clamp(alpha * (1.0 - u_dim * 0.55), 0.0, 0.92);
  alpha = max(alpha, shadow * 0.2);

  // Edge micro-rim
  float rim = smoothstep(R, R - 1.8, d);
  alpha *= mix(0.15, 1.0, rim);

  outColor = vec4(col, alpha);
}
`;
