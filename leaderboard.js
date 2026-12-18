// 登月小艇：Google 登入＋Firestore 排行榜
// 資料結構
//   users/{uid}                     { nick, updatedAt }                      只有本人讀寫
//   boards/{mode}/scores/{uid}      { nick, best, grade, vy, fuel, t,
//                                     attempts, landings, updatedAt }        所有人可讀，只有本人可寫
// mode：easy（訓練）、std（標準）、apollo（阿波羅）
const V = '13.5.1';
const $ = s => document.querySelector(s);
const MODE_NAMES = { easy: '訓練', std: '標準', apollo: '阿波羅' };
const TOP = 20;

const ui = {
  txt: $('#acctTxt'), login: $('#bLogin'), nickBtn: $('#bNick'), logout: $('#bLogout'),
  board: $('#board'), tabs: $('#bTabs'), list: $('#bList'), mine: $('#bMine'),
  nick: $('#nick'), nickIn: $('#nickIn'), nickMsg: $('#nickMsg')
};
const LB = window.LB = { ready: false, user: null, nick: null };
const game = () => window.__lander;

function setAcct() {
  ui.login.hidden = !!LB.user;
  ui.nickBtn.hidden = ui.logout.hidden = !LB.user;
  if (!LB.user) {
    ui.txt.innerHTML = '登入 Google，成績就會上<b>排行榜</b>。';
  } else {
    ui.txt.textContent = '';
    const b = document.createElement('b');
    b.textContent = LB.nick || '（還沒取代號）';
    ui.txt.append('太空人 ', b, ' 已登入');
  }
}

// 排行榜視窗：沒設定 Firebase 也能打開，只是顯示說明
let boardMode = 'std';
function renderTabs() {
  ui.tabs.innerHTML = '';
  for (const [k, n] of Object.entries(MODE_NAMES)) {
    const b = document.createElement('button');
    b.textContent = n; b.setAttribute('aria-pressed', k === boardMode);
    b.onclick = () => { boardMode = k; renderTabs(); LB.loadBoard(); };
    ui.tabs.appendChild(b);
  }
}
function openBoard() {
  boardMode = game()?.mode || 'std';
  renderTabs(); ui.board.hidden = false; LB.loadBoard();
}
$('#bBoard').onclick = openBoard;
$('#bBoard2').onclick = openBoard;
$('#bClose').onclick = () => { ui.board.hidden = true; };
$('#bReload').onclick = () => LB.loadBoard();
LB.loadBoard = () => {
  ui.list.innerHTML = '<li class="empty">排行榜還沒啟用。</li>';
  ui.mine.textContent = '';
};

