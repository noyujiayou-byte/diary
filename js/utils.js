const Utils = {
  genId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  },

  formatDate(ts) {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}年${m}月${day}日`;
  },

  formatDateShort(ts) {
    const d = new Date(ts);
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  },

  formatTime(ts) {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },

  getWeekday(ts) {
    const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return days[new Date(ts).getDay()];
  },

  getDateKey(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  },

  getToday() {
    return new Date().setHours(0, 0, 0, 0);
  },

  moodEmoji: {
    happy: '😊', good: '🙂', neutral: '😐',
    sad: '😢', angry: '😤', love: '🥰'
  },

  weatherEmoji: {
    sunny: '☀️', cloudy: '⛅', rainy: '🌧️',
    snowy: '❄️', windy: '💨', night: '🌙'
  },

  formatDuration(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  },

  truncate(str, len = 50) {
    return str.length > len ? str.slice(0, len) + '...' : str;
  },

  async fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  },

  toast(msg, duration = 2000) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), duration);
  }
};
