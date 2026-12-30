// 민법총칙 개념서 · 기출문제풀이 App
(function () {
  const STORAGE_KEY = 'minbeop_study_state_v1';
  const CIRCLED = ['①', '②', '③', '④', '⑤'];
  const FONT_SCALES = [0.92, 1.0, 1.1, 1.2];

  let chapters = [];
  let state = {
    currentChapterId: null,
    currentTab: 'concept', // 'concept' | 'problem' | 'savedProblems' | 'saved'
    problemFilter: 'all',
    savedProblemFilter: 'all', // 'all' | 'unsolved' | 'wrong'
    savedProblemsScopeAll: true,
    savedFilter: 'all',    // 'all' | 'choice' | 'exp'
    savedScopeAll: true,   // true: all chapters, false: current chapter only
    revealAll: false,
    clozeMode: false,
    theme: 'light',
    fontScaleIdx: 1,
    answers: {},      // { [problemId]: selectedChoiceIndex (1..5) }
    bookmarks: {},    // { [problemId]: true }
    savedChoices: {}, // { ["problemId::choiceNum"]: timestamp }
    savedExps: {},    // { ["problemId::expIdx"]: timestamp }
    collapsedCards: {}
  };

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved && typeof saved === 'object') {
        state = {
          ...state,
          ...saved,
          savedChoices: saved.savedChoices || {},
          savedExps: saved.savedExps || {}
        };
      }
    } catch (e) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        currentChapterId: state.currentChapterId,
        currentTab: state.currentTab,
        theme: state.theme,
        fontScaleIdx: state.fontScaleIdx,
        answers: state.answers,
        bookmarks: state.bookmarks,
        savedChoices: state.savedChoices,
        savedExps: state.savedExps
      }));
    } catch (e) {}
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Highlight legal articles (제1조, 제106조 제1항), case numbers (80다3231), and optional cloze spans
  function formatLegalText(text, enableCloze) {
    let html = escapeHtml(text);
    // Case numbers like (80다3231), (2002다1178 전합)
    html = html.replace(/\(([^()]*\d{2,4}[다도마나카추재]\d+[^()]*)\)/g, '<span class="case-ref">($1)</span>');
    // Legal articles like 제1조, 제106조 제1항, 제14조의2 제2항
    html = html.replace(/(제\d+조(?:의\d+)?(?:\s*제\d+항)?(?:\s*제\d+호)?)/g, '<span class="law-ref">$1</span>');
    if (enableCloze) {
      // Wrap quoted terms or key parenthetical terms for active recall
      html = html.replace(/(['‘“])([^'’”]{2,24})(['’”])/g, '$1<span class="cloze-span" onclick="this.classList.toggle(\'revealed\')">$2</span>$3');
      // Also wrap key legal verbs/outcomes at end of sentences or key words
      html = html.replace(/(직권조사사항|임의규정|강행규정|강행법규|무효|취소할 수 있다|취소할 수 없다|효력이 없다|효력을 잃는다|추인할 수 있다|법원이 아니다|법원이 된다|소멸시효|제척기간|선의의 제3자|선의·무과실|선의이며 무과실|표현대리|무권대리|법정추인|성년의제)/g,
        '<span class="cloze-span" onclick="this.classList.toggle(\'revealed\')">$1</span>');
    }
    return html;
  }

  const PART_NAMES = {
    1: '제1편 민법총칙',
    2: '제2편 채권총론',
    3: '제3편 채권각론'
  };

  function isCorrectAnswer(p, selected) {
    if (!selected) return false;
    if (Array.isArray(p.multiAnswers) && p.multiAnswers.length) {
      return p.multiAnswers.includes(selected);
    }
    return selected === p.answer;
  }

  function isChoiceAnAnswer(p, cNum) {
    if (Array.isArray(p.multiAnswers) && p.multiAnswers.length) {
      return p.multiAnswers.includes(cNum);
    }
    return cNum === p.answer;
  }

  function formatAnswerDisplay(p) {
    if (Array.isArray(p.multiAnswers) && p.multiAnswers.length > 1) {
      return p.multiAnswers.map(n => CIRCLED[n - 1] || n).join(', ') + ' (복수정답)';
    }
    return CIRCLED[p.answer - 1] || String(p.answer);
  }

  function init() {
    loadState();
    chapters = (window.MINBEOP_DATA || [])
      .map(c => ({ ...c, part: c.part || 1 }))
      .slice()
      .sort((a, b) => (a.part - b.part) || (a.num - b.num));
    if (!chapters.length) {
      document.getElementById('conceptContainer').innerHTML =
        '<div class="empty-state">데이터가 아직 로드되지 않았습니다.</div>';
      return;
    }

    if (!state.currentChapterId || !chapters.find(c => c.id === state.currentChapterId)) {
      state.currentChapterId = chapters[0].id;
    }

    applyTheme();
    applyFontScale();

    const searchInput = document.getElementById('globalSearch');
    searchInput.addEventListener('input', handleSearchInput);

    renderSidebar();
    renderCurrentChapter();
    updateOverallStats();
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const btn = document.getElementById('themeBtn');
    if (btn) btn.textContent = state.theme === 'dark' ? '☀️' : '🌙';
  }

  function applyFontScale() {
    const scale = FONT_SCALES[state.fontScaleIdx] || 1;
    document.documentElement.style.setProperty('--font-scale', scale);
  }

  window.toggleTheme = function () {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    saveState();
  };

  window.cycleFontSize = function () {
    state.fontScaleIdx = (state.fontScaleIdx + 1) % FONT_SCALES.length;
    applyFontScale();
    saveState();
  };

  window.toggleSidebar = function (open) {
    document.getElementById('sidebar').classList.toggle('open', open);
    document.getElementById('sidebarOverlay').classList.toggle('open', open);
  };

  function getChapterStats(ch) {
    let total = ch.problems.length;
    let solved = 0;
    let correct = 0;
    let wrong = 0;
    for (const p of ch.problems) {
      const ans = state.answers[p.id];
      if (ans) {
        solved++;
        if (isCorrectAnswer(p, ans)) correct++;
        else wrong++;
      }
    }
    return { total, solved, correct, wrong };
  }

  function updateOverallStats() {
    let total = 0, solved = 0, correct = 0, wrong = 0, bookmarks = 0;
    for (const ch of chapters) {
      for (const p of ch.problems) {
        total++;
        const ans = state.answers[p.id];
        if (ans) {
          solved++;
          if (isCorrectAnswer(p, ans)) correct++;
          else wrong++;
        }
        if (state.bookmarks[p.id]) bookmarks++;
      }
    }
    const pct = total ? Math.round((solved / total) * 100) : 0;
    document.getElementById('overallProgressText').textContent = `${solved} / ${total} (${pct}%)`;
    document.getElementById('overallProgressFill').style.width = `${pct}%`;
    document.getElementById('overallCorrectCount').textContent = correct;
    document.getElementById('overallWrongCount').textContent = wrong;
    document.getElementById('overallBookmarkCount').textContent = bookmarks;
    const savedProblemsBadge = document.getElementById('savedProblemsCountBadge');
    if (savedProblemsBadge) savedProblemsBadge.textContent = bookmarks;
    // Count saved choices + any standalone saved explanations not already paired with a saved choice
    const pairedExpKeys = new Set();
    for (const key of Object.keys(state.savedChoices)) {
      const [pid, cStr] = key.split('::');
      const info = findProblemInfo(pid);
      if (info) {
        for (const ei of findMatchingExpIndices(info.p, Number(cStr))) {
          pairedExpKeys.add(`${pid}::${ei}`);
        }
      }
    }
    const standaloneExpCount = Object.keys(state.savedExps).filter(k => !pairedExpKeys.has(k)).length;
    const savedTotal = Object.keys(state.savedChoices).length + standaloneExpCount;
    const savedBadge = document.getElementById('savedCountBadge');
    if (savedBadge) savedBadge.textContent = savedTotal;
  }

  function renderSidebar() {
    const nav = document.getElementById('chapterList');
    const grouped = new Map();
    for (const ch of chapters) {
      const part = ch.part || 1;
      if (!grouped.has(part)) grouped.set(part, []);
      grouped.get(part).push(ch);
    }
    let html = '';
    for (const [part, list] of grouped.entries()) {
      const partTitle = PART_NAMES[part] || `제${part}편`;
      const partProblems = list.reduce((acc, c) => acc + c.problems.length, 0);
      html += `<div class="part-group-header"><span>${escapeHtml(partTitle)}</span><span class="part-group-count">${list.length}단원 · ${partProblems}문제</span></div>`;
      html += list.map(ch => {
        const st = getChapterStats(ch);
        const active = ch.id === state.currentChapterId ? 'active' : '';
        const numStr = String(ch.num).padStart(2, '0');
        const conceptItems = ch.concepts.reduce((acc, s) => acc + s.items.length, 0);
        return `
          <button class="chapter-item ${active}" onclick="selectChapter('${ch.id}')">
            <span class="ch-num">${numStr}</span>
            <div class="ch-meta">
              <div class="ch-title">${escapeHtml(ch.title)}</div>
              <div class="ch-sub">개념 ${conceptItems} · 문제 ${st.solved}/${st.total}</div>
            </div>
          </button>
        `;
      }).join('');
    }
    nav.innerHTML = html;
  }

  window.selectChapter = function (chapterId, targetTab) {
    state.currentChapterId = chapterId;
    if (targetTab) state.currentTab = targetTab;
    state.revealAll = false;
    clearSearch(true);
    saveState();
    renderSidebar();
    renderCurrentChapter();
    toggleSidebar(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.navigateChapter = function (delta) {
    const idx = chapters.findIndex(c => c.id === state.currentChapterId);
    const next = chapters[idx + delta];
    if (next) selectChapter(next.id);
  };

  window.switchTab = function (tab) {
    state.currentTab = tab;
    saveState();
    updateTabUI();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  function updateTabUI() {
    const isConcept = state.currentTab === 'concept';
    const isProblem = state.currentTab === 'problem';
    const isSavedProblems = state.currentTab === 'savedProblems';
    const isSaved = state.currentTab === 'saved';
    document.getElementById('tabConcept').classList.toggle('active', isConcept);
    document.getElementById('tabConcept').setAttribute('aria-selected', String(isConcept));
    document.getElementById('tabProblem').classList.toggle('active', isProblem);
    document.getElementById('tabProblem').setAttribute('aria-selected', String(isProblem));
    document.getElementById('tabSavedProblems').classList.toggle('active', isSavedProblems);
    document.getElementById('tabSavedProblems').setAttribute('aria-selected', String(isSavedProblems));
    document.getElementById('tabSaved').classList.toggle('active', isSaved);
    document.getElementById('tabSaved').setAttribute('aria-selected', String(isSaved));
    document.getElementById('conceptView').classList.toggle('hidden', !isConcept);
    document.getElementById('problemView').classList.toggle('hidden', !isProblem);
    document.getElementById('savedProblemsView').classList.toggle('hidden', !isSavedProblems);
    document.getElementById('savedView').classList.toggle('hidden', !isSaved);
    document.getElementById('searchView').classList.add('hidden');
    if (isSavedProblems) renderSavedProblemsView();
    if (isSaved) renderSavedView();
  }

  function renderCurrentChapter() {
    const idx = chapters.findIndex(c => c.id === state.currentChapterId);
    const ch = chapters[idx];
    if (!ch) return;

    const partShort = ch.part === 2 ? '채총' : (ch.part === 3 ? '채각' : '총칙');
    document.getElementById('currentChapterNum').textContent = `${partShort} ${String(ch.num).padStart(2, '0')}`;
    document.getElementById('currentChapterTitle').textContent = ch.title;

    const conceptCount = ch.concepts.reduce((acc, s) => acc + s.items.length, 0);
    document.getElementById('conceptCountBadge').textContent = conceptCount;
    document.getElementById('problemCountBadge').textContent = ch.problems.length;

    const hasPrev = idx > 0;
    const hasNext = idx < chapters.length - 1;
    document.getElementById('prevChapterBtnConcept').disabled = !hasPrev;
    document.getElementById('nextChapterBtnConcept').disabled = !hasNext;
    document.getElementById('prevChapterBtnProblem').disabled = !hasPrev;
    document.getElementById('nextChapterBtnProblem').disabled = !hasNext;

    renderConcepts(ch);
    renderProblems(ch);
    updateTabUI();
  }

  function renderConcepts(ch) {
    const container = document.getElementById('conceptContainer');
    if (!ch.concepts.length) {
      container.innerHTML = '<div class="empty-state">이 단원의 개념 정리가 없습니다.</div>';
      return;
    }
    container.innerHTML = ch.concepts.map((sec, idx) => {
      const cardId = `${ch.id}_c_${idx}`;
      const collapsed = state.collapsedCards[cardId] ? 'collapsed' : '';
      const bullets = sec.items.map(item =>
        `<li class="concept-bullet">${formatLegalText(item, true)}</li>`
      ).join('');
      return `
        <article class="concept-card ${collapsed}" data-card-id="${cardId}">
          <div class="concept-card-header" onclick="toggleConceptCard('${cardId}')">
            <h3 class="concept-card-title">${escapeHtml(sec.title)}</h3>
            <span class="concept-card-toggle">▼</span>
          </div>
          <div class="concept-card-body">
            <ul class="concept-list">${bullets}</ul>
          </div>
        </article>
      `;
    }).join('');
  }

  window.toggleConceptCard = function (cardId) {
    state.collapsedCards[cardId] = !state.collapsedCards[cardId];
    const el = document.querySelector(`[data-card-id="${cardId}"]`);
    if (el) el.classList.toggle('collapsed', !!state.collapsedCards[cardId]);
  };

  window.toggleAllConceptCards = function (expand) {
    document.querySelectorAll('.concept-card').forEach(el => {
      const id = el.getAttribute('data-card-id');
      state.collapsedCards[id] = !expand;
      el.classList.toggle('collapsed', !expand);
    });
  };

  window.toggleClozeMode = function () {
    state.clozeMode = !state.clozeMode;
    document.body.classList.toggle('cloze-active', state.clozeMode);
    const btn = document.getElementById('clozeModeBtn');
    btn.classList.toggle('active', state.clozeMode);
    btn.textContent = `🎯 암기 가리기 모드: ${state.clozeMode ? 'ON (클릭해서 확인)' : 'OFF'}`;
    if (!state.clozeMode) {
      document.querySelectorAll('.cloze-span.revealed').forEach(el => el.classList.remove('revealed'));
    }
  };

  window.setProblemFilter = function (filter) {
    state.problemFilter = filter;
    document.querySelectorAll('#problemFilters .filter-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    const ch = chapters.find(c => c.id === state.currentChapterId);
    if (ch) renderProblems(ch);
  };

  window.toggleRevealAll = function () {
    state.revealAll = !state.revealAll;
    const btn = document.getElementById('revealAllBtn');
    btn.classList.toggle('active', state.revealAll);
    btn.textContent = state.revealAll ? '해설 접기' : '해설 모두 보기';
    const ch = chapters.find(c => c.id === state.currentChapterId);
    if (ch) renderProblems(ch);
  };

  function renderProblems(ch) {
    const st = getChapterStats(ch);
    const acc = st.solved ? Math.round((st.correct / st.solved) * 100) : 0;
    document.getElementById('chapterScoreBar').innerHTML = `
      <div>이 단원 진도: <b>${st.solved} / ${st.total}문제</b> 풀이 완료</div>
      <div>정답 <b>${st.correct}</b> · 오답 <b>${st.wrong}</b> · 정답률 <b>${acc}%</b></div>
    `;

    const filtered = ch.problems.filter(p => {
      const ans = state.answers[p.id];
      if (state.problemFilter === 'nomusa') return p.category === 'nomusa';
      if (state.problemFilter === 'other') return p.category === 'other';
      if (state.problemFilter === 'unsolved') return !ans;
      if (state.problemFilter === 'wrong') return ans && !isCorrectAnswer(p, ans);
      if (state.problemFilter === 'bookmarked') return !!state.bookmarks[p.id];
      return true;
    });

    const container = document.getElementById('problemContainer');
    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">해당 필터 조건에 맞는 문제가 없습니다.</div>';
      return;
    }

    container.innerHTML = filtered.map(p => renderProblemCard(p)).join('');
  }

  function renderProblemCard(p, chapterBadgeLabel) {
    const selected = state.answers[p.id];
    const isAnswered = !!selected;
    const isCorrect = isAnswered && isCorrectAnswer(p, selected);
    const isBookmarked = !!state.bookmarks[p.id];
    const showExp = isAnswered || state.revealAll;

    const cardStateClass = isAnswered
      ? (isCorrect ? 'answered-correct' : 'answered-wrong')
      : '';

    const sourceLabel = p.category === 'nomusa' ? '공인노무사 기출' : '타 시험 기출';
    const choicesHtml = p.choices.map((text, idx) => {
      const cNum = idx + 1;
      let cls = '';
      if (isAnswered || state.revealAll) {
        if (isChoiceAnAnswer(p, cNum)) cls = 'is-correct';
        else if (isAnswered && cNum === selected && !isChoiceAnAnswer(p, cNum)) cls = 'is-wrong';
      }
      const cKey = `${p.id}::${cNum}`;
      const isSavedChoice = !!state.savedChoices[cKey];
      return `
        <div class="choice-row">
          <button class="choice-btn ${cls}" onclick="selectChoice('${p.id}', ${cNum})">
            <span class="choice-num">${CIRCLED[idx]}</span>
            <span>${escapeHtml(text)}</span>
          </button>
          <button class="item-save-btn ${isSavedChoice ? 'saved' : ''}" onclick="toggleSaveChoice('${p.id}', ${cNum})" title="${isSavedChoice ? '선지 저장 해제' : '이 선지 저장'}">
            ${isSavedChoice ? '★' : '☆'}
          </button>
        </div>
      `;
    }).join('');

    const expLines = (p.explanation || []).map((line, idx) => {
      const isFalse = /\([xX×]\)/.test(line);
      const eKey = `${p.id}::${idx}`;
      const isSavedExp = !!state.savedExps[eKey];
      return `
        <div class="exp-line ${isFalse ? 'exp-false' : 'exp-true'}">
          <div class="exp-line-text">${formatLegalText(line, false)}</div>
          <button class="item-save-btn ${isSavedExp ? 'saved' : ''}" onclick="toggleSaveExp('${p.id}', ${idx})" title="${isSavedExp ? '해설 저장 해제' : '이 해설 저장'}">
            ${isSavedExp ? '★' : '☆'}
          </button>
        </div>
      `;
    }).join('');

    const ansDisplay = formatAnswerDisplay(p);
    const statusHtml = isAnswered
      ? (isCorrect
          ? `<span class="result-status correct">✓ 정답입니다! (${ansDisplay})</span>`
          : `<span class="result-status wrong">✕ 오답입니다. 내 선택 ${CIRCLED[selected - 1]} / 정답 ${ansDisplay}</span>`)
      : `<span class="result-status" style="color:var(--text-muted)">선지를 선택해 주세요</span>`;

    return `
      <article class="problem-card ${cardStateClass}" id="prob_${p.id}">
        <div class="problem-header">
          <div class="problem-badges">
            ${chapterBadgeLabel ? `<span class="exam-badge" style="color:var(--primary);font-weight:800">${escapeHtml(chapterBadgeLabel)}</span>` : ''}
            <span class="q-num-badge">${escapeHtml(p.numLabel)}</span>
            <span class="source-badge ${p.category}">${sourceLabel}</span>
            ${p.exam ? `<span class="exam-badge">${escapeHtml(p.exam)}</span>` : ''}
          </div>
          <button class="bookmark-btn ${isBookmarked ? 'active' : ''}" onclick="toggleBookmark('${p.id}')">
            ${isBookmarked ? '📌 저장됨' : '📌 문제 저장'}
          </button>
        </div>

        <p class="problem-question">${escapeHtml(p.question)}</p>
        <div class="choices-list">${choicesHtml}</div>

        <div class="problem-actions">
          ${statusHtml}
          <div class="problem-action-btns">
            ${isAnswered ? `<button class="small-btn" onclick="retryProblem('${p.id}')">다시 풀기</button>` : ''}
            <button class="small-btn" onclick="toggleSingleExplanation('${p.id}')">
              ${showExp ? '해설 숨기기' : '해설 보기'}
            </button>
          </div>
        </div>

        <div class="explanation-box ${showExp ? '' : 'hidden'}" id="exp_${p.id}">
          <div class="explanation-title">
            <span>💡 선지별 상세 해설</span>
            <span class="answer-pill">정답 ${ansDisplay}</span>
          </div>
          <div class="explanation-lines">${expLines}</div>
        </div>
      </article>
    `;
  }

  window.selectChoice = function (problemId, choiceNum) {
    state.answers[problemId] = choiceNum;
    saveState();
    rerenderProblemById(problemId);
    const ch = chapters.find(c => c.id === state.currentChapterId);
    if (ch) {
      const st = getChapterStats(ch);
      const acc = st.solved ? Math.round((st.correct / st.solved) * 100) : 0;
      document.getElementById('chapterScoreBar').innerHTML = `
        <div>이 단원 진도: <b>${st.solved} / ${st.total}문제</b> 풀이 완료</div>
        <div>정답 <b>${st.correct}</b> · 오답 <b>${st.wrong}</b> · 정답률 <b>${acc}%</b></div>
      `;
    }
    renderSidebar();
    updateOverallStats();
  };

  window.retryProblem = function (problemId) {
    delete state.answers[problemId];
    saveState();
    rerenderProblemById(problemId);
    const ch = chapters.find(c => c.id === state.currentChapterId);
    if (ch && state.currentTab === 'problem') renderProblems(ch);
    renderSidebar();
    updateOverallStats();
  };

  window.toggleSingleExplanation = function (problemId) {
    const exp = document.getElementById(`exp_${problemId}`);
    if (exp) exp.classList.toggle('hidden');
  };

  window.toggleBookmark = function (problemId) {
    if (state.bookmarks[problemId]) delete state.bookmarks[problemId];
    else state.bookmarks[problemId] = true;
    saveState();
    const ch = chapters.find(c => c.id === state.currentChapterId);
    if (ch) renderProblems(ch);
    if (state.currentTab === 'savedProblems') renderSavedProblemsView();
    updateOverallStats();
  };

  function rerenderProblemById(problemId) {
    const info = findProblemInfo(problemId);
    if (!info) return;
    const cardEl = document.getElementById(`prob_${problemId}`);
    if (cardEl) {
      const expEl = document.getElementById(`exp_${problemId}`);
      const wasExpVisible = expEl && !expEl.classList.contains('hidden');
      const chBadge = state.currentTab === 'savedProblems'
        ? `${String(info.ch.num).padStart(2, '0')} ${info.ch.title}`
        : '';
      cardEl.outerHTML = renderProblemCard(info.p, chBadge);
      if (wasExpVisible) {
        const newExp = document.getElementById(`exp_${problemId}`);
        if (newExp) newExp.classList.remove('hidden');
      }
    }
  }

  window.setSavedProblemFilter = function (filter) {
    state.savedProblemFilter = filter;
    document.querySelectorAll('#savedProblemFilters .filter-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    renderSavedProblemsView();
  };

  window.toggleSavedProblemsScope = function () {
    state.savedProblemsScopeAll = !state.savedProblemsScopeAll;
    const btn = document.getElementById('savedProblemsScopeBtn');
    if (btn) btn.textContent = state.savedProblemsScopeAll ? '범위: 전체 단원' : '범위: 현재 단원만';
    renderSavedProblemsView();
  };

  function renderSavedProblemsView() {
    const container = document.getElementById('savedProblemsContainer');
    const list = [];
    for (const ch of chapters) {
      if (!state.savedProblemsScopeAll && ch.id !== state.currentChapterId) continue;
      for (const p of ch.problems) {
        if (!state.bookmarks[p.id]) continue;
        const ans = state.answers[p.id];
        if (state.savedProblemFilter === 'unsolved' && ans) continue;
        if (state.savedProblemFilter === 'wrong' && !(ans && !isCorrectAnswer(p, ans))) continue;
        list.push({ ch, p });
      }
    }
    if (!list.length) {
      container.innerHTML = `
        <div class="empty-state">
          저장한 문제가 없습니다.<br />
          문제 탭에서 각 문제 오른쪽 위의 <b>📌 문제 저장</b> 버튼을 눌러 모아보세요!
        </div>
      `;
      return;
    }
    container.innerHTML = list.map(({ ch, p }) =>
      renderProblemCard(p, `${String(ch.num).padStart(2, '0')} ${ch.title}`)
    ).join('');
  }

  // Map between choice number (1..5) and matching explanation line index(es)
  function getExpChoiceNums(line) {
    const nums = [];
    // Match circled numbers used as choice markers like "① (O)", "② (O), ③ (O)", "⑤ (x)"
    const re = /([①②③④⑤])\s*(?:\([O0o○xX×]\)|,|(?=\s|$))/g;
    // Scan only the leading marker prefix (before main explanation sentence) or explicit "(O)/(x)" pairs
    const pairRe = /([①②③④⑤])\s*\([O0o○xX×]\)/g;
    let m;
    while ((m = pairRe.exec(line)) !== null) {
      const idx = CIRCLED.indexOf(m[1]) + 1;
      if (idx > 0 && !nums.includes(idx)) nums.push(idx);
    }
    if (!nums.length) {
      const lead = line.trim().match(/^([①②③④⑤])/);
      if (lead) {
        const idx = CIRCLED.indexOf(lead[1]) + 1;
        if (idx > 0) nums.push(idx);
      }
    }
    return nums;
  }

  function findMatchingExpIndices(p, choiceNum) {
    const exps = p.explanation || [];
    const matched = [];
    exps.forEach((line, idx) => {
      if (getExpChoiceNums(line).includes(choiceNum)) matched.push(idx);
    });
    if (!matched.length && exps.length === 5 && choiceNum >= 1 && choiceNum <= 5) {
      matched.push(choiceNum - 1);
    }
    return matched;
  }

  function findMatchingChoiceNums(p, expIdx) {
    const exps = p.explanation || [];
    const line = exps[expIdx] || '';
    const nums = getExpChoiceNums(line);
    if (nums.length) return nums;
    if (exps.length === 5 && expIdx >= 0 && expIdx < 5) return [expIdx + 1];
    return [];
  }

  window.toggleSaveChoice = function (problemId, choiceNum) {
    const key = `${problemId}::${choiceNum}`;
    const info = findProblemInfo(problemId);
    const now = Date.now();
    const matchedExps = info ? findMatchingExpIndices(info.p, choiceNum) : [];

    if (state.savedChoices[key]) {
      delete state.savedChoices[key];
      // Unsave matching explanation(s) unless another saved choice on the same problem still uses it
      for (const expIdx of matchedExps) {
        const otherChoices = info ? findMatchingChoiceNums(info.p, expIdx).filter(c => c !== choiceNum) : [];
        const stillUsed = otherChoices.some(c => !!state.savedChoices[`${problemId}::${c}`]);
        if (!stillUsed) delete state.savedExps[`${problemId}::${expIdx}`];
      }
    } else {
      state.savedChoices[key] = now;
      for (const expIdx of matchedExps) {
        state.savedExps[`${problemId}::${expIdx}`] = now;
      }
    }
    saveState();
    rerenderProblemById(problemId);
    updateOverallStats();
    if (state.currentTab === 'saved') renderSavedView();
  };

  window.toggleSaveExp = function (problemId, expIdx) {
    const key = `${problemId}::${expIdx}`;
    const info = findProblemInfo(problemId);
    const now = Date.now();
    const matchedChoices = info ? findMatchingChoiceNums(info.p, expIdx) : [];

    if (state.savedExps[key]) {
      delete state.savedExps[key];
      for (const cNum of matchedChoices) {
        delete state.savedChoices[`${problemId}::${cNum}`];
      }
    } else {
      state.savedExps[key] = now;
      for (const cNum of matchedChoices) {
        state.savedChoices[`${problemId}::${cNum}`] = now;
      }
    }
    saveState();
    rerenderProblemById(problemId);
    updateOverallStats();
    if (state.currentTab === 'saved') renderSavedView();
  };

  window.setSavedFilter = function (filter) {
    state.savedFilter = filter;
    document.querySelectorAll('#savedFilters .filter-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    renderSavedView();
  };

  window.toggleSavedScope = function () {
    state.savedScopeAll = !state.savedScopeAll;
    const btn = document.getElementById('savedScopeBtn');
    if (btn) btn.textContent = state.savedScopeAll ? '범위: 전체 단원' : '범위: 현재 단원만';
    renderSavedView();
  };

  function findProblemInfo(problemId) {
    for (const ch of chapters) {
      const p = ch.problems.find(x => x.id === problemId);
      if (p) return { ch, p };
    }
    return null;
  }

  function renderSavedView() {
    const container = document.getElementById('savedContainer');
    const items = [];
    const pairedExpKeys = new Set();

    if (state.savedFilter === 'all' || state.savedFilter === 'choice') {
      for (const [key, ts] of Object.entries(state.savedChoices)) {
        const [problemId, cStr] = key.split('::');
        const choiceNum = Number(cStr);
        const info = findProblemInfo(problemId);
        if (!info) continue;
        if (!state.savedScopeAll && info.ch.id !== state.currentChapterId) continue;

        const matchedExpIndices = findMatchingExpIndices(info.p, choiceNum);
        const pairedExps = [];
        for (const ei of matchedExpIndices) {
          const eKey = `${problemId}::${ei}`;
          if (state.savedExps[eKey]) {
            pairedExpKeys.add(eKey);
            const txt = (info.p.explanation || [])[ei];
            if (txt) pairedExps.push(txt);
          }
        }

        items.push({
          type: 'choice',
          ts,
          key,
          choiceNum,
          ch: info.ch,
          p: info.p,
          text: info.p.choices[choiceNum - 1] || '',
          pairedExps
        });
      }
    }

    if (state.savedFilter === 'all' || state.savedFilter === 'exp') {
      for (const [key, ts] of Object.entries(state.savedExps)) {
        // In 'all' view, skip explanations already paired under their saved choice card
        if (state.savedFilter === 'all' && pairedExpKeys.has(key)) continue;
        const [problemId, eStr] = key.split('::');
        const expIdx = Number(eStr);
        const info = findProblemInfo(problemId);
        if (!info) continue;
        if (!state.savedScopeAll && info.ch.id !== state.currentChapterId) continue;
        items.push({
          type: 'exp',
          ts,
          key,
          expIdx,
          ch: info.ch,
          p: info.p,
          text: (info.p.explanation || [])[expIdx] || ''
        });
      }
    }

    items.sort((a, b) => (b.ts || 0) - (a.ts || 0));

    if (!items.length) {
      container.innerHTML = `
        <div class="empty-state">
          아직 저장한 선지나 해설이 없습니다.<br />
          문제 탭에서 각 선지(①~⑤) 또는 해설 오른쪽의 <b>☆</b> 버튼을 눌러 저장해 보세요!
        </div>
      `;
      return;
    }

    container.innerHTML = items.map(it => {
      const chLabel = `${String(it.ch.num).padStart(2, '0')} ${it.ch.title}`;
      const srcLabel = it.p.category === 'nomusa' ? '공인노무사' : '타 시험';
      const isChoice = it.type === 'choice';
      const isAnswerChoice = isChoice && isChoiceAnAnswer(it.p, it.choiceNum);
      const badgeText = isChoice
        ? (it.pairedExps && it.pairedExps.length && state.savedFilter === 'all'
            ? `선지 ${CIRCLED[it.choiceNum - 1]} + 해설`
            : `선지 ${CIRCLED[it.choiceNum - 1]}`)
        : '해설';
      const verdictHtml = isChoice
        ? `<span class="saved-choice-verdict ${isAnswerChoice ? 'is-answer' : 'not-answer'}">${isAnswerChoice ? '정답 선지' : '정답 ' + CIRCLED[it.p.answer - 1]}</span>`
        : '';
      const removeCall = isChoice
        ? `toggleSaveChoice('${it.p.id}', ${it.choiceNum})`
        : `toggleSaveExp('${it.p.id}', ${it.expIdx})`;
      const pairedExpHtml = (isChoice && state.savedFilter === 'all' && it.pairedExps && it.pairedExps.length)
        ? `<div class="saved-card-exp"><div class="saved-card-exp-label">💡 연결된 해설</div>${it.pairedExps.map(e => `<div>${formatLegalText(e, false)}</div>`).join('')}</div>`
        : '';

      return `
        <article class="saved-card ${isChoice ? 'type-choice' : 'type-exp'}">
          <div class="saved-card-header">
            <div class="problem-badges">
              <span class="saved-type-badge">${badgeText}</span>
              ${verdictHtml}
              <span class="exam-badge">${escapeHtml(chLabel)} · ${srcLabel} ${escapeHtml(it.p.numLabel)} (${escapeHtml(it.p.exam || '')})</span>
            </div>
          </div>
          <div class="saved-card-question">${escapeHtml(it.p.question.split('\n')[0])}</div>
          <div class="saved-card-body">${formatLegalText(it.text, false)}</div>
          ${pairedExpHtml}
          <div class="saved-card-footer">
            <button class="small-btn" onclick="jumpToHit('${it.ch.id}', 'problem', '${it.p.id}')">원본 문제로 이동</button>
            <button class="small-btn" onclick="${removeCall}">저장 해제</button>
          </div>
        </article>
      `;
    }).join('');
  }

  window.resetCurrentChapterProgress = function () {
    const ch = chapters.find(c => c.id === state.currentChapterId);
    if (!ch || !confirm(`'${ch.title}' 단원의 풀이 기록을 초기화할까요?`)) return;
    for (const p of ch.problems) {
      delete state.answers[p.id];
    }
    saveState();
    renderSidebar();
    renderCurrentChapter();
    updateOverallStats();
  };

  window.resetAllProgress = function () {
    if (!confirm('전체 단원의 풀이 기록, 북마크, 저장한 선지·해설을 모두 초기화할까요?')) return;
    state.answers = {};
    state.bookmarks = {};
    state.savedChoices = {};
    state.savedExps = {};
    saveState();
    renderSidebar();
    renderCurrentChapter();
    updateOverallStats();
  };

  // Global Search
  function handleSearchInput(e) {
    const q = e.target.value.trim();
    document.getElementById('clearSearchBtn').classList.toggle('hidden', !q);
    if (!q) {
      clearSearch(true);
      return;
    }
    runGlobalSearch(q);
  }

  window.clearSearch = function (silent) {
    const input = document.getElementById('globalSearch');
    if (input) input.value = '';
    document.getElementById('clearSearchBtn').classList.add('hidden');
    document.getElementById('searchBanner').classList.add('hidden');
    document.getElementById('searchView').classList.add('hidden');
    if (!silent) updateTabUI();
  };

  function highlightQuery(text, q) {
    const escaped = escapeHtml(text);
    const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    return escaped.replace(re, '<mark>$1</mark>');
  }

  function runGlobalSearch(q) {
    const qLower = q.toLowerCase();
    const hits = [];
    for (const ch of chapters) {
      const chLabel = `${String(ch.num).padStart(2, '0')} ${ch.title}`;
      for (const sec of ch.concepts) {
        for (const item of sec.items) {
          if (item.toLowerCase().includes(qLower) || sec.title.toLowerCase().includes(qLower)) {
            hits.push({
              type: '개념',
              chapterId: ch.id,
              tab: 'concept',
              meta: `${chLabel} · 개념 · ${sec.title}`,
              text: item
            });
          }
        }
      }
      for (const p of ch.problems) {
        const hay = [p.question, ...p.choices, ...(p.explanation || [])].join(' ');
        if (hay.toLowerCase().includes(qLower)) {
          hits.push({
            type: '문제',
            chapterId: ch.id,
            tab: 'problem',
            problemId: p.id,
            meta: `${chLabel} · ${p.category === 'nomusa' ? '공인노무사' : '타 시험'} ${p.numLabel} (${p.exam || ''})`,
            text: p.question
          });
        }
      }
    }

    document.getElementById('conceptView').classList.add('hidden');
    document.getElementById('problemView').classList.add('hidden');
    document.getElementById('savedProblemsView').classList.add('hidden');
    document.getElementById('savedView').classList.add('hidden');
    document.getElementById('searchView').classList.remove('hidden');
    document.getElementById('searchBanner').classList.remove('hidden');
    document.getElementById('searchBannerText').textContent = `"${q}" 검색 결과: ${hits.length}건`;

    const container = document.getElementById('searchResultsContainer');
    if (!hits.length) {
      container.innerHTML = '<div class="empty-state">검색 결과가 없습니다.</div>';
      return;
    }

    container.innerHTML = hits.slice(0, 80).map(h => `
      <div class="search-hit" onclick="jumpToHit('${h.chapterId}', '${h.tab}', '${h.problemId || ''}')">
        <div class="search-hit-meta">[${h.type}] ${escapeHtml(h.meta)}</div>
        <div class="search-hit-text">${highlightQuery(h.text, q)}</div>
      </div>
    `).join('');
  }

  window.jumpToHit = function (chapterId, tab, problemId) {
    selectChapter(chapterId, tab);
    if (problemId) {
      setTimeout(() => {
        const el = document.getElementById(`prob_${problemId}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
  };

  document.addEventListener('DOMContentLoaded', init);
})();
