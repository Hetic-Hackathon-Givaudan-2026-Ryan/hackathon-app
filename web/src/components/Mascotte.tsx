// La mascotte : une goutte d'essence turquoise, qui tranche avec le vert du
// prospect chaud et l'ambre des accents du site. Elle peut
// pointer dans n'importe quelle direction : le bras part de l'épaule du côté
// visé (il passe sous le corps) et les yeux regardent du même côté.

interface Props {
  size?: number;
  // Direction du bras en degrés : 0 = droite, 90 = bas, 180 = gauche, -90 = haut.
  // Sans angle, la goutte ne pointe rien.
  angle?: number;
  className?: string;
}

// Épaules : sur les flancs, à la hauteur des yeux. Le bras part de celle du
// côté visé, pour toujours dépasser du corps, même pointé vers le haut.
const EPAULE = { gauche: 26, droite: 70, y: 64 };
const BRAS = 30;

// Ses couleurs : changer de teinte, c'est changer ces quatre valeurs (et le
// contour du halo, .tuto__halo dans styles.css)
const COULEUR = {
  corps: '#4fb8c9',
  bras: '#24889a',
  reflet: '#e6f7fa',
  traits: '#06303a', // yeux et sourire
};

export default function Mascotte({ size = 72, angle, className }: Props) {
  const pointing = angle !== undefined;
  const rad = ((angle ?? 0) * Math.PI) / 180;
  const ex = Math.cos(rad) >= 0 ? EPAULE.droite : EPAULE.gauche;
  // Les pupilles se décalent un peu vers ce que la goutte montre
  const look = pointing
    ? { x: Math.cos(rad) * 1.6, y: Math.sin(rad) * 1.6 }
    : { x: 0, y: 0 };

  return (
    <svg
      className={`mascotte${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 96 96"
      aria-hidden="true"
      overflow="visible"
    >
      {pointing && (
        <g
          className="mascotte__bras"
          style={{
            transform: `rotate(${angle}deg)`,
            transformOrigin: `${ex}px ${EPAULE.y}px`,
          }}
        >
          <line
            x1={ex}
            y1={EPAULE.y}
            x2={ex + BRAS}
            y2={EPAULE.y}
            stroke={COULEUR.bras}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx={ex + BRAS} cy={EPAULE.y} r="5" fill={COULEUR.bras} />
        </g>
      )}
      <path
        d="M48 8C48 8 20 42 20 60a28 28 0 0 0 56 0C76 42 48 8 48 8Z"
        fill={COULEUR.corps}
      />
      <path
        d="M34 52q-4 8 0 16"
        stroke={COULEUR.reflet}
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
      <g className="mascotte__yeux">
        <ellipse
          cx={40 + look.x}
          cy={62 + look.y}
          rx="3.5"
          ry="5"
          fill={COULEUR.traits}
        />
        <ellipse
          cx={56 + look.x}
          cy={62 + look.y}
          rx="3.5"
          ry="5"
          fill={COULEUR.traits}
        />
      </g>
      <circle cx="33" cy="71" r="4" fill="#f4c0d1" />
      <circle cx="63" cy="71" r="4" fill="#f4c0d1" />
      <path
        d="M44 72q4 4 8 0"
        stroke={COULEUR.traits}
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}
