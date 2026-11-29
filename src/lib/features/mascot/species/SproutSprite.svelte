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
</script>

<svg
  viewBox="0 0 120 120"
  class="h-full w-full overflow-visible select-none {rootAnimClass}"
  aria-hidden="true"
>
  <defs>
    <linearGradient id={`pot-clay-${uid}`} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fed7aa" />
      <stop offset="55%" stop-color="#fb923c" />
      <stop offset="100%" stop-color="#ea580c" />
    </linearGradient>
    <linearGradient id={`leaf-l-${uid}`} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#6ee7b7" />
      <stop offset="100%" stop-color="#10b981" />
    </linearGradient>
    <radialGradient id={`pot-cheek-${uid}`} cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fb7185" stop-opacity="0.72" />
      <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
    </radialGradient>
  </defs>

  {#if mood === "zen" || stage === 5}
    <circle
      cx="60"
      cy="62"
      r="46"
      fill="none"
      stroke={mood === "zen" ? "var(--sky)" : "var(--teal)"}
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

  <!-- Living Plant Top (Stage 1 -> 5 Evolution) -->
  <g class={mood === "sleepy" && action === "idle" ? "mascot-nod" : "mascot-tuft-wiggle"}>
    <path
      d={stage === 1 ? "M60 56 Q60 45 60 39" : "M60 56 Q58 39 60 22"}
      fill="none"
      stroke="#0d9488"
      stroke-width="3.6"
      stroke-linecap="round"
    />

    <!-- Base 2 Lush Veined Leaves -->
    <path
      d="M60 45 C44 45 37 33 45 28 C53 24 59 36 60 45 Z"
      fill={`url(#leaf-l-${uid})`}
      stroke="#5c3d2e"
      stroke-width="1.6"
      stroke-linejoin="round"
    />
    <path
      d="M60 45 C76 45 83 33 75 28 C67 24 61 36 60 45 Z"
      fill="#10b981"
      stroke="#5c3d2e"
      stroke-width="1.6"
      stroke-linejoin="round"
    />
    <path
      d="M57 40.5 Q50.5 36 46.5 32.5 M63 40.5 Q69.5 36 73.5 32.5"
      fill="none"
      stroke="#ecfdf5"
      stroke-width="1.2"
      stroke-linecap="round"
      opacity="0.82"
    />

    <!-- Stage >= 2: 2 Extra Upper Leaves -->
    {#if stage >= 2}
      <path
        d="M60 34 C46 32 42 22 49 18.5 C55.5 16 59 26 60 34 Z"
        fill="#6ee7b7"
        stroke="#5c3d2e"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path
        d="M60 34 C74 32 78 22 71 18.5 C64.5 16 61 26 60 34 Z"
        fill="#34d399"
        stroke="#5c3d2e"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
    {/if}

    <!-- Stage 3: Pink Flower Bud -->
    {#if stage === 3}
      <path
        d="M60 25 C53.5 24 52.5 16.5 60 13 C67.5 16.5 66.5 24 60 25 Z"
        fill="#fb7185"
        stroke="#5c3d2e"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path
        d="M58 17.5 Q59 15.5 60.5 16.5"
        fill="none"
        stroke="#ffe4e6"
        stroke-width="1.3"
        stroke-linecap="round"
      />
    {/if}

    <!-- Stage 4: Layered Pink Blossom -->
    {#if stage === 4}
      <g stroke="#5c3d2e" stroke-width="1.2" stroke-linejoin="round">
        <circle cx="54" cy="17.5" r="5" fill="#fda4af" />
        <circle cx="66" cy="17.5" r="5" fill="#fda4af" />
        <circle cx="60" cy="12" r="5" fill="#fb7185" />
        <circle cx="60" cy="22.5" r="5" fill="#fb7185" />
        <circle cx="60" cy="17.5" r="4" fill="#fbbf24" />
      </g>
    {/if}

    <!-- Stage 5: Radiant Golden-Pink Multi-Petal Lotus Blossom -->
    {#if stage === 5}
      <g stroke="#5c3d2e" stroke-width="1.2" stroke-linejoin="round">
        <ellipse
          cx="52.5"
          cy="18"
          rx="5.5"
          ry="4.2"
          transform="rotate(-25 52.5 18)"
          fill="#fde047"
        />
        <ellipse
          cx="67.5"
          cy="18"
          rx="5.5"
          ry="4.2"
          transform="rotate(25 67.5 18)"
          fill="#fde047"
        />
        <ellipse
          cx="56"
          cy="12.5"
          rx="4.5"
          ry="5.5"
          transform="rotate(-18 56 12.5)"
          fill="#fda4af"
        />
        <ellipse
          cx="64"
          cy="12.5"
          rx="4.5"
          ry="5.5"
          transform="rotate(18 64 12.5)"
          fill="#fda4af"
        />
        <ellipse cx="60" cy="11" rx="4.2" ry="6" fill="#fb7185" />
        <circle cx="60" cy="17.8" r="4.3" fill="#f59e0b" />
        <circle cx="58.8" cy="16.6" r="1.2" fill="#fef3c7" stroke="none" />
      </g>
    {/if}
  </g>

  <!-- Organic Tapered Terracotta Pot -->
  <path
    d="M36 62 L84 62 L78.5 99.5 C77.8 103.5 74.5 105 70 105 L50 105 C45.5 105 42.2 103.5 41.5 99.5 Z"
    fill={`url(#pot-clay-${uid})`}
    stroke="#5c3d2e"
    stroke-width="2.1"
    stroke-linejoin="round"
  />
  <path d="M36.5 65.8 L83.5 65.8" stroke="#5c3d2e" stroke-width="3.2" opacity="0.16" />
  <rect
    x="31.5"
    y="54.5"
    width="57"
    height="10.5"
    rx="5"
    fill="#fdba74"
    stroke="#5c3d2e"
    stroke-width="2.1"
  />
  <line
    x1="36.5"
    y1="58"
    x2="69"
    y2="58"
    stroke="#fff7ed"
    stroke-width="1.8"
    stroke-linecap="round"
    opacity="0.85"
  />

  <!-- Stage 2: Tied Bow Ribbon with Tails -->
  {#if stage === 2}
    <g stroke="#5c3d2e" stroke-width="1.3" stroke-linejoin="round">
      <path d="M38 66 Q60 69.5 82 66 L81.2 70.5 Q60 74 38.8 70.5 Z" fill="#7c3aed" />
      <path
        d="M58 70 L53 77 L57 76 Z M62 70 L67 77 L63 76 Z"
        fill="#14b8a6"
        class="mascot-scarf-flutter"
      />
      <path d="M60 69.5 C55 66 51 67 52 70.5 C53 73 57 72 60 69.5 Z" fill="#8b5cf6" />
      <path d="M60 69.5 C65 66 69 67 68 70.5 C67 73 63 72 60 69.5 Z" fill="#8b5cf6" />
      <circle cx="60" cy="69.5" r="2.4" fill="#14b8a6" />
    </g>
  {/if}

  <!-- Soft Blush Cheeks on Pot -->
  <ellipse cx="44" cy="84" rx="5" ry="3" fill={`url(#pot-cheek-${uid})`} />
  <ellipse cx="76" cy="84" rx="5" ry="3" fill={`url(#pot-cheek-${uid})`} />

  <!-- Eyes on Pot -->
  {#if action === "cheer"}
    <path
      d="M44.5 81 C46.5 74.5 51.5 74.5 53.5 81"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="2.6"
      stroke-linecap="round"
    />
    <path
      d="M66.5 81 C68.5 74.5 73.5 74.5 75.5 81"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="2.6"
      stroke-linecap="round"
    />
  {:else if mood === "sleepy" && action === "idle"}
    <path
      d="M44.5 79.5 C46.8 83.2 51.2 83.2 53.5 79.5"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="2.2"
      stroke-linecap="round"
    />
    <path
      d="M66.5 79.5 C68.8 83.2 73.2 83.2 75.5 79.5"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="2.2"
      stroke-linecap="round"
    />
  {:else if mood === "celebrating"}
    <path
      d="M45 81 C47 75.4 51 75.4 53 81"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="2.5"
      stroke-linecap="round"
    />
    <path
      d="M67 81 C69 75.4 73 75.4 75 81"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="2.5"
      stroke-linecap="round"
    />
  {:else if mood === "zen"}
    <path
      d="M45 80 C47.2 76.8 50.8 76.8 53 80"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="2.2"
      stroke-linecap="round"
    />
    <path
      d="M67 80 C69.2 76.8 72.8 76.8 75 80"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="2.2"
      stroke-linecap="round"
    />
  {:else if mood === "worried"}
    <path
      d="M43.5 73.8 Q48 72.8 52.5 71.2"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="1.8"
      stroke-linecap="round"
    />
    <path
      d="M76.5 73.8 Q72 72.8 67.5 71.2"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="1.8"
      stroke-linecap="round"
    />
    <ellipse cx="49" cy="79.8" rx="3.4" ry="3.7" fill="#5c3d2e" />
    <ellipse cx="71" cy="79.8" rx="3.4" ry="3.7" fill="#5c3d2e" />
    <circle cx="50.3" cy="78.4" r="1.3" fill="#ffffff" />
    <circle cx="72.3" cy="78.4" r="1.3" fill="#ffffff" />
    <path
      d="M85 69 C85 69 89.2 75 89.2 77.5 A4.2 4.2 0 1 1 80.8 77.5 C80.8 75 85 69 85 69 Z"
      fill="var(--sky)"
      class="mascot-sweat-drop"
    />
  {:else}
    <g class="mascot-blink-pot">
      <ellipse cx="49" cy="79" rx="3.8" ry="4.2" fill="#5c3d2e" />
      <ellipse cx="71" cy="79" rx="3.8" ry="4.2" fill="#5c3d2e" />
      <circle cx="50.4" cy="77.5" r="1.45" fill="#ffffff" />
      <circle cx="72.4" cy="77.5" r="1.45" fill="#ffffff" />
      <circle cx="47.7" cy="80.4" r="0.75" fill="#ffffff" opacity="0.9" />
      <circle cx="69.7" cy="80.4" r="0.75" fill="#ffffff" opacity="0.9" />
    </g>
  {/if}

  <!-- Stage 3 & 4: Scholar Glasses on Pot -->
  {#if stage === 3 || stage === 4}
    <g fill="none" stroke="#5c3d2e" stroke-width="1.85" stroke-linecap="round">
      <circle cx="49" cy="79" r="6.2" fill="#ffffff" fill-opacity="0.22" />
      <circle cx="71" cy="79" r="6.2" fill="#ffffff" fill-opacity="0.22" />
      <path d="M55 79 Q60 76.6 65 79" />
      <line x1="38" y1="77.8" x2="42.8" y2="79" stroke-width="1.5" />
      <line x1="82" y1="77.8" x2="77.2" y2="79" stroke-width="1.5" />
      <path
        d="M44.8 75.7 L48.2 79.2"
        stroke="#ffffff"
        stroke-width="1.5"
        class="mascot-glasses-glint"
      />
      <path
        d="M66.8 75.7 L70.2 79.2"
        stroke="#ffffff"
        stroke-width="1.5"
        class="mascot-glasses-glint"
      />
    </g>
  {/if}

  <!-- Smile / Soundwave on Pot -->
  {#if action === "quack"}
    <ellipse cx="60" cy="87.5" rx="3.9" ry="2.9" fill="#5c3d2e" />
    <ellipse cx="60" cy="88.6" rx="2.2" ry="1.2" fill="#fb7185" />
    <path
      d="M74 80 Q79 83 74 87 M79 78 Q85 83 79 89"
      fill="none"
      stroke="var(--teal)"
      stroke-width="1.8"
      stroke-linecap="round"
      class="mascot-quack-wave"
    />
  {:else}
    <path
      d="M55 86.2 Q60 90.5 65 86.2"
      fill="none"
      stroke="#5c3d2e"
      stroke-width="1.85"
      stroke-linecap="round"
    />
  {/if}

  <!-- Stage 4: Open Hardcover Book -->
  {#if stage === 4}
    <g transform="translate(46, 91)">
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
