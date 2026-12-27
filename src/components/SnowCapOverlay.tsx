import React, { useId } from 'react';

interface SnowCapOverlayProps {
  compact?: boolean;
}

const SNOWFLAKES: ReadonlyArray<{
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
}> = [
  { left: '5%', size: 2.5, duration: '6.4s', delay: '-1.1s', drift: '6px', opacity: 0.85 },
  { left: '13%', size: 2, duration: '7.8s', delay: '-4.2s', drift: '-5px', opacity: 0.65 },
  { left: '21%', size: 3.2, duration: '6.0s', delay: '-2.0s', drift: '7px', opacity: 0.92 },
  { left: '31%', size: 2, duration: '8.4s', delay: '-5.6s', drift: '-6px', opacity: 0.72 },
  { left: '40%', size: 2.8, duration: '6.9s', delay: '-0.7s', drift: '5px', opacity: 0.82 },
  { left: '49%', size: 2, duration: '7.5s', delay: '-3.9s', drift: '-4px', opacity: 0.68 },
  { left: '59%', size: 3.2, duration: '5.8s', delay: '-1.8s', drift: '6px', opacity: 0.95 },
  { left: '68%', size: 2.2, duration: '7.6s', delay: '-4.8s', drift: '-7px', opacity: 0.7 },
  { left: '77%', size: 2.8, duration: '6.3s', delay: '-0.4s', drift: '5px', opacity: 0.86 },
  { left: '86%', size: 2.2, duration: '8.0s', delay: '-3.1s', drift: '-5px', opacity: 0.72 },
  { left: '94%', size: 2.6, duration: '6.7s', delay: '-2.5s', drift: '-4px', opacity: 0.78 },
];

/**
 * Pure GPU-composited organic winter snow drift cap, delicate falling snowflakes,
 * and wispy crystalline top-right corner frost anchored flush on the PromptBar rim.
 * Uses zero blur filters so Android WebView and desktop scroll stay silky smooth.
 */
