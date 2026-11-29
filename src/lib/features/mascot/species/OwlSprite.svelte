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
    <linearGradient id={`owl-plumage-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e0e7ff" />
      <stop offset="55%" stop-color="#a5b4fc" />
      <stop offset="100%" stop-color="#818cf8" />
    </linearGradient>
    <linearGradient id={`owl-beak-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fde047" />
      <stop offset="100%" stop-color="#f59e0b" />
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

  <!-- Owl Talons -->
  <g fill={`url(#owl-beak-${uid})`} stroke="#37306b" stroke-width="1.5" stroke-linejoin="round">
    <path d="M42 103 C42 100 45 99 48 100 C51 99 54 100 54 103 C52 105 44 105 42 103 Z" />
    <path d="M66 103 C66 100 69 99 72 100 C75 99 78 100 78 103 C76 105 68 105 66 103 Z" />
  </g>

  <!-- Organic Owl Body -->
  <path
    d="M31 74 C31 58 43 51 60 51 C77 51 89 58 89 74 C89 93 77 103 60 103 C43 103 31 93 31 74 Z"
    fill={`url(#owl-plumage-${uid})`}
    stroke="#37306b"
    stroke-width="2.1"
    stroke-linejoin="round"
  />
  <path
    d="M41 79 C41 67 49 62 60 62 C71 62 79 67 79 79 C79 92 71 99 60 99 C49 99 41 92 41 79 Z"
    fill="#f8fafc"
    opacity="0.95"
  />
  <path
    d="M49 75 Q53 79.5 57 75 M63 75 Q67 79.5 71 75 M55 83.5 Q60 88 65 83.5"
    fill="none"
    stroke="#818cf8"
    stroke-width="1.7"
    stroke-linecap="round"
    opacity="0.72"
  />

  <!-- Tapered Wings -->
  <path
    d="M33 65 C24 68 22 81 28 91 C31 95 36 91 36 83 C36 75 36 68 33 65 Z"
    fill="#a5b4fc"
    stroke="#37306b"
    stroke-width="1.9"
    stroke-linejoin="round"
    class={limbsActive ? "mascot-wing-flap-left" : ""}
  />
  <path
    d="M87 65 C96 68 98 81 92 91 C89 95 84 91 84 83 C84 75 84 68 87 65 Z"
    fill="#a5b4fc"
    stroke="#37306b"
    stroke-width="1.9"
    stroke-linejoin="round"
    class={limbsActive ? "mascot-wing-flap-right" : ""}
  />

  <!-- Stage 1: Layered Twig Nest -->
  {#if stage === 1}
    <g class="mascot-egg-wobble">
      <path
        d="M29 88 Q60 97 91 88 L86 103.5 Q60 110 34 103.5 Z"
        fill="#b45309"
        stroke="#37306b"
        stroke-width="1.8"
        stroke-linejoin="round"
      />
      <path
        d="M32 92 Q60 100 88 92 M35 97 Q60 104 85 97 M39 101 Q60 107 81 101"
        fill="none"
        stroke="#fde68a"
        stroke-width="1.5"
        stroke-dasharray="7 4"
        stroke-linecap="round"
        opacity="0.75"
      />
    </g>
  {/if}

  <!-- Stage 2: Scarf -->
  {#if stage === 2}
    <g transform="translate(0, -2)">
      <path
        d="M40 68 Q60 76 80 68"
        fill="none"
        stroke="#37306b"
        stroke-width="3.2"
        stroke-linecap="round"
        opacity="0.16"
      />
      <g class="mascot-scarf-flutter">
        <path
          d="M65 65 C68 65 73 66 74.5 70 L73.5 81 C70.5 82.5 67 82 64.5 80.5 Z"
          fill="#14b8a6"
          stroke="#37306b"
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
        stroke="#37306b"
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
        stroke="#37306b"
        stroke-width="1.3"
      />
    </g>
  {/if}

  <!-- Head Group -->
  <g class={mood === "sleepy" && action === "idle" ? "mascot-nod" : ""}>
    <!-- Expressive Ear Tufts -->
    <g class={mood === "focused" || action !== "idle" ? "mascot-tuft-wiggle" : ""}>
      <path
        d="M37 35 C33 27 32 19 36 18 C40 17 45 23 49 27 Z"
        fill="#a5b4fc"
        stroke="#37306b"
        stroke-width="1.9"
        stroke-linejoin="round"
      />
      <path
        d="M83 35 C87 27 88 19 84 18 C80 17 75 23 71 27 Z"
        fill="#a5b4fc"
        stroke="#37306b"
        stroke-width="1.9"
        stroke-linejoin="round"
      />
    </g>

    <!-- Owl Head -->
    <path
      d="M36 45 C36 31 46 23 60 23 C74 23 84 31 84 45 C84 57 74.5 64 60 64 C45.5 64 36 57 36 45 Z"
      fill={`url(#owl-plumage-${uid})`}
      stroke="#37306b"
      stroke-width="2.1"
      stroke-linejoin="round"
    />

    <!-- Heart-Shaped Facial Disc -->
    <path
      d="M60 36 C56 30 41 31 40 44 C39 54 48 59 60 57 C72 59 81 54 80 44 C79 31 64 30 60 36 Z"
      fill="#ffffff"
      stroke="#37306b"
      stroke-width="1.4"
      stroke-linejoin="round"
    />

    <!-- Stage 5: Graduation Cap -->
    {#if stage === 5}
      <g transform="translate(0, -2)">
        <path
          d="M44 29 Q60 35 76 29"
          fill="none"
          stroke="#37306b"
          stroke-width="2.5"
          stroke-linecap="round"
          opacity="0.18"
        />
        <path
          d="M45 23 L45 30.5 C45 34.5 75 34.5 75 30.5 L75 23 Z"
          fill="#6d28d9"
          stroke="#37306b"
          stroke-width="1.5"
          stroke-linejoin="round"
        />
        <path
          d="M60 10 L32 20.5 L60 29.5 L88 20.5 Z"
          fill="#7c3aed"
          stroke="#37306b"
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

    <!-- Eyes -->
    {#if action === "cheer"}
      <path
        d="M44.5 46.5 C46.5 40 51.5 40 53.5 46.5"
        fill="none"
        stroke="#37306b"
        stroke-width="2.6"
        stroke-linecap="round"
      />
      <path
        d="M66.5 46.5 C68.5 40 73.5 40 75.5 46.5"
        fill="none"
        stroke="#37306b"
        stroke-width="2.6"
        stroke-linecap="round"
      />
    {:else if mood === "sleepy" && action === "idle"}
      <path
        d="M44.5 45 C46.8 48.7 51.2 48.7 53.5 45"
        fill="none"
        stroke="#37306b"
        stroke-width="2.2"
        stroke-linecap="round"
      />
      <path
        d="M66.5 45 C68.8 48.7 73.2 48.7 75.5 45"
        fill="none"
        stroke="#37306b"
        stroke-width="2.2"
        stroke-linecap="round"
      />
    {:else if mood === "celebrating"}
      <path
        d="M45 46.5 C47 40.9 51 40.9 53 46.5"
        fill="none"
        stroke="#37306b"
        stroke-width="2.5"
        stroke-linecap="round"
      />
      <path
        d="M67 46.5 C69 40.9 73 40.9 75 46.5"
        fill="none"
        stroke="#37306b"
        stroke-width="2.5"
        stroke-linecap="round"
      />
    {:else if mood === "zen"}
      <path
        d="M45 45.5 C47.2 42.3 50.8 42.3 53 45.5"
        fill="none"
        stroke="#37306b"
        stroke-width="2.2"
        stroke-linecap="round"
      />
      <path
        d="M67 45.5 C69.2 42.3 72.8 42.3 75 45.5"
        fill="none"
        stroke="#37306b"
        stroke-width="2.2"
        stroke-linecap="round"
      />
    {:else if mood === "worried"}
      <path
        d="M43.5 39.3 Q48 38.3 52.5 36.7"
        fill="none"
        stroke="#37306b"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <path
        d="M76.5 39.3 Q72 38.3 67.5 36.7"
        fill="none"
        stroke="#37306b"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <ellipse cx="49" cy="45.3" rx="3.4" ry="3.7" fill="#37306b" />
      <ellipse cx="71" cy="45.3" rx="3.4" ry="3.7" fill="#37306b" />
      <circle cx="50.3" cy="43.9" r="1.3" fill="#ffffff" />
      <circle cx="72.3" cy="43.9" r="1.3" fill="#ffffff" />
      <path
        d="M85 34.5 C85 34.5 89.2 40.5 89.2 43 A4.2 4.2 0 1 1 80.8 43 C80.8 40.5 85 34.5 85 34.5 Z"
        fill="var(--sky)"
        class="mascot-sweat-drop"
      />
    {:else}
      <g class="mascot-blink">
        <ellipse cx="49" cy="44.5" rx="3.8" ry="4.2" fill="#37306b" />
        <ellipse cx="71" cy="44.5" rx="3.8" ry="4.2" fill="#37306b" />
        <circle cx="50.4" cy="43" r="1.45" fill="#ffffff" />
        <circle cx="72.4" cy="43" r="1.45" fill="#ffffff" />
        <circle cx="47.7" cy="45.9" r="0.75" fill="#ffffff" opacity="0.9" />
        <circle cx="69.7" cy="45.9" r="0.75" fill="#ffffff" opacity="0.9" />
      </g>
    {/if}

    <!-- Stage 3 & 4: Scholar Glasses -->
    {#if stage === 3 || stage === 4}
      <g fill="none" stroke="#37306b" stroke-width="1.85" stroke-linecap="round">
        <circle cx="49" cy="44.5" r="7.2" fill="#ffffff" fill-opacity="0.22" />
        <circle cx="71" cy="44.5" r="7.2" fill="#ffffff" fill-opacity="0.22" />
        <path d="M56 44.5 Q60 42.1 64 44.5" />
        <line x1="38" y1="43.3" x2="41.8" y2="44.5" stroke-width="1.5" />
        <line x1="82" y1="43.3" x2="78.2" y2="44.5" stroke-width="1.5" />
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

    <!-- Sculpted Diamond Beak -->
    {#if action === "quack"}
      <path
        d="M60 46.5 L65.5 51.5 L60 57.5 L54.5 51.5 Z"
        fill={`url(#owl-beak-${uid})`}
        stroke="#37306b"
        stroke-width="1.4"
        stroke-linejoin="round"
      />
      <ellipse cx="60" cy="53.2" rx="2.6" ry="2.2" fill="#92400e" />
      <path
        d="M74 49 Q79 52 74 56 M79 47 Q85 52 79 58"
        fill="none"
        stroke="var(--amber)"
        stroke-width="1.8"
        stroke-linecap="round"
        class="mascot-quack-wave"
      />
    {:else}
      <path
        d="M60 47.2 Q64.5 50.8 60 56.2 Q55.5 50.8 60 47.2 Z"
        fill={`url(#owl-beak-${uid})`}
        stroke="#37306b"
        stroke-width="1.45"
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
          stroke="#37306b"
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
