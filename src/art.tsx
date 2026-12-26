export function Art() {
  return (
    <svg
      className="art"
      viewBox="0 0 500 290"
      fill="#201938"
      stroke="#201938"
      strokeWidth="5"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      {[
        [70, 52],
        [435, 238],
        [214, 235],
        [456, 40],
        [300, 47],
        [30, 184],
      ].map(([x, y], i) => (
        <path
          key={x}
          transform={`translate(${x} ${y}) scale(${i % 2 ? 0.7 : 1})`}
          fill={i % 2 ? "white" : "#ffdf43"}
          strokeWidth="3"
          d="M0 -20 Q2 -2 16 0 Q2 2 0 20 Q-2 2 -16 0 Q-2 -2 0 -20"
        />
      ))}
      {[false, true].map((right) => (
        <g
          key={+right}
          transform={
            right
              ? "translate(386 152) scale(-1 1) rotate(12)"
              : "translate(118 152) rotate(12)"
          }
        >
          <ellipse cy="100" rx="79" ry="10" stroke="none" opacity=".3" />
          <path d="M-40 44L-62 90Q-33 99 -18 55M24 51L48 87Q76 94 53 42" />
          <path
            fill={right ? "#ff757c" : "#ffda34"}
            d={
              right
                ? "M-84 55L-75 -44Q-73 -82 -36 -81H39Q78 -81 79 -39L85 50Q86 77 50 77H-47Q-85 76 -84 55Z"
                : "M-12 -86Q0 -112 15 -85L39 -42L89 -35Q114 -31 94 -10L58 24L67 73Q70 97 46 86L0 63L-48 87Q-72 98 -66 69L-58 24L-95 -12Q-113 -33 -86 -36L-38 -43Z"
            }
          />
          {right && (
            <path
              fill="#fff"
              d="M-76 -54L-115 -76L-98 -43L-119 -20L-76 -29L78 -37L73 -59Z"
            />
          )}
          <path
            stroke="white"
            strokeWidth="7"
            d={right ? "M-63 -8L-65 22" : "M-28 -34L-9 -69"}
          />
          <ellipse cx="1" rx="8" ry="16" />
          <ellipse cx="49" rx="8" ry="16" />
          <path strokeWidth="8" d="M-15 -25L11 -13M64 -25L42 -13" />
          <path fill="white" d="M4 25Q29 31 47 18Q30 59 4 25Z" />
          <path
            stroke={right ? "#ec4457" : "#ff9149"}
            strokeWidth="9"
            d="M-21 16h10M61 14h8"
          />
          <path
            fill="white"
            d="M-60 31C-43 10 -75 -7 -86 6C-112 6 -109 44 -87 48Q-67 53 -60 31ZM64 48C49 27 72 10 85 21C105 11 117 45 98 56Q75 70 64 48Z"
          />
        </g>
      ))}
      <path fill="#ffde39" d="M274 22L200 147H241L224 263L306 119H263Z" />
      <text
        x="250"
        y="168"
        textAnchor="middle"
        fontFamily="Fredoka One"
        fontSize="69"
        transform="rotate(-10 250 145)"
        fill="white"
        strokeWidth="12"
        paintOrder="stroke"
      >
        VS
      </text>
    </svg>
  );
}