export const SnowCapOverlay: React.FC<SnowCapOverlayProps> = ({ compact = false }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradMain = `snow-main-${uid}`;
  const gradBack = `snow-back-${uid}`;
  const gradFrost = `snow-frost-${uid}`;

  return (
    <>
      {/* Ambient gently falling snowflakes floating down onto the snow crest */}
      {!compact && (
        <div
          aria-hidden="true"
          className="ember-snow-cap pointer-events-none absolute inset-x-3 bottom-[calc(100%-2px)] z-[4] h-[54px] overflow-hidden select-none"
        >
          {SNOWFLAKES.map((flake, idx) => (
            <span
              key={idx}
              className="ember-snowflake"
              style={
                {
                  left: flake.left,
                  width: `${flake.size}px`,
                  height: `${flake.size}px`,
                  opacity: flake.opacity,
                  animationDuration: flake.duration,
                  animationDelay: flake.delay,
                  '--sf-drift': flake.drift,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Full-width wrapper guarantees the SVG stretches corner-to-corner on every browser */}
      <div
        aria-hidden="true"
        className={`ember-snow-cap ember-snow-bank pointer-events-none absolute z-[6] select-none ${
          compact
            ? 'left-[22px] right-[22px] bottom-[calc(100%-1px)] h-[9px]'
            : 'left-[12px] right-[12px] bottom-[calc(100%-1px)] h-[13px] sm:h-[15px]'
        }`}
      >
        <svg
          viewBox="0 0 1000 32"
          preserveAspectRatio="none"
          className="block h-full w-full"
        >
          <defs>
            <linearGradient id={gradBack} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D7E6F9" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#BDD3F0" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id={gradMain} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="48%" stopColor="#EEF5FE" />
              <stop offset="86%" stopColor="#DCEAF9" />
              <stop offset="100%" stopColor="#CBDDF5" />
            </linearGradient>
          </defs>

          {/* Subtle background snow ridge for realistic uneven depth */}
          <path
            d="M8,32 L18,22 L34,17 L56,14 L78,12 L102,15 L128,11 L154,13 L184,18 L210,14 L236,9 L268,12 L294,16 L326,11 L354,14 L388,19 L418,13 L446,10 L478,14 L506,18 L538,12 L566,14 L598,9 L628,13 L660,17 L692,11 L722,13 L752,18 L784,12 L814,10 L848,14 L876,17 L908,12 L936,14 L962,17 L982,23 L992,32 Z"
            fill={`url(#${gradBack})`}
          />

          {/* Primary organic sculpted snow drift tapering seamlessly into rounded corners */}
          <path
            className="ember-snow-crest"
            d="M0,32 C3,29 6,25 12,21 C18,17 26,15 35,14 C44,13 52,15 62,13 C72,11 80,10 92,12 C104,14 114,16 126,13 C138,10 148,9 162,11 C174,13 184,15 196,12 C208,9 218,7 232,10 C246,13 256,18 270,17 C282,16 292,12 306,11 C320,10 330,13 344,14 C358,15 368,11 382,9 C396,7 408,10 422,13 C436,16 446,14 460,11 C474,8 486,9 500,13 C512,16 524,18 538,16 C552,14 562,10 578,9 C594,8 606,12 620,14 C634,16 646,12 660,10 C674,8 686,10 700,13 C714,16 726,15 740,12 C754,9 766,8 780,12 C794,16 806,18 820,16 C834,14 844,10 860,11 C874,12 886,16 900,14 C914,12 924,9 940,12 C954,15 966,14 976,17 C986,20 994,26 1000,32 Z"
            fill={`url(#${gradMain})`}
          />

          {/* Crisp sunlit icy top ridge highlight */}
          <path
            className="ember-snow-highlight"
            d="M14,21 C20,17 28,15.5 36,14.5 C46,13.5 54,15.5 64,13.5 C74,11.5 82,10.5 94,12.5 C106,14.5 116,16.5 128,13.5 C140,10.5 150,9.5 164,11.5 C176,13.5 186,15.5 198,12.5 C210,9.5 220,7.5 234,10.5 C248,13.5 258,18.5 272,17.5 C284,16.5 294,12.5 308,11.5 C322,10.5 332,13.5 346,14.5 C360,15.5 370,11.5 384,9.5 C398,7.5 410,10.5 424,13.5 C438,16.5 448,14.5 462,11.5 C476,8.5 488,9.5 502,13.5 C514,16.5 526,18.5 540,16.5 C554,14.5 564,10.5 580,9.5 C596,8.5 608,12.5 622,14.5 C636,16.5 648,12.5 662,10.5 C676,8.5 688,10.5 702,13.5 C716,16.5 728,15.5 742,12.5 C756,9.5 768,8.5 782,12.5 C796,16.5 808,18.5 822,16.5 C836,14.5 846,10.5 862,11.5 C876,12.5 888,16.5 902,14.5 C916,12.5 926,9.5 942,12.5 C956,15.5 968,14.5 978,17.5 C985,19.5 991,23.5 995,27"
            fill="none"
            strokeWidth="1.25"
            strokeLinecap="round"
          />

          {/* Subtle bottom contact lip sealing the snow bank cleanly onto the border */}
          <line
            className="ember-snow-base-lip"
            x1="0"
            y1="31.5"
            x2="1000"
            y2="31.5"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* Delicate dendritic crystalline frost etched inside the top-right corner */}
      {!compact && (
        <div
          aria-hidden="true"
          className="ember-snow-cap ember-frost-corner pointer-events-none absolute inset-0 z-[1] overflow-hidden rounded-[inherit] select-none"
        >
          <svg
            viewBox="0 0 260 100"
            className="absolute right-0 top-0 h-[56px] w-[144px] opacity-70 sm:h-[76px] sm:w-[198px] sm:opacity-75"
          >
            <defs>
              <radialGradient id={gradFrost} cx="97%" cy="6%" r="68%">
                <stop offset="0%" stopColor="rgba(224, 242, 254, 0.36)" />
                <stop offset="38%" stopColor="rgba(186, 230, 253, 0.14)" />
                <stop offset="100%" stopColor="rgba(186, 230, 253, 0)" />
              </radialGradient>
            </defs>
            <rect width="260" height="100" fill={`url(#${gradFrost})`} />

            {/* Wispy dendritic ice crystal veins clinging to top-right glass rim */}
            <g className="ember-frost-lines" fill="none" strokeWidth="0.65" strokeLinecap="round" strokeLinejoin="round">
              {/* Primary sweeping corner fern */}
              <path d="M254,5 C242,16 232,26 220,38 C208,49 196,57 182,66" />
              <path d="M241,17 L237,8 M241,17 L249,19 M231,27 L225,18 M231,27 L239,33 M219,38 L210,33 M219,38 L223,48 M205,50 L196,46 M205,50 L207,59" />
              {/* Secondary upper-edge frost spray */}
              <path d="M233,3 C224,13 213,22 199,29 C188,35 176,38 164,42" />
              <path d="M222,15 L218,6 M222,15 L229,18 M209,23 L204,14 M209,23 L214,31 M193,32 L188,24 M193,32 L195,40 M179,37 L174,31" />
              {/* Tertiary right-edge vertical frost tendrils */}
              <path d="M257,26 C248,38 238,50 227,63 C218,73 209,81 198,88" />
              <path d="M247,39 L240,34 M247,39 L253,46 M236,52 L229,48 M236,52 L239,62 M224,65 L216,62 M224,65 L226,74" />
              {/* Delicate left-tapering wisps along top rim */}
              <path d="M206,3 C198,11 190,17 179,22 M194,14 L190,6 M194,14 L200,19" />
              <path d="M180,4 L168,14 M173,9 L170,3 M158,3 L149,10 M139,3 L133,7" />
              {/* Extra micro cross-cracks near corner */}
              <path d="M249,12 L255,21 M244,29 L254,31 M228,44 L235,44 M215,10 L209,13" opacity="0.6" />
            </g>

            {/* Fine frost dust & ice sparkle speckles fading organically outward */}
            <g className="ember-frost-dots">
              <circle cx="252" cy="14" r="1.05" />
              <circle cx="246" cy="22" r="0.8" />
              <circle cx="238" cy="11" r="0.9" />
              <circle cx="244" cy="34" r="0.95" />
              <circle cx="254" cy="38" r="0.75" />
              <circle cx="235" cy="41" r="0.7" />
              <circle cx="249" cy="49" r="0.85" />
              <circle cx="242" cy="58" r="0.65" />
              <circle cx="229" cy="19" r="0.85" />
              <circle cx="224" cy="8" r="0.7" />
              <circle cx="218" cy="28" r="0.95" />
              <circle cx="226" cy="35" r="0.6" />
              <circle cx="214" cy="44" r="0.75" />
              <circle cx="229" cy="55" r="0.8" />
              <circle cx="219" cy="68" r="0.65" />
              <circle cx="234" cy="69" r="0.55" />
              <circle cx="204" cy="15" r="0.85" />
              <circle cx="208" cy="27" r="0.6" />
              <circle cx="198" cy="37" r="0.7" />
              <circle cx="202" cy="54" r="0.6" />
              <circle cx="191" cy="22" r="0.65" />
              <circle cx="187" cy="46" r="0.55" />
              <circle cx="178" cy="16" r="0.7" />
              <circle cx="172" cy="28" r="0.55" />
              <circle cx="164" cy="11" r="0.6" />
              <circle cx="155" cy="19" r="0.5" />
              <circle cx="146" cy="8" r="0.55" />
              <circle cx="136" cy="15" r="0.45" />
              <circle cx="122" cy="9" r="0.45" />
              <circle cx="184" cy="62" r="0.5" />
              <circle cx="211" cy="60" r="0.55" />
              <circle cx="247" cy="70" r="0.5" />
              <circle cx="255" cy="56" r="0.6" />
            </g>
          </svg>
        </div>
      )}
    </>
  );
};
