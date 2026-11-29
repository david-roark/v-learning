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
    <linearGradient id={`duck-body-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fefce8" />
      <stop offset="55%" stop-color="#fef08a" />
      <stop offset="100%" stop-color="#facc15" />
    </linearGradient>
    <linearGradient id={`duck-beak-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fb923c" />
      <stop offset="100%" stop-color="#ea580c" />
    </linearGradient>
    <radialGradient id={`duck-cheek-${uid}`} cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fb7185" stop-opacity="0.7" />
      <stop offset="100%" stop-color="#fb7185" stop-opacity="0" />
    </radialGradient>
  </defs>

  {#if mood === "zen" || stage === 5}
    <circle
      cx="60"
      cy="62"
      r="46"
      fill="none"
      stroke={mood === "zen" ? "var(--sky)" : "var(--amber)"}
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

  <!-- Webbed Duck Feet -->
  <g fill={`url(#duck-beak-${uid})`} stroke="#5c3d2e" stroke-width="1.6" stroke-linejoin="round">
    <path
      d="M40 103 C41 100 45 99.5 49 100 C52.5 100.5 55 102 54.5 104 C52 105.5 44 105.5 40 103 Z"
    />
    <path
      d="M80 103 C79 100 75 99.5 71 100 C67.5 100.5 65 102 65.5 104 C68 105.5 76 105.5 80 103 Z"
    />
  </g>

  <!-- Organic Plump Duck Body -->
  <path
    d="M32 79 C32 64 44 57 60 57 C76 57 88 64 88 79 C88 95 76 103 60 103 C44 103 32 95 32 79 Z"
    fill={`url(#duck-body-${uid})`}
    stroke="#5c3d2e"
    stroke-width="2.1"
    stroke-linejoin="round"
  />
  <path
    d="M43 82 C43 72 50.5 68 60 68 C69.5 68 77 72 77 82 C77 92 69.5 98 60 98 C50.5 98 43 92 43 82 Z"
    fill="#fefce8"
    opacity="0.9"
  />
  <path
    d="M42 65 Q60 73 78 65 C75 70 68 73 60 73 C52 73 45 70 42 65 Z"
    fill="#5c3d2e"
    opacity="0.13"
  />

  <!-- Sculpted Feathered Wings -->
  <path
    d="M34 69 C26 71 23 80 28 88 C31 92 36 89 37 83 C38 77 37 71 34 69 Z"
    fill="#fde047"
    stroke="#5c3d2e"
    stroke-width="1.9"
    stroke-linejoin="round"
    class={limbsActive ? "mascot-wing-flap-left" : ""}
  />
  <path
    d="M86 69 C94 71 97 80 92 88 C89 92 84 89 83 83 C82 77 83 71 86 69 Z"
    fill="#fde047"
    stroke="#5c3d2e"
    stroke-width="1.9"
    stroke-linejoin="round"
    class={limbsActive ? "mascot-wing-flap-right" : ""}
  />

  <!-- Stage 1: 3D-Shaded Cracked Eggshell -->
  {#if stage === 1}
    <g class="mascot-egg-wobble">
      <path
        d="M31 85 L41 80 L50 86 L60 79 L70 86 L80 80 L89 85 L86 95 L34 95 Z"
        fill="#e7e5e4"
        stroke="#5c3d2e"
        stroke-width="1.4"
        stroke-linejoin="round"
      />
      <path
        d="M30 84 L39 93 L49 83 L59 94 L70 84 L80 93 L90 84 C88 100 75 106 60 106 C45 106 32 100 30 84 Z"
        fill="#ffffff"
        stroke="#5c3d2e"
        stroke-width="1.9"
        stroke-linejoin="round"
      />
      <path
        d="M36 96 Q60 104 84 96"
        fill="none"
        stroke="#e7e5e4"
        stroke-width="3"
        stroke-linecap="round"
        opacity="0.65"
      />
    </g>
  {/if}

  <!-- Stage 2: Cozy Scarf -->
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
    <!-- Chubby Duck Head -->
    <path
      d="M37 47 C37 32 46.5 24 60 24 C73.5 24 83 32 83 47 C83 58.5 74.5 65.5 60 65.5 C45.5 65.5 37 58.5 37 47 Z"
      fill={`url(#duck-body-${uid})`}
      stroke="#5c3d2e"
      stroke-width="2.1"
      stroke-linejoin="round"
    />
    <ellipse
      cx="49"
      cy="31"
      rx="5.2"
      ry="2.4"
      transform="rotate(-22 49 31)"
      fill="#ffffff"
      opacity="0.82"
    />

    <!-- Curly 2-Feather Tuft -->
    <path
      d="M56 25 C53 15 61 13 62 23 C65.5 15 71.5 18 66 25"
      fill="#fef08a"
      stroke="#5c3d2e"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={mood === "focused" || action !== "idle" ? "mascot-tuft-wiggle" : ""}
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

    <!-- Soft Rosy Cheeks -->
    <ellipse cx="42.5" cy="52.5" rx="5.5" ry="3.3" fill={`url(#duck-cheek-${uid})`} />
    <ellipse cx="77.5" cy="52.5" rx="5.5" ry="3.3" fill={`url(#duck-cheek-${uid})`} />

    <!-- Eyes -->
    {#if action === "cheer"}
      <path
        d="M44.5 46.5 C46.5 40 51.5 40 53.5 46.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.6"
        stroke-linecap="round"
      />
      <path
        d="M66.5 46.5 C68.5 40 73.5 40 75.5 46.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.6"
        stroke-linecap="round"
      />
    {:else if mood === "sleepy" && action === "idle"}
      <path
        d="M44.5 45 C46.8 48.7 51.2 48.7 53.5 45"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.2"
        stroke-linecap="round"
      />
      <path
        d="M66.5 45 C68.8 48.7 73.2 48.7 75.5 45"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.2"
        stroke-linecap="round"
      />
    {:else if mood === "celebrating"}
      <path
        d="M45 46.5 C47 40.9 51 40.9 53 46.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.5"
        stroke-linecap="round"
      />
      <path
        d="M67 46.5 C69 40.9 73 40.9 75 46.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.5"
        stroke-linecap="round"
      />
    {:else if mood === "zen"}
      <path
        d="M45 45.5 C47.2 42.3 50.8 42.3 53 45.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.2"
        stroke-linecap="round"
      />
      <path
        d="M67 45.5 C69.2 42.3 72.8 42.3 75 45.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="2.2"
        stroke-linecap="round"
      />
    {:else if mood === "worried"}
      <path
        d="M43.5 39.3 Q48 38.3 52.5 36.7"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <path
        d="M76.5 39.3 Q72 38.3 67.5 36.7"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <ellipse cx="49" cy="45.3" rx="3.4" ry="3.7" fill="#5c3d2e" />
      <ellipse cx="71" cy="45.3" rx="3.4" ry="3.7" fill="#5c3d2e" />
      <circle cx="50.3" cy="43.9" r="1.3" fill="#ffffff" />
      <circle cx="72.3" cy="43.9" r="1.3" fill="#ffffff" />
      <path
        d="M85 34.5 C85 34.5 89.2 40.5 89.2 43 A4.2 4.2 0 1 1 80.8 43 C80.8 40.5 85 34.5 85 34.5 Z"
        fill="var(--sky)"
        class="mascot-sweat-drop"
      />
    {:else}
      <g class="mascot-blink">
        <ellipse cx="49" cy="44.5" rx="3.8" ry="4.2" fill="#5c3d2e" />
        <ellipse cx="71" cy="44.5" rx="3.8" ry="4.2" fill="#5c3d2e" />
        <circle cx="50.4" cy="43" r="1.45" fill="#ffffff" />
        <circle cx="72.4" cy="43" r="1.45" fill="#ffffff" />
        <circle cx="47.7" cy="45.9" r="0.75" fill="#ffffff" opacity="0.9" />
        <circle cx="69.7" cy="45.9" r="0.75" fill="#ffffff" opacity="0.9" />
      </g>
    {/if}

    <!-- Stage 3 & 4: Scholar Glasses -->
    {#if stage === 3 || stage === 4}
      <g fill="none" stroke="#5c3d2e" stroke-width="1.85" stroke-linecap="round">
        <circle cx="49" cy="44.5" r="7" fill="#ffffff" fill-opacity="0.22" />
        <circle cx="71" cy="44.5" r="7" fill="#ffffff" fill-opacity="0.22" />
        <path d="M55.8 44.5 Q60 42.1 64.2 44.5" />
        <line x1="38" y1="43.3" x2="42" y2="44.5" stroke-width="1.5" />
        <line x1="82" y1="43.3" x2="78" y2="44.5" stroke-width="1.5" />
        <path
          d="M44.8 41.2 L48.2 44.7"
          stroke="#ffffff"
          stroke-width="1.5"
          class="mascot-glasses-glint"
        />
        <path
          d="M66.8 41.2 L70.2 44.7"
          stroke="#ffffff"
          stroke-width="1.5"
          class="mascot-glasses-glint"
        />
      </g>
    {/if}

    <!-- Sculpted Duck Bill -->
    {#if action === "quack"}
      <path
        d="M50 53 C52 48.5 68 48.5 70 53 C68 55.5 52 55.5 50 53 Z"
        fill={`url(#duck-beak-${uid})`}
        stroke="#5c3d2e"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path
        d="M53 54.5 C55 60.5 65 60.5 67 54.5 Z"
        fill="#9a3412"
        stroke="#5c3d2e"
        stroke-width="1.3"
        stroke-linejoin="round"
      />
      <ellipse cx="60" cy="57.5" rx="3.8" ry="1.5" fill="#fb7185" />
      <path
        d="M74 50 Q79 53 74 57 M79 48 Q85 53 79 59"
        fill="none"
        stroke="var(--amber)"
        stroke-width="1.8"
        stroke-linecap="round"
        class="mascot-quack-wave"
      />
    {:else}
      <path
        d="M50 53.5 C51.5 48.5 68.5 48.5 70 53.5 C69 58.5 65 60 60 60 C55 60 51 58.5 50 53.5 Z"
        fill={`url(#duck-beak-${uid})`}
        stroke="#5c3d2e"
        stroke-width="1.55"
        stroke-linejoin="round"
      />
      <path
        d="M56.5 51.2 Q60 52 63.5 51.2"
        fill="none"
        stroke="#ffedd5"
        stroke-width="1.2"
        stroke-linecap="round"
        opacity="0.85"
      />
      <path
        d="M53 54.5 Q60 57.5 67 54.5"
        fill="none"
        stroke="#5c3d2e"
        stroke-width="1.3"
        stroke-linecap="round"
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
