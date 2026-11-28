<script lang="ts">
  import {
    ArrowLeft,
    Bookmark,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    ClipboardPaste,
    Globe,
    Loader2,
    Maximize2,
    Minimize2,
    MoveHorizontal,
    Search,
    Upload,
    Volume2,
    X,
    ZoomIn,
    ZoomOut,
  } from "@lucide/svelte";
  import { onDestroy, untrack } from "svelte";
  import { notesApi } from "$lib/features/card-editor/api";
  import { decksApi } from "$lib/features/decks/api";
  import { dictionaryApi } from "$lib/features/dictionary/api";
  import { playWordAudio } from "$lib/shared/audio";
  import RichTextEditor from "$lib/shared/components/RichTextEditor.svelte";
  import Select from "$lib/shared/components/Select.svelte";
  import { t } from "$lib/shared/i18n/i18n.svelte";
  import { hasRichFormatting, sanitizeRichHtml, stripHtmlToText } from "$lib/shared/richText";
  import { invokeCmd } from "$lib/shared/tauri";
  import { toast } from "$lib/shared/toast.svelte";
  import type { DeckWithStats, DictionaryEntry } from "$lib/shared/types";
  import {
    applyCssHighlights,
    clearCssHighlights,
    collectMatchRanges,
    scrollRangeIntoView,
    supportsCssHighlights,
  } from "./findInDoc";
  import { openPdfSession, type BookSection, type PdfFitMode, type PdfSession } from "./pdfParser";
  import ReaderHome from "./ReaderHome.svelte";
  import {
    clearAllHistory,
    loadCachedReaderFile,
    loadReaderHistory,
    recordHistoryEntry,
    removeHistoryEntry,
    updateHistoryPosition,
    type ReaderHistoryItem,
  } from "./readerHistory";
  import ReaderLookupPopup, { type LookupAnchorRect } from "./ReaderLookupPopup.svelte";
  import {
    extractSentenceAtOffset,
    stripSubtitleMetadata,
    tokenizeWithSentences,
    type TextToken,
  } from "./textParser";
  import YouTubePlayer, { type TranscriptLine } from "./YouTubePlayer.svelte";

  interface Props {
    decks: DeckWithStats[];
    onCardAdded: () => void;
    focusMode?: boolean;
    onToggleFocus?: () => void;
  }

  interface EpubBook {
    title: string;
    chapters: BookSection[];
  }

  interface ArticleBlock {
    tag: "h1" | "h2" | "h3" | "p" | "blockquote" | "li";
    text: string;
  }

  interface WebReaderResult {
    kind: "article" | "youtube";
    title: string;
    articleText: string | null;
    articleBlocks: ArticleBlock[];
    youtubeId: string | null;
    transcript: TranscriptLine[];
  }

  interface CapturedWord {
    word: string;
    ipa: string | null;
    meaning: string;
  }

  let { decks, onCardAdded, focusMode = false, onToggleFocus }: Props = $props();

  let readerFontSize = $state(17);
  let readerFontMode = $state<"serif" | "sans">("serif");
  let showCapturedPanel = $state(false);
  let capturedWords = $state<CapturedWord[]>([]);

  let articleText = $state("");
  let articleRichHtml = $state("");
  let bookTitle = $state("");
  let sections = $state<BookSection[]>([]);
  let sectionIndex = $state(0);
  let pdfSession = $state<PdfSession | null>(null);
  let pdfPageNum = $state(1);
  let pdfFitMode = $state<PdfFitMode>("fit-width");
  let pdfZoom = $state(1.25);
  let pdfCanvas = $state<HTMLCanvasElement | null>(null);
  let pdfTextLayer = $state<HTMLDivElement | null>(null);
  let pdfContainer = $state<HTMLDivElement | null>(null);
  let textContainer = $state<HTMLDivElement | null>(null);
  let youtubeContainer = $state<HTMLDivElement | null>(null);
  let readerRoot = $state<HTMLDivElement | null>(null);
  let editing = $state(false);
  let parsingFile = $state(false);
  let loadingTarget = $state("");
  let openingHistoryId = $state<string | null>(null);
  let showUrlBar = $state(false);
  let history = $state<ReaderHistoryItem[]>(loadReaderHistory());
  let activeHistoryId = $state<string | null>(null);
  let webUrl = $state("");
  let youtubeId = $state<string | null>(null);
  let youtubeTranscript = $state<TranscriptLine[]>([]);
  let articleBlocks = $state<ArticleBlock[]>([]);

  let selectedDeckId = $state("");
  let creatingDeck = $state(false);
  let newDeckName = $state("");
  let manualQuery = $state("");
  let customMeaning = $state("");
  let contextSentence = $state("");
  let selectedToken = $state<TextToken | null>(null);
  let lookupResult = $state<DictionaryEntry | null>(null);
  let lookingUp = $state(false);
  let lookupOpen = $state(false);
  let lookupAnchor = $state<LookupAnchorRect | null>(null);

  let showFindBar = $state(false);
  let findQuery = $state("");
  let findInputEl = $state<HTMLInputElement | null>(null);
  let findRanges = $state<Range[]>([]);
  let findFallbackEls = $state<HTMLElement[]>([]);
  let findMatchIndex = $state(0);

  $effect(() => {
    if (!selectedDeckId && decks.length > 0) {
      selectedDeckId = decks[0].id;
    }
  });

  const displayText = $derived(
    sections.length > 0 ? (sections[sectionIndex]?.text ?? "") : articleText,
  );
  const displayParagraphs = $derived.by(() => {
    if (articleBlocks.length > 0 && sections.length === 0) return [];
    return displayText
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
  });

  const totalItems = $derived(pdfSession ? pdfSession.numPages : sections.length);
  const currentPos = $derived(pdfSession ? pdfPageNum - 1 : sectionIndex);
  const hasActiveContent = $derived(
    editing ||
      Boolean(
        youtubeId ||
        pdfSession ||
        sections.length > 0 ||
        articleBlocks.length > 0 ||
        articleText.trim(),
      ),
  );

  async function closeActiveContent() {
    await clearPdfSession();
    bookTitle = "";
    sections = [];
    sectionIndex = 0;
    articleText = "";
    articleRichHtml = "";
    articleBlocks = [];
    youtubeId = null;
    youtubeTranscript = [];
    editing = false;
    showUrlBar = false;
    activeHistoryId = null;
    selectedToken = null;
    lookupResult = null;
    lookupOpen = false;
    lookupAnchor = null;
    closeFindBar();
  }

  function clearFindHighlights() {
    clearCssHighlights();
    for (const el of findFallbackEls) {
      el.classList.remove("reader-find-hit", "reader-find-active");
    }
    findRanges = [];
    findFallbackEls = [];
    findMatchIndex = 0;
  }

  function closeFindBar() {
    showFindBar = false;
    findQuery = "";
    clearFindHighlights();
  }

  function openFindBar() {
    showFindBar = true;
    setTimeout(() => {
      findInputEl?.focus();
      findInputEl?.select();
    }, 10);
  }

  function stepFindMatch(delta: -1 | 1) {
    if (findRanges.length === 0) return;
    const prevIdx = findMatchIndex;
    findMatchIndex = (findMatchIndex + delta + findRanges.length) % findRanges.length;
    if (supportsCssHighlights()) {
      applyCssHighlights(findRanges, findMatchIndex);
    } else {
      findFallbackEls[prevIdx]?.classList.remove("reader-find-active");
      findFallbackEls[findMatchIndex]?.classList.add("reader-find-active");
    }
    scrollRangeIntoView(findRanges[findMatchIndex]);
  }

  $effect(() => {
    const q = findQuery.trim();
    const active = showFindBar && !editing && hasActiveContent;
    void sectionIndex;
    void pdfPageNum;
    void youtubeId;

    untrack(() => clearFindHighlights());
    if (!active || q.length < 2) return;

    const timer = setTimeout(() => {
      const root = pdfSession ? pdfTextLayer : youtubeId ? youtubeContainer : textContainer;
      if (!root) return;

      const ranges = collectMatchRanges(root, q, 400);
      findRanges = ranges;
      findMatchIndex = 0;

      if (supportsCssHighlights()) {
        applyCssHighlights(ranges, 0);
      } else {
        const els: HTMLElement[] = [];
        for (const r of ranges) {
          const el =
            r.startContainer instanceof Element
              ? r.startContainer
              : r.startContainer.parentElement;
          if (el instanceof HTMLElement) {
            el.classList.add("reader-find-hit");
            els.push(el);
          }
        }
        if (els[0]) els[0].classList.add("reader-find-active");
        findFallbackEls = els;
      }

      scrollRangeIntoView(ranges[0]);
    }, 180);

    return () => clearTimeout(timer);
  });

  function loadPdfPage(pageNum: number) {
    if (!pdfSession || pageNum < 1 || pageNum > pdfSession.numPages) return;
    pdfPageNum = pageNum;
    selectedToken = null;
    lookupResult = null;
    if (pdfContainer) pdfContainer.scrollTop = 0;
    history = updateHistoryPosition(activeHistoryId, pageNum);
  }

  let pdfRenderTimer: ReturnType<typeof setTimeout> | null = null;
  let lastRenderedPdfPage = 0;

  $effect(() => {
    if (pdfSession && !editing && pdfCanvas && pdfContainer) {
      const scale = pdfFitMode === "custom" ? pdfZoom : untrack(() => pdfZoom);
      const opts = {
        scale,
        fitMode: pdfFitMode,
        containerWidth: pdfContainer.clientWidth,
        containerHeight: pdfContainer.clientHeight,
      };
      const session = pdfSession;
      const canvas = pdfCanvas;
      const textLayer = pdfTextLayer;
      const page = pdfPageNum;
      const pageChanged = page !== lastRenderedPdfPage;
      lastRenderedPdfPage = page;

      const runRender = () => {
        void session.renderPage(page, canvas, textLayer, opts).then((actualScale) => {
          if (pdfFitMode !== "custom") {
            pdfZoom = Math.round(actualScale * 100) / 100;
          }
        });
      };

      if (pdfRenderTimer) clearTimeout(pdfRenderTimer);
      if (pageChanged) {
        runRender();
      } else {
        pdfRenderTimer = setTimeout(runRender, 90);
      }
      return () => {
        if (pdfRenderTimer) {
          clearTimeout(pdfRenderTimer);
          pdfRenderTimer = null;
        }
      };
    }
    return undefined;
  });

  function extractSelectionSentence(
    range: Range | null,
    fallbackContainer: HTMLElement | null,
  ): string {
    if (!range) return "";
    const sentOf = (node: Node) =>
      (node instanceof Element ? node : node.parentElement)
        ?.closest("[data-sent]")
        ?.getAttribute("data-sent")
        ?.trim() ?? "";
    const s1 = sentOf(range.startContainer);
    const s2 = sentOf(range.endContainer);
    if (s1 && s2 && s1 !== s2) return `${s1} ${s2}`;
    if (s1 || s2) return s1 || s2;

    const startEl =
      range.startContainer instanceof Element
        ? range.startContainer
        : range.startContainer.parentElement;
    const container =
      startEl?.closest("p, h1, h2, h3, blockquote, li") ?? fallbackContainer;
    if (!container) return "";

    try {
      const pre = document.createRange();
      pre.selectNodeContents(container);
      pre.setEnd(range.startContainer, range.startOffset);
      return extractSentenceAtOffset(container.textContent ?? "", pre.toString().length);
    } catch {
      return "";
    }
  }

  function handleReaderTextSelect(e: MouseEvent | TouchEvent) {
    if (editing) return;
    const target = e.target as Node | null;
    if (!target) return;
    const inPdf = Boolean(pdfSession && pdfTextLayer?.contains(target));
    const inText = Boolean(!pdfSession && !youtubeId && textContainer?.contains(target));
    const inYt = Boolean(youtubeId && youtubeContainer?.contains(target));
    if (!inPdf && !inText && !inYt) return;

    const sel = window.getSelection();
    const rawSel = sel?.toString() ?? "";
    const cleaned = rawSel
      .replace(/-\s*\n\s*/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned || cleaned.length > 500) return;

    // In text/YouTube mode, single clicks are handled by word buttons; only intercept multi-word drag selections
    if (!inPdf && !cleaned.includes(" ")) return;

    const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
    const rect = range?.getBoundingClientRect();
    lookupAnchor =
      rect && (rect.width > 0 || rect.height > 0)
        ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
        : null;
    lookupOpen = true;
    selectedToken = null;
    manualQuery = cleaned;
    const container = inPdf ? pdfTextLayer : inYt ? youtubeContainer : textContainer;
    const sentence = extractSelectionSentence(range, container) || cleaned;
    void lookupAndSelect(cleaned, sentence);
  }

  function adjustZoom(delta: number) {
    pdfFitMode = "custom";
    pdfZoom = Math.max(0.4, Math.min(3.0, Math.round((pdfZoom + delta) * 100) / 100));
  }

  function goToPosition(idx: number) {
    if (pdfSession) {
      loadPdfPage(idx + 1);
      return;
    }
    if (idx < 0 || idx >= sections.length) return;
    sectionIndex = idx;
    selectedToken = null;
    lookupResult = null;
    if (textContainer) textContainer.scrollTop = 0;
    history = updateHistoryPosition(activeHistoryId, idx);
  }

  function handleReaderKeydown(e: KeyboardEvent) {
    if (!readerRoot || readerRoot.offsetParent === null || editing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && hasActiveContent) {
      e.preventDefault();
      openFindBar();
      return;
    }
    if (showFindBar && e.key === "Escape") {
      e.preventDefault();
      closeFindBar();
      return;
    }
    if (totalItems === 0) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === "ArrowLeft" && currentPos > 0) {
      e.preventDefault();
      goToPosition(currentPos - 1);
    } else if (e.key === "ArrowRight" && currentPos < totalItems - 1) {
      e.preventDefault();
      goToPosition(currentPos + 1);
    }
  }

  let swipeStart: { x: number; y: number } | null = null;

  function handlePageTouchStart(e: TouchEvent) {
    if (totalItems <= 1 || e.touches.length !== 1) {
      swipeStart = null;
      return;
    }
    const t = e.touches[0];
    swipeStart = { x: t.clientX, y: t.clientY };
  }

  function handlePageTouchEnd(e: TouchEvent) {
    if (!swipeStart || totalItems <= 1 || e.changedTouches.length !== 1) {
      swipeStart = null;
      return;
    }
    const t = e.changedTouches[0];
    const dx = t.clientX - swipeStart.x;
    const dy = t.clientY - swipeStart.y;
    swipeStart = null;

    if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if ((window.getSelection()?.toString().trim().length ?? 0) > 0) return;

    if (pdfSession && pdfContainer && pdfContainer.scrollWidth > pdfContainer.clientWidth + 4) {
      const atLeftEdge = pdfContainer.scrollLeft <= 2;
      const atRightEdge =
        pdfContainer.scrollLeft + pdfContainer.clientWidth >= pdfContainer.scrollWidth - 2;
      if (dx > 0 && !atLeftEdge) return;
      if (dx < 0 && !atRightEdge) return;
    }

    if (dx < 0 && currentPos < totalItems - 1) {
      goToPosition(currentPos + 1);
    } else if (dx > 0 && currentPos > 0) {
      goToPosition(currentPos - 1);
    }
  }

  async function handleQuickCreateDeck(e: Event) {
    e.preventDefault();
    const name = newDeckName.trim();
    if (!name) return;
    try {
      const created = await decksApi.create({ name });
      newDeckName = "";
      creatingDeck = false;
      selectedDeckId = created.id;
      toast.success(`Đã tạo bộ thẻ "${created.name}"!`);
      onCardAdded();
    } catch (err) {
      toast.error(err);
    }
  }

  async function lookupAndSelect(word: string, sentence?: string) {
    const clean = word.trim();
    if (!clean) return;
    lookingUp = true;
    lookupResult = null;
    customMeaning = "";
    try {
      const res = await dictionaryApi.lookup(clean);
      lookupResult = res;
      customMeaning = res.meaningVi ?? res.meaningEn ?? "";
      contextSentence = sentence ?? res.exampleSentence ?? "";
    } catch (err) {
      toast.error(err);
      if (sentence) contextSentence = sentence;
    } finally {
      lookingUp = false;
    }
  }

  async function handleWordClick(tok: TextToken, rect?: DOMRect) {
    if (!tok.isWord) return;
    selectedToken = tok;
    manualQuery = tok.text;
    lookupAnchor = rect
      ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
      : null;
    lookupOpen = true;
    await lookupAndSelect(tok.text, tok.sentence);
  }

  function handleTextContainerClick(e: MouseEvent) {
    if (editing) return;
    if ((window.getSelection()?.toString().trim().length ?? 0) > 0) return;
    const target = e.target as HTMLElement | null;
    const wordEl = target?.closest("[data-reader-word='true']") as HTMLElement | null;
    if (!wordEl) return;
    const text = wordEl.dataset.word ?? "";
    const sentence = wordEl.dataset.sent ?? "";
    if (!text) return;
    void handleWordClick({ text, isWord: true, sentence }, wordEl.getBoundingClientRect());
  }

  function openManualLookup() {
    lookupAnchor = null;
    lookupOpen = true;
  }

  async function handleManualSearch(e: Event) {
    e.preventDefault();
    selectedToken = null;
    await lookupAndSelect(manualQuery);
  }

  async function handleSaveWithContext() {
    const targetWord = (lookupResult?.word ?? manualQuery).trim();
    if (!targetWord || !selectedDeckId) return;
    const meaning =
      customMeaning.trim() || lookupResult?.meaningVi || lookupResult?.meaningEn || targetWord;
    try {
      await notesApi.create({
        deckId: selectedDeckId,
        noteType: "vocab",
        word: targetWord,
        ipa: lookupResult?.ipa ?? undefined,
        meaning,
        exampleSentence: contextSentence.trim() || undefined,
      });
      if (!capturedWords.some((c) => c.word.toLowerCase() === targetWord.toLowerCase())) {
        capturedWords = [
          { word: targetWord, ipa: lookupResult?.ipa ?? null, meaning },
          ...capturedWords,
        ];
      }
      toast.success(t("notes.addedToast", { word: targetWord, deck: "" }).replace("  !", "!"));
      onCardAdded();
    } catch (err) {
      toast.error(err);
    }
  }

  async function saveCustomTextToHistory() {
    const plain = stripHtmlToText(articleRichHtml || articleText).trim();
    if (!plain || sections.length > 0 || pdfSession || youtubeId || articleBlocks.length > 0) return;
    const payload = hasRichFormatting(articleRichHtml)
      ? sanitizeRichHtml(articleRichHtml)
      : plain;
    const firstLine = plain.split(/\n/)[0]?.trim().slice(0, 48) || "Văn bản tùy chỉnh";
    const fileName =
      activeHistoryId && history.find((h) => h.id === activeHistoryId)?.fileName
        ? history.find((h) => h.id === activeHistoryId)!.fileName!
        : `custom_${Date.now()}.html`;
    const buf = new TextEncoder().encode(payload).buffer;
    const saved = await recordHistoryEntry(
      {
        kind: "text",
        title: firstLine,
        subtitle: t("reader.srcText"),
        fileName,
      },
      buf,
    );
    activeHistoryId = saved.item.id;
    history = saved.items;
    bookTitle = firstLine;
  }

  function toggleEditMode() {
    if (!editing && !articleRichHtml && articleText) {
      articleRichHtml = articleText.replace(/\n/g, "<br>");
    } else if (editing) {
      void saveCustomTextToHistory();
    }
    editing = !editing;
  }

  let scrollSaveTimer: ReturnType<typeof setTimeout> | null = null;
  function handleTextScroll() {
    if (
      !textContainer ||
      !activeHistoryId ||
      editing ||
      pdfSession ||
      youtubeId ||
      sections.length > 0
    ) {
      return;
    }
    const pos = Math.round(textContainer.scrollTop);
    if (scrollSaveTimer) clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(() => {
      history = updateHistoryPosition(activeHistoryId, pos);
    }, 350);
  }

  $effect(() => {
    if (editing) {
      articleText = stripHtmlToText(articleRichHtml);
    }
  });

  function buildInteractiveRichHtml(richHtml: string): string {
    if (typeof DOMParser === "undefined") return "";
    const clean = sanitizeRichHtml(richHtml);
    if (!clean) return "";
    const doc = new DOMParser().parseFromString(clean, "text/html");
    const fullText = doc.body.textContent ?? "";
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let cur = walker.nextNode();
    while (cur) {
      textNodes.push(cur as Text);
      cur = walker.nextNode();
    }

    let runningOffset = 0;
    for (const node of textNodes) {
      const val = node.nodeValue ?? "";
      const nodeStart = runningOffset;
      runningOffset += val.length;
      if (!/[A-Za-z]/.test(val)) continue;

      const frag = doc.createDocumentFragment();
      const parts = val.split(/([A-Za-z][A-Za-z'-]*)/g);
      let localOffset = 0;
      for (const part of parts) {
        if (!part) continue;
        if (/^[A-Za-z][A-Za-z'-]*$/.test(part)) {
          const span = doc.createElement("span");
          span.dataset.readerWord = "true";
          span.dataset.word = part;
          span.dataset.sent = extractSentenceAtOffset(fullText, nodeStart + localOffset);
          span.className =
            "cursor-pointer select-text rounded px-0.5 transition hover:bg-amber-soft hover:text-ink";
          span.textContent = part;
          frag.appendChild(span);
        } else {
          frag.appendChild(doc.createTextNode(part));
        }
        localOffset += part.length;
      }
      node.parentNode?.replaceChild(frag, node);
    }
    return doc.body.innerHTML;
  }

  const formattedReaderHtml = $derived.by(() => {
    if (editing || articleBlocks.length > 0 || sections.length > 0) return "";
    if (!hasRichFormatting(articleRichHtml)) return "";
    return buildInteractiveRichHtml(articleRichHtml);
  });

  async function handlePasteClipboard() {
    try {
      const clip = await invokeCmd<string>("read_clipboard_text");
      if (clip?.trim()) {
        const trimmed = clip.trim();
        articleText = trimmed;
        articleRichHtml = trimmed.replace(/\n/g, "<br>");
        return;
      }
    } catch {
      // Fallback to browser clipboard API
    }
    try {
      const clip = await navigator.clipboard.readText();
      if (clip?.trim()) {
        const trimmed = clip.trim();
        articleText = trimmed;
        articleRichHtml = trimmed.replace(/\n/g, "<br>");
      }
    } catch {
      // Ignore clipboard permission errors
    }
  }

  async function clearPdfSession() {
    if (pdfSession) {
      await pdfSession.destroy();
      pdfSession = null;
    }
  }

  async function openUrlTarget(target: string, label?: string, restoreScroll?: number) {
    if (!target || parsingFile) return;

    parsingFile = true;
    loadingTarget = label || target;
    editing = false;
    await clearPdfSession();
    sections = [];
    youtubeId = null;
    youtubeTranscript = [];
    articleText = "";
    articleRichHtml = "";
    articleBlocks = [];

    try {
      const res = await invokeCmd<WebReaderResult>("load_reader_url", { url: target });
      bookTitle = res.title;
      if (res.kind === "youtube" && res.youtubeId) {
        youtubeId = res.youtubeId;
        youtubeTranscript = res.transcript;
      } else {
        articleText = res.articleText ?? "";
        articleBlocks = res.articleBlocks ?? [];
      }
      const saved = await recordHistoryEntry({
        kind: res.kind === "youtube" ? "youtube" : "article",
        title: res.title,
        subtitle: target,
        url: target,
        lastPos: restoreScroll,
      });
      activeHistoryId = saved.item.id;
      history = saved.items;
      webUrl = target;
      showUrlBar = false;
      if (restoreScroll && restoreScroll > 0 && res.kind !== "youtube") {
        setTimeout(() => {
          if (textContainer) textContainer.scrollTop = restoreScroll;
        }, 60);
      }
    } catch (err) {
      toast.error(err);
    } finally {
      parsingFile = false;
      loadingTarget = "";
      openingHistoryId = null;
    }
  }

  async function handleLoadUrl(e: Event) {
    e.preventDefault();
    await openUrlTarget(webUrl.trim());
  }

  async function openFileBuffer(
    fileName: string,
    buffer: ArrayBuffer,
    restorePos?: number,
    cacheInHistory = true,
  ) {
    parsingFile = true;
    loadingTarget = fileName;
    editing = false;
    youtubeId = null;
    youtubeTranscript = [];
    articleText = "";
    articleRichHtml = "";
    articleBlocks = [];
    await clearPdfSession();

    try {
      const lower = fileName.toLowerCase();
      let kind: ReaderHistoryItem["kind"] = "text";
      let title = fileName;
      let startPos = restorePos ?? 0;

      if (lower.endsWith(".epub")) {
        kind = "epub";
        const bytes = Array.from(new Uint8Array(buffer));
        const book = await invokeCmd<EpubBook>("parse_epub", { bytes });
        title = book.title || fileName;
        bookTitle = title;
        sections = book.chapters;
        sectionIndex = Math.min(
          Math.max(0, restorePos ?? 0),
          Math.max(0, book.chapters.length - 1),
        );
        startPos = sectionIndex;
      } else if (lower.endsWith(".pdf")) {
        kind = "pdf";
        // Clone buffer before pdf.js transfers/detaches it to a worker
        const session = await openPdfSession(buffer.slice(0));
        pdfSession = session;
        sections = [];
        title = fileName.replace(/\.pdf$/i, "");
        bookTitle = title;
        const page = Math.min(Math.max(1, restorePos ?? 1), session.numPages);
        startPos = page;
        loadPdfPage(page);
      } else {
        kind = "text";
        const raw = new TextDecoder().decode(buffer);
        const isSub = /\.(srt|vtt)$/i.test(lower);
        if (!isSub && hasRichFormatting(raw)) {
          const clean = sanitizeRichHtml(raw);
          articleRichHtml = clean;
          articleText = stripHtmlToText(clean);
          const firstLine = articleText.split(/\n/)[0]?.trim().slice(0, 48);
          title = firstLine || fileName;
        } else {
          articleText = isSub ? stripSubtitleMetadata(raw) : raw;
          title = fileName;
        }
        bookTitle = title;
        sections = [];
        if (restorePos && restorePos > 0) {
          setTimeout(() => {
            if (textContainer) textContainer.scrollTop = restorePos;
          }, 60);
        }
      }

      if (cacheInHistory) {
        const saved = await recordHistoryEntry(
          {
            kind,
            title,
            subtitle: fileName,
            fileName,
            lastPos: kind === "pdf" || kind === "epub" ? startPos : undefined,
          },
          buffer,
        );
        activeHistoryId = saved.item.id;
        history = saved.items;
      }
    } catch (err) {
      toast.error(err);
    } finally {
      parsingFile = false;
      loadingTarget = "";
      openingHistoryId = null;
    }
  }

  async function handleFileUpload(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      await openFileBuffer(file.name, buffer);
    } finally {
      input.value = "";
    }
  }

  async function handleOpenHistoryItem(item: ReaderHistoryItem) {
    openingHistoryId = item.id;
    if (item.url) {
      await openUrlTarget(item.url, item.title, item.lastPos);
      return;
    }
    if (item.fileName) {
      const cached = await loadCachedReaderFile(item.id);
      if (!cached) {
        openingHistoryId = null;
        toast.error(`Không tìm thấy cache cho "${item.title}". Vui lòng chọn lại file từ máy.`);
        return;
      }
      activeHistoryId = item.id;
      await openFileBuffer(item.fileName, cached, item.lastPos, false);
    }
  }

  async function handleDeleteHistoryItem(id: string) {
    history = await removeHistoryEntry(id);
    if (activeHistoryId === id) activeHistoryId = null;
  }

  async function handleClearHistory() {
    history = await clearAllHistory();
    activeHistoryId = null;
  }

  onDestroy(() => {
    void clearPdfSession();
  });
</script>

<svelte:window
  onmouseup={handleReaderTextSelect}
  ontouchend={handleReaderTextSelect}
  onkeydown={handleReaderKeydown}
/>

{#if !hasActiveContent}
  <ReaderHome
    bind:webUrl
    {parsingFile}
    {loadingTarget}
    {openingHistoryId}
    {history}
    onLoadUrl={handleLoadUrl}
    onFileUpload={handleFileUpload}
    onStartPasteText={() => {
      bookTitle = "Văn bản tùy chỉnh";
      articleRichHtml = "";
      editing = true;
    }}
    onOpenHistoryItem={handleOpenHistoryItem}
    onDeleteHistoryItem={handleDeleteHistoryItem}
    onClearHistory={handleClearHistory}
  />
{:else}
  <div bind:this={readerRoot} class="flex w-full flex-col space-y-2.5">
    <div class="flex flex-col space-y-2.5">
      <!-- Unified Compact Reader Toolbar -->
      <div
        class="flex flex-wrap items-center justify-between gap-1.5 rounded-2xl border border-line bg-surface px-3 py-2 text-xs shadow-card"
      >
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onclick={closeActiveContent}
            title={t("reader.backToHub")}
            class="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line bg-subtle p-1.5 text-ink hover:border-primary/40 hover:text-primary"
          >
            <ArrowLeft class="h-3.5 w-3.5" />
          </button>
          <h2
            class="truncate text-xs font-bold text-ink {totalItems > 0 ? 'hidden sm:block' : ''}"
          >
            {bookTitle || t("reader.title")}
          </h2>
        </div>

        <div class="flex flex-wrap items-center gap-1">
          {#if totalItems > 0}
            {@const pageTotal = pdfSession?.numPages ?? 0}
            <div class="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPos === 0}
                onclick={() => goToPosition(currentPos - 1)}
                title={t("reader.prevPos")}
                class="rounded-xl border border-line bg-subtle p-1 text-ink hover:bg-primary-soft disabled:opacity-40"
              >
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>

              {#if pdfSession}
                <div
                  class="flex items-center gap-1 rounded-xl border border-line bg-subtle px-1.5 py-0.5"
                >
                  <input
                    type="number"
                    min="1"
                    max={pageTotal}
                    value={currentPos + 1}
                    onchange={(e) => {
                      const val = Number((e.currentTarget as HTMLInputElement).value);
                      if (Number.isFinite(val)) {
                        goToPosition(Math.max(0, Math.min(pageTotal - 1, val - 1)));
                      }
                    }}
                    class="w-11 rounded bg-surface px-1 py-0.5 text-center font-mono text-[11px] font-semibold text-ink focus:outline-none"
                  />
                  <span class="pr-0.5 font-mono text-[11px] text-muted">/ {pageTotal}</span>
                </div>
              {:else}
                <Select
                  options={sections.map((s, idx) => ({ value: String(idx), label: s.title }))}
                  bind:value={() => String(currentPos), (v) => goToPosition(Number(v))}
                  class="w-24 sm:w-36"
                />
              {/if}

              <button
                type="button"
                disabled={currentPos >= totalItems - 1}
                onclick={() => goToPosition(currentPos + 1)}
                title={t("reader.nextPos")}
                class="rounded-xl border border-line bg-subtle p-1 text-ink hover:bg-primary-soft disabled:opacity-40"
              >
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </div>
          {/if}

          {#if pdfSession}
            <div class="flex items-center gap-0.5 border-l border-line pl-1.5">
              <button
                type="button"
                onclick={() => adjustZoom(-0.15)}
                title={t("reader.zoomOut")}
                class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
              >
                <ZoomOut class="h-3.5 w-3.5" />
              </button>
              <span class="min-w-9 text-center font-mono text-[11px] font-semibold text-ink">
                {Math.round(pdfZoom * 100)}%
              </span>
              <button
                type="button"
                onclick={() => adjustZoom(0.15)}
                title={t("reader.zoomIn")}
                class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
              >
                <ZoomIn class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onclick={() => (pdfFitMode = "fit-width")}
                title={t("reader.fitWidth")}
                class="rounded-lg p-1 transition {pdfFitMode === 'fit-width'
                  ? 'bg-primary-soft text-primary'
                  : 'text-muted hover:bg-subtle hover:text-ink'}"
              >
                <MoveHorizontal class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onclick={() => (pdfFitMode = "fit-page")}
                title={t("reader.fitPage")}
                class="rounded-lg p-1 transition {pdfFitMode === 'fit-page'
                  ? 'bg-primary-soft text-primary'
                  : 'text-muted hover:bg-subtle hover:text-ink'}"
              >
                <Maximize2 class="h-3.5 w-3.5" />
              </button>
            </div>
          {:else if !youtubeId && !editing}
            <div class="hidden items-center gap-0.5 border-l border-line pl-1.5 sm:flex">
              <button
                type="button"
                onclick={() => (readerFontSize = Math.max(14, readerFontSize - 1))}
                class="rounded-lg px-1.5 py-1 font-mono text-[11px] font-semibold text-muted hover:bg-subtle hover:text-ink"
              >
                A-
              </button>
              <button
                type="button"
                onclick={() => (readerFontSize = Math.min(24, readerFontSize + 1))}
                class="rounded-lg px-1.5 py-1 font-mono text-[11px] font-semibold text-muted hover:bg-subtle hover:text-ink"
              >
                A+
              </button>
              <button
                type="button"
                onclick={() => (readerFontMode = readerFontMode === "serif" ? "sans" : "serif")}
                class="rounded-lg border border-line bg-subtle px-2 py-0.5 text-[11px] font-semibold text-ink hover:border-primary/40"
              >
                {readerFontMode === "serif" ? "Serif" : "Sans"}
              </button>
            </div>
          {/if}

          <div class="flex items-center gap-1 border-l border-line pl-1.5">
            <button
              type="button"
              onclick={openManualLookup}
              class="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 font-semibold transition {lookupOpen
                ? 'border-primary/40 bg-primary-soft text-primary'
                : 'border-line bg-surface text-ink hover:bg-subtle'}"
            >
              <Search class="h-3.5 w-3.5" />
              <span class="hidden md:inline">{t("reader.lookupBtn")}</span>
            </button>
            <button
              type="button"
              onclick={() => (showFindBar ? closeFindBar() : openFindBar())}
              title={t("reader.findInDoc")}
              class="rounded-xl border p-1.5 transition {showFindBar
                ? 'border-primary/40 bg-primary-soft text-primary'
                : 'border-line bg-subtle text-muted hover:text-ink'}"
            >
              <Search class="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onclick={() => (showCapturedPanel = !showCapturedPanel)}
              class="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 font-semibold transition {showCapturedPanel
                ? 'border-teal/40 bg-teal-soft text-teal'
                : 'border-line bg-surface text-ink hover:bg-subtle'}"
            >
              <Bookmark class="h-3.5 w-3.5" />
              <span class="hidden lg:inline">
                {t("reader.capturedWords", { count: capturedWords.length })}
              </span>
              {#if capturedWords.length > 0}
                <span class="rounded-full bg-teal-soft px-1.5 font-mono text-[10px] text-teal lg:hidden">
                  {capturedWords.length}
                </span>
              {/if}
            </button>
            <button
              type="button"
              onclick={() => (showUrlBar = !showUrlBar)}
              class="inline-flex items-center gap-1 rounded-xl border p-1.5 font-semibold transition lg:px-2.5 lg:py-1 {showUrlBar
                ? 'border-primary/40 bg-primary-soft text-primary'
                : 'border-line bg-surface text-ink hover:bg-subtle'}"
            >
              <Globe class="h-3.5 w-3.5" />
              <span class="hidden lg:inline">URL</span>
            </button>
            <label
              class="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-line bg-surface p-1.5 font-semibold text-ink hover:bg-subtle lg:px-2.5 lg:py-1"
            >
              <Upload class="h-3.5 w-3.5" />
              <span class="hidden lg:inline">{parsingFile ? "..." : "File"}</span>
              <input
                type="file"
                accept=".epub,.pdf,.txt,.md,.srt,.vtt"
                onchange={handleFileUpload}
                class="hidden"
              />
            </label>
            {#if !youtubeId && !pdfSession && sections.length === 0 && articleBlocks.length === 0}
              <button
                type="button"
                onclick={toggleEditMode}
                class="rounded-xl border border-line bg-surface px-2.5 py-1 font-semibold text-ink hover:bg-subtle"
              >
                {editing ? t("reader.readMode") : t("reader.editMode")}
              </button>
            {/if}
            {#if onToggleFocus}
              <button
                type="button"
                onclick={onToggleFocus}
                title={t("reader.focusMode")}
                class="hidden items-center gap-1 rounded-xl border px-2.5 py-1 font-semibold transition md:inline-flex {focusMode
                  ? 'border-primary/40 bg-primary-soft text-primary'
                  : 'border-line bg-surface text-ink hover:bg-subtle'}"
              >
                {#if focusMode}
                  <Minimize2 class="h-3.5 w-3.5" />
                {:else}
                  <Maximize2 class="h-3.5 w-3.5" />
                {/if}
                <span>{t("reader.focusMode")}</span>
              </button>
            {/if}
          </div>
        </div>
      </div>

      {#if showFindBar && !editing}
        <div
          class="flex flex-wrap items-center gap-2 rounded-2xl border border-primary/30 bg-surface px-3 py-2 text-xs shadow-card"
        >
          <Search class="h-3.5 w-3.5 shrink-0 text-primary" />
          <input
            bind:this={findInputEl}
            type="text"
            bind:value={findQuery}
            placeholder={t("reader.findPlaceholder")}
            onkeydown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                stepFindMatch(e.shiftKey ? -1 : 1);
              }
            }}
            class="min-w-40 flex-1 bg-transparent text-xs text-ink placeholder-subtle-ink focus:outline-none"
          />
          <span class="font-mono text-[11px] text-muted">
            {findRanges.length > 0 ? `${findMatchIndex + 1} / ${findRanges.length}` : "0 / 0"}
          </span>
          <button
            type="button"
            disabled={findRanges.length === 0}
            onclick={() => stepFindMatch(-1)}
            class="rounded-lg border border-line bg-subtle p-1 text-ink hover:bg-primary-soft disabled:opacity-40"
          >
            <ChevronUp class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={findRanges.length === 0}
            onclick={() => stepFindMatch(1)}
            class="rounded-lg border border-line bg-subtle p-1 text-ink hover:bg-primary-soft disabled:opacity-40"
          >
            <ChevronDown class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onclick={closeFindBar}
            title={t("common.close")}
            class="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>
      {/if}

      {#if showUrlBar}
        <form
          onsubmit={handleLoadUrl}
          class="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 shadow-card"
        >
          <Globe class="h-4 w-4 shrink-0 text-primary" />
          <input
            type="url"
            bind:value={webUrl}
            placeholder={t("reader.urlPlaceholder")}
            class="flex-1 bg-transparent text-xs text-ink placeholder-subtle-ink focus:outline-none"
          />
          <button
            type="submit"
            disabled={parsingFile || !webUrl.trim()}
            class="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-fg hover:bg-primary-hover disabled:opacity-40"
          >
            {parsingFile ? t("reader.opening") : t("reader.openUrl")}
          </button>
        </form>
      {/if}

      {#if parsingFile}
        <div
          class="flex items-center gap-2.5 rounded-xl border border-primary/30 bg-primary-soft px-3 py-2 text-xs text-primary"
        >
          <Loader2 class="h-4 w-4 shrink-0 animate-spin" />
          <span class="truncate">{t("reader.loadingTarget", { target: loadingTarget })}</span>
        </div>
      {/if}

      <div class="grid gap-3 {showCapturedPanel ? 'lg:grid-cols-[1fr_280px]' : ''}">
        <div>
          {#if editing}
            <div class="space-y-2">
              <div class="flex justify-end">
                <button
                  type="button"
                  onclick={handlePasteClipboard}
                  class="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40"
                >
                  <ClipboardPaste class="h-3.5 w-3.5 text-primary" />
                  {t("reader.pasteClipboard")}
                </button>
              </div>
              <RichTextEditor
                bind:value={articleRichHtml}
                placeholder={t("reader.pastePlaceholder")}
                class="shadow-card"
              />
            </div>
          {:else if youtubeId}
            <div bind:this={youtubeContainer}>
              <YouTubePlayer
                videoId={youtubeId}
                transcript={youtubeTranscript}
                selectedWord={selectedToken?.text ?? ""}
                onWordClick={handleWordClick}
              />
            </div>
          {:else}
            <div
              class="relative"
              role="presentation"
              ontouchstart={handlePageTouchStart}
              ontouchend={handlePageTouchEnd}
            >
              {#if pdfSession}
                <div
                  bind:this={pdfContainer}
                  class="flex h-[calc(100dvh-10rem)] items-start justify-center overflow-auto rounded-2xl border border-line bg-subtle p-2 shadow-card sm:p-4 md:h-[calc(100vh-8rem)]"
                >
                  <div class="relative inline-block shadow-elevated">
                    <canvas bind:this={pdfCanvas} class="block rounded-lg"></canvas>
                    <div bind:this={pdfTextLayer} class="textLayer"></div>
                  </div>
                </div>
              {:else}
                {#snippet renderTokens(tokenList: TextToken[])}
                  {#each tokenList as tok, tIdx (tIdx)}
                    {#if tok.isWord}
                      <span
                        data-reader-word="true"
                        data-word={tok.text}
                        data-sent={tok.sentence}
                        class="cursor-pointer select-text rounded px-0.5 transition hover:bg-amber-soft hover:text-ink {selectedToken?.text ===
                        tok.text
                          ? 'bg-primary-soft text-primary font-semibold'
                          : ''}"
                      >
                        {tok.text}
                      </span>
                    {:else}
                      {tok.text}
                    {/if}
                  {/each}
                {/snippet}

                <div
                  bind:this={textContainer}
                  role="presentation"
                  onclick={handleTextContainerClick}
                  onscroll={handleTextScroll}
                  style={`font-size: ${readerFontSize}px;`}
                  class="{readerFontMode === 'serif'
                    ? 'font-serif-reading'
                    : ''} h-[calc(100dvh-10rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 leading-8 text-ink shadow-card sm:p-10 md:h-[calc(100vh-8rem)]"
                >
                  {#if articleBlocks.length > 0 && sections.length === 0}
                    <article class="reader-article mx-auto max-w-3xl space-y-4">
                      {#each articleBlocks as block, bIdx (bIdx)}
                        {@const blockTokens = tokenizeWithSentences(block.text)}
                        {#if block.tag === "h1"}
                          <h1 class="text-2xl leading-snug font-bold text-ink">
                            {@render renderTokens(blockTokens)}
                          </h1>
                        {:else if block.tag === "h2"}
                          <h2 class="mt-6 border-b border-line pb-1.5 text-xl font-bold text-ink">
                            {@render renderTokens(blockTokens)}
                          </h2>
                        {:else if block.tag === "h3"}
                          <h3 class="mt-4 text-lg font-bold text-ink">
                            {@render renderTokens(blockTokens)}
                          </h3>
                        {:else if block.tag === "blockquote"}
                          <blockquote class="border-l-2 border-primary pl-4 text-muted italic">
                            {@render renderTokens(blockTokens)}
                          </blockquote>
                        {:else if block.tag === "li"}
                          <div class="flex gap-2.5 pl-3">
                            <span class="mt-0.5 text-primary">•</span>
                            <div class="flex-1">{@render renderTokens(blockTokens)}</div>
                          </div>
                        {:else}
                          <p class="leading-8 text-ink">
                            {@render renderTokens(blockTokens)}
                          </p>
                        {/if}
                      {/each}
                    </article>
                  {:else if formattedReaderHtml}
                    <div class="reader-article mx-auto max-w-3xl leading-8 whitespace-pre-wrap">
                      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                      {@html formattedReaderHtml}
                    </div>
                  {:else}
                    <div class="reader-article mx-auto max-w-3xl space-y-3">
                      {#each displayParagraphs as para, pIdx (pIdx)}
                        {@const paraTokens = tokenizeWithSentences(para)}
                        <p class="leading-8 text-ink">
                          {@render renderTokens(paraTokens)}
                        </p>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/if}

              {#if totalItems > 1}
                {#if currentPos > 0}
                  <button
                    type="button"
                    onclick={() => goToPosition(currentPos - 1)}
                    aria-label={t("reader.prevPos")}
                    class="absolute top-1/2 left-2 z-20 -translate-y-1/2 rounded-full border border-line bg-elevated/90 p-2 text-ink opacity-75 shadow-elevated backdrop-blur-sm transition hover:border-primary hover:bg-primary hover:text-primary-fg hover:opacity-100 active:scale-95 sm:left-3 sm:p-2.5"
                  >
                    <ChevronLeft class="h-4 w-4 sm:h-5 sm:w-5" />
                  </button>
                {/if}
                {#if currentPos < totalItems - 1}
                  <button
                    type="button"
                    onclick={() => goToPosition(currentPos + 1)}
                    aria-label={t("reader.nextPos")}
                    class="absolute top-1/2 right-2 z-20 -translate-y-1/2 rounded-full border border-line bg-elevated/90 p-2 text-ink opacity-75 shadow-elevated backdrop-blur-sm transition hover:border-primary hover:bg-primary hover:text-primary-fg hover:opacity-100 active:scale-95 sm:right-3 sm:p-2.5"
                  >
                    <ChevronRight class="h-4 w-4 sm:h-5 sm:w-5" />
                  </button>
                {/if}
              {/if}
            </div>
          {/if}
        </div>

        {#if showCapturedPanel}
          <aside
            class="flex max-h-[calc(100vh-8rem)] flex-col rounded-2xl border border-line bg-surface p-4 shadow-card"
          >
            <h3 class="text-xs font-bold tracking-wider text-ink uppercase">
              {t("reader.capturedWords", { count: capturedWords.length })}
            </h3>
            {#if capturedWords.length === 0}
              <p class="mt-4 text-xs leading-relaxed text-muted">{t("reader.capturedEmpty")}</p>
            {:else}
              <div class="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
                {#each capturedWords as cw (cw.word)}
                  <div class="rounded-xl border border-line-subtle bg-subtle p-2.5 text-xs">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-bold text-ink">{cw.word}</span>
                      <button
                        type="button"
                        onclick={() => playWordAudio(cw.word)}
                        class="rounded p-1 text-muted hover:text-primary"
                      >
                        <Volume2 class="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {#if cw.ipa}
                      <p class="font-mono text-[10px] text-primary">{cw.ipa}</p>
                    {/if}
                    <p class="mt-0.5 text-[11px] font-medium text-teal">{cw.meaning}</p>
                  </div>
                {/each}
              </div>
            {/if}
          </aside>
        {/if}
      </div>
    </div>

    <ReaderLookupPopup
      open={lookupOpen}
      anchorRect={lookupAnchor}
      {decks}
      bind:selectedDeckId
      bind:creatingDeck
      bind:newDeckName
      bind:manualQuery
      {lookingUp}
      {lookupResult}
      bind:customMeaning
      bind:contextSentence
      onQuickCreateDeck={handleQuickCreateDeck}
      onManualSearch={handleManualSearch}
      onSaveWithContext={handleSaveWithContext}
      onClose={() => (lookupOpen = false)}
    />
  </div>
{/if}
