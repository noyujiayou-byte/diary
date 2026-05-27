const App = {
  password: null,
  entries: [],
  currentPage: 0,
  totalPages: 0,
  editingId: null,
  selectedMood: null,
  selectedWeather: null,
  editorBlocks: [],
  lockTimeout: null,
  touchStartX: 0,
  touchStartY: 0,
  mediaRecorder: null,
  recordChunks: [],
  recordStartTime: 0,
  recordTimer: null,
  currentAudio: null,

  async init() {
    try {
      await DB.init();
      this._bindEvents();
      await this._checkFirstUse();
      this._startLockTimer();
      if ('serviceWorker' in navigator && location.protocol === 'https:') {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      }
    } catch (e) {
      console.error('初始化失败:', e);
      document.getElementById('lock-hint').textContent = '初始化失败: ' + e.message;
    }
  },

  _bindEvents() {
    // 锁屏
    document.getElementById('btn-unlock').addEventListener('click', () => this._handleUnlock());
    document.getElementById('pin-input').addEventListener('keydown', e => { if (e.key === 'Enter') this._handleUnlock(); });
    document.getElementById('pin-confirm').addEventListener('keydown', e => { if (e.key === 'Enter') this._handleUnlock(); });

    // 工具栏
    document.getElementById('btn-toc').addEventListener('click', () => this._goToPage(0));
    document.getElementById('btn-new').addEventListener('click', () => this._openEditor());
    document.getElementById('btn-settings').addEventListener('click', () => this._openSettings());
    document.getElementById('btn-search').addEventListener('click', () => this._toggleSearch());
    document.getElementById('btn-search-close').addEventListener('click', () => this._closeSearch());
    document.getElementById('search-input').addEventListener('input', e => this._handleSearch(e.target.value));

    // 翻页
    document.getElementById('btn-prev').addEventListener('click', () => this._prevPage());
    document.getElementById('btn-next').addEventListener('click', () => this._nextPage());

    // 触摸翻页
    const bookEl = document.getElementById('book');
    bookEl.addEventListener('touchstart', e => {
      this.touchStartX = e.touches[0].clientX;
      this.touchStartY = e.touches[0].clientY;
    }, { passive: true });
    bookEl.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - this.touchStartX;
      const dy = e.changedTouches[0].clientY - this.touchStartY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) this._nextPage(); else this._prevPage();
      }
    });

    // 编辑器
    document.getElementById('btn-editor-cancel').addEventListener('click', () => this._closeEditor());
    document.getElementById('btn-editor-save').addEventListener('click', () => this._saveEntry());
    document.getElementById('btn-insert-photo').addEventListener('click', () => document.getElementById('photo-input').click());
    document.getElementById('photo-input').addEventListener('change', e => this._handlePhotoSelect(e));

    // 心情选择
    document.querySelectorAll('.mood-opt:not(.mood-custom)').forEach(el => {
      el.addEventListener('click', () => this._selectMood(el.dataset.mood));
    });
    document.getElementById('mood-custom-btn').addEventListener('click', () => {
      const inp = document.getElementById('mood-custom-input');
      inp.style.display = inp.style.display === 'none' ? 'block' : 'none';
      if (inp.style.display === 'block') inp.focus();
    });
    document.getElementById('mood-custom-input').addEventListener('change', e => {
      const v = e.target.value.trim();
      if (v) this._selectMood(v);
      e.target.style.display = 'none';
      e.target.value = '';
    });

    // 天气选择
    document.querySelectorAll('.weather-opt').forEach(el => {
      el.addEventListener('click', () => this._selectWeather(el.dataset.weather));
    });

    // 录音
    document.getElementById('btn-insert-record').addEventListener('click', () => this._toggleRecordPanel());
    document.getElementById('btn-record-start').addEventListener('click', () => this._startRecording());
    document.getElementById('btn-record-stop').addEventListener('click', () => this._stopRecording());
    document.getElementById('btn-record-cancel').addEventListener('click', () => this._cancelRecording());
    document.getElementById('btn-record-insert').addEventListener('click', () => this._insertRecording());

    // 图片查看器
    document.getElementById('viewer-close').addEventListener('click', () => this._closeImageViewer());
    document.getElementById('image-viewer').addEventListener('click', e => {
      if (e.target === e.currentTarget) this._closeImageViewer();
    });

    // 设置
    document.getElementById('btn-settings-close').addEventListener('click', () => this._closeSettings());
    document.getElementById('btn-change-pw').addEventListener('click', () => this._changePassword());
    document.getElementById('btn-export').addEventListener('click', () => this._exportData());
    document.getElementById('btn-import').addEventListener('click', () => document.getElementById('import-input').click());
    document.getElementById('import-input').addEventListener('change', e => this._importData(e));
    document.getElementById('btn-clear-all').addEventListener('click', () => this._clearAll());

    // 自动锁屏
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._resetLockTimer();
    });
  },

  // ===== 锁屏 =====
  async _checkFirstUse() {
    try {
      const hash = await DB.getMeta('pwHash');
      if (!hash) {
        document.getElementById('lock-subtitle').textContent = '首次使用，请设置密码';
        document.getElementById('pin-confirm').style.display = 'block';
        document.getElementById('btn-unlock').textContent = '设置密码';
      }
    } catch (e) {
      console.error('检查首次使用失败:', e);
      document.getElementById('lock-hint').textContent = '数据库初始化中，请稍后重试';
    }
  },

  async _handleUnlock() {
    const btn = document.getElementById('btn-unlock');
    const origText = btn.textContent;
    btn.textContent = '处理中...';
    btn.disabled = true;
    try {
      const pin = document.getElementById('pin-input').value;
      if (!pin) { this._showHint('请输入密码'); return; }
      const hash = await DB.getMeta('pwHash');
      if (!hash) {
        const confirmVal = document.getElementById('pin-confirm').value;
        if (pin !== confirmVal) { this._showHint('两次密码不一致'); return; }
        const pwHash = await Crypto.hashPassword(pin);
        await DB.setMeta('pwHash', pwHash);
        this.password = pin;
        await this._enterNotebook();
      } else {
        const pwHash = await Crypto.hashPassword(pin);
        if (pwHash !== hash) { this._showHint('密码错误'); return; }
        this.password = pin;
        await this._enterNotebook();
      }
    } catch (e) {
      console.error('解锁失败:', e);
      this._showHint('出错了: ' + e.message);
    } finally {
      btn.textContent = origText;
      btn.disabled = false;
    }
  },

  async _enterNotebook() {
    try {
      document.getElementById('view-lock').classList.remove('active');
      document.getElementById('notebook').style.display = 'flex';
      await this._loadEntries();
      this._renderPages();
      this._goToPage(0);
    } catch (e) {
      console.error('进入笔记本失败:', e);
      this._showHint('加载失败: ' + e.message);
    }
  },

  _showHint(msg) {
    document.getElementById('lock-hint').textContent = msg;
    setTimeout(() => { document.getElementById('lock-hint').textContent = ''; }, 2000);
  },

  _startLockTimer() { this._resetLockTimer(); },

  _resetLockTimer() {
    clearTimeout(this.lockTimeout);
    this.lockTimeout = setTimeout(() => {
      if (document.getElementById('notebook').style.display !== 'none') this._lockApp();
    }, 5 * 60 * 1000);
  },

  _lockApp() {
    this.password = null;
    document.getElementById('notebook').style.display = 'none';
    document.getElementById('view-lock').classList.add('active');
    document.getElementById('pin-input').value = '';
    document.getElementById('pin-confirm').value = '';
    document.getElementById('lock-hint').textContent = '';
    this._checkFirstUse();
  },

  // ===== 数据 =====
  async _loadEntries() {
    const raw = await DB.getAllEntries();
    this.entries = [];
    for (const entry of raw) {
      try {
        const decrypted = await Crypto.decrypt(entry.encrypted, this.password);
        const data = JSON.parse(decrypted);
        this.entries.push({ id: entry.id, date: entry.date, ...data });
      } catch (e) {
        console.error('解密失败:', entry.id, e);
      }
    }
    this.entries.sort((a, b) => b.date - a.date);
  },

  _renderPages() {
    const book = document.getElementById('book');
    book.innerHTML = UI.renderAllPages(this.entries);
    this.totalPages = this.entries.length + 1;
    this._bindTOCClicks();
    this._updatePageInfo();
    this._updateNavButtons();
  },

  _bindTOCClicks() {
    document.querySelectorAll('.toc-item').forEach(el => {
      el.addEventListener('click', () => {
        this._goToPage(parseInt(el.dataset.index) + 1);
      });
    });
  },

  // ===== 翻页 =====
  _goToPage(pageNum) {
    if (pageNum < 0 || pageNum >= this.totalPages) return;
    this._resetLockTimer();
    const pages = document.querySelectorAll('.page');
    const oldPage = this.currentPage;
    this.currentPage = pageNum;
    pages.forEach((page, i) => {
      page.classList.remove('flipping', 'flipping-back');
      if (i === pageNum) {
        page.classList.remove('hidden');
        if (oldPage !== pageNum) {
          page.classList.add(oldPage > pageNum ? 'flipping-back' : 'flipping');
          setTimeout(() => page.classList.remove('flipping', 'flipping-back'), 500);
        }
      } else {
        page.classList.add('hidden');
      }
    });
    this._updatePageInfo();
    this._updateNavButtons();
  },

  _prevPage() { if (this.currentPage > 0) this._goToPage(this.currentPage - 1); },
  _nextPage() { if (this.currentPage < this.totalPages - 1) this._goToPage(this.currentPage + 1); },

  _updatePageInfo() {
    document.getElementById('page-info').textContent = `第 ${this.currentPage + 1} 页 / 共 ${this.totalPages} 页`;
  },

  _updateNavButtons() {
    document.getElementById('btn-prev').disabled = this.currentPage <= 0;
    document.getElementById('btn-next').disabled = this.currentPage >= this.totalPages - 1;
  },

  // ===== 搜索 =====
  _toggleSearch() {
    const bar = document.getElementById('search-bar');
    const visible = bar.style.display !== 'none';
    bar.style.display = visible ? 'none' : 'flex';
    if (!visible) document.getElementById('search-input').focus();
    else this._renderPages();
  },

  _closeSearch() {
    document.getElementById('search-bar').style.display = 'none';
    document.getElementById('search-input').value = '';
    this._renderPages();
  },

  _handleSearch(keyword) {
    if (!keyword.trim()) { this._renderPages(); return; }
    const kw = keyword.trim().toLowerCase();
    const matched = this.entries.filter(e => {
      const normalized = UI.normalizeEntry(e);
      const text = (normalized.blocks || []).filter(b => b.type === 'text').map(b => b.content).join(' ');
      return (normalized.title || '').toLowerCase().includes(kw) || text.toLowerCase().includes(kw);
    });
    const book = document.getElementById('book');
    book.innerHTML = `<div class="toc-page page" data-page="toc" style="position:relative;transform:none;opacity:1;">
      <div class="toc-header"><h2>搜索结果</h2></div>
      ${UI.renderSearchResults(matched, keyword.trim())}
    </div>`;
    book.querySelectorAll('.toc-item').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.index);
        this._closeSearch();
        this._renderPages();
        this._goToPage(idx + 1);
      });
    });
  },

  // ===== 编辑器 =====
  _openEditor(entry) {
    this.editingId = entry ? entry.id : null;
    const normalized = entry ? UI.normalizeEntry(entry) : null;
    this.selectedMood = normalized ? normalized.mood : null;
    this.selectedWeather = normalized ? normalized.weather : null;

    document.getElementById('editor-title').value = normalized ? (normalized.title || '') : '';
    document.getElementById('editor-date').textContent = Utils.formatDate(Date.now()) + ' ' + Utils.getWeekday(Date.now());

    // 初始化 blocks
    if (normalized && normalized.blocks) {
      this.editorBlocks = normalized.blocks.map(b => ({ ...b, id: Utils.genId() }));
    } else {
      this.editorBlocks = [{ id: Utils.genId(), type: 'text', content: '' }];
    }

    // 心情
    document.querySelectorAll('.mood-opt').forEach(el => {
      el.classList.toggle('selected', el.dataset.mood === this.selectedMood);
    });
    // 天气
    document.querySelectorAll('.weather-opt').forEach(el => {
      el.classList.toggle('selected', el.dataset.weather === this.selectedWeather);
    });

    this._renderEditorBlocks();
    document.getElementById('editor-overlay').style.display = 'flex';
  },

  _closeEditor() {
    document.getElementById('editor-overlay').style.display = 'none';
    this.editingId = null;
    this.editorBlocks = [];
    this._stopCurrentAudio();
  },

  _selectMood(mood) {
    this.selectedMood = this.selectedMood === mood ? null : mood;
    document.querySelectorAll('.mood-opt').forEach(el => {
      el.classList.toggle('selected', el.dataset.mood === this.selectedMood);
    });
  },

  _selectWeather(weather) {
    this.selectedWeather = this.selectedWeather === weather ? null : weather;
    document.querySelectorAll('.weather-opt').forEach(el => {
      el.classList.toggle('selected', el.dataset.weather === this.selectedWeather);
    });
  },

  // ===== 分段式编辑器 =====
  _renderEditorBlocks() {
    const container = document.getElementById('editor-blocks');
    container.innerHTML = '';
    this.editorBlocks.forEach((block, i) => {
      const div = document.createElement('div');
      div.className = 'editor-block';
      div.dataset.blockId = block.id;

      if (block.type === 'text') {
        div.innerHTML = `<textarea class="editor-block-text" data-placeholder="写下你的日记...">${this._esc(block.content || '')}</textarea>`;
        const textarea = div.querySelector('textarea');
        textarea.addEventListener('input', () => {
          block.content = textarea.value;
        });
        // 自动调整高度
        const autoResize = () => { textarea.style.height = 'auto'; textarea.style.height = textarea.scrollHeight + 'px'; };
        textarea.addEventListener('input', autoResize);
        setTimeout(autoResize, 0);
      } else if (block.type === 'image') {
        div.innerHTML = `
          <div class="editor-block-image">
            <img src="${block.data}" alt="照片">
            <button class="editor-block-remove" data-block-id="${block.id}">✕</button>
          </div>`;
        div.querySelector('.editor-block-remove').addEventListener('click', () => {
          this.editorBlocks = this.editorBlocks.filter(b => b.id !== block.id);
          this._renderEditorBlocks();
        });
      } else if (block.type === 'audio') {
        const dur = block.duration ? Utils.formatDuration(block.duration) : '';
        div.innerHTML = `
          <div class="editor-block-audio">
            <button class="audio-play-btn" data-src="${block.data}">▶</button>
            <span class="audio-duration">录音 ${dur}</span>
            <button class="editor-block-remove" data-block-id="${block.id}">✕</button>
          </div>`;
        div.querySelector('.audio-play-btn').addEventListener('click', (e) => this.playAudio(e.target));
        div.querySelector('.editor-block-remove').addEventListener('click', () => {
          this.editorBlocks = this.editorBlocks.filter(b => b.id !== block.id);
          this._renderEditorBlocks();
        });
      }
      container.appendChild(div);
    });

    // 如果最后一个 block 不是空 text，添加一个新的空 text block
    const last = this.editorBlocks[this.editorBlocks.length - 1];
    if (!last || last.type !== 'text' || last.content) {
      const newBlock = { id: Utils.genId(), type: 'text', content: '' };
      this.editorBlocks.push(newBlock);
      const div = document.createElement('div');
      div.className = 'editor-block';
      div.dataset.blockId = newBlock.id;
      div.innerHTML = `<textarea class="editor-block-text" data-placeholder="继续写..."></textarea>`;
      const textarea = div.querySelector('textarea');
      textarea.addEventListener('input', () => { newBlock.content = textarea.value; });
      container.appendChild(div);
    }
  },

  async _handlePhotoSelect(e) {
    const files = Array.from(e.target.files);
    for (const file of files) {
      const b64 = await Utils.fileToBase64(file);
      const imgBlock = { id: Utils.genId(), type: 'image', data: b64 };
      // 在最后一个 text block 之前插入图片
      const lastTextIdx = this.editorBlocks.length - 1;
      this.editorBlocks.splice(lastTextIdx, 0, imgBlock);
    }
    this._renderEditorBlocks();
    e.target.value = '';
  },

  // ===== 录音 =====
  _toggleRecordPanel() {
    const panel = document.getElementById('record-panel');
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  },

  async _startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaRecorder = new MediaRecorder(stream);
      this.recordChunks = [];
      this.mediaRecorder.ondataavailable = e => { if (e.data.size > 0) this.recordChunks.push(e.data); };
      this.mediaRecorder.start();
      this.recordStartTime = Date.now();
      document.getElementById('btn-record-start').style.display = 'none';
      document.getElementById('btn-record-stop').style.display = 'block';
      document.querySelector('.record-actions').style.display = 'none';
      document.getElementById('btn-insert-record').classList.add('recording');

      this.recordTimer = setInterval(() => {
        const elapsed = (Date.now() - this.recordStartTime) / 1000;
        document.getElementById('record-time').textContent = Utils.formatDuration(elapsed);
      }, 100);
    } catch (e) {
      Utils.toast('无法访问麦克风');
    }
  },

  _stopRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
      this.mediaRecorder.stream.getTracks().forEach(t => t.stop());
    }
    clearInterval(this.recordTimer);
    document.getElementById('btn-record-start').style.display = 'block';
    document.getElementById('btn-record-stop').style.display = 'none';
    document.querySelector('.record-actions').style.display = 'flex';
    document.getElementById('btn-insert-record').classList.remove('recording');

    const elapsed = (Date.now() - this.recordStartTime) / 1000;
    this._pendingRecordDuration = elapsed;
  },

  async _insertRecording() {
    if (this.recordChunks.length === 0) { Utils.toast('没有录音'); return; }
    const blob = new Blob(this.recordChunks, { type: 'audio/webm' });
    const b64 = await Utils.fileToBase64(blob);
    const audioBlock = { id: Utils.genId(), type: 'audio', data: b64, duration: this._pendingRecordDuration || 0 };
    const lastTextIdx = this.editorBlocks.length - 1;
    this.editorBlocks.splice(lastTextIdx, 0, audioBlock);
    this._renderEditorBlocks();
    this._cancelRecording();
    Utils.toast('录音已插入');
  },

  _cancelRecording() {
    this.recordChunks = [];
    clearInterval(this.recordTimer);
    document.getElementById('record-time').textContent = '00:00';
    document.getElementById('btn-record-start').style.display = 'block';
    document.getElementById('btn-record-stop').style.display = 'none';
    document.querySelector('.record-actions').style.display = 'none';
    document.getElementById('record-panel').style.display = 'none';
    document.getElementById('btn-insert-record').classList.remove('recording');
  },

  // ===== 播放音频 =====
  playAudio(btn) {
    this._stopCurrentAudio();
    const src = btn.dataset.src;
    if (!src) return;
    this.currentAudio = new Audio(src);
    btn.textContent = '⏸';
    this.currentAudio.play();
    this.currentAudio.onended = () => { btn.textContent = '▶'; this.currentAudio = null; };
    this.currentAudio.onerror = () => { btn.textContent = '▶'; this.currentAudio = null; };
  },

  _stopCurrentAudio() {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
      document.querySelectorAll('.audio-play-btn').forEach(b => b.textContent = '▶');
    }
  },

  // ===== 图片查看器 =====
  openImageViewer(el) {
    const img = el.querySelector('img');
    if (!img) return;
    document.getElementById('viewer-img').src = img.src;
    document.getElementById('image-viewer').style.display = 'flex';
  },

  _closeImageViewer() {
    document.getElementById('image-viewer').style.display = 'none';
    document.getElementById('viewer-img').src = '';
  },

  // ===== 保存 =====
  async _saveEntry() {
    const title = document.getElementById('editor-title').value.trim();

    // 过滤掉空的 text block
    const blocks = this.editorBlocks.filter(b => {
      if (b.type === 'text') return b.content && b.content.trim();
      return true;
    });
    if (blocks.length === 0) {
      Utils.toast('请输入日记内容');
      return;
    }

    const firstText = blocks.find(b => b.type === 'text');
    const autoTitle = title || (firstText ? firstText.content.split('\n')[0].slice(0, 20) : '日记');

    const data = {
      title: autoTitle,
      mood: this.selectedMood,
      weather: this.selectedWeather,
      blocks: blocks.map(b => {
        const clean = { type: b.type };
        if (b.type === 'text') clean.content = b.content;
        else if (b.type === 'image') clean.data = b.data;
        else if (b.type === 'audio') { clean.data = b.data; clean.duration = b.duration; }
        return clean;
      })
    };

    const encrypted = await Crypto.encrypt(JSON.stringify(data), this.password);
    const entry = {
      id: this.editingId || Utils.genId(),
      date: this.editingId
        ? (this.entries.find(e => e.id === this.editingId)?.date || Date.now())
        : Date.now(),
      encrypted: encrypted
    };

    await DB.saveEntry(entry);
    this._closeEditor();
    await this._loadEntries();
    this._renderPages();
    Utils.toast(this.editingId ? '已更新' : '已保存');
  },

  // ===== 设置 =====
  _openSettings() { document.getElementById('settings-overlay').style.display = 'flex'; },
  _closeSettings() { document.getElementById('settings-overlay').style.display = 'none'; },

  async _changePassword() {
    const oldPw = prompt('请输入旧密码:');
    if (!oldPw) return;
    const oldHash = await Crypto.hashPassword(oldPw);
    if (oldHash !== await DB.getMeta('pwHash')) { Utils.toast('旧密码错误'); return; }
    const newPw = prompt('请输入新密码:');
    if (!newPw || newPw.length < 1) return;
    const newPw2 = prompt('确认新密码:');
    if (newPw !== newPw2) { Utils.toast('两次密码不一致'); return; }

    const raw = await DB.getAllEntries();
    for (const entry of raw) {
      try {
        const decrypted = await Crypto.decrypt(entry.encrypted, oldPw);
        const reEncrypted = await Crypto.encrypt(decrypted, newPw);
        entry.encrypted = reEncrypted;
        await DB.saveEntry(entry);
      } catch (e) { console.error('重新加密失败:', entry.id); }
    }
    const newHash = await Crypto.hashPassword(newPw);
    await DB.setMeta('pwHash', newHash);
    this.password = newPw;
    Utils.toast('密码已修改');
    this._closeSettings();
  },

  async _exportData() {
    const raw = await DB.getAllEntries();
    const data = { version: 2, entries: raw };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diary-backup-${Utils.formatDate(Date.now()).replace(/[年月日]/g, '')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    Utils.toast('备份已下载');
    this._closeSettings();
  },

  async _importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.entries || !Array.isArray(data.entries)) throw new Error('格式错误');
      for (const entry of data.entries) await DB.saveEntry(entry);
      await this._loadEntries();
      this._renderPages();
      this._goToPage(0);
      Utils.toast(`已导入 ${data.entries.length} 篇日记`);
    } catch (err) {
      Utils.toast('导入失败: 文件格式错误');
    }
    e.target.value = '';
    this._closeSettings();
  },

  async _clearAll() {
    if (!confirm('确定清除所有数据？此操作不可恢复！')) return;
    if (!confirm('再次确认：真的要删除所有日记吗？')) return;
    await DB.clearAll();
    this.entries = [];
    this._renderPages();
    this._goToPage(0);
    Utils.toast('已清除所有数据');
    this._closeSettings();
  },

  _esc(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};

App.init();
