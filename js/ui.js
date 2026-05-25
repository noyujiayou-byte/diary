const UI = {
  renderTOC(entries, currentPage) {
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
      const pageNum = i + 2; // 第1页是目录
      const mood = entry.mood ? Utils.moodEmoji[entry.mood] : '';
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
    const title = entry.title || '无标题';
    const dateStr = Utils.formatDate(entry.date) + ' ' + Utils.getWeekday(entry.date);
    const mood = entry.mood ? Utils.moodEmoji[entry.mood] : '';
    const weather = entry.weather ? Utils.weatherEmoji[entry.weather] : '';

    // 将图片 base64 嵌入到正文中
    let bodyHtml = this._esc(entry.content || '');
    if (entry.images && entry.images.length > 0) {
      entry.images.forEach((img, i) => {
        // 在正文末尾追加图片
        bodyHtml += `\n<img src="${img}" alt="照片${i + 1}">`;
      });
    }

    return `
      <div class="diary-page page" data-page="${pageNum}" data-id="${entry.id}">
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
      const pageNum = i + 2;
      const title = entry.title || '无标题';
      const preview = Utils.truncate(entry.content || '', 30);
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
