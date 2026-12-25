(function () {
  'use strict';

  var root = document.documentElement;
  var THEME_KEY = 'hx-theme';
  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  /* Applies the saved or system theme as soon as the deferred script runs. */
  (function initTheme() {
    var stored = null;
    try {
      stored = localStorage.getItem(THEME_KEY);
    } catch (error) {
      stored = null;
    }
    var theme = stored === 'dark' || stored === 'light'
      ? stored
      : (darkQuery.matches ? 'dark' : 'light');
    root.setAttribute('data-theme', theme);
  })();

  /* ------------------------------------------------------------------
   * Configuration
   * ------------------------------------------------------------------ */
  var LANGUAGES = [
    { code: 'en', name: 'English' },
    { code: 'id', name: 'Indonesian' },
    { code: 'ar', name: 'Arabic' },
    { code: 'zh-CN', name: 'Chinese (Simplified)' },
    { code: 'zh-TW', name: 'Chinese (Traditional)' },
    { code: 'nl', name: 'Dutch' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'hi', name: 'Hindi' },
    { code: 'it', name: 'Italian' },
    { code: 'ja', name: 'Japanese' },
    { code: 'ko', name: 'Korean' },
    { code: 'ms', name: 'Malay' },
    { code: 'pl', name: 'Polish' },
    { code: 'pt', name: 'Portuguese' },
    { code: 'ru', name: 'Russian' },
    { code: 'es', name: 'Spanish' },
    { code: 'sv', name: 'Swedish' },
    { code: 'th', name: 'Thai' },
    { code: 'tr', name: 'Turkish' },
    { code: 'uk', name: 'Ukrainian' },
    { code: 'vi', name: 'Vietnamese' }
  ];

  var AUTO_LANGUAGE = { code: 'auto', name: 'Auto detect' };
  var MAX_CHARS = 5000;
  var NEAR_LIMIT = 4500;
  var COPY_FEEDBACK_DELAY = 1800;

  /* MyMemory Translation API
   * - Public GET endpoint, CORS enabled, no key required for anonymous use.
   * - "auto" is not accepted by the API; auto detection uses "Autodetect".
   * - Measured query limit is 500 characters (code points); 480 leaves margin.
   * - Anonymous quota: 5,000 characters per day per IP (see MyMemory usage limits).
   */
  var API_ENDPOINT = 'https://api.mymemory.translated.net/get';
  var API_AUTO_CODE = 'Autodetect';
  var MAX_QUERY_CHARS = 480;
  var REQUEST_TIMEOUT_MS = 20000;
  var DETECTED_CODE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/;

  var state = {
    source: 'auto',
    target: 'en',
    result: '',
    status: 'empty',
    error: null,
    detected: ''
  };

  var activeRun = null;
  var copyTimer = null;

  /* ------------------------------------------------------------------
   * Element references
   * ------------------------------------------------------------------ */
  var themeToggle = document.getElementById('themeToggle');
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  var sourceSelectRoot = document.getElementById('sourceSelect');
  var targetSelectRoot = document.getElementById('targetSelect');
  var swapBtn = document.getElementById('swapBtn');

  var sourceText = document.getElementById('sourceText');
  var sourceError = document.getElementById('sourceError');
  var sourceErrorText = document.getElementById('sourceErrorText');
  var charCount = document.getElementById('charCount');
  var clearSourceBtn = document.getElementById('clearSourceBtn');
  var translateBtn = document.getElementById('translateBtn');
  var translateBtnLabel = document.getElementById('translateBtnLabel');

  var output = document.getElementById('output');
  var outputText = document.getElementById('outputText');
  var copyBtn = document.getElementById('copyBtn');
  var copyLabel = document.getElementById('copyLabel');
  var clearResultBtn = document.getElementById('clearResultBtn');
  var loadingTitle = document.getElementById('loadingTitle');
  var loadingDesc = document.getElementById('loadingDesc');
  var translateProgress = document.getElementById('translateProgress');
  var progressBar = document.getElementById('progressBar');
  var outputErrorTitle = document.getElementById('outputErrorTitle');
  var outputErrorDesc = document.getElementById('outputErrorDesc');
  var retryBtn = document.getElementById('retryBtn');
  var resultNote = document.getElementById('resultNote');

  /* ------------------------------------------------------------------
   * Custom language select (accessible listbox)
   * ------------------------------------------------------------------ */
  var selectControllers = [];

  function createSelect(rootEl, options) {
    var trigger = rootEl.querySelector('.select-trigger');
    var valueEl = rootEl.querySelector('.select-value');
    var menu = rootEl.querySelector('.select-menu');
    var idBase = rootEl.id;

    var items = options.includeAuto ? [AUTO_LANGUAGE].concat(LANGUAGES) : LANGUAGES.slice();
    var value = options.initial;
    var activeIndex = 0;
    var listItems = [];

    items.forEach(function (language) {
      var li = document.createElement('li');
      li.className = 'select-option';
      li.id = idBase + '-opt-' + language.code;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      li.dataset.code = language.code;
      var optionLabel = document.createElement('span');
      optionLabel.textContent = language.name;
      var optionCheck = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      optionCheck.setAttribute('class', 'option-check');
      optionCheck.setAttribute('viewBox', '0 0 24 24');
      optionCheck.setAttribute('aria-hidden', 'true');
      optionCheck.setAttribute('focusable', 'false');
      var optionUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      optionUse.setAttribute('href', '#i-check');
      optionCheck.appendChild(optionUse);
      li.appendChild(optionLabel);
      li.appendChild(optionCheck);
      menu.appendChild(li);
      listItems.push(li);
    });

    function isOpen() {
      return !menu.hidden;
    }

    function updateActive(scrollIntoView) {
      listItems.forEach(function (li, index) {
        li.classList.toggle('is-active', index === activeIndex);
      });
      var activeItem = listItems[activeIndex];
      if (!activeItem) {
        return;
      }
      menu.setAttribute('aria-activedescendant', activeItem.id);
      if (scrollIntoView) {
        activeItem.scrollIntoView({ block: 'nearest' });
      }
    }

    function open() {
      closeAllSelects(controller);
      menu.hidden = false;
      rootEl.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      activeIndex = Math.max(0, items.findIndex(function (language) {
        return language.code === value;
      }));
      updateActive(true);
    }

    function close() {
      if (!isOpen()) {
        return;
      }
      menu.hidden = true;
      rootEl.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      menu.removeAttribute('aria-activedescendant');
    }

    function moveActive(step) {
      activeIndex = (activeIndex + step + items.length) % items.length;
      updateActive(true);
    }

    function jumpToLetter(letter) {
      var start = activeIndex + 1;
      for (var offset = 0; offset < items.length; offset += 1) {
        var index = (start + offset) % items.length;
        if (items[index].name.toLowerCase().charAt(0) === letter) {
          activeIndex = index;
          updateActive(true);
          return;
        }
      }
    }

    function setValue(code, shouldEmit) {
      var match = items.find(function (language) {
        return language.code === code;
      });
      if (!match) {
        return;
      }
      value = match.code;
      valueEl.textContent = match.name;
      rootEl.dataset.value = match.code;
      listItems.forEach(function (li) {
        li.setAttribute('aria-selected', li.dataset.code === match.code ? 'true' : 'false');
      });
      if (shouldEmit) {
        options.onChange(match.code);
      }
    }

    function choose(code) {
      var changed = code !== value;
      setValue(code, false);
      close();
      trigger.focus();
      if (changed) {
        options.onChange(code);
      }
    }

    trigger.addEventListener('click', function () {
      if (isOpen()) {
        close();
      } else {
        open();
      }
    });

    trigger.addEventListener('keydown', function (event) {
      var key = event.key;
      if (key === 'ArrowDown') {
        event.preventDefault();
        if (isOpen()) {
          moveActive(1);
        } else {
          open();
        }
      } else if (key === 'ArrowUp') {
        event.preventDefault();
        if (isOpen()) {
          moveActive(-1);
        } else {
          open();
        }
      } else if (key === 'Home' && isOpen()) {
        event.preventDefault();
        activeIndex = 0;
        updateActive(true);
      } else if (key === 'End' && isOpen()) {
        event.preventDefault();
        activeIndex = items.length - 1;
        updateActive(true);
      } else if ((key === 'Enter' || key === ' ') && isOpen()) {
        event.preventDefault();
        choose(items[activeIndex].code);
      } else if (key === 'Escape' && isOpen()) {
        event.preventDefault();
        close();
      } else if (key === 'Tab' && isOpen()) {
        close();
      } else if (isOpen() && key.length === 1 && /[a-z]/i.test(key)) {
        jumpToLetter(key.toLowerCase());
      }
    });

    menu.addEventListener('mousedown', function (event) {
      event.preventDefault();
    });

    menu.addEventListener('click', function (event) {
      var item = event.target.closest('.select-option');
      if (item) {
        choose(item.dataset.code);
      }
    });

    menu.addEventListener('mousemove', function (event) {
      var item = event.target.closest('.select-option');
      if (!item) {
        return;
      }
      var index = listItems.indexOf(item);
      if (index !== -1 && index !== activeIndex) {
        activeIndex = index;
        updateActive(false);
      }
    });

    document.addEventListener('pointerdown', function (event) {
      if (isOpen() && !rootEl.contains(event.target)) {
        close();
      }
    });

    setValue(value, false);

    var controller = {
      root: rootEl,
      close: close,
      setValue: function (code) {
        setValue(code, false);
      }
    };

    selectControllers.push(controller);
    return controller;
  }

  function closeAllSelects(except) {
    selectControllers.forEach(function (controller) {
      if (controller !== except) {
        controller.close();
      }
    });
  }

  /* ------------------------------------------------------------------
   * Output rendering
   * ------------------------------------------------------------------ */
  function renderOutput() {
    var status = state.status;

    output.dataset.status = status;
    output.querySelectorAll('.output-state').forEach(function (element) {
      element.hidden = element.dataset.state !== status;
    });

    var showText = status === 'result' && state.result.length > 0;
    outputText.hidden = !showText;
    outputText.textContent = showText ? state.result : '';
    outputText.setAttribute('lang', showText && state.target !== 'auto' ? state.target : '');

    if (status === 'error') {
      var error = state.error || {
        title: 'Translation failed',
        desc: 'Please try again in a moment.',
        retryable: true
      };
      outputErrorTitle.textContent = error.title;
      outputErrorDesc.textContent = error.desc;
      retryBtn.hidden = !error.retryable;
    }

    var showDetected = status === 'result' && state.detected.length > 0;
    resultNote.hidden = !showDetected;
    resultNote.textContent = showDetected ? 'Detected: ' + state.detected : '';

    copyBtn.disabled = !showText;
    clearResultBtn.disabled = status === 'empty';
    resetCopyFeedback();
  }

  function resetOutput() {
    state.result = '';
    state.error = null;
    state.detected = '';
    state.status = 'empty';
    renderOutput();
  }

  /* ------------------------------------------------------------------
   * Error + counter helpers
   * ------------------------------------------------------------------ */
  function showError(message) {
    sourceErrorText.textContent = message;
    sourceError.hidden = false;
    sourceText.setAttribute('aria-invalid', 'true');
  }

  function hideError() {
    sourceError.hidden = true;
    sourceText.removeAttribute('aria-invalid');
  }

  function updateCounter() {
    var length = sourceText.value.length;
    charCount.textContent = length.toLocaleString('en-US') + ' / ' + MAX_CHARS.toLocaleString('en-US');
    charCount.classList.toggle('is-near', length >= NEAR_LIMIT);
  }

  /* ------------------------------------------------------------------
   * MyMemory Translation API helpers
   * ------------------------------------------------------------------ */
  function makeAppError(kind, title, desc, retryable) {
    return {
      __hx: true,
      kind: kind,
      title: title,
      desc: desc,
      retryable: retryable !== false
    };
  }

  function cancelledError() {
    return { __hx: true, kind: 'cancelled', title: '', desc: '', retryable: false };
  }

  function quotaError() {
    return makeAppError('quota', 'Daily translation limit reached', "MyMemory's free daily limit has been used up for now. Wait for it to reset, or try again later.");
  }

  function timeoutError() {
    return makeAppError('timeout', 'Request timed out', 'The translation service took too long to respond. Please check your connection and try again.');
  }

  function networkError() {
    return makeAppError('network', 'Connection problem', 'We could not reach the translation service. Check your internet connection and try again.');
  }

  function invalidResponseError() {
    return makeAppError('invalid', 'Unexpected response', 'The translation service sent an invalid response. Please try again.');
  }

  function httpError(status) {
    return makeAppError('http', 'Service unavailable', 'The translation service returned an error (HTTP ' + status + '). Please try again in a moment.');
  }

  function unsupportedPairError() {
    return makeAppError('unsupported-pair', 'Language pair not supported', 'MyMemory could not translate this language pair. Try swapping the languages or choosing a different one.');
  }

  function sameLanguageError() {
    return makeAppError('same-language', 'Same language detected', 'The detected source language matches the target language. Choose a different target language, or select the source language manually.');
  }

  function tooLongError() {
    return makeAppError('too-long', 'Text is too long', "Part of your text exceeded MyMemory's 500-character query limit. Shorten the text and try again.");
  }

  function emptyResultError() {
    return makeAppError('empty', 'No translation returned', 'The translation service returned an empty result. Try rephrasing your text or try again.');
  }

  function getLanguageLabel(code) {
    var normalized = String(code || '').toLowerCase();
    if (!normalized) {
      return '';
    }

    var i;
    for (i = 0; i < LANGUAGES.length; i += 1) {
      if (LANGUAGES[i].code.toLowerCase() === normalized) {
        return LANGUAGES[i].name;
      }
    }

    var base = normalized.split('-')[0];
    if (base === 'zh') {
      return 'Chinese';
    }
    for (i = 0; i < LANGUAGES.length; i += 1) {
      if (LANGUAGES[i].code.toLowerCase() === base) {
        return LANGUAGES[i].name;
      }
    }

    return normalized.toUpperCase();
  }

  /* Query length is counted in code points (MyMemory limit: 500 characters). */
  function hardSplitUnit(unit, limit) {
    var pieces = [];
    var current = '';
    var currentLength = 0;

    for (var character of unit) {
      if (currentLength >= limit) {
        pieces.push(current);
        current = '';
        currentLength = 0;
      }
      current += character;
      currentLength += 1;
    }
    if (current) {
      pieces.push(current);
    }
    return pieces;
  }

  /* Splits one line into chunks no longer than `limit` code points.
   * Whitespace between chunks is kept in `after` so the final result can
   * be reassembled in the original order without losing spacing. */
  function chunkLineContent(line, limit) {
    var result = [];
    var tokens = line.match(/\s+|\S+/g) || [];
    var current = '';
    var gap = '';

    function flush(after) {
      if (current === '') {
        return;
      }
      result.push({ q: current, after: after || '' });
      current = '';
    }

    tokens.forEach(function (token) {
      if (/^\s+$/.test(token)) {
        gap += token;
        return;
      }

      if (Array.from(token).length > limit) {
        var gapBefore = gap;
        gap = '';
        if (current !== '') {
          flush(gapBefore);
        } else if (gapBefore && result.length > 0) {
          result[result.length - 1].after += gapBefore;
        }
        hardSplitUnit(token, limit).forEach(function (piece) {
          result.push({ q: piece, after: '' });
        });
        return;
      }

      if (current === '') {
        if (gap && result.length > 0) {
          result[result.length - 1].after += gap;
        }
        gap = '';
        current = token;
        return;
      }

      if (Array.from(current + gap + token).length > limit) {
        flush(gap);
        gap = '';
        current = token;
      } else {
        current += gap + token;
        gap = '';
      }
    });

    if (current !== '') {
      flush(gap);
    } else if (gap && result.length > 0) {
      result[result.length - 1].after += gap;
    }

    return result;
  }

  /* Breaks text into API-safe parts at newline, word, and character
   * boundaries. Returns leading/trailing whitespace plus the parts. */
  function buildTranslationParts(text, limit) {
    var leadingMatch = text.match(/^\s+/);
    var trailingMatch = text.match(/\s+$/);
    var leading = leadingMatch ? leadingMatch[0] : '';
    var trailing = trailingMatch ? trailingMatch[0] : '';
    var core = text.slice(leading.length, text.length - trailing.length);

    if (!core) {
      return { leading: leading + trailing, trailing: '', parts: [] };
    }

    var parts = [];
    var pieces = core.split(/(\r?\n)/);

    for (var i = 0; i < pieces.length; i += 2) {
      var line = pieces[i];
      var newline = pieces[i + 1] || '';

      var indentMatch = line.match(/^\s+/);
      var indent = indentMatch ? indentMatch[0] : '';
      if (indent) {
        if (parts.length > 0) {
          parts[parts.length - 1].after += indent;
        } else {
          leading += indent;
        }
      }

      var content = line.slice(indent.length);
      if (content === '') {
        if (parts.length > 0) {
          parts[parts.length - 1].after += newline;
        } else {
          leading += newline;
        }
        continue;
      }

      chunkLineContent(content, limit).forEach(function (part) {
        parts.push(part);
      });

      if (newline) {
        parts[parts.length - 1].after += newline;
      }
    }

    return { leading: leading, trailing: trailing, parts: parts };
  }

  function updateLoadingState(activeIndex, total, completed) {
    if (total > 1) {
      loadingTitle.textContent = 'Translating part ' + (activeIndex + 1) + ' of ' + total + '…';
      loadingDesc.textContent = 'Long text is split into safe parts, then joined in the original order.';
      var percent = Math.round((completed / total) * 100);
      translateProgress.hidden = false;
      progressBar.style.width = percent + '%';
      translateProgress.setAttribute('aria-valuenow', String(percent));
    } else {
      loadingTitle.textContent = 'Translating…';
      loadingDesc.textContent = 'Contacting MyMemory Translation API…';
      translateProgress.hidden = true;
      progressBar.style.width = '0%';
      translateProgress.setAttribute('aria-valuenow', '0');
    }
  }

  /* Validates a MyMemory JSON payload and throws friendly, typed errors. */
  function interpretPayload(payload) {
    var responseData = payload && payload.responseData;
    var details = typeof payload.responseDetails === 'string' ? payload.responseDetails : '';
    var translated = '';
    var detected = '';

    if (responseData && typeof responseData === 'object') {
      if (typeof responseData.translatedText === 'string') {
        translated = responseData.translatedText;
      }
      if (typeof responseData.detectedLanguage === 'string') {
        detected = responseData.detectedLanguage.trim();
      }
    }

    var statusValue = Number(payload.responseStatus);
    var notice = (details + ' ' + translated).toUpperCase();
    var quotaFlag = payload.quotaFinished === true || String(payload.quotaFinished).toLowerCase() === 'true';

    if (quotaFlag || statusValue === 429 || /USED ALL AVAILABLE FREE TRANSLATIONS|MYMEMORY WARNING|QUOTA (?:FINISHED|EXCEEDED|REACHED)/.test(notice)) {
      throw quotaError();
    }

    if (!isFinite(statusValue)) {
      throw invalidResponseError();
    }

    if (statusValue !== 200) {
      if (/PLEASE SELECT TWO DISTINCT LANGUAGES/.test(notice)) {
        throw sameLanguageError();
      }
      if (/QUERY LENGTH LIMIT EXCEEDED/.test(notice)) {
        throw tooLongError();
      }
      if (/INVALID LANGUAGE PAIR|LANGUAGE PAIR.*NOT SUPPORTED|NOT SUPPORTED|INVALID SOURCE LANGUAGE|INVALID TARGET LANGUAGE/.test(notice)) {
        throw unsupportedPairError();
      }
      throw makeAppError('api', 'Translation failed', 'The translation service could not process this text right now. Please try again in a moment.');
    }

    if (!responseData || typeof responseData !== 'object' || typeof responseData.translatedText !== 'string') {
      throw invalidResponseError();
    }

    var cleanText = translated.trim();
    if (!cleanText) {
      throw emptyResultError();
    }

    return {
      text: cleanText,
      detectedLanguage: detected
    };
  }

  async function fetchTranslationPart(q, sourceCode, targetCode, run) {
    var controller = new AbortController();
    var timedOut = false;
    var abortFromRun = function () {
      controller.abort();
    };
    run.controller.signal.addEventListener('abort', abortFromRun);

    var timeoutId = window.setTimeout(function () {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    var pairSource = sourceCode === 'auto' ? API_AUTO_CODE : sourceCode;
    var searchParams = new URLSearchParams();
    searchParams.set('q', q);
    searchParams.set('langpair', pairSource + '|' + targetCode);
    searchParams.set('mt', '1');
    var url = API_ENDPOINT + '?' + searchParams.toString();

    try {
      var response = await fetch(url, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });

      var payload = null;
      var parseFailed = false;
      try {
        payload = await response.json();
      } catch (parseError) {
        parseFailed = true;
      }

      if (run.cancelled) {
        throw cancelledError();
      }
      if (timedOut) {
        throw timeoutError();
      }

      if (!response.ok) {
        if (response.status === 429) {
          throw quotaError();
        }
        var hasApiStatus = payload && typeof payload === 'object' && (
          payload.responseStatus !== undefined ||
          payload.responseDetails !== undefined ||
          payload.quotaFinished !== undefined
        );
        if (!parseFailed && hasApiStatus) {
          try {
            interpretPayload(payload);
          } catch (apiError) {
            if (apiError && apiError.__hx) {
              throw apiError;
            }
          }
        }
        throw httpError(response.status);
      }

      if (parseFailed || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw invalidResponseError();
      }

      return interpretPayload(payload);
    } catch (error) {
      if (run.cancelled) {
        throw cancelledError();
      }
      if (error && error.__hx) {
        throw error;
      }
      if (timedOut) {
        throw timeoutError();
      }
      throw networkError();
    } finally {
      window.clearTimeout(timeoutId);
      run.controller.signal.removeEventListener('abort', abortFromRun);
    }
  }

  /* ------------------------------------------------------------------
   * Translation flow
   * ------------------------------------------------------------------ */
  function setTranslating(isTranslating) {
    translateBtn.classList.toggle('is-loading', isTranslating);
    translateBtn.disabled = isTranslating;
    translateBtn.setAttribute('aria-busy', isTranslating ? 'true' : 'false');
    translateBtnLabel.textContent = isTranslating ? 'Translating…' : 'Translate';
    output.setAttribute('aria-busy', isTranslating ? 'true' : 'false');
  }

  function cancelActiveRun() {
    if (activeRun) {
      activeRun.cancelled = true;
      activeRun.controller.abort();
      activeRun = null;
    }
    if (state.status === 'loading') {
      setTranslating(false);
    }
  }

  function showSameLanguageValidation() {
    state.result = '';
    state.detected = '';
    state.status = 'error';
    state.error = {
      title: 'Same language selected',
      desc: 'Source and target languages are the same. Choose a different target language, or press Swap to reverse the pair.',
      retryable: false
    };
    renderOutput();
  }

  async function translate() {
    if (state.status === 'loading') {
      return;
    }

    var rawText = sourceText.value;
    var text = rawText.trim();
    if (!text) {
      showError('Enter some text to translate first.');
      sourceText.focus();
      return;
    }

    hideError();
    resetCopyFeedback();

    if (state.source !== 'auto' && state.source === state.target) {
      showSameLanguageValidation();
      return;
    }

    cancelActiveRun();

    state.result = '';
    state.detected = '';
    state.error = null;
    state.status = 'loading';

    var run = { controller: new AbortController(), cancelled: false };
    activeRun = run;

    var segmented = buildTranslationParts(rawText, MAX_QUERY_CHARS);
    var parts = segmented.parts;

    if (parts.length === 0) {
      activeRun = null;
      resetOutput();
      return;
    }

    setTranslating(true);
    updateLoadingState(0, parts.length, 0);
    renderOutput();

    var translatedParts = [];
    var detectedLabel = '';

    try {
      for (var index = 0; index < parts.length; index += 1) {
        if (run.cancelled || activeRun !== run) {
          return;
        }

        updateLoadingState(index, parts.length, index);
        var partResult = await fetchTranslationPart(parts[index].q, state.source, state.target, run);

        if (run.cancelled || activeRun !== run) {
          return;
        }

        translatedParts.push(partResult.text);

        if (
          !detectedLabel &&
          state.source === 'auto' &&
          partResult.detectedLanguage &&
          DETECTED_CODE_PATTERN.test(partResult.detectedLanguage)
        ) {
          detectedLabel = getLanguageLabel(partResult.detectedLanguage);
        }

        if (parts.length > 1) {
          var percent = Math.round(((index + 1) / parts.length) * 100);
          progressBar.style.width = percent + '%';
          translateProgress.setAttribute('aria-valuenow', String(percent));
        }
      }

      if (run.cancelled || activeRun !== run) {
        return;
      }

      var joined = segmented.leading;
      for (var partIndex = 0; partIndex < parts.length; partIndex += 1) {
        joined += translatedParts[partIndex] + parts[partIndex].after;
      }
      joined += segmented.trailing;

      if (!joined.trim()) {
        throw emptyResultError();
      }

      state.result = joined;
      state.detected = detectedLabel;
      state.error = null;
      state.status = 'result';
    } catch (error) {
      if (run.cancelled || activeRun !== run || (error && error.kind === 'cancelled')) {
        return;
      }
      state.result = '';
      state.detected = '';
      state.error = {
        title: (error && error.title) || 'Translation failed',
        desc: (error && error.desc) || 'The translation service could not process this text right now. Please try again in a moment.',
        retryable: !(error && error.retryable === false)
      };
      state.status = 'error';
    } finally {
      if (activeRun === run) {
        activeRun = null;
        setTranslating(false);
        if (state.status === 'loading') {
          state.status = 'error';
          state.error = {
            title: 'Translation failed',
            desc: 'Something went wrong while translating. Please try again.',
            retryable: true
          };
        }
        renderOutput();
      }
    }
  }

  /* ------------------------------------------------------------------
   * Source actions
   * ------------------------------------------------------------------ */
  function clearSource() {
    sourceText.value = '';
    updateCounter();
    clearSourceBtn.disabled = true;
    cancelActiveRun();
    resetOutput();
    hideError();
    sourceText.focus();
  }

  sourceText.addEventListener('input', function () {
    updateCounter();
    clearSourceBtn.disabled = sourceText.value.length === 0;
    hideError();

    if (state.status === 'loading') {
      cancelActiveRun();
      resetOutput();
    } else if (state.status !== 'empty') {
      resetOutput();
    }
  });

  /* ------------------------------------------------------------------
   * Swap languages
   * ------------------------------------------------------------------ */
  function swapLanguages() {
    cancelActiveRun();
    hideError();

    var previousSource = state.source;
    var previousTarget = state.target;
    var nextSource;
    var nextTarget;

    if (previousSource === 'auto') {
      nextSource = previousTarget;
      nextTarget = previousTarget === 'en' ? 'id' : 'en';
    } else {
      nextSource = previousTarget;
      nextTarget = previousSource;
    }

    state.source = nextSource;
    state.target = nextTarget;

    sourceSelectController.setValue(nextSource);
    targetSelectController.setValue(nextTarget);

    if (state.result) {
      sourceText.value = state.result;
      updateCounter();
      clearSourceBtn.disabled = sourceText.value.length === 0;
    }

    resetOutput();
  }

  /* ------------------------------------------------------------------
   * Target actions
   * ------------------------------------------------------------------ */
  function clearResult() {
    cancelActiveRun();
    resetOutput();
    output.focus({ preventScroll: true });
  }

  function legacyCopy(text) {
    var helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.top = '-9999px';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    helper.setSelectionRange(0, text.length);

    var succeeded = false;
    try {
      succeeded = document.execCommand('copy');
    } catch (error) {
      succeeded = false;
    }

    document.body.removeChild(helper);
    return succeeded;
  }

  function resetCopyFeedback() {
    if (copyTimer !== null) {
      window.clearTimeout(copyTimer);
      copyTimer = null;
    }
    copyBtn.classList.remove('is-copied');
    copyLabel.textContent = 'Copy';
  }

  function showCopyFeedback() {
    resetCopyFeedback();
    copyBtn.classList.add('is-copied');
    copyLabel.textContent = 'Copied';
    copyTimer = window.setTimeout(function () {
      copyTimer = null;
      copyBtn.classList.remove('is-copied');
      copyLabel.textContent = 'Copy';
    }, COPY_FEEDBACK_DELAY);
  }

  function copyResult() {
    var text = state.result;
    if (!text) {
      return;
    }

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        showCopyFeedback();
        copyBtn.focus({ preventScroll: true });
      }, function () {
        if (legacyCopy(text)) {
          showCopyFeedback();
        }
        copyBtn.focus({ preventScroll: true });
      });
    } else if (legacyCopy(text)) {
      showCopyFeedback();
      copyBtn.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------
   * Theme (dark / light)
   * ------------------------------------------------------------------ */
  function getStoredTheme() {
    try {
      var stored = localStorage.getItem(THEME_KEY);
      return stored === 'dark' || stored === 'light' ? stored : null;
    } catch (error) {
      return null;
    }
  }

  function applyTheme(theme, persist) {
    var isDark = theme === 'dark';
    var label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    themeToggle.setAttribute('aria-label', label);
    themeToggle.title = label;
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#0b0f15' : '#f4f6f9');
    }

    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
      } catch (error) {
        /* storage unavailable, theme still applies for this session */
      }
    }
  }

  themeToggle.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
  });

  var onSystemThemeChange = function (event) {
    if (!getStoredTheme()) {
      applyTheme(event.matches ? 'dark' : 'light', false);
    }
  };

  if (typeof darkQuery.addEventListener === 'function') {
    darkQuery.addEventListener('change', onSystemThemeChange);
  } else if (typeof darkQuery.addListener === 'function') {
    darkQuery.addListener(onSystemThemeChange);
  }

  /* ------------------------------------------------------------------
   * Language change handlers
   * ------------------------------------------------------------------ */
  function handleLanguageChange(type, code) {
    if (type === 'source') {
      state.source = code;
    } else {
      state.target = code;
    }
    cancelActiveRun();
    hideError();
    resetOutput();
  }

  var sourceSelectController = createSelect(sourceSelectRoot, {
    includeAuto: true,
    initial: state.source,
    onChange: function (code) {
      handleLanguageChange('source', code);
    }
  });

  var targetSelectController = createSelect(targetSelectRoot, {
    includeAuto: false,
    initial: state.target,
    onChange: function (code) {
      handleLanguageChange('target', code);
    }
  });

  /* ------------------------------------------------------------------
   * Button bindings
   * ------------------------------------------------------------------ */
  translateBtn.addEventListener('click', translate);
  swapBtn.addEventListener('click', swapLanguages);
  clearSourceBtn.addEventListener('click', clearSource);
  clearResultBtn.addEventListener('click', clearResult);
  copyBtn.addEventListener('click', copyResult);
  retryBtn.addEventListener('click', translate);

  sourceText.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      translate();
    }
  });

  /* ------------------------------------------------------------------
   * Initial paint
   * ------------------------------------------------------------------ */
  applyTheme(root.getAttribute('data-theme'), false);
  updateCounter();
  renderOutput();
})();
