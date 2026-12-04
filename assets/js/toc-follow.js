(() => {
  'use strict';

  let cleanup = () => {};

  function initialize() {
    cleanup();
    cleanup = () => {};
    const toc = document.getElementById('markdown-toc');
    if (!toc || document.body.classList.contains('no-toc')) return;

    const sections = Array.from(toc.querySelectorAll('a[href^="#"]')).map(link => {
      let id;
      try { id = decodeURIComponent(link.getAttribute('href').slice(1)); }
      catch (_) { return null; }
      const heading = document.getElementById(id);
      return heading && /^H[1-6]$/.test(heading.tagName) ? { link, heading } : null;
    }).filter(Boolean);
    if (!sections.length) return;

    const marker = document.createElement('div');
    marker.style.position = 'relative';
    marker.style.top = '-1rem';
    toc.before(marker);
    let activeLink = null;
    let previousWeight = '';
    let frame = 0;
    let forceFollow = true;

    function clearActive() {
      if (!activeLink) return;
      activeLink.style.fontWeight = previousWeight;
      activeLink.removeAttribute('aria-current');
    }

    function followLink(link) {
      const style = getComputedStyle(toc);
      if (!['fixed', 'sticky'].includes(style.position) ||
          !['auto', 'scroll'].includes(style.overflowY) || toc.clientHeight === 0 ||
          toc.scrollHeight <= toc.clientHeight) return;

      const box = toc.getBoundingClientRect();
      const item = link.getBoundingClientRect();
      const top = box.top + toc.clientTop + 12;
      const bottom = box.top + toc.clientTop + toc.clientHeight - 12;
      // Move only the TOC; scrollIntoView could also move the article.
      if (item.top < top) toc.scrollTop += item.top - top;
      else if (item.bottom > bottom) toc.scrollTop += item.bottom - bottom;
    }

    function update() {
      frame = 0;
      if (!toc.isConnected) return;
      toc.classList.toggle('affix', marker.getBoundingClientRect().top <= 0);

      const readingTop = Math.min(96, window.innerHeight / 4);
      let current = sections[0];
      for (const section of sections) {
        if (section.heading.getBoundingClientRect().top > readingTop) break;
        current = section;
      }
      // The last heading may never reach the reading line in a short final section.
      if (window.scrollY > 0 &&
          window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        current = sections[sections.length - 1];
      }

      const changed = current.link !== activeLink;
      if (changed) {
        clearActive();
        activeLink = current.link;
        previousWeight = activeLink.style.fontWeight;
        activeLink.style.fontWeight = 'bold';
        activeLink.setAttribute('aria-current', 'location');
      }
      if (changed || forceFollow) followLink(activeLink);
      forceFollow = false;
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function resize() {
      forceFollow = true;
      schedule();
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', resize);
    cleanup = () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(frame);
      clearActive();
      marker.remove();
    };
    schedule();
  }

  document.addEventListener('hy-push-state-after', initialize, true);
  document.addEventListener('hy-push-state-load', initialize, true);
  document.querySelector('hy-push-state')?.addEventListener('load', initialize);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else { initialize(); }
})();
