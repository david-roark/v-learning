<script lang="ts">
  import type { MascotSpriteProps } from "../types";

  let { mood, stage, action }: MascotSpriteProps = $props();
  const uid = $props.id();

  const rootAnimClass = $derived.by(() => {
    if (action === "hop") return "mascot-action-hop";
    if (action === "quack") return "mascot-action-quack";
    if (action === "wiggle") return "mascot-action-wiggle";
    if (action === "cheer") return "mascot-action-cheer";
    if (action === "sparkle") return "mascot-action-sparkle";

    if (mood === "sleepy") return "mascot-breathe-slow";
    if (mood === "celebrating") return "mascot-celebrate-bounce";
    if (mood === "worried") return "mascot-worry-shake";
    if (mood === "zen") return "mascot-zen-float";
    return "mascot-float";
  });

  const limbsActive = $derived(
    mood === "celebrating" || action === "cheer" || action === "wiggle" || action === "hop",
  );
</script>

<svg
  viewBox="0 0 120 120"
  class="h-full w-full overflow-visible select-none {rootAnimClass}"
  aria-hidden="true"
>
  <defs>
    <linearGradient id={`cat-fur-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff4e6" />
      <stop offset="55%" stop-color="#fed7aa" />
      <stop offset="100%" stop-color="#fdba74" />
    </linearGradient>
    <radialGradient id={`cat-cheek-${uid}`} cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fb7185" stop-opacity="0.72" />
      <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
    </radialGradient>
    <linearGradient id={`cat-basket-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fde68a" />
      <stop offset="100%" stop-color="#d97706" />
    </linearGradient>
  </defs>

  {#if mood === "zen" || stage === 5}
    <circle
      cx="60"
      cy="62"
      r="46"
      fill="none"
      stroke={mood === "zen" ? "var(--sky)" : "var(--primary)"}
      stroke-width="1.6"
      stroke-dasharray="5 6"
      opacity="0.8"
      class="mascot-aura-pulse"
    />
  {/if}
  <ellipse cx="60" cy="108.5" rx="27" ry="4.8" fill="#44403c" opacity="0.16" />

  {#if mood === "celebrating" || action === "cheer" || action === "sparkle"}
    <g class="mascot-sparkle">
      <path
        d="M18 32 Q20.5 29 21 24 Q21.5 29 24 32 Q27 34.5 31 35 Q27 35.5 24 38 Q21.5 41 21 45 Q20.5 41 18 38 Q15 35.5 11 35 Q15 34.5 18 32 Z"
        fill="var(--amber)"
      />
      <circle cx="99" cy="28" r="3" fill="var(--teal)" />
      <circle cx="105" cy="44" r="2.2" fill="var(--primary)" />
      {#if action === "sparkle" || action === "cheer"}
        <path
          d="M96 14 Q97.5 12 98 9 Q98.5 12 100 14 Q102 15.5 105 16 Q102 16.5 100 18 Q98.5 20 98 23 Q97.5 20 96 18 Q94 16.5 91 16 Q94 15.5 96 14 Z"
          fill="var(--primary)"
        />
      {/if}
    </g>
  {/if}

  {#if stage === 5 && mood !== "celebrating" && action !== "sparkle"}
    <g fill="var(--amber)" class="mascot-sparkle">
      <path d="M19 30 L20.8 25.5 L22.6 30 L27 31.8 L22.6 33.6 L20.8 38 L19 33.6 L14.5 31.8 Z" />
      <circle cx="101" cy="34" r="2.3" />
    </g>
  {/if}

  {#if mood === "sleepy" && action === "idle"}
    <g class="mascot-zzz" fill="var(--text-muted)" font-weight="800" font-family="sans-serif">
      <text x="86" y="34" font-size="10.5">z</text>
      <text x="95" y="23" font-size="14">Z</text>
    </g>
  {/if}

  <!-- Organic Curled Tail -->
  <g class={limbsActive ? "mascot-wing-flap-right" : "mascot-tassel-sway"}>
    <path
      d="M82 91 C98 88 106 75 103 62 C101 55 94 55 93 61 C92 67 96 76 82 83 Z"
      fill={`url(#cat-fur-${uid})`}
      stroke="#5c3d2e"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <path
      d="M102.5 62 C100.5 55.5 94.5 55.5 93.5 60.5 C95.5 62.5 99.5 63.5 102.5 62 Z"
      fill="#ffffff"
    />
  </g>

  <!-- Organic Chubby Pear Body -->
  <path
    d="M35 80 C34 65 45 58 60 58 C75 58 86 65 85 80 C84 96 75 104 60 104 C45 104 36 96 35 80 Z"
    fill={`url(#cat-fur-${uid})`}
    stroke="#5c3d2e"
    stroke-width="2.1"
    stroke-linejoin="round"
  />
  <path
    d="M44 84 C44 73 51 68 60 68 C69 68 76 73 76 84 C76 95 69 101 60 101 C51 101 44 95 44 84 Z"
    fill="#fffbeb"
    opacity="0.94"
  />
  <path
    d="M43 66 Q60 74 77 66 C74 71 67 74 60 74 C53 74 46 71 43 66 Z"
    fill="#5c3d2e"
    opacity="0.14"
  />

  <!-- Cute White Paws with toe lines -->
  <g
    fill="#ffffff"
    stroke="#5c3d2e"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <g class={limbsActive ? "mascot-wing-flap-left" : ""}>
      <path
        d="M37 95 C37 90.5 41 89 45 90.5 C48.5 91.8 49.5 96.5 46.5 99 C43 101.5 37 99.5 37 95 Z"
      />
      <path d="M41.5 97.5 L42 99.5 M44.5 97.2 L45 99.2" stroke-width="1.2" />
    </g>
    <g class={limbsActive ? "mascot-wing-flap-right" : ""}>
      <path
        d="M83 95 C83 90.5 79 89 75 90.5 C71.5 91.8 70.5 96.5 73.5 99 C77 101.5 83 99.5 83 95 Z"
      />
      <path d="M78.5 97.5 L78 99.5 M75.5 97.2 L75 99.2" stroke-width="1.2" />
    </g>
  </g>

  <!-- Stage 1: Detailed Woven Basket -->
  {#if stage === 1}
    <g class="mascot-egg-wobble">
      <path
        d="M30 85 Q60 93 90 85 L85 102.5 Q60 109.5 35 102.5 Z"
        fill={`url(#cat-basket-${uid})`}
        stroke="#5c3d2e"
        stroke-width="1.9"
        stroke-linejoin="round"
      />
      <path
        d="M33 93 Q60 100 87 93 M36 99 Q60 105 84 99 M44 89 L42 104 M54 91 L53 106 M66 91 L67 106 M76 89 L78 104"
        fill="none"
        stroke="#92400e"
        stroke-width="1.2"
        opacity="0.55"
      />
      <path
        d="M28.5 84.5 Q60 93 91.5 84.5"
        fill="none"
        stroke="#fef3c7"
        stroke-width="4.2"
        stroke-linecap="round"
      />
      <path
        d="M28.5 84.5 Q60 93 91.5 84.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="1.8"
        stroke-linecap="round"
      />
    </g>
  {/if}

  <!-- Stage 2: Cozy Draped Scarf -->
  {#if stage === 2}
    <g>
      <path
        d="M40 68 Q60 76 80 68"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="3.2"
        stroke-linecap="round"
        opacity="0.16"
      />
      <g class="mascot-scarf-flutter">
        <path
          d="M65 65 C68 65 73 66 74.5 70 L73.5 81 C70.5 82.5 67 82 64.5 80.5 Z"
          fill="#14b8a6"
          stroke="#5c3d2e"
          stroke-width="1.5"
          stroke-linejoin="round"
        />
        <path
          d="M66.2 81.2 L65.8 84 M69 81.8 L69 84.8 M71.8 81.5 L72.2 84.2"
          stroke="#0d9488"
          stroke-width="1.3"
          stroke-linecap="round"
        />
      </g>
      <path
        d="M37 61.5 C46 67 74 67 83 61.5 C83.8 64.8 82.6 68 80.5 69.2 C70 74.5 50 74.5 39.5 69.2 C37.4 68 36.2 64.8 37 61.5 Z"
        fill="#7c3aed"
        stroke="#5c3d2e"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
      <path
        d="M42 65.2 Q60 71 78 65.2"
        fill="none"
        stroke="#c4b5fd"
        stroke-width="1.2"
        stroke-linecap="round"
        opacity="0.65"
      />
      <ellipse
        cx="69.5"
        cy="67.5"
        rx="4.2"
        ry="3.2"
        fill="#6d28d9"
        stroke="#5c3d2e"
        stroke-width="1.3"
      />
    </g>
  {/if}

  <!-- Head Group -->
  <g class={mood === "sleepy" && action === "idle" ? "mascot-nod" : ""}>
    <!-- Organic Sculpted Ears -->
    <g class={mood === "focused" || action !== "idle" ? "mascot-tuft-wiggle" : ""}>
      <path
        d="M38 38 C36 27 38 18 42.5 16.5 C47 15 53 22 56 27.5 Z"
        fill={`url(#cat-fur-${uid})`}
        stroke="#5c3d2e"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <path d="M41 34 C40 26.5 41.2 21.2 43.8 20.5 C46.5 19.8 50.2 24 52.2 27.8 Z" fill="#fda4af" />
      <path
        d="M82 38 C84 27 82 18 77.5 16.5 C73 15 67 22 64 27.5 Z"
        fill={`url(#cat-fur-${uid})`}
        stroke="#5c3d2e"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <path d="M79 34 C80 26.5 78.8 21.2 76.2 20.5 C73.5 19.8 69.8 24 67.8 27.8 Z" fill="#fda4af" />
    </g>

    <!-- Chubby Cheek Cat Head Silhouette -->
    <path
      d="M36 47 C36 33 46 25 60 25 C74 25 84 33 84 47 C84 58.5 75.5 66 60 66 C44.5 66 36 58.5 36 47 Z"
      fill={`url(#cat-fur-${uid})`}
      stroke="#5c3d2e"
      stroke-width="2.1"
      stroke-linejoin="round"
    />
    <path
      d="M48 29 Q60 26.5 72 29"
      fill="none"
      stroke="#ffffff"
      stroke-width="2.2"
      stroke-linecap="round"
      opacity="0.7"
    />
    <path
      d="M49 54.5 C49 49.5 54 47.5 60 47.5 C66 47.5 71 49.5 71 54.5 C71 59.5 66 62 60 62 C54 62 49 59.5 49 54.5 Z"
      fill="#ffffff"
      opacity="0.95"
    />

    <!-- Forehead & Cheek Tabby Stripes -->
    <path
      d="M55 26.5 Q55.5 30.5 55.2 33 M60 25.5 Q60 30.5 60 34 M65 26.5 Q64.5 30.5 64.8 33"
      fill="none"
      stroke="#f59e0b"
      stroke-width="2.2"
      stroke-linecap="round"
      opacity="0.65"
    />
    <path
      d="M37.5 44 L42 45 M37.5 48 L41.5 48.5 M82.5 44 L78 45 M82.5 48 L78.5 48.5"
      fill="none"
      stroke="#f59e0b"
      stroke-width="1.8"
      stroke-linecap="round"
      opacity="0.55"
    />

    <!-- Stage 5: Graduation Cap -->
    {#if stage === 5}
      <g>
        <path
          d="M44 29 Q60 35 76 29"
          fill="none"
          stroke="#5c3d2e"
          stroke-width="2.5"
          stroke-linecap="round"
          opacity="0.18"
        />
        <path
          d="M45 23 L45 30.5 C45 34.5 75 34.5 75 30.5 L75 23 Z"
          fill="#6d28d9"
          stroke="#5c3d2e"
          stroke-width="1.5"
          stroke-linejoin="round"
        />
        <path
          d="M60 10 L32 20.5 L60 29.5 L88 20.5 Z"
          fill="#7c3aed"
          stroke="#5c3d2e"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
        <path d="M60 10 L88 20.5 L60 29.5 Z" fill="#8b5cf6" opacity="0.45" />
        <circle cx="60" cy="20" r="2.2" fill="#fbbf24" stroke="#92400e" stroke-width="0.9" />
        <g class="mascot-tassel-sway">
          <path
            d="M60 20 Q74 20.5 83 22 L85.5 34.5"
            fill="none"
            stroke="#f59e0b"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <circle cx="85.5" cy="35" r="2.3" fill="#fbbf24" stroke="#92400e" stroke-width="0.9" />
          <path
            d="M84 37 L83 41 M85.5 37.3 L85.5 41.6 M87 37 L88 41"
            stroke="#f59e0b"
            stroke-width="1.25"
            stroke-linecap="round"
          />
        </g>
      </g>
    {/if}

    <!-- Radial Soft Blush Cheeks -->
    <ellipse cx="42" cy="53" rx="5.5" ry="3.4" fill={`url(#cat-cheek-${uid})`} />
    <ellipse cx="78" cy="53" rx="5.5" ry="3.4" fill={`url(#cat-cheek-${uid})`} />

    <!-- Delicate Whiskers -->
    <g stroke="#5c3d2e" stroke-width="1.2" stroke-linecap="round" opacity="0.55">
      <path d="M29 48.5 Q34 49 39 50" fill="none" />
      <path d="M28.5 53 Q34 53 39 53" fill="none" />
      <path d="M91 48.5 Q86 49 81 50" fill="none" />
      <path d="M91.5 53 Q86 53 81 53" fill="none" />
    </g>

    <!-- Eyes -->
    {#if action === "cheer"}
      <path
        d="M44.5 47 C46.5 40.5 51.5 40.5 53.5 47"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.6"
        stroke-linecap="round"
      />
      <path
        d="M66.5 47 C68.5 40.5 73.5 40.5 75.5 47"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.6"
        stroke-linecap="round"
      />
    {:else if mood === "sleepy" && action === "idle"}
      <path
        d="M44.5 45.5 C46.8 49.2 51.2 49.2 53.5 45.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.2"
        stroke-linecap="round"
      />
      <path
        d="M66.5 45.5 C68.8 49.2 73.2 49.2 75.5 45.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.2"
        stroke-linecap="round"
      />
    {:else if mood === "celebrating"}
      <path
        d="M45 47 C47 41.4 51 41.4 53 47"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.5"
        stroke-linecap="round"
      />
      <path
        d="M67 47 C69 41.4 73 41.4 75 47"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.5"
        stroke-linecap="round"
      />
    {:else if mood === "zen"}
      <path
        d="M45 46 C47.2 42.8 50.8 42.8 53 46"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.2"
        stroke-linecap="round"
      />
      <path
        d="M67 46 C69.2 42.8 72.8 42.8 75 46"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.2"
        stroke-linecap="round"
      />
    {:else if mood === "worried"}
      <path
        d="M43.5 39.8 Q48 38.8 52.5 37.2"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <path
        d="M76.5 39.8 Q72 38.8 67.5 37.2"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <ellipse cx="49" cy="45.8" rx="3.4" ry="3.7" fill="#5c3d2e" />
      <ellipse cx="71" cy="45.8" rx="3.4" ry="3.7" fill="#5c3d2e" />
      <circle cx="50.3" cy="44.4" r="1.3" fill="#ffffff" />
      <circle cx="72.3" cy="44.4" r="1.3" fill="#ffffff" />
      <path
        d="M85 35 C85 35 89.2 41 89.2 43.5 A4.2 4.2 0 1 1 80.8 43.5 C80.8 41 85 35 85 35 Z"
        fill="var(--sky)"
        class="mascot-sweat-drop"
      />
    {:else}
      <g class="mascot-blink">
        <ellipse cx="49" cy="45" rx="3.8" ry="4.2" fill="#5c3d2e" />
        <ellipse cx="71" cy="45" rx="3.8" ry="4.2" fill="#5c3d2e" />
        <circle cx="50.4" cy="43.5" r="1.45" fill="#ffffff" />
        <circle cx="72.4" cy="43.5" r="1.45" fill="#ffffff" />
        <circle cx="47.7" cy="46.4" r="0.75" fill="#ffffff" opacity="0.9" />
        <circle cx="69.7" cy="46.4" r="0.75" fill="#ffffff" opacity="0.9" />
      </g>
    {/if}

    <!-- Stage 3 & 4: Scholar Glasses -->
    {#if stage === 3 || stage === 4}
      <g fill="none" stroke="#5c3d2e" stroke-width="1.85" stroke-linecap="round">
        <circle cx="49" cy="45" r="7" fill="#ffffff" fill-opacity="0.22" />
        <circle cx="71" cy="45" r="7" fill="#ffffff" fill-opacity="0.22" />
        <path d="M55.8 45 Q60 42.6 64.2 45" />
        <line x1="38" y1="43.8" x2="42" y2="45" stroke-width="1.5" />
        <line x1="82" y1="43.8" x2="78" y2="45" stroke-width="1.5" />
        <path
          d="M44.8 41.7 L48.2 45.2"
          stroke="#ffffff"
          stroke-width="1.5"
          class="mascot-glasses-glint"
        />
        <path
          d="M66.8 41.7 L70.2 45.2"
          stroke="#ffffff"
          stroke-width="1.5"
          class="mascot-glasses-glint"
        />
      </g>
    {/if}

    <!-- Cute Nose & Mouth -->
    <path
      d="M57.6 50.2 C58.8 49.4 61.2 49.4 62.4 50.2 C62.8 50.8 61.2 52.8 60 52.8 C58.8 52.8 57.2 50.8 57.6 50.2 Z"
      fill="#fb7185"
    />
    {#if action === "quack"}
      <ellipse
        cx="60"
        cy="57"
        rx="4.2"
        ry="3.2"
        fill="#be123c"
        stroke="#5c3d2e"
        stroke-width="1.2"
      />
      <ellipse cx="60" cy="58.2" rx="2.5" ry="1.3" fill="#fda4af" />
      <path
        d="M74 50 Q79 53 74 57 M79 48 Q85 53 79 59"
        fill="none"
        stroke="var(--primary)"
        stroke-width="1.8"
        stroke-linecap="round"
        class="mascot-quack-wave"
      />
    {:else}
      <path
        d="M54.8 55.2 C56.2 57.8 59.2 57.2 60 54.6 C60.8 57.2 63.8 57.8 65.2 55.2"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    {/if}
  </g>

  <!-- Stage 4: Open Hardcover Book -->
  {#if stage === 4}
    <g transform="translate(46, 74)">
      <g class="mascot-book-bob">
        <path
          d="M-1 4.5 Q6 1 14 4.5 Q22 1 29 4.5 L29 19.5 Q22 16 14 19.5 Q6 16 -1 19.5 Z"
          fill="#6d28d9"
          stroke="#5c3d2e"
          stroke-width="1.4"
          stroke-linejoin="round"
        />
        <path
          d="M1 3.2 Q7.5 0.5 14 3.8 L14 17.8 Q7.5 14.5 1 17.2 Z"
          fill="#ffffff"
          stroke="#5b21b6"
          stroke-width="1.2"
          stroke-linejoin="round"
        />
        <path
          d="M27 3.2 Q20.5 0.5 14 3.8 L14 17.8 Q20.5 14.5 27 17.2 Z"
          fill="#f5f3ff"
          stroke="#5b21b6"
          stroke-width="1.2"
          stroke-linejoin="round"
        />
        <path
          d="M3.8 7.5 Q7.5 6.5 11.2 7.8 M3.8 11 Q7.5 10 11.2 11.3 M16.8 7.8 Q20.5 6.5 24.2 7.5 M16.8 11.3 Q20.5 10 24.2 11"
          fill="none"
          stroke="#c4b5fd"
          stroke-width="1.1"
          stroke-linecap="round"
        />
        <path
          d="M18 16.5 L18 22.2 L20 20.6 L22 22.2 L22 16.5 Z"
          fill="#f43f5e"
          stroke="#9f1239"
          stroke-width="0.8"
          stroke-linejoin="round"
        />
      </g>
    </g>
  {/if}
</svg>
