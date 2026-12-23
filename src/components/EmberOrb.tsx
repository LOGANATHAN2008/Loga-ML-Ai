import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export interface EmberOrbProps {
  size?: number;
  audioLevel?: number;
  isListening?: boolean;
  isPaused?: boolean;
  isWorking?: boolean;
  forceCssFallback?: boolean;
  variant?: 'auto' | 'shader' | 'mini';
  theme?: 'light' | 'dark' | 'ember';
  layoutId?: string;
  className?: string;
}

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 v_uv;
  uniform float u_time;
  uniform float u_audio;
  uniform float u_listening;
  uniform float u_working;
  uniform float u_blue_mode;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(
        mix(hash3(i + vec3(0, 0, 0)), hash3(i + vec3(1, 0, 0)), f.x),
        mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x),
        f.y
      ),
      mix(
        mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x),
        mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.58;
    mat3 rot = mat3(
      0.82, 0.44, -0.36,
      -0.42, 0.86, 0.26,
      0.38, -0.14, 0.91
    );
    for (int i = 0; i < 3; i++) {
      v += a * noise3(p);
      p = rot * p * 1.52 + vec3(1.1, -0.9, 0.7);
      a *= 0.46;
    }
    return v;
  }

  void main() {
    vec2 p = (v_uv - 0.5) * 2.12;
    float r = length(p);

    // Slow gentle breath + organic mic reaction
    float breath = sin(u_time * 1.15) * 0.012 + sin(u_time * 0.54) * 0.007;
    float audioExpand = u_audio * 0.036;
    float radius = 0.94 + breath + audioExpand;

    // Soft diffused outer halo
    float outerDist = max(r - radius, 0.0);
    float outerGlow = exp(-outerDist * 10.5) * (0.26 + u_audio * 0.34 + u_listening * 0.06);
    vec3 emberHalo = mix(vec3(0.55, 0.08, 0.01), vec3(0.96, 0.54, 0.12), 0.62 + u_audio * 0.28);
    vec3 blueHalo = mix(vec3(0.08, 0.32, 0.85), vec3(0.22, 0.74, 0.98), 0.62 + u_audio * 0.28);
    vec3 haloColor = mix(emberHalo, blueHalo, u_blue_mode);

    if (r > radius + 0.025) {
      gl_FragColor = vec4(haloColor * outerGlow, clamp(outerGlow, 0.0, 1.0));
      return;
    }

    vec2 sp = p / radius;
    float r2 = dot(sp, sp);
    float z = sqrt(max(0.0, 1.0 - r2));
    vec3 N = normalize(vec3(sp, z));

    // Slow ethereal liquid circulation
    float flowSpeed = u_time * (0.22 + u_audio * 0.42 + u_working * 0.26);
    vec3 q = N * 0.95 + vec3(flowSpeed * 0.22, -flowSpeed * 0.16, flowSpeed * 0.12);

    float warpA = fbm(q + vec3(0.0, flowSpeed * 0.14, 0.0));
    float warpB = fbm(q * 1.15 + vec3(warpA * (1.35 + u_audio * 0.85), -flowSpeed * 0.18, 0.9));

    // Sculptural crescent lighting: milky cream-amber on left-center, rich obsidian-red depth on lower-right
    float lightBias = clamp(dot(N, normalize(vec3(-0.56, 0.24, 0.79))) * 0.52 + 0.44, 0.0, 1.0);
    float shadowMask = smoothstep(0.14, 0.86, lightBias);
    float silkMix = clamp(shadowMask * 0.68 + warpB * 0.36 + (warpA - 0.5) * 0.24, 0.0, 1.0);

    // Ethereal cream -> amber -> ember (Ember) OR pure white -> sky -> cobalt -> deep sapphire (White & Blue)
    vec3 cObsidian = mix(vec3(0.032, 0.002, 0.001), vec3(0.05, 0.14, 0.42), u_blue_mode);
    vec3 cDarkRed = mix(vec3(0.36, 0.022, 0.002), vec3(0.11, 0.34, 0.85), u_blue_mode);
    vec3 cEmber = mix(vec3(0.82, 0.24, 0.015), vec3(0.18, 0.56, 0.98), u_blue_mode);
    vec3 cAmber = mix(vec3(0.95, 0.54, 0.13), vec3(0.56, 0.84, 1.0), u_blue_mode);
    vec3 cCream = mix(vec3(1.0, 0.945, 0.84), vec3(0.98, 0.995, 1.0), u_blue_mode);

    vec3 col = mix(cObsidian, cDarkRed, smoothstep(0.06, 0.34, silkMix));
    col = mix(col, cEmber, smoothstep(0.28, 0.58, silkMix));
    col = mix(col, cAmber, smoothstep(0.48, 0.76, silkMix + u_audio * 0.08));
    col = mix(col, cCream, smoothstep(0.68, 0.93, silkMix + u_audio * 0.12) * 0.90);

    // Subtle secondary milky caustic ribbon flowing inside the illuminated hemisphere
    float ribbon = smoothstep(0.56, 0.84, warpA * 0.6 + warpB * 0.5);
    col = mix(col, cCream, ribbon * 0.22 * shadowMask);

    // Glossy liquid-glass specular sheen
    vec3 lightDir = normalize(vec3(-0.42, 0.58, 0.70));
    vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
    float specBroad = pow(max(dot(N, halfVec), 0.0), 14.0);
    float specGloss = pow(max(dot(N, halfVec), 0.0), 64.0);
    col += cAmber * specBroad * 0.16;
    col += cCream * specGloss * 0.36;

    // Delicate razor-thin Fresnel rim light
    float fresnel = pow(1.0 - max(N.z, 0.0), 4.8);
    float rimWrap = 0.48 + 0.52 * max(dot(normalize(sp + 0.0001), normalize(vec2(-0.35, 0.85))), 0.0);
    vec3 rimCol = mix(cAmber, cCream, 0.72 + u_audio * 0.24);
    col += rimCol * fresnel * rimWrap * (0.95 + u_audio * 0.38);

    // Anti-aliased soft sphere silhouette
    float sphereAlpha = 1.0 - smoothstep(radius - 0.018, radius + 0.014, r);
    vec3 finalCol = mix(haloColor * outerGlow, col, sphereAlpha);
    float finalAlpha = max(sphereAlpha, clamp(outerGlow, 0.0, 1.0));

    gl_FragColor = vec4(finalCol, finalAlpha);
  }
