// ==UserScript==
// @name         Instagram Larp
// @namespace    http://tampermonkey.net/
// @version      5.9
// @description  Press Ctrl+F to customize any Instagram profile
// @author       You
// @match        https://www.instagram.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// ==/UserScript==

(function () {
  'use strict';

  const TARGET_NAME = window.location.pathname.replace(/\//g, '').split('?')[0] || 'unknown';
  let currentDisplayName = GM_getValue('customName', TARGET_NAME);

  const VERIFIED_SVG = `<svg aria-label="Verified" fill="rgb(0, 149, 246)" height="18" role="img" viewBox="0 0 40 40" width="18"><title>Verified</title><path d="M19.998 3.094 14.638 0l-2.972 5.15H5.432v6.354L0 14.64 3.094 20 0 25.359l5.432 3.137v5.905h5.975L14.638 40l5.36-3.094L25.358 40l3.232-5.6h6.162v-6.01L40 25.359 36.905 20 40 14.641l-5.248-3.03v-6.46h-6.419L25.358 0l-5.36 3.094Zm7.415 11.225 2.254 2.287-11.43 11.5-6.835-6.93 2.244-2.258 4.587 4.581 9.18-9.18Z" fill-rule="evenodd"></path></svg>`;

  function formatNumber(input) {
    const n = parseInt(input.toString().replace(/[^0-9]/g, ''));
    if (isNaN(n)) return input;
    if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + 'M';
    if (n >= 10000) return Math.round(n / 1000) + 'K';
    if (n >= 1000) return (n / 1000).toFixed(1).replace('.0', '') + 'K';
    return n.toLocaleString('en-US');
  }

  function readOriginalStats() {
    GM_setValue('originalPosts', null);
    GM_setValue('originalFollowers', null);
    GM_setValue('originalFollowing', null);

    const all = [...document.querySelectorAll('*')].filter(el => el.children.length === 0);

    for (const el of all) {
      const text = el.textContent.trim();
      const isNumber = /^[\d,\.]+[KkMm]?$/.test(text);
      if (!isNumber) continue;

      // Grandparent hat "X posts / X followers / X following"
      const grandparentText = (el.parentElement?.parentElement?.textContent || '').toLowerCase();

      if (grandparentText.includes('post') && !GM_getValue('originalPosts', null)) {
        GM_setValue('originalPosts', text);
      } else if (grandparentText.includes('follower') && !grandparentText.includes('following') && !GM_getValue('originalFollowers', null)) {
        GM_setValue('originalFollowers', text);
      } else if (grandparentText.includes('following') && !GM_getValue('originalFollowing', null)) {
        GM_setValue('originalFollowing', text);
      }
    }
  }

  function replaceAllText(oldText, newText) {
    if (!oldText || !newText || oldText === newText) return;
    const trimmed = oldText.trim();
    document.querySelectorAll('*').forEach(el => {
      if (el.children.length === 0 && el.textContent.trim() === trimmed) {
        el.textContent = newText;
      }
    });
  }

  function findNameSpan(name) {
    if (!name) return null;
    const trimmed = name.trim();
    for (const sel of ['h2 span', 'header span', 'section span', 'span']) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.children.length === 0 && el.textContent.trim() === trimmed) {
          return el;
        }
      }
    }
    return null;
  }

  function makeInput(id, label, isTextarea = false) {
    const style = `
      width:100%; box-sizing:border-box;
      padding:10px 13px; border-radius:8px;
      border:1px solid #444; background:#111;
      color:#fff; font-size:14px; outline:none;
      margin-bottom:10px; font-family:sans-serif;
      resize:none;
    `;
    const el = isTextarea
      ? `<textarea id="${id}" rows="2" placeholder="${label}..." style="${style}"></textarea>`
      : `<input id="${id}" type="text" placeholder="${label}..." style="${style}"/>`;
    return `
      <div style="text-align:left; margin-bottom:2px;">
        <label style="color:#aaa; font-size:12px; margin-bottom:4px; display:block;">${label}</label>
        ${el}
      </div>
    `;
  }

  const modal = document.createElement('div');
  modal.id = 'tm-profile-modal';
  modal.innerHTML = `
    <div id="tm-overlay" style="
      display:none; position:fixed; inset:0;
      background:rgba(0,0,0,0.75); z-index:999999;
      align-items:center; justify-content:center;
    ">
      <div style="
        background:#1a1a1a; border:1px solid #555;
        border-radius:14px; padding:30px; width:380px;
        text-align:center; font-family:sans-serif;
        box-shadow: 0 0 30px rgba(0,0,0,0.5);
      ">
        <h3 style="color:#fff; margin:0 0 4px; font-size:17px;">Customize Profile</h3>
        <p style="color:#666; font-size:12px; margin:0 0 20px;">Ctrl+F to open / ESC to close</p>

        ${makeInput('tm-name', 'Username')}

        <div style="text-align:left; margin-bottom:12px; display:flex; align-items:center; gap:10px;">
          <input type="checkbox" id="tm-verified" style="width:18px; height:18px; cursor:pointer; accent-color:#0095f6;"/>
          <label for="tm-verified" style="color:#aaa; font-size:13px; cursor:pointer; display:flex; align-items:center; gap:6px;">
            Verified Badge
            <svg width="16" height="16" viewBox="0 0 40 40" fill="rgb(0, 149, 246)"><path d="M19.998 3.094 14.638 0l-2.972 5.15H5.432v6.354L0 14.64 3.094 20 0 25.359l5.432 3.137v5.905h5.975L14.638 40l5.36-3.094L25.358 40l3.232-5.6h6.162v-6.01L40 25.359 36.905 20 40 14.641l-5.248-3.03v-6.46h-6.419L25.358 0l-5.36 3.094Zm7.415 11.225 2.254 2.287-11.43 11.5-6.835-6.93 2.244-2.258 4.587 4.581 9.18-9.18Z" fill-rule="evenodd"/></svg>
          </label>
        </div>

        ${makeInput('tm-posts', 'Posts (enter number)')}
        ${makeInput('tm-followers', 'Followers (enter number)')}
        ${makeInput('tm-following', 'Following (enter number)')}
        ${makeInput('tm-bio', 'Bio', true)}

        <div style="display:flex; gap:10px; justify-content:center; margin-top:6px; flex-wrap:wrap;">
          <button id="tm-save-btn" style="
            background:#0095f6; color:#fff; border:none;
            padding:10px 26px; border-radius:8px;
            font-size:14px; cursor:pointer; font-weight:600;
          ">Save</button>
          <button id="tm-reset-btn" style="
            background:#c0392b; color:#fff; border:none;
            padding:10px 18px; border-radius:8px;
            font-size:14px; cursor:pointer; font-weight:600;
          ">Reset</button>
          <button id="tm-cancel-btn" style="
            background:transparent; color:#888;
            border:1px solid #444; padding:10px 18px;
            border-radius:8px; font-size:14px; cursor:pointer;
          ">Cancel</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  const overlay = document.getElementById('tm-overlay');

  function openModal() {
    overlay.style.display = 'flex';
    document.getElementById('tm-name').value = GM_getValue('customName', TARGET_NAME);
    document.getElementById('tm-verified').checked = GM_getValue('customVerified', false);
    document.getElementById('tm-posts').value = GM_getValue('customPostsRaw', '');
    document.getElementById('tm-followers').value = GM_getValue('customFollowersRaw', '');
    document.getElementById('tm-following').value = GM_getValue('customFollowingRaw', '');
    document.getElementById('tm-bio').value = GM_getValue('customBio', '');
    setTimeout(() => document.getElementById('tm-name').focus(), 50);
  }

  function closeModal() {
    overlay.style.display = 'none';
  }

  function replaceNumberSmart(oldRaw, newFormatted) {
    if (!oldRaw || !newFormatted) return;
    const oldFormatted = formatNumber(oldRaw);
    document.querySelectorAll('*').forEach(el => {
      if (el.children.length === 0) {
        const t = el.textContent.trim();
        if (t === oldRaw || t === oldFormatted) {
          el.textContent = newFormatted;
        }
      }
    });
  }

  // FIX: Badge wird in den h2 nach dem Name-Span eingefügt (nicht außerhalb)
  function applyVerified(enable) {
    // Altes Badge entfernen
    const existing = document.getElementById('tm-verified-badge');
    if (existing) existing.remove();

    // h2 ID aufräumen falls noch vorhanden (Rückwärtskompatibilität)
    const oldH2 = document.getElementById('tm-verified-h2');
    if (oldH2) oldH2.removeAttribute('id');

    if (!enable) return;

    const nameSpan = findNameSpan(currentDisplayName);
    if (!nameSpan) return;

    const badge = document.createElement('span');
    badge.id = 'tm-verified-badge';
    badge.style.cssText = 'display:inline-flex; align-items:center; vertical-align:middle; margin-left:6px;';
    badge.innerHTML = VERIFIED_SVG;

    // Struktur: div > a > h2 > span
    // Badge muss in den div nach dem a-Tag, div braucht overflow:visible + flex
    const h2 = nameSpan.closest('h2');
    const anchor = h2 ? h2.closest('a') : null;
    const div = anchor ? anchor.parentElement : null;

    if (div) {
      div.id = 'tm-verified-h2-parent';
      div.style.display = 'flex';
      div.style.alignItems = 'center';
      div.style.gap = '6px';
      div.style.overflow = 'visible';
      anchor.insertAdjacentElement('afterend', badge);
    } else if (anchor) {
      anchor.insertAdjacentElement('afterend', badge);
    } else {
      nameSpan.parentElement.appendChild(badge);
    }

    GM_setValue('customVerified', enable);
  }

  function saveName() {
    const name = document.getElementById('tm-name').value.trim();
    const verified = document.getElementById('tm-verified').checked;
    const postsRaw = document.getElementById('tm-posts').value.trim();
    const followersRaw = document.getElementById('tm-followers').value.trim();
    const followingRaw = document.getElementById('tm-following').value.trim();
    const bio = document.getElementById('tm-bio').value.trim();

    if (name) {
      replaceAllText(currentDisplayName, name);
      currentDisplayName = name;
      GM_setValue('customName', name);
    }

    applyVerified(verified);
    GM_setValue('customVerified', verified);

    if (postsRaw) {
      const oldRaw = GM_getValue('customPostsRaw', null) || GM_getValue('originalPosts', '0');
      replaceNumberSmart(oldRaw, formatNumber(postsRaw));
      GM_setValue('customPostsRaw', postsRaw);
    }

    if (followersRaw) {
      const oldRaw = GM_getValue('customFollowersRaw', null) || GM_getValue('originalFollowers', '0');
      replaceNumberSmart(oldRaw, formatNumber(followersRaw));
      GM_setValue('customFollowersRaw', followersRaw);
    }

    if (followingRaw) {
      const oldRaw = GM_getValue('customFollowingRaw', null) || GM_getValue('originalFollowing', '0');
      replaceNumberSmart(oldRaw, formatNumber(followingRaw));
      GM_setValue('customFollowingRaw', followingRaw);
    }

    if (bio) {
      const oldBio = GM_getValue('customBio', null) || GM_getValue('originalBio', '');
      replaceAllText(oldBio, bio);
      GM_setValue('customBio', bio);
    }

    closeModal();
  }

  function resetAll() {
    replaceAllText(currentDisplayName, TARGET_NAME);
    currentDisplayName = TARGET_NAME;

    // Badge entfernen, h2-Parent flex zurücksetzen
    const existing = document.getElementById('tm-verified-badge');
    if (existing) existing.remove();
    const h2Parent = document.getElementById('tm-verified-h2-parent');
    if (h2Parent) {
      h2Parent.style.display = '';
      h2Parent.style.alignItems = '';
      h2Parent.style.flexWrap = '';
      h2Parent.removeAttribute('id');
    }
    const h2 = document.getElementById('tm-verified-h2');
    if (h2) h2.removeAttribute('id');

    GM_setValue('customVerified', false);

    const postsRaw = GM_getValue('customPostsRaw', null);
    const followersRaw = GM_getValue('customFollowersRaw', null);
    const followingRaw = GM_getValue('customFollowingRaw', null);
    const bio = GM_getValue('customBio', null);

    if (postsRaw) replaceNumberSmart(postsRaw, GM_getValue('originalPosts', '0'));
    if (followersRaw) replaceNumberSmart(followersRaw, GM_getValue('originalFollowers', '0'));
    if (followingRaw) replaceNumberSmart(followingRaw, GM_getValue('originalFollowing', '0'));
    if (bio) replaceAllText(bio, GM_getValue('originalBio', ''));

    ['customName','customPostsRaw','customFollowersRaw','customFollowingRaw','customBio','customVerified','originalBio','originalPosts','originalFollowers','originalFollowing'].forEach(k => GM_setValue(k, null));

    closeModal();
  }

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey && e.key === 'f') {
      e.preventDefault();
      e.stopPropagation();
      openModal();
    }
    if (e.key === 'Escape') closeModal();
  }, true);

  document.getElementById('tm-save-btn').addEventListener('click', saveName);
  document.getElementById('tm-reset-btn').addEventListener('click', resetAll);
  document.getElementById('tm-cancel-btn').addEventListener('click', closeModal);

  setTimeout(() => {
    readOriginalStats();

    const spans = document.querySelectorAll('span[dir="auto"], h1[dir="auto"]');
    for (const span of spans) {
      const text = span.textContent.trim();
      if (
        span.children.length === 0 &&
        text.length > 0 &&
        text !== TARGET_NAME &&
        text !== currentDisplayName &&
        !/^\d/.test(text)
      ) {
        GM_setValue('originalBio', text);
        break;
      }
    }

    const name = GM_getValue('customName', null);
    const postsRaw = GM_getValue('customPostsRaw', null);
    const followersRaw = GM_getValue('customFollowersRaw', null);
    const followingRaw = GM_getValue('customFollowingRaw', null);
    const bio = GM_getValue('customBio', null);

    if (name) {
      replaceAllText(TARGET_NAME, name);
      currentDisplayName = name;
    }

    if (postsRaw) replaceNumberSmart(GM_getValue('originalPosts', '0'), formatNumber(postsRaw));
    if (followersRaw) replaceNumberSmart(GM_getValue('originalFollowers', '0'), formatNumber(followersRaw));
    if (followingRaw) replaceNumberSmart(GM_getValue('originalFollowing', '0'), formatNumber(followingRaw));
    if (bio) replaceAllText(GM_getValue('originalBio', ''), bio);
    if (GM_getValue('customVerified', false)) applyVerified(true);
  }, 1500);

})();