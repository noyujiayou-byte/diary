const Crypto = {
  _hasSubtle: !!(window.crypto && window.crypto.subtle),

  // ===== 底层工具 =====
  _toBase64(bytes) {
    let binary = '';
    bytes.forEach(b => binary += String.fromCharCode(b));
    return btoa(binary);
  },

  _fromBase64(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  },

  _randomBytes(n) {
    const arr = new Uint8Array(n);
    crypto.getRandomValues(arr);
    return arr;
  },

  // 简单哈希（用于 HTTP 环境下的密钥派生）
  _simpleHash(password, salt) {
    // 将密码和盐组合后进行多轮哈希
    let h = 0x811c9dc5;
    const combined = password + Array.from(salt).join(',');
    for (let round = 0; round < 1000; round++) {
      const str = combined + round;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
        h = h >>> 0;
      }
    }
    // 生成 32 字节密钥
    const key = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      let v = h;
      for (let j = 0; j < 4; j++) {
        v ^= (password.charCodeAt(i % password.length) + i * 37 + j * 13) & 0xff;
        v = Math.imul(v, 0x01000193) >>> 0;
      }
      key[i] = v & 0xff;
      h = Math.imul(h ^ i, 0x01000193) >>> 0;
    }
    return key;
  },

  // XOR 加密/解密
  _xorCrypt(data, key) {
    const result = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) {
      result[i] = data[i] ^ key[i % key.length];
    }
    return result;
  },

  // ===== Web Crypto API（HTTPS 环境） =====
  async _deriveKey(password, salt) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  },

  async _encryptAES(plaintext, password) {
    const enc = new TextEncoder();
    const salt = this._randomBytes(16);
    const iv = this._randomBytes(12);
    const key = await this._deriveKey(password, salt);
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      enc.encode(plaintext)
    );
    const combined = new Uint8Array(salt.length + iv.length + encrypted.byteLength);
    combined.set(salt, 0);
    combined.set(iv, salt.length);
    combined.set(new Uint8Array(encrypted), salt.length + iv.length);
    return 'AES:' + this._toBase64(combined);
  },

  async _decryptAES(cipherB64, password) {
    const combined = this._fromBase64(cipherB64);
    const salt = combined.slice(0, 16);
    const iv = combined.slice(16, 28);
    const data = combined.slice(28);
    const key = await this._deriveKey(password, salt);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      data
    );
    return new TextDecoder().decode(decrypted);
  },

  async _hashSHA256(password) {
    const enc = new TextEncoder();
    const hash = await crypto.subtle.digest('SHA-256', enc.encode(password));
    return 'SHA:' + this._toBase64(new Uint8Array(hash));
  },

  // ===== 简单加密（HTTP 环境） =====
  _encryptSimple(plaintext, password) {
    const salt = this._randomBytes(16);
    const key = this._simpleHash(password, salt);
    const enc = new TextEncoder();
    const data = enc.encode(plaintext);
    const encrypted = this._xorCrypt(data, key);
    const combined = new Uint8Array(salt.length + encrypted.length);
    combined.set(salt, 0);
    combined.set(encrypted, salt.length);
    return 'XOR:' + this._toBase64(combined);
  },

  _decryptSimple(cipherB64, password) {
    const combined = this._fromBase64(cipherB64);
    const salt = combined.slice(0, 16);
    const data = combined.slice(16);
    const key = this._simpleHash(password, salt);
    const decrypted = this._xorCrypt(data, key);
    return new TextDecoder().decode(decrypted);
  },

  _hashSimple(password) {
    const salt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    const key = this._simpleHash(password, salt);
    return 'SIMPLE:' + this._toBase64(key);
  },

  // ===== 公开接口（自动选择加密方式） =====
  async encrypt(plaintext, password) {
    if (this._hasSubtle) {
      return this._encryptAES(plaintext, password);
    }
    return this._encryptSimple(plaintext, password);
  },

  async decrypt(cipherB64, password) {
    if (cipherB64.startsWith('AES:')) {
      return this._decryptAES(cipherB64.slice(4), password);
    }
    if (cipherB64.startsWith('XOR:')) {
      return this._decryptSimple(cipherB64.slice(4), password);
    }
    // 兼容旧格式
    if (this._hasSubtle) {
      return this._decryptAES(cipherB64, password);
    }
    return this._decryptSimple(cipherB64, password);
  },

  async hashPassword(password) {
    if (this._hasSubtle) {
      return this._hashSHA256(password);
    }
    return this._hashSimple(password);
  }
};