`;

export const EmberOrb: React.FC<EmberOrbProps> = ({
  size = 240,
  audioLevel = 0,
  isListening = true,
  isPaused = false,
  isWorking = false,
  forceCssFallback = false,
  variant = 'auto',
  theme = 'light',
  layoutId,
  className = '',
}) => {
  const isBlueMode = theme !== 'ember';
  const prefersReducedMotion = useReducedMotion();
  const useShader =
    !forceCssFallback &&
    (variant === 'shader' || (variant === 'auto' && size >= 80));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({
    audioLevel,
    isListening,
    isPaused,
    isWorking,
    isBlueMode,
    prefersReducedMotion: Boolean(prefersReducedMotion),
  });

  propsRef.current = {
    audioLevel,
    isListening,
    isPaused,
    isWorking,
    isBlueMode,
    prefersReducedMotion: Boolean(prefersReducedMotion),
  };

  useEffect(() => {
    if (!useShader) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const compileShader = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setWebglFailed(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setWebglFailed(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglFailed(true);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const audioLoc = gl.getUniformLocation(program, 'u_audio');
    const listeningLoc = gl.getUniformLocation(program, 'u_listening');
    const workingLoc = gl.getUniformLocation(program, 'u_working');
    const blueModeLoc = gl.getUniformLocation(program, 'u_blue_mode');

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelSize = Math.round(size * dpr);
    canvas.width = pixelSize;
    canvas.height = pixelSize;

    gl.viewport(0, 0, pixelSize, pixelSize);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let rafId = 0;
    let simTime = 2.4;
    let lastTs = performance.now();
    let smoothedAudio = 0;
    let isVisible = !document.hidden;

    const renderFrame = (now: number) => {
      const state = propsRef.current;
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (!state.isPaused && !state.prefersReducedMotion) {
        const speedMult = state.isWorking ? 1.25 : state.isListening ? 0.9 : 0.65;
        simTime += dt * speedMult;
      }

      const targetAudio = state.isPaused ? 0 : Math.max(0, Math.min(1, state.audioLevel));
      // Ultra-smooth attack/release so orb responds organically without jitter
      smoothedAudio += (targetAudio - smoothedAudio) * (targetAudio > smoothedAudio ? 0.18 : 0.08);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform1f(timeLoc, simTime);
      gl.uniform1f(audioLoc, smoothedAudio);
      gl.uniform1f(listeningLoc, state.isListening && !state.isPaused ? 1.0 : 0.0);
      gl.uniform1f(workingLoc, state.isWorking ? 1.0 : 0.0);
      gl.uniform1f(blueModeLoc, state.isBlueMode ? 1.0 : 0.0);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!state.prefersReducedMotion && isVisible) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const handleVisibility = () => {
      isVisible = !document.hidden;
      if (isVisible && !propsRef.current.prefersReducedMotion) {
        cancelAnimationFrame(rafId);
        lastTs = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if (propsRef.current.prefersReducedMotion) {
      renderFrame(performance.now());
    } else if (isVisible) {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [size, useShader]);

  const showShaderCanvas = useShader && !webglFailed;
  const clampedAudio = isPaused ? 0 : Math.max(0, Math.min(1, audioLevel));
  const glowScale = 1 + clampedAudio * 0.16;

  return (
    <motion.div
      layoutId={layoutId}
      className={`relative flex items-center justify-center rounded-full select-none ${className}`}
      style={{ width: size, height: size }}
      transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Signature ambient outer glow (permitted only on orb & main button) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full transition-transform duration-200"
        style={{
          transform: `scale(${glowScale})`,
          background: isBlueMode
            ? 'radial-gradient(circle at 46% 48%, rgba(147, 197, 253, 0.44) 0%, rgba(37, 99, 235, 0.28) 46%, rgba(14, 165, 233, 0.14) 70%, rgba(255, 255, 255, 0) 86%)'
            : 'radial-gradient(circle at 46% 48%, rgba(255, 196, 118, 0.34) 0%, rgba(240, 122, 0, 0.24) 44%, rgba(164, 34, 0, 0.1) 68%, rgba(5, 0, 0, 0) 84%)',
          filter: `blur(${Math.max(6, Math.round(size * 0.12))}px)`,
        }}
      />

      {showShaderCanvas ? (
        <canvas
          ref={canvasRef}
          aria-label="Ember living orb"
          data-orb-renderer="webgl"
          className="relative z-10 h-full w-full rounded-full"
        />
      ) : (
        /* Creamy-amber-to-dark-red CSS fallback & matching mini avatar orb */
        <div
          aria-label="Ember orb"
          data-orb-renderer="css-fallback"
          className="relative z-10 h-full w-full overflow-hidden rounded-full"
          style={{
            transform: `scale(${1 + clampedAudio * 0.05})`,
            transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
            background: isBlueMode
              ? 'radial-gradient(circle at 38% 36%, #FFFFFF 0%, #BAE6FD 24%, #38BDF8 48%, #2563EB 74%, #1E3A8A 100%)'
              : 'radial-gradient(circle at 38% 36%, #FFF2DE 0%, #F7A03C 24%, #DC4806 50%, #6A0A00 76%, #140100 100%)',
            boxShadow: isBlueMode
              ? 'inset 0 1px 3px rgba(255, 255, 255, 0.9), inset 0 -6px 14px rgba(15, 23, 42, 0.45), 0 0 18px rgba(37, 99, 235, 0.35)'
              : 'inset 0 1px 3px rgba(255, 244, 230, 0.72), inset 0 -6px 14px rgba(10, 1, 0, 0.85), 0 0 16px rgba(240, 122, 0, 0.28)',
          }}
        >
          <div
            className="absolute -inset-1/3 rounded-full opacity-70"
            style={{
              background: isBlueMode
                ? 'conic-gradient(from 42deg at 44% 46%, rgba(255, 255, 255, 0.88) 0deg, rgba(56, 189, 248, 0.55) 75deg, rgba(15, 23, 42, 0.72) 170deg, rgba(37, 99, 235, 0.8) 250deg, rgba(255, 255, 255, 0.88) 360deg)'
                : 'conic-gradient(from 42deg at 44% 46%, rgba(255, 244, 224, 0.75) 0deg, rgba(240, 136, 30, 0.45) 70deg, rgba(16, 1, 0, 0.85) 170deg, rgba(122, 12, 0, 0.78) 250deg, rgba(255, 244, 224, 0.75) 360deg)',
              filter: `blur(${Math.max(3, Math.round(size * 0.14))}px)`,
              animation:
                prefersReducedMotion || isPaused
                  ? 'none'
                  : 'ember-orb-spin 16s linear infinite',
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              boxShadow: 'inset 0 0 0 1px rgba(255, 235, 210, 0.36)',
            }}
          />
        </div>
      )}
    </motion.div>
  );
};
