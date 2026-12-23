/* Replacement for Gaia's ComponentUtils: <style scoped> no longer exists, so component styles use @scope. */
(function (exports) {
  'use strict';
  const cache = {};
  function load(url) {
    return cache[url] = cache[url] || fetch(url).then(r => r.ok ? r.text() : '').then(css => {
      css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\(\s*(['"]?)(?!data:|https?:|blob:)([^'")]+)\1\s*\)/g, (_, q, p) => 'url("' + new URL(p, new URL(url, location.href)).href + '")');
      let outer = '';                                   // these can't be nested in @scope
      const inner = css.replace(/@(-\w+-)?(keyframes|font-face)[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, m => { outer += m + '\n'; return ''; }).replace(/@import[^;]*;/g, '');
      return { shadow: css, light: outer + '@scope {\n' + inner + '\n}' };
    });
  }
  exports.ComponentUtils = {
    style(baseUrl) {
      this.style.visibility = 'hidden';
      load(baseUrl + 'style.css').then(c => {
        const s = document.createElement('style'); s.setAttribute('scoped', ''); s.textContent = c.light.replace(new RegExp('(^|[\\s,>+~(}])' + this.localName + '(?![-\\w])', 'g'), '$1' + this.localName + ':where(:scope)'); Node.prototype.appendChild.call(this, s);
        if (this.shadowRoot) { const t = document.createElement('style'); t.textContent = c.shadow; this.shadowRoot.appendChild(t); }
        this.style.visibility = '';
      }, () => { this.style.visibility = ''; });
    }
  };
})(window);