async function main() {
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey) {
    ui.txt.textContent = '排行榜還沒啟用（尚未設定 Firebase），遊戲可以照常玩。';
    return;
  }
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
  ]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  // 學校平板共用：只記在這個分頁，關掉瀏覽器就登出
  await A.setPersistence(auth, A.browserSessionPersistence);
  const db = F.getFirestore(app);
  const provider = new A.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' }); // 每次都讓學生選自己的帳號

  const scoreRef = (mode, uid) => F.doc(db, 'boards', mode, 'scores', uid);
  const mine = {}; // 我在各難度的雲端紀錄

  async function loadMine(uid) {
    const out = {};
    await Promise.all(Object.keys(MODE_NAMES).map(async m => {
      const s = await F.getDoc(scoreRef(m, uid));
      if (s.exists()) { mine[m] = s.data(); if (s.data().best > 0) out[m] = s.data().best; }
      else delete mine[m];
    }));
    return out;
  }

  ui.login.onclick = async () => {
    try { await A.signInWithPopup(auth, provider); }
    catch (e) {
      if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
        await A.signInWithRedirect(auth, provider);
      } else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
        ui.txt.textContent = '登入失敗：' + e.code;
      }
    }
  };
  ui.logout.onclick = () => A.signOut(auth);
  ui.nickBtn.onclick = () => askNick(false);

  // 取代號
  let nickResolve = null;
  function askNick(first) {
    ui.nickIn.value = LB.nick || '';
    ui.nickMsg.textContent = '1 到 12 個字'; ui.nickMsg.className = '';
    $('#nickCancel').textContent = first ? '先不要' : '取消';
    ui.nick.hidden = false; setTimeout(() => ui.nickIn.focus(), 50);
    return new Promise(r => { nickResolve = r; });
  }
  const closeNick = v => { ui.nick.hidden = true; nickResolve && nickResolve(v); nickResolve = null; };
  $('#nickCancel').onclick = () => closeNick(null);
  ui.nickIn.onkeydown = e => { if (e.key === 'Enter') $('#nickOk').click(); };
  $('#nickOk').onclick = async () => {
    const v = ui.nickIn.value.replace(/\s+/g, ' ').trim();
    if (v.length < 1 || v.length > 12) { ui.nickMsg.textContent = '代號要 1 到 12 個字'; ui.nickMsg.className = 'bad'; return; }
    const uid = LB.user.uid;
    try {
      ui.nickMsg.textContent = '儲存中…'; ui.nickMsg.className = '';
      const batch = F.writeBatch(db);
      batch.set(F.doc(db, 'users', uid), { nick: v, updatedAt: F.serverTimestamp() });
      // 已經上榜的成績一起改名
      for (const m of Object.keys(mine)) batch.update(scoreRef(m, uid), { nick: v, updatedAt: F.serverTimestamp() });
      await batch.commit();
      for (const m of Object.keys(mine)) mine[m].nick = v;
      LB.nick = v; setAcct(); closeNick(v);
    } catch (e) { ui.nickMsg.textContent = '儲存失敗：' + (e.code || e); ui.nickMsg.className = 'bad'; }
  };

  A.onAuthStateChanged(auth, async user => {
    LB.user = user; LB.nick = null;
    for (const k of Object.keys(mine)) delete mine[k];
    if (!user) { setAcct(); game()?.setBest(null); return; }
    ui.txt.textContent = '讀取紀錄中…';
    try {
      const u = await F.getDoc(F.doc(db, 'users', user.uid));
      LB.nick = u.exists() ? u.data().nick : null;
      game()?.setBest(await loadMine(user.uid));
    } catch (e) { console.warn(e); }
    setAcct();
    if (!LB.nick) await askNick(true);
  });
  A.getRedirectResult(auth).catch(e => console.warn('redirect', e.code));

  // 上傳一次飛行；回傳要顯示在結算畫面的一句話
  LB.submit = async r => {
    const uid = LB.user.uid, ref = scoreRef(r.mode, uid), mn = MODE_NAMES[r.mode];
    const score = Math.max(0, Math.min(1000, Math.round(r.score || 0)));
    const res = await F.runTransaction(db, async tx => {
      const s = await tx.get(ref);
      const old = s.exists() ? s.data() : { best: 0, attempts: 0, landings: 0 };
      const d = {
        nick: LB.nick,
        best: old.best || 0, grade: old.grade || '', vy: old.vy ?? null, fuel: old.fuel ?? null, t: old.t ?? null,
        attempts: (old.attempts || 0) + 1,
        landings: (old.landings || 0) + (r.ok ? 1 : 0),
        updatedAt: F.serverTimestamp()
      };
      const improved = r.ok && score > d.best;
      if (improved) Object.assign(d, { best: score, grade: r.grade, vy: +r.vy.toFixed(2), fuel: +r.fuel.toFixed(3), t: +r.t.toFixed(1) });
      tx.set(ref, d);
      return { d, improved, prev: old.best || 0 };
    });
    mine[r.mode] = res.d;
    if (res.d.best > 0) {
      const b = { ...(game()?.best || {}) }; b[r.mode] = res.d.best; game()?.setBest(b);
    }
    if (!res.d.best) return `已記錄這次飛行（${mn}模式第 ${res.d.attempts} 次），成功著陸才會上排行榜。`;
    const rank = await rankOf(r.mode, res.d.best);
    if (res.improved) return res.prev
      ? `個人新紀錄！從 ${res.prev} 分進步到 ${res.d.best} 分，${mn}模式第 ${rank} 名。`
      : `第一次上榜！${mn}模式第 ${rank} 名。`;
    return `成績已記錄。你的${mn}模式最佳是 ${res.d.best} 分，目前第 ${rank} 名。`;
  };

  async function rankOf(mode, best) {
    const q = F.query(F.collection(db, 'boards', mode, 'scores'), F.where('best', '>', best));
    const c = await F.getCountFromServer(q);
    return c.data().count + 1;
  }

  LB.loadBoard = async () => {
    const mode = boardMode;
    ui.list.innerHTML = '<li class="empty">讀取中…</li>'; ui.mine.textContent = '';
    try {
      const q = F.query(F.collection(db, 'boards', mode, 'scores'), F.where('best', '>', 0), F.orderBy('best', 'desc'), F.limit(TOP));
      const snap = await F.getDocs(q);
      if (mode !== boardMode) return;
      ui.list.innerHTML = '';
      if (snap.empty) { ui.list.innerHTML = `<li class="empty">${MODE_NAMES[mode]}模式還沒有人成功著陸，搶第一名吧！</li>`; }
      let i = 0, rank = 0, prevBest = null, meIn = false;
      snap.forEach(doc => {
        const d = doc.data(); i++;
        if (d.best !== prevBest) { rank = i; prevBest = d.best; } // 同分同名次
        const li = document.createElement('li');
        if (LB.user && doc.id === LB.user.uid) { li.className = 'me'; meIn = true; }
        const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = rank;
        const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = d.nick || '無名太空人';
        const gr = document.createElement('span'); gr.className = 'gr'; gr.textContent = d.grade || '';
        const sc = document.createElement('span'); sc.className = 'sc'; sc.textContent = d.best;
        li.append(rk, nm, gr, sc); ui.list.appendChild(li);
      });
      const m = mine[mode];
      if (!LB.user) ui.mine.textContent = '登入 Google 後，你的成績也會出現在這裡。';
      else if (!m || !m.best) ui.mine.textContent = m ? `你在${MODE_NAMES[mode]}模式飛了 ${m.attempts} 次，還沒成功著陸。` : `你還沒飛過${MODE_NAMES[mode]}模式。`;
      else {
        const r = meIn ? null : await rankOf(mode, m.best);
        ui.mine.textContent = `你的最佳 ${m.best} 分${r ? `，第 ${r} 名` : ''}・飛了 ${m.attempts} 次、成功 ${m.landings} 次`;
      }
    } catch (e) {
      ui.list.innerHTML = '';
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = '讀取失敗：' + (e.code || e); ui.list.appendChild(li);
    }
  };

  LB.ready = true;
  setAcct();
}

main().catch(e => {
  console.error(e);
  ui.txt.textContent = '排行榜連不上（可能是網路擋住了），遊戲可以照常玩。';
});
