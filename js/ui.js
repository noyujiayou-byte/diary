const UI = {
  // 兼容旧数据：将旧格式转为新格式
  normalizeEntry(entry) {
    if (entry.blocks) return entry; // 已经是新格式
    const blocks = [];
    if (entry.content) {
      blocks.push({ type: 'text', content: entry.content });
    }
    if (entry.images && entry.images.length > 0) {
      entry.images.forEach(img => {
        blocks.push({ type: 'image', data: img });
      });
    }
    if (blocks.length === 0) {
      blocks.push({ type: 'text', content: '' });
    }
    return { ...entry, blocks };
  },

  renderTOC(entries) {
    if (entries.length === 0) {
      return `
        <div class="toc-page page" data-page="toc">
          <div class="toc-header"><h2>目 录</h2></div>
          <div class="toc-empty">
            <p>还没有日记</p>
            <p style="margin-top:8px;font-size:13px">点击 ✏️ 开始写第一篇</p>
          </div>
          <div class="page-number">— 1 —</div>
        </div>`;
    }
    let html = `<div class="toc-page page" data-page="toc">
      <div class="toc-header"><h2>目 录</h2></div>
      <ul class="toc-list">`;
    entries.forEach((entry, i) => {
      const pageNum = i + 2;
      const mood = entry.mood || '';
      const dateStr = Utils.formatDateShort(entry.date);
      const title = Utils.truncate(entry.title || '无标题', 20);
      html += `
        <li class="toc-item" data-index="${i}">
          <span class="toc-item-title">${this._esc(title)}</span>
          <span class="toc-item-meta">
            ${mood ? `<span class="toc-item-mood">${mood}</span>` : ''}
            <span class="toc-item-date">${dateStr}</span>
          </span>
          <span class="toc-item-page">${pageNum}</span>
        </li>`;
    });
    html += `</ul><div class="page-number">— 1 —</div></div>`;
    return html;
  },

  renderDiaryPage(entry, pageNum) {
    const normalized = this.normalizeEntry(entry);
    const title = normalized.title || '无标题';
    const dateStr = Utils.formatDate(normalized.date) + ' ' + Utils.getWeekday(normalized.date);
    const mood = normalized.mood || '';
    const weather = normalized.weather ? (Utils.weatherEmoji[normalized.weather] || normalized.weather) : '';

    let bodyHtml = '';
    (normalized.blocks || []).forEach(block => {
      if (block.type === 'text' && block.content) {
        bodyHtml += `<div class="diary-block-text">${this._esc(block.content)}</div>`;
      } else if (block.type === 'image' && block.data) {
        bodyHtml += `<div class="diary-block-image" onclick="App.openImageViewer(this)"><img src="${block.data}" alt="照片"></div>`;
      } else if (block.type === 'audio' && block.data) {
        const dur = block.duration ? Utils.formatDuration(block.duration) : '';
        bodyHtml += `<div class="diary-block-audio">
          <button class="audio-play-btn" onclick="App.playAudio(this)" data-src="${block.data}">▶</button>
          <span class="audio-duration">${dur}</span>
        </div>`;
      }
    });

    return `
      <div class="diary-page page" data-page="${pageNum}" data-id="${normalized.id}">
        <h3 class="diary-title">${this._esc(title)}</h3>
        <div class="diary-meta-row">
          <span>${dateStr}</span>
          ${mood ? `<span>${mood}</span>` : ''}
          ${weather ? `<span>${weather}</span>` : ''}
        </div>
        <div class="diary-body">${bodyHtml}</div>
        <div class="page-number">— ${pageNum} —</div>
      </div>`;
  },

  renderAllPages(entries) {
    let html = this.renderTOC(entries);
    entries.forEach((entry, i) => {
      html += this.renderDiaryPage(entry, i + 2);
    });
    return html;
  },

  highlightText(text, keyword) {
    if (!keyword) return this._esc(text);
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return this._esc(text).replace(
      new RegExp(escaped, 'gi'),
      match => `<span class="highlight">${match}</span>`
    );
  },

  renderSearchResults(entries, keyword) {
    if (entries.length === 0) {
      return `<div class="toc-empty"><p>没有找到相关日记</p></div>`;
    }
    let html = '<ul class="toc-list">';
    entries.forEach((entry, i) => {
      const normalized = this.normalizeEntry(entry);
      const pageNum = i + 2;
      const title = normalized.title || '无标题';
      html += `
        <li class="toc-item" data-index="${i}">
          <span class="toc-item-title">${this.highlightText(title, keyword)}</span>
          <span class="toc-item-page">${pageNum}</span>
        </li>`;
    });
    html += '</ul>';
    return html;
  },

  _esc(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
};
